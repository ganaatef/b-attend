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
import 'src/ui/app.dart';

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

  runApp(BAttendApp(api: api, auth: auth, clock: clock, locale: locale));
}
