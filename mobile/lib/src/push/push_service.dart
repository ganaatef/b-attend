import 'dart:async';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';

/// Firebase options compiled into the build with `--dart-define`.
/// Push stays off when any of them is missing, so builds without Firebase
/// keep working exactly as before.
class PushConfig {
  static const apiKey = String.fromEnvironment('FIREBASE_API_KEY');
  static const appId = String.fromEnvironment('FIREBASE_APP_ID');
  static const senderId = String.fromEnvironment('FIREBASE_SENDER_ID');
  static const projectId = String.fromEnvironment('FIREBASE_PROJECT_ID');

  static bool get configured =>
      apiKey.isNotEmpty &&
      appId.isNotEmpty &&
      senderId.isNotEmpty &&
      projectId.isNotEmpty;
}

/// Gets a push token after sign-in and hands it to [register] (the server's
/// `/api/mobile/push`). Never throws: push is a convenience, not a gate.
class PushService {
  PushService({required this.register});

  final Future<void> Function(String token) register;

  /// Where a tapped notification leads: `inbox` (requests waiting for this
  /// manager) or `updates`. The shell opens it and sets it back to null.
  static final ValueNotifier<String?> opened = ValueNotifier(null);

  /// The last notification that came while the app was open. Android shows
  /// none then, so the shell does.
  static final ValueNotifier<({String title, String body, String route})?>
  arrived = ValueNotifier(null);

  static String _route(RemoteMessage message) =>
      message.data['route'] == 'inbox' ? 'inbox' : 'updates';
  bool _started = false;
  String? _token;

  Future<void> start() async {
    if (kIsWeb || !PushConfig.configured) return;
    if (_started) {
      // Someone else may have signed in on this phone: it is theirs now.
      final token = _token;
      if (token != null) unawaited(register(token).catchError((Object _) {}));
      return;
    }
    _started = true;
    try {
      if (Firebase.apps.isEmpty) {
        await Firebase.initializeApp(
          options: const FirebaseOptions(
            apiKey: PushConfig.apiKey,
            appId: PushConfig.appId,
            messagingSenderId: PushConfig.senderId,
            projectId: PushConfig.projectId,
          ),
        );
      }
      final messaging = FirebaseMessaging.instance;
      await messaging.requestPermission();
      // Registration tokens (what the server's FCM v1 `token` target expects);
      // FID registration is off by default on Android.
      // ignore: deprecated_member_use
      final token = await messaging.getToken();
      _token = token;
      if (token != null) await register(token);
      // ignore: deprecated_member_use
      messaging.onTokenRefresh.listen((next) {
        _token = next;
        unawaited(register(next));
      });
      FirebaseMessaging.onMessage.listen((message) {
        final note = message.notification;
        if (note == null) return;
        arrived.value = (
          title: note.title ?? '',
          body: note.body ?? '',
          route: _route(message),
        );
      });
      FirebaseMessaging.onMessageOpenedApp.listen(
        (message) => opened.value = _route(message),
      );
      // The app was closed and this tap started it.
      final first = await messaging.getInitialMessage();
      if (first != null) opened.value = _route(first);
    } on Object {
      _started = false;
    }
  }
}
