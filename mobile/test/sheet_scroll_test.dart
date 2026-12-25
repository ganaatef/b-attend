import 'package:battend_staff/l10n/app_localizations.dart';
import 'package:battend_staff/src/ui/closing_screens.dart';
import 'package:battend_staff/src/ui/forgot_clock_out.dart';
import 'package:battend_staff/src/ui/theme.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  for (final locale in const [Locale('ar'), Locale('en')]) {
    for (final manager in [false, true]) {
      testWidgets(
        'attendance sheet scrolls with keyboard: ${locale.languageCode}, manager=$manager',
        (tester) async {
          tester.view.physicalSize = const Size(390, 600);
          tester.view.devicePixelRatio = 1;
          addTearDown(tester.view.resetPhysicalSize);
          addTearDown(tester.view.resetDevicePixelRatio);
          addTearDown(tester.view.resetViewInsets);
          await tester.pumpWidget(MaterialApp(
            locale: locale,
            supportedLocales: const [Locale('ar'), Locale('en')],
            localizationsDelegates: const [
              AppLocalizations.delegate,
              ...GlobalMaterialLocalizations.delegates,
            ],
            theme: buildAppTheme(Brightness.light),
            home: Scaffold(
              body: Builder(builder: (context) {
                return TextButton(
                  onPressed: () {
                    if (manager) {
                      showModalBottomSheet<void>(
                        context: context,
                        isScrollControlled: true,
                        builder: (_) => const WorkedHoursSheet(mission: false),
                      );
                    } else {
                      showForgotClockOutSheet(
                        context,
                        MissingClockOut(
                          date: '2026-12-01',
                          clockIn: DateTime(2026, 12, 1, 9),
                          pending: false,
                        ),
                      );
                    }
                  },
                  child: const Text('open'),
                );
              }),
            ),
          ));
          await tester.tap(find.text('open'));
          await tester.pumpAndSettle();
          final reason = find.byKey(Key(manager ? 'worked.reason' : 'forgotOut.reason'));
          final submit = find.byKey(Key(manager ? 'worked.save' : 'forgotOut.submit'));
          await tester.ensureVisible(reason);
          await tester.tap(reason);
          await tester.enterText(reason, 'QA');
          tester.view.viewInsets = const FakeViewPadding(bottom: 300);
          await tester.pumpAndSettle();
          await tester.ensureVisible(submit);
          await tester.pumpAndSettle();
          expect(submit.hitTestable(), findsOneWidget);
          expect(tester.takeException(), isNull);
        },
      );
    }
  }
}
