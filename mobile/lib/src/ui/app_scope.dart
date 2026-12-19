import 'package:flutter/widgets.dart';

import '../api/battend_api.dart';
import '../auth/auth_controller.dart';
import '../clock/clock_service.dart';
import '../locale_controller.dart';

/// Hands the app's services to the widget tree.
class AppScope extends InheritedWidget {
  const AppScope({
    super.key,
    required this.api,
    required this.auth,
    required this.clock,
    required this.locale,
    required super.child,
  });

  final BAttendApi api;
  final AuthController auth;
  final ClockService clock;
  final LocaleController locale;

  static AppScope of(BuildContext context) {
    final scope = context.dependOnInheritedWidgetOfExactType<AppScope>();
    assert(scope != null, 'AppScope not found in context');
    return scope!;
  }

  @override
  bool updateShouldNotify(AppScope oldWidget) =>
      api != oldWidget.api ||
      auth != oldWidget.auth ||
      clock != oldWidget.clock ||
      locale != oldWidget.locale;
}
