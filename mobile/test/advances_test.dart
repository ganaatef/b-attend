import 'package:battend_staff/l10n/app_localizations.dart';
import 'package:battend_staff/src/api/api_client.dart';
import 'package:battend_staff/src/api/models.dart';
import 'package:battend_staff/src/auth/auth_controller.dart';
import 'package:battend_staff/src/auth/session_store.dart';
import 'package:battend_staff/src/clock/clock_service.dart';
import 'package:battend_staff/src/locale_controller.dart';
import 'package:battend_staff/src/ui/app.dart';
import 'package:battend_staff/src/ui/messages.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'helpers/fakes.dart';

Map<String, dynamic> advancesJson({
  bool canRequest = true,
  int? maxAmount = 3500,
}) => {
  'canRequest': canRequest,
  'currency': 'EGP',
  'maxAmount': maxAmount,
  'outstanding': 1500,
  'advances': [
    {
      'id': 'a1',
      'amount': 1500,
      'currency': 'EGP',
      'reason': 'Rent',
      'status': 'APPROVED',
      'decisionNote': null,
      'decidedAt': '2026-12-10T09:00:00.000Z',
      'deductMonth': '2027-01',
      'createdAt': '2026-12-08T09:00:00.000Z',
    },
    {
      'id': 'a2',
      'amount': 500,
      'currency': 'EGP',
      'reason': null,
      'status': 'REJECTED',
      'decisionNote': 'Already advanced this month',
      'decidedAt': '2026-11-03T09:00:00.000Z',
      'deductMonth': null,
      'createdAt': '2026-11-02T09:00:00.000Z',
    },
  ],
};

Map<String, Responder> shellRoutes(Map<String, Responder> extra) => {
  'GET /api/mobile/dashboard': (_) => json({
    'employee': {'id': 'e1', 'name': 'Mona Adel'},
    'mobileClockEnabled': true,
    'todaySchedule': null,
    'nextAction': 'CLOCK_IN',
    'lastPunch': null,
    'recentPunches': <Object>[],
  }),
  'GET /api/mobile/schedule': (_) => json({'schedules': <Object>[]}),
  'GET /api/mobile/requests': (_) => json({
    'leaveTypes': <Object>[],
    'balances': <Object>[],
    'requests': <Object>[],
  }),
  ...extra,
};

