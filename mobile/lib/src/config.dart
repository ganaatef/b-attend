import 'package:flutter/foundation.dart' show kIsWeb;

/// Build-time configuration, supplied with `--dart-define`.
///
/// ```sh
/// flutter build appbundle \
///   --dart-define=API_BASE_URL=https://b-attend.vercel.app \
///   --dart-define=PLAY_INTEGRITY_CLOUD_PROJECT_NUMBER=123456789012
/// ```
class AppConfig {
  const AppConfig({
    required this.apiBaseUrl,
    required this.playIntegrityCloudProjectNumber,
  });

  /// Reads the values compiled into this build.
  ///
  /// The web build (iPhone Home Screen) is served by the TeamLano site itself.
  factory AppConfig.fromEnvironment() {
    return AppConfig(
      apiBaseUrl: normalizeBaseUrl(
        kIsWeb
            ? Uri.base.origin
            : const String.fromEnvironment(
                'API_BASE_URL',
                defaultValue: defaultApiBaseUrl,
              ),
      ),
      playIntegrityCloudProjectNumber: const int.fromEnvironment(
        'PLAY_INTEGRITY_CLOUD_PROJECT_NUMBER',
      ),
    );
  }

  static const String defaultApiBaseUrl = 'https://b-attend.vercel.app';

  /// The Android application id. It must match `applicationId` in
  /// `android/app/build.gradle.kts` and `GOOGLE_PLAY_INTEGRITY_PACKAGE_NAME`
  /// on the server.
  static const String androidApplicationId = 'app.battend.staff';

  /// Base URL of the TeamLano server, without a trailing slash.
  final String apiBaseUrl;

  /// Google Cloud project number linked to the app in Play Console.
  /// `0` means Play Integrity is not configured in this build.
  final int playIntegrityCloudProjectNumber;

  static String normalizeBaseUrl(String value) {
    var url = value.trim();
    while (url.endsWith('/')) {
      url = url.substring(0, url.length - 1);
    }
    return url;
  }
}
