import 'dart:async';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';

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
  bool _started = false;

  Future<void> start() async {
    if (!PushConfig.configured || _started) return;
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
      if (token != null) await register(token);
      // ignore: deprecated_member_use
      messaging.onTokenRefresh.listen((next) => unawaited(register(next)));
    } on Object {
      _started = false;
    }
  }
}
