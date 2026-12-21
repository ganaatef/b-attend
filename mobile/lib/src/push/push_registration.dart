import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../auth/auth_controller.dart';

/// Android transport only. The authenticated updates feed remains the source
/// of truth. Never trust notification contents or open payload-supplied URLs.
class PushRegistration with WidgetsBindingObserver {
  PushRegistration({
    required this.auth,
    required this.baseUrl,
    required this.onOpenUpdates,
  });

  static const _promptKey = 'fcm_notification_prompt_v1';
  static const _timeout = Duration(seconds: 5);
  final AuthController auth;
  final String baseUrl;
  final VoidCallback onOpenUpdates;

  FirebaseMessaging? _messaging;
  Future<void> _serial = Future<void>.value();
  bool _started = false;
  bool _signedOutCleaned = false;
  String? _deviceToken;
  String? _registeredBearer;

  Future<void> start() async {
    if (_started || !Platform.isAndroid) return;
    _started = true;
    try {
      // The ordinary build has no project config. Firebase failure must not
      // prevent login, attendance, or viewing in-app updates.
      await Firebase.initializeApp().timeout(_timeout);
      final messaging = _messaging = FirebaseMessaging.instance;
      auth.addListener(_authChanged);
      WidgetsBinding.instance.addObserver(this);
      // Auth changes and token rotation are serialized to prevent a stale
      // registration from finishing after the sign-out cleanup.
      _registrationTokenRefresh(
        messaging,
      ).listen((_) => _enqueue(), onError: (_) {});
      FirebaseMessaging.onMessageOpenedApp.listen(_open, onError: (_) {});
      _enqueue();
      _open(await messaging.getInitialMessage().timeout(_timeout));
    } catch (_) {
      // Disabled or unavailable transport. Do not log auth/device tokens.
    }
  }

  void _open(RemoteMessage? message) {
    if (message?.data['route'] == 'updates' &&
        auth.status == AuthStatus.signedIn &&
        auth.session?.isExpired(DateTime.now()) == false) {
      onOpenUpdates();
    }
  }

  void _authChanged() {
    if (auth.status == AuthStatus.signedOut) _signedOutCleaned = false;
    _enqueue();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _enqueue();
  }

  void _enqueue() {
    unawaited(
      _serial = _serial.then((_) async {
        try {
          await _sync();
        } catch (_) {
          // Retry on resume/auth change. Notification connectivity is optional.
        }
      }),
    );
  }

  Future<void> _sync() async {
    final messaging = _messaging;
    if (messaging == null) return;
    final bearer = await auth.token();
    if (bearer == null) {
      if (!_signedOutCleaned) {
        await _clear(messaging);
        _signedOutCleaned = true;
      }
      return;
    }
    _signedOutCleaned = false;

    var permission = await messaging.getNotificationSettings().timeout(
      _timeout,
    );
    if (permission.authorizationStatus != AuthorizationStatus.authorized) {
      final prefs = await SharedPreferences.getInstance();
      if (prefs.getBool(_promptKey) != true && auth.session?.token == bearer) {
        // Android 13+ reports denied before the first prompt as well.
        // Persist the prompt attempt and let users later opt in via Settings.
        await prefs.setBool(_promptKey, true);
        permission = await messaging.requestPermission();
      }
      if (permission.authorizationStatus != AuthorizationStatus.authorized) {
        if (_deviceToken != null) await _clear(messaging);
        return;
      }
    }

    if (auth.session?.token != bearer) return;
    final token = await _getRegistrationToken(messaging).timeout(_timeout);
    if (token == null || auth.session?.token != bearer) return;
    if (_deviceToken == token && _registeredBearer == bearer) return;

    final oldToken = _deviceToken;
    final oldBearer = _registeredBearer;
    if (oldToken != null && oldToken != token && oldBearer != null) {
      await _unregister(oldToken, oldBearer);
    }
    if (auth.session?.token != bearer) return;

    _deviceToken = token;
    _registeredBearer = null;
    final status = await _request('PUT', token, bearer);
    if (status >= 200 && status < 300) {
      // Save the successful binding even when the user just logged out, so
      // the already-queued cleanup can revoke the precise server binding.
      _registeredBearer = bearer;
    } else if (status == 409 && auth.session?.token == bearer) {
      // A shared device can still have an old Firebase token after logout
      // while offline. Never reassign a token already owned by another user.
      await _deleteRegistrationToken(messaging).timeout(_timeout);
      _deviceToken = null;
      if (auth.session?.token != bearer) return;
      final rotated = await _getRegistrationToken(messaging).timeout(_timeout);
      if (rotated == null ||
          rotated == token ||
          auth.session?.token != bearer) {
        return;
      }
      _deviceToken = rotated;
      final retry = await _request('PUT', rotated, bearer);
      if (retry >= 200 && retry < 300) _registeredBearer = bearer;
    }
  }

  Future<void> _clear(FirebaseMessaging messaging) async {
    final token = _deviceToken;
    final bearer = _registeredBearer;
    // Attempt both even if one fails; neither may block normal auth/attendance.
    await Future.wait<void>([
      if (token != null && bearer != null) _unregister(token, bearer),
      _deleteRegistrationToken(messaging).timeout(_timeout),
    ]);
    _deviceToken = null;
    _registeredBearer = null;
  }

  Future<void> _unregister(String token, String bearer) async {
    try {
      await _request('DELETE', token, bearer);
    } catch (_) {
      // Local token deletion is an independent fallback.
    }
  }

  Future<int> _request(String method, String token, String bearer) async {
    // Use the captured bearer, not the current session, for cleanup. A
    // notification-only HTTP 401 must not sign out a newly logged-in user.
    final client = http.Client();
    try {
      final request =
          http.Request(method, Uri.parse('$baseUrl/api/mobile/push/devices'))
            ..headers['content-type'] = 'application/json'
            ..headers['authorization'] = 'Bearer $bearer'
            ..body = jsonEncode({'token': token});
      final response = await client.send(request).timeout(_timeout);
      await response.stream.drain<void>().timeout(_timeout);
      return response.statusCode;
    } finally {
      client.close();
    }
  }
}

// This first integration uses the stable FCM HTTP v1 message.token target.
// FlutterFire's new Installation ID API is a different registration contract;
// switching targets requires a coordinated native, server and data migration.
Stream<String> _registrationTokenRefresh(FirebaseMessaging messaging) {
  // ignore: deprecated_member_use
  return messaging.onTokenRefresh;
}

Future<String?> _getRegistrationToken(FirebaseMessaging messaging) {
  // ignore: deprecated_member_use
  return messaging.getToken();
}

Future<void> _deleteRegistrationToken(FirebaseMessaging messaging) {
  // ignore: deprecated_member_use
  return messaging.deleteToken();
}
