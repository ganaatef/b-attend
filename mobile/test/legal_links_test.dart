import 'package:battend_staff/l10n/app_localizations.dart';
import 'package:battend_staff/src/ui/legal_links.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  for (final (locale, privacy, requests) in [
    (const Locale('ar'), 'سياسة الخصوصية', 'طلبات البيانات الشخصية'),
    (const Locale('en'), 'Privacy policy', 'Personal data requests'),
  ]) {
    testWidgets('public legal links are visible in ${locale.languageCode}', (
      tester,
    ) async {
      await tester.pumpWidget(
        MaterialApp(
          locale: locale,
          localizationsDelegates: const [
            AppLocalizations.delegate,
            ...GlobalMaterialLocalizations.delegates,
          ],
          supportedLocales: AppLocalizations.supportedLocales,
          home: const Scaffold(body: LegalLinks()),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('legal.privacy')), findsOneWidget);
      expect(find.byKey(const Key('legal.dataRequests')), findsOneWidget);
      expect(find.text(privacy), findsOneWidget);
      expect(find.text(requests), findsOneWidget);
    });
  }
}
