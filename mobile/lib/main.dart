import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:http/http.dart' as http;
import 'package:intl/intl.dart';

import 'src/api/api_client.dart';
import 'src/api/battend_api.dart';
import 'src/api/saved_answers.dart';
import 'src/auth/auth_controller.dart';
import 'src/auth/session_store.dart';
import 'src/clock/clock_service.dart';
import 'src/clock/offline_queue.dart';
import 'src/clock/integrity_service.dart';
import 'src/clock/location_service.dart';
import 'src/config.dart';
import 'src/device_identity.dart';
import 'src/locale_controller.dart';
import 'src/api/staff_extras.dart';
import 'src/push/push_service.dart';
import 'src/push/web_notifications.dart';
import 'src/push/web_push.dart';
import 'src/reminders/reminders.dart';
import 'src/ui/app.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  // One kind of digits across the app: amounts and counters are 0-9 already.
  DateFormat.useNativeDigitsByDefaultFor('ar', false);
  final config = AppConfig.fromEnvironment();

  final device = await DeviceIdentity.load();
  late final AuthController auth;
  final saved = SavedAnswers(owner: () => auth.userId);
  final client = ApiClient(
    baseUrl: config.apiBaseUrl,
    httpClient: http.Client(),
    tokenReader: () => auth.token(),
    deviceHeaders: device.headers,
    saved: saved,
  );
  final api = BAttendApi(client);
  auth = AuthController(store: SecureSessionStore(), login: api.login);
  client.onUnauthorized = () => unawaited(auth.handleUnauthorized());

  final integrity = PlayIntegrityService(
    cloudProjectNumber: config.playIntegrityCloudProjectNumber,
  );
  final clock = ClockService(
    api: api,
    location: GeolocatorLocationService(),
    integrity: integrity,
    offline: OfflinePunchQueue(PrefsOfflineStore(), owner: () => auth.userId),
  );
  final locale = await LocaleController.load();

  await Future.wait([auth.restore(), saved.load()]);
  auth.addListener(() {
    if (auth.status == AuthStatus.signedOut) {
      unawaited(saved.clear());
      unawaited(Reminders.instance.close());
      unawaited(WebNotifications.instance.stop());
    }
  });

  // Push notifications: only in builds that carry Firebase options.
  final push = PushService(
    register: (token) =>
        api.registerPushToken(token, locale.locale.languageCode),
  );
  void startPushWhenSignedIn() {
    if (auth.status != AuthStatus.signedIn) return;
    unawaited(push.start());
    unawaited(
      WebNotifications.instance.start(
        key: api.webPushKey,
        register: (token) => api.registerPushToken(
          token,
          locale.locale.languageCode,
          platform: 'web',
        ),
        sendTimes: api.sendReminderTimes,
      ),
    );
  }

  auth.addListener(startPushWhenSignedIn);
  startPushWhenSignedIn();
  webPushOnOpen(
    (route) =>
        PushService.opened.value = route == 'inbox' ? 'inbox' : 'updates',
  );
  unawaited(integrity.warmUp());

  runApp(BAttendApp(api: api, auth: auth, clock: clock, locale: locale));
}
