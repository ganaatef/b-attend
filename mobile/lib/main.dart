import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:http/http.dart' as http;

import 'src/api/api_client.dart';
import 'src/api/battend_api.dart';
import 'src/auth/auth_controller.dart';
import 'src/auth/session_store.dart';
import 'src/clock/clock_service.dart';
import 'src/clock/integrity_service.dart';
import 'src/clock/location_service.dart';
import 'src/config.dart';
import 'src/locale_controller.dart';
import 'src/push/push_registration.dart';
import 'src/ui/app.dart';
import 'src/ui/records_screens.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final config = AppConfig.fromEnvironment();

  late final AuthController auth;
  final client = ApiClient(
    baseUrl: config.apiBaseUrl,
    httpClient: http.Client(),
    tokenReader: () => auth.token(),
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
  );
  final locale = await LocaleController.load();

  await auth.restore();
  unawaited(integrity.warmUp());

  final navigatorKey = GlobalKey<NavigatorState>();
  runApp(
    BAttendApp(
      api: api,
      auth: auth,
      clock: clock,
      locale: locale,
      navigatorKey: navigatorKey,
    ),
  );

  if (const bool.fromEnvironment('FCM_PUSH_ENABLED')) {
    bool openingUpdates = false;
    final push = PushRegistration(
      auth: auth,
      baseUrl: config.apiBaseUrl,
      onOpenUpdates: () {
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (openingUpdates || auth.status != AuthStatus.signedIn) return;
          final navigator = navigatorKey.currentState;
          if (navigator == null) return;
          openingUpdates = true;
          unawaited(
            navigator
                .push(
                  MaterialPageRoute<void>(
                    builder: (_) => const UpdatesScreen(),
                  ),
                )
                .whenComplete(() => openingUpdates = false),
          );
        });
        WidgetsBinding.instance.ensureVisualUpdate();
      },
    );
    unawaited(push.start());
  }
}