Future<FakeServer> pumpSignedIn(
  WidgetTester tester,
  Map<String, Responder> routes,
) async {
  final server = FakeServer(shellRoutes(routes));
  final api = server.api();
  final auth = AuthController(
    store: MemorySessionStore(
      StoredSession(
        token: 'test-token',
        expiresAt: DateTime.now().add(const Duration(days: 3)),
        workspace: 'acme',
        employeeName: 'Mona Adel',
      ),
    ),
    login: api.login,
  );
  final clock = ClockService(
    api: api,
    location: FakeLocationService(genuineFix),
    integrity: FakeIntegrityService(),
    delay: (_) async {},
  );
  await auth.restore();
  await tester.pumpWidget(
    BAttendApp(api: api, auth: auth, clock: clock, locale: LocaleController()),
  );
  await tester.pumpAndSettle();
  return server;
}

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  group('models', () {
    test('parses the advances overview', () {
      final overview = AdvancesOverview.fromJson(advancesJson());
      expect(overview.canRequest, isTrue);
      expect(overview.maxAmount, 3500);
      expect(overview.outstanding, 1500);
      expect(overview.advances, hasLength(2));
      final first = overview.advances.first;
      expect(first.amount, 1500);
      expect(first.status, AdvanceStatus.approved);
      expect(first.deductMonth, DateTime(2027, 1));
      expect(first.reason, 'Rent');
      expect(overview.advances.last.deductMonth, isNull);
      expect(overview.advances.last.decisionNote, isNotNull);
    });

    test('treats a missing salary limit as null', () {
      final overview = AdvancesOverview.fromJson(advancesJson(maxAmount: null));
      expect(overview.maxAmount, isNull);
      expect(AdvancesOverview.fromJson(const {}).advances, isEmpty);
    });

    test('rejects malformed months', () {
      expect(parseApiMonth('2027-13'), isNull);
      expect(parseApiMonth('2027-1'), isNull);
      expect(parseApiMonth(null), isNull);
      expect(parseApiMonth('2026-12'), DateTime(2026, 12));
    });

    test('reads the Arabic name of a leave type', () {
      final type = LeaveType.fromJson(const {
        'id': 't1',
        'name': 'Annual',
        'code': 'ANNUAL',
        'nameAr': 'سنوية',
      });
      expect(type.displayName(arabic: true), 'سنوية');
      expect(type.displayName(arabic: false), 'Annual');
      final custom = LeaveType.fromJson(const {
        'id': 't2',
        'name': 'Study',
        'nameAr': null,
      });
      expect(custom.displayName(arabic: true), 'Study');
    });
  });

  group('amounts', () {
    test('parses Arabic-Indic digits and separators', () {
      expect(parseWholeAmount('١٥٠٠'), 1500);
      expect(parseWholeAmount('1,500'), 1500);
      expect(parseWholeAmount(' 2٬000 '), 2000);
      expect(parseWholeAmount('12.5'), isNull);
      expect(parseWholeAmount(''), isNull);
    });

    test('maps the limit error with the amount still available', () async {
      final ar = await AppLocalizations.delegate.load(const Locale('ar'));
      final en = await AppLocalizations.delegate.load(const Locale('en'));
      final error = ApiException(
        'ADVANCE_ABOVE_LIMIT',
        statusCode: 422,
        body: const {'error': 'ADVANCE_ABOVE_LIMIT', 'maxAmount': 2000},
      );
      expect(
        apiErrorMessage(ar, error),
        'أقصى مبلغ يمكنك طلبه الآن 2,000 ج.م.',
      );
      expect(
        apiErrorMessage(en, error),
        'The most you can request right now is 2,000 EGP.',
      );
      expect(
        apiErrorMessage(
          ar,
          ApiException('ADVANCE_ABOVE_LIMIT', body: const {'maxAmount': 0}),
        ),
        ar.advancesNoneAvailable,
      );
      expect(
        apiErrorMessage(ar, ApiException('ADVANCES_FEATURE_UNAVAILABLE')),
        ar.errAdvancesUnavailable,
      );
    });
  });

  group('screen', () {
    testWidgets('lists advances with status and deduct month', (tester) async {
      await pumpSignedIn(tester, {
        'GET /api/mobile/advances': (_) => json(advancesJson()),
      });

      await tester.tap(find.byKey(const Key('nav.requests')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('nav.advances')));
      await tester.pumpAndSettle();

      expect(find.text('3,500 ج.م'), findsOneWidget);
      expect(find.text('1,500 ج.م'), findsOneWidget);
      expect(find.text('معتمدة'), findsOneWidget);
      expect(find.text('مرفوضة'), findsOneWidget);
      expect(find.text('تُخصم من راتب يناير ٢٠٢٧'), findsOneWidget);
      expect(find.byKey(const Key('advances.new')), findsOneWidget);
    });

    testWidgets('hides the request button when advances are off', (
      tester,
    ) async {
      await pumpSignedIn(tester, {
        'GET /api/mobile/advances': (_) =>
            json(advancesJson(canRequest: false)),
      });

      await tester.tap(find.byKey(const Key('nav.requests')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('nav.advances')));
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('advances.unavailable')), findsOneWidget);
      expect(find.byKey(const Key('advances.new')), findsNothing);
    });

    testWidgets('validates the amount and sends the request', (tester) async {
      final server = await pumpSignedIn(tester, {
        'GET /api/mobile/advances': (_) => json(advancesJson()),
        'POST /api/mobile/advances': (request) => json({
          'id': 'a3',
          'amount': request.body!['amount'],
          'currency': 'EGP',
          'reason': request.body!['reason'],
          'status': 'PENDING',
          'decisionNote': null,
          'decidedAt': null,
          'deductMonth': null,
          'createdAt': '2026-12-20T09:00:00.000Z',
        }, 201),
      });

      await tester.tap(find.byKey(const Key('nav.requests')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('nav.advances')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('advances.new')));
      await tester.pumpAndSettle();

      await tester.enterText(find.byKey(const Key('advance.amount')), '5000');
      await tester.tap(find.byKey(const Key('advance.submit')));
      await tester.pumpAndSettle();
      expect(find.text('أقصى مبلغ يمكنك طلبه الآن 3,500 ج.م.'), findsOneWidget);
      expect(
        server.to('/api/mobile/advances').where((r) => r.method == 'POST'),
        isEmpty,
      );

      await tester.enterText(find.byKey(const Key('advance.amount')), '١٠٠٠');
      await tester.enterText(
        find.byKey(const Key('advance.reason')),
        ' School fees ',
      );
      await tester.tap(find.byKey(const Key('advance.submit')));
      await tester.pumpAndSettle();

      final post = server
          .to('/api/mobile/advances')
          .singleWhere((r) => r.method == 'POST');
      expect(post.body, {'amount': 1000, 'reason': 'School fees'});
      expect(find.text('تم إرسال طلب السلفة'), findsOneWidget);
      // Let the snackbar time out so no timer is left pending.
      await tester.pump(const Duration(seconds: 5));
      await tester.pumpAndSettle();
    });

    testWidgets('shows the server error for an advance above the limit', (
      tester,
    ) async {
      await pumpSignedIn(tester, {
        'GET /api/mobile/advances': (_) => json(advancesJson(maxAmount: null)),
        'POST /api/mobile/advances': (_) =>
            json({'error': 'ADVANCE_ABOVE_LIMIT', 'maxAmount': 800}, 422),
      });

      await tester.tap(find.byKey(const Key('nav.requests')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('nav.advances')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('advances.new')));
      await tester.pumpAndSettle();
      await tester.enterText(find.byKey(const Key('advance.amount')), '900');
      await tester.tap(find.byKey(const Key('advance.submit')));
      await tester.pumpAndSettle();

      expect(find.text('أقصى مبلغ يمكنك طلبه الآن 800 ج.م.'), findsOneWidget);
    });
  });
}
