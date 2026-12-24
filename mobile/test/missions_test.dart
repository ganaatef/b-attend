import 'package:battend_staff/l10n/app_localizations.dart';
import 'package:battend_staff/src/api/api_client.dart';
import 'package:battend_staff/src/api/battend_api.dart';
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

Map<String, dynamic> missionJson({
  String id = 'm1',
  String date = '2026-12-22',
  String? endDate,
  String reason = 'Client visit',
  String? location = 'Maadi',
  String status = 'PENDING',
  String? decisionNotes,
}) => {
  'id': id,
  'date': date,
  'endDate': endDate,
  'reason': reason,
  'location': location,
  'status': status,
  'decisionNotes': decisionNotes,
  'decidedAt': null,
  'createdAt': '2026-12-19T09:00:00.000Z',
};

Map<String, dynamic> missionsJson({
  String? approvedToday,
  List<Map<String, dynamic>>? missions,
}) => {
  'today': '2026-12-20',
  'approvedMissionToday': approvedToday,
  'missions':
      missions ??
      [
        missionJson(
          id: 'm1',
          date: '2026-12-22',
          endDate: '2026-12-24',
          reason: 'Stock count at the Giza store',
          location: 'Giza',
        ),
        missionJson(
          id: 'm2',
          date: '2026-12-20',
          reason: 'Bank errand',
          location: null,
          status: 'APPROVED',
        ),
        missionJson(
          id: 'm3',
          date: '2026-12-10',
          reason: 'Supplier meeting',
          status: 'REJECTED',
          decisionNotes: 'Not needed',
        ),
        missionJson(
          id: 'm4',
          date: '2026-12-05',
          reason: 'Training',
          status: 'CANCELLED',
        ),
      ],
};

Map<String, dynamic> dashboardJson() => {
  'employee': {'id': 'e1', 'name': 'Mona Adel', 'arabicName': 'منى عادل'},
  'mobileClockEnabled': true,
  'todaySchedule': null,
  'nextAction': 'CLOCK_IN',
  'lastPunch': null,
  'recentPunches': <Object>[],
};

Map<String, Responder> shellRoutes(Map<String, Responder> extra) => {
  'GET /api/mobile/dashboard': (_) => json(dashboardJson()),
  'GET /api/mobile/schedule': (_) => json({'schedules': <Object>[]}),
  'GET /api/mobile/missions': (_) => json(missionsJson()),
  'POST /api/mobile/clock/challenge': (_) => json({
    'verificationRequired': false,
    'provider': 'none',
    'capabilities': <String>[],
    'challenge': null,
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

Future<void> openMissionsTab(WidgetTester tester) async {
  await tester.tap(find.byKey(const Key('nav.requests')));
  await tester.pumpAndSettle();
  await tester.tap(find.byKey(const Key('nav.missions')));
  await tester.pumpAndSettle();
}

Iterable<RecordedRequest> posts(FakeServer server) =>
    server.to('/api/mobile/missions').where((r) => r.method == 'POST');

/// Lets a snackbar time out so no timer is left pending.
Future<void> settleSnackBar(WidgetTester tester) async {
  await tester.pump(const Duration(seconds: 5));
  await tester.pumpAndSettle();
}

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  group('models', () {
    test('parses the missions overview', () {
      final overview = MissionsOverview.fromJson(
        missionsJson(approvedToday: 'm2'),
      );
      expect(overview.today, DateTime(2026, 12, 20));
      expect(overview.onMissionToday, isTrue);
      expect(overview.missionToday?.reason, 'Bank errand');
      expect(overview.missions, hasLength(4));

      final range = overview.missions.first;
      expect(range.date, DateTime(2026, 12, 22));
      expect(range.endDate, DateTime(2026, 12, 24));
      expect(range.days, 3);
      expect(range.location, 'Giza');
      expect(range.covers(DateTime(2026, 12, 23)), isTrue);
      expect(range.covers(DateTime(2026, 12, 25)), isFalse);

      final oneDay = overview.missions[1];
      expect(oneDay.endDate, isNull);
      expect(oneDay.days, 1);
      expect(oneDay.location, isNull);
      expect(overview.missions[2].decisionNotes, 'Not needed');

      final empty = MissionsOverview.fromJson(const {});
      expect(empty.missions, isEmpty);
      expect(empty.onMissionToday, isFalse);
      expect(empty.missionToday, isNull);
    });

    test('follows the server rule for cancelling', () {
      final today = DateTime(2026, 12, 20);
      Mission mission(String status, String date) =>
          Mission.fromJson(missionJson(status: status, date: date));
      expect(mission('PENDING', '2026-12-18').canCancel(today), isTrue);
      expect(mission('APPROVED', '2026-12-21').canCancel(today), isTrue);
      expect(mission('APPROVED', '2026-12-20').canCancel(today), isFalse);
      expect(mission('REJECTED', '2026-12-25').canCancel(today), isFalse);
      expect(mission('CANCELLED', '2026-12-25').canCancel(today), isFalse);
    });

    test('reads only real calendar days', () {
      expect(parseApiDay('2026-12-20'), DateTime(2026, 12, 20));
      expect(parseApiDay('2026-02-30'), isNull);
      expect(parseApiDay('2026-1-05'), isNull);
      expect(parseApiDay('2026-12-20T00:00:00Z'), isNull);
      expect(parseApiDay(null), isNull);
    });

    test('parses the work-rule fields of a clock answer', () {
      final result = ClockResult.fromJson({
        ...acceptedPunch(),
        'status': 'NEEDS_APPROVAL',
        'insideGeofence': false,
        'branchId': 'b2',
        'atOtherBranch': true,
        'dayType': 'DAY_OFF',
        'restDayWork': true,
        'missionId': null,
        'code': 'OUTSIDE_WORK_AREA',
        'suggestedAction': 'REQUEST_MISSION',
      });
      expect(result.branchId, 'b2');
      expect(result.atOtherBranch, isTrue);
      expect(result.dayType, DayType.dayOff);
      expect(result.restDayWork, isTrue);
      expect(result.missionId, isNull);
      expect(result.suggestsMission, isTrue);

      // An idempotent replay carries none of them.
      final replay = ClockResult.fromJson({
        ...acceptedPunch(),
        'idempotentReplay': true,
      });
      expect(replay.dayType, isNull);
      expect(replay.atOtherBranch, isFalse);
      expect(replay.restDayWork, isFalse);
      expect(replay.suggestsMission, isFalse);
    });

    test('checks mission dates like the server', () {
      final today = DateTime(2026, 12, 20);
      expect(missionDateError(start: today, today: today), isNull);
      expect(
        missionDateError(
          start: today,
          end: DateTime(2027, 1, 19),
          today: today,
        ),
        isNull,
      );
      expect(
        missionDateError(
          start: today,
          end: DateTime(2026, 12, 19),
          today: today,
        ),
        'END_BEFORE_START',
      );
      expect(
        missionDateError(
          start: today,
          end: DateTime(2027, 1, 20),
          today: today,
        ),
        'MISSION_TOO_LONG',
      );
      expect(
        missionDateError(start: DateTime(2026, 12, 13), today: today),
        isNull,
      );
      expect(
        missionDateError(start: DateTime(2026, 12, 12), today: today),
        'MISSION_TOO_OLD',
      );
      expect(
        missionDateError(start: DateTime(2027, 3, 20), today: today),
        isNull,
      );
      expect(
        missionDateError(start: DateTime(2027, 3, 21), today: today),
        'MISSION_TOO_FAR_AHEAD',
      );
    });

    test('builds the request body', () {
      expect(
        missionRequestBody(
          date: DateTime(2026, 12, 20),
          reason: '  Client visit ',
          location: '   ',
        ),
        {'date': '2026-12-20', 'reason': 'Client visit'},
      );
      expect(
        missionRequestBody(
          date: DateTime(2026, 12, 20),
          endDate: DateTime(2026, 12, 20),
          reason: 'Client visit',
        ),
        {'date': '2026-12-20', 'reason': 'Client visit'},
      );
      expect(
        missionRequestBody(
          date: DateTime(2026, 12, 20),
          endDate: DateTime(2027, 1, 2),
          reason: 'Site audit',
          location: ' Alexandria ',
        ),
        {
          'date': '2026-12-20',
          'endDate': '2027-01-02',
          'reason': 'Site audit',
          'location': 'Alexandria',
        },
      );
    });
  });

  group('api', () {
    test('requests and cancels a mission', () async {
      final server = FakeServer({
        'POST /api/mobile/missions': (request) => json({
          'mission': missionJson(
            id: 'm9',
            date: request.body!['date'] as String,
            endDate: request.body!['endDate'] as String?,
            reason: request.body!['reason'] as String,
          ),
        }, 201),
        'DELETE /api/mobile/missions/m9': (_) =>
            json({'mission': missionJson(id: 'm9', status: 'CANCELLED')}),
      });
      final api = server.api();

      final created = await api.requestMission(
        date: DateTime(2026, 12, 21),
        endDate: DateTime(2026, 12, 22),
        reason: 'Audit',
      );
      expect(created.id, 'm9');
      expect(created.days, 2);
      expect(server.requests.single.body, {
        'date': '2026-12-21',
        'endDate': '2026-12-22',
        'reason': 'Audit',
      });

      final cancelled = await api.cancelMission('m9');
      expect(cancelled.status, MissionStatus.cancelled);
      final delete = server.requests.last;
      expect(delete.method, 'DELETE');
      expect(delete.path, '/api/mobile/missions/m9');
      expect(delete.headers['authorization'], 'Bearer test-token');
    });

    test('surfaces mission error codes', () async {
      final server = FakeServer({
        'POST /api/mobile/missions': (_) =>
            json({'error': 'OVERLAPPING_MISSION'}, 409),
        'DELETE /api/mobile/missions/gone': (_) =>
            json({'error': 'NOT_FOUND'}, 404),
      });
      final api = server.api();
      await expectLater(
        api.requestMission(date: DateTime(2026, 12, 21), reason: 'Audit'),
        throwsA(
          isA<ApiException>()
              .having((e) => e.code, 'code', 'OVERLAPPING_MISSION')
              .having((e) => e.statusCode, 'status', 409),
        ),
      );
      await expectLater(
        api.cancelMission('gone'),
        throwsA(isA<ApiException>().having((e) => e.code, 'code', 'NOT_FOUND')),
      );
    });
  });

  group('messages', () {
    late AppLocalizations ar;
    setUpAll(() async {
      ar = await AppLocalizations.delegate.load(const Locale('ar'));
    });

    String message(String code, [Map<String, dynamic>? body]) =>
        apiErrorMessage(ar, ApiException(code, body: body));

    test('explains each mission error in Arabic', () {
      expect(message('INVALID_DATE'), 'التاريخ غير صحيح.');
      expect(
        message('END_BEFORE_START'),
        'تاريخ النهاية يجب أن يكون في يوم البداية أو بعده.',
      );
      expect(
        message('MISSION_TOO_LONG'),
        'لا يمكن أن تزيد المأمورية عن 31 يومًا.',
      );
      expect(
        message('MISSION_TOO_OLD'),
        'لا يمكن طلب مأمورية بدأت منذ أكثر من 7 أيام.',
      );
      expect(
        message('MISSION_TOO_FAR_AHEAD'),
        'لا يمكن طلب مأمورية تبدأ بعد أكثر من 90 يومًا من اليوم.',
      );
      expect(
        message('OVERLAPPING_MISSION'),
        'لديك مأمورية بالفعل في هذه الأيام.',
      );
      expect(message('NOT_CANCELLABLE'), 'لم يعد ممكنًا إلغاء هذه المأمورية.');
      expect(
        missionErrorMessage(ar, ApiException('NOT_FOUND', statusCode: 404)),
        'هذه المأمورية لم تعد موجودة.',
      );
      // A missing route elsewhere is not a missing mission.
      expect(message('NOT_FOUND'), ar.errUnknown('NOT_FOUND'));
    });

    test('explains leave on public holidays only', () {
      expect(
        message('ONLY_PUBLIC_HOLIDAYS'),
        'كل الأيام التي اخترتها عطلات رسمية، فلا تحتاج إجازة فيها.',
      );
    });

    test('names the day type when there is no schedule', () {
      expect(
        message('NO_SCHEDULE', const {'dayType': 'HOLIDAY'}),
        ar.errNoScheduleHoliday,
      );
      expect(ar.errNoScheduleHoliday, startsWith('اليوم عطلة رسمية'));
      expect(
        message('NO_SCHEDULE', const {'dayType': 'DAY_OFF'}),
        ar.errNoScheduleDayOff,
      );
      expect(ar.errNoScheduleDayOff, startsWith('اليوم يوم راحتك'));
      expect(
        message('NO_SCHEDULE', const {'dayType': 'WORKDAY'}),
        ar.errNoSchedule,
      );
      expect(message('NO_SCHEDULE'), ar.errNoSchedule);
    });

    test('describes the day type of a punch', () {
      expect(
        dayTypeMessage(ar, dayType: 'HOLIDAY', restDayWork: true),
        'اليوم عطلة رسمية، والحضور فيها يُحسب عملًا في عطلة رسمية.',
      );
      expect(
        dayTypeMessage(ar, dayType: 'DAY_OFF', restDayWork: true),
        'اليوم يوم راحتك، والحضور فيه يُحسب عملًا في يوم راحة.',
      );
      expect(
        dayTypeMessage(ar, dayType: 'HOLIDAY', restDayWork: false),
        'اليوم عطلة رسمية.',
      );
      expect(
        dayTypeMessage(ar, dayType: 'WORKDAY', restDayWork: false),
        isNull,
      );
      expect(dayTypeMessage(ar, dayType: null, restDayWork: false), isNull);
    });
  });

  group('missions screen', () {
    testWidgets('lists missions with status, dates, reason and place', (
      tester,
    ) async {
      // Tall enough for all four cards.
      tester.view.physicalSize = const Size(800, 1600);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await pumpSignedIn(tester, {});
      await openMissionsTab(tester);

      expect(find.text('المأموريات'), findsWidgets);
      expect(find.text('Stock count at the Giza store'), findsOneWidget);
      expect(find.text('Giza'), findsOneWidget);
      expect(find.text('3 أيام'), findsOneWidget);
      expect(
        find.text(
          '${formatDate('ar', DateTime(2026, 12, 22))} – '
          '${formatDate('ar', DateTime(2026, 12, 24))}',
        ),
        findsOneWidget,
      );
      expect(find.text('قيد المراجعة'), findsOneWidget);
      expect(find.text('معتمدة'), findsOneWidget);
      expect(find.text('مرفوضة'), findsOneWidget);
      expect(find.text('ملغاة'), findsOneWidget);
      expect(find.text('ملاحظة المدير: Not needed'), findsOneWidget);

      // Pending can be cancelled; an approved mission that started today,
      // a rejected and a cancelled one cannot.
      expect(find.byKey(const Key('mission.cancel.m1')), findsOneWidget);
      expect(find.byKey(const Key('mission.cancel.m2')), findsNothing);
      expect(find.byKey(const Key('mission.cancel.m3')), findsNothing);
      expect(find.byKey(const Key('mission.cancel.m4')), findsNothing);
      expect(find.byKey(const Key('missions.new')), findsOneWidget);
    });

    testWidgets('cancels a pending mission after confirming', (tester) async {
      var cancelled = false;
      final server = await pumpSignedIn(tester, {
        'GET /api/mobile/missions': (_) => json(
          missionsJson(
            missions: [
              missionJson(status: cancelled ? 'CANCELLED' : 'PENDING'),
            ],
          ),
        ),
        'DELETE /api/mobile/missions/m1': (_) {
          cancelled = true;
          return json({'mission': missionJson(status: 'CANCELLED')});
        },
      });
      await openMissionsTab(tester);

      await tester.tap(find.byKey(const Key('mission.cancel.m1')));
      await tester.pumpAndSettle();
      expect(find.text('هل تريد إلغاء طلب المأمورية هذا؟'), findsOneWidget);
      await tester.tap(find.byKey(const Key('mission.cancelConfirm')));
      await tester.pumpAndSettle();

      expect(
        server.requests.where((r) => r.method == 'DELETE').single.path,
        '/api/mobile/missions/m1',
      );
      expect(find.text('تم إلغاء المأمورية'), findsOneWidget);
      expect(find.text('ملغاة'), findsOneWidget);
      expect(find.byKey(const Key('mission.cancel.m1')), findsNothing);
      await settleSnackBar(tester);
    });

    testWidgets('shows why a mission could not be cancelled', (tester) async {
      await pumpSignedIn(tester, {
        'GET /api/mobile/missions': (_) =>
            json(missionsJson(missions: [missionJson()])),
        'DELETE /api/mobile/missions/m1': (_) =>
            json({'error': 'NOT_CANCELLABLE'}, 409),
      });
      await openMissionsTab(tester);

      await tester.tap(find.byKey(const Key('mission.cancel.m1')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('mission.cancelConfirm')));
      await tester.pumpAndSettle();

      expect(find.text('لم يعد ممكنًا إلغاء هذه المأمورية.'), findsOneWidget);
      await settleSnackBar(tester);
    });

    testWidgets('validates the reason and sends the request', (tester) async {
      final server = await pumpSignedIn(tester, {
        'POST /api/mobile/missions': (request) => json({
          'mission': missionJson(
            id: 'm9',
            date: request.body!['date'] as String,
            reason: request.body!['reason'] as String,
          ),
        }, 201),
      });
      await openMissionsTab(tester);
      await tester.tap(find.byKey(const Key('missions.new')));
      await tester.pumpAndSettle();

      // Prefilled with the company's today.
      expect(
        find.text('التاريخ: ${formatDate('ar', DateTime(2026, 12, 20))}'),
        findsOneWidget,
      );

      await tester.tap(find.byKey(const Key('mission.submit')));
      await tester.pumpAndSettle();
      expect(find.text('مطلوب'), findsOneWidget);

      await tester.enterText(find.byKey(const Key('mission.reason')), ' ab ');
      await tester.tap(find.byKey(const Key('mission.submit')));
      await tester.pumpAndSettle();
      expect(find.text('اكتب السبب في 3 أحرف على الأقل.'), findsOneWidget);
      expect(posts(server), isEmpty);

      await tester.enterText(
        find.byKey(const Key('mission.reason')),
        ' زيارة عميل ',
      );
      await tester.enterText(
        find.byKey(const Key('mission.location')),
        ' المعادي ',
      );
      await tester.tap(find.byKey(const Key('mission.submit')));
      await tester.pumpAndSettle();

      expect(posts(server).single.body, {
        'date': '2026-12-20',
        'reason': 'زيارة عميل',
        'location': 'المعادي',
      });
      expect(find.byKey(const Key('mission.submit')), findsNothing);
      expect(find.text('تم إرسال طلب المأمورية لمديرك'), findsOneWidget);
      await settleSnackBar(tester);
    });

    testWidgets('shows the server error in Arabic', (tester) async {
      await pumpSignedIn(tester, {
        'POST /api/mobile/missions': (_) =>
            json({'error': 'OVERLAPPING_MISSION'}, 409),
      });
      await openMissionsTab(tester);
      await tester.tap(find.byKey(const Key('missions.new')));
      await tester.pumpAndSettle();
      await tester.enterText(
        find.byKey(const Key('mission.reason')),
        'Client visit',
      );
      await tester.tap(find.byKey(const Key('mission.submit')));
      await tester.pumpAndSettle();

      expect(find.text('لديك مأمورية بالفعل في هذه الأيام.'), findsOneWidget);
      expect(find.byKey(const Key('mission.submit')), findsOneWidget);
    });
  });

  group('home', () {
    testWidgets('shows the approved mission for today', (tester) async {
      await pumpSignedIn(tester, {
        'GET /api/mobile/missions': (_) =>
            json(missionsJson(approvedToday: 'm2')),
      });

      await tester.scrollUntilVisible(
        find.byKey(const Key('missionToday')),
        150,
        scrollable: find.byType(Scrollable).first,
      );
      expect(find.byKey(const Key('missionToday')), findsOneWidget);
      expect(find.text('لديك مأمورية معتمدة اليوم'), findsOneWidget);
    });

    testWidgets('shows no mission badge without an approved mission', (
      tester,
    ) async {
      await pumpSignedIn(tester, {});
      expect(find.byKey(const Key('missionToday')), findsNothing);
    });

    testWidgets('offers a mission after a punch outside the work area', (
      tester,
    ) async {
      final server = await pumpSignedIn(tester, {
        'POST /api/mobile/clock': (_) => json({
          ...acceptedPunch(),
          'status': 'NEEDS_APPROVAL',
          'insideGeofence': false,
          'distanceMeters': 2400,
          'dayType': 'WORKDAY',
          'restDayWork': false,
          'missionId': null,
          'code': 'OUTSIDE_WORK_AREA',
          'suggestedAction': 'REQUEST_MISSION',
          'trust': {
            'score': 60,
            'riskLevel': 'MEDIUM',
            'decision': 'REVIEW',
            'reasons': ['Location is outside the configured geofence'],
          },
        }, 201),
        'POST /api/mobile/missions': (request) => json({
          'mission': missionJson(
            id: 'm9',
            date: request.body!['date'] as String,
          ),
        }, 201),
      });

      await tester.tap(find.byKey(const Key('clock.button')));
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('clock.outsideWorkArea')), findsOneWidget);
      expect(find.text('أنت خارج نطاق العمل'), findsOneWidget);
      expect(
        find.text(
          'لا توجد لك مأمورية معتمدة اليوم. إذا كنت تعمل خارج الفرع بتكليف، '
          'اطلب مأمورية ليوافق عليها مديرك.',
        ),
        findsOneWidget,
      );

      await tester.ensureVisible(find.byKey(const Key('clock.requestMission')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('clock.requestMission')));
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('mission.submit')), findsOneWidget);
      expect(
        find.text('التاريخ: ${formatDate('ar', DateTime(2026, 12, 20))}'),
        findsOneWidget,
      );
      await tester.enterText(
        find.byKey(const Key('mission.reason')),
        'Client visit',
      );
      await tester.tap(find.byKey(const Key('mission.submit')));
      await tester.pumpAndSettle();

      expect(posts(server).single.body, {
        'date': '2026-12-20',
        'reason': 'Client visit',
      });
      expect(find.byKey(const Key('clock.button')), findsOneWidget);
      await settleSnackBar(tester);
    });

    testWidgets('no mission prompt inside the work area', (tester) async {
      await pumpSignedIn(tester, {
        'POST /api/mobile/clock': (_) => json(acceptedPunch(), 201),
      });
      await tester.tap(find.byKey(const Key('clock.button')));
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('clock.result.ACCEPTED')), findsOneWidget);
      expect(find.byKey(const Key('clock.outsideWorkArea')), findsNothing);
      expect(find.byKey(const Key('clock.result.note')), findsNothing);
    });

    testWidgets('says when clocking in counts as day-off work', (tester) async {
      await pumpSignedIn(tester, {
        'POST /api/mobile/clock': (_) => json({
          ...acceptedPunch(),
          'dayType': 'DAY_OFF',
          'restDayWork': true,
          'atOtherBranch': true,
          'missionId': null,
        }, 201),
      });
      await tester.tap(find.byKey(const Key('clock.button')));
      await tester.pumpAndSettle();

      expect(
        find.text('اليوم يوم راحتك، والحضور فيه يُحسب عملًا في يوم راحة.'),
        findsOneWidget,
      );
      expect(find.text('سُجّلت في فرع غير فرعك.'), findsOneWidget);
    });

    testWidgets('names a public holiday when clocking is refused', (
      tester,
    ) async {
      await pumpSignedIn(tester, {
        'POST /api/mobile/clock': (_) =>
            json({'error': 'NO_SCHEDULE', 'dayType': 'HOLIDAY'}, 422),
      });
      await tester.tap(find.byKey(const Key('clock.button')));
      await tester.pumpAndSettle();

      expect(
        find.text(
          'اليوم عطلة رسمية، وتسجيل الحضور فيه غير متاح لك. '
          'إذا طُلب منك العمل، اطلب من مديرك إضافة وردية.',
        ),
        findsOneWidget,
      );
      await tester.pump(const Duration(seconds: 7));
      await tester.pumpAndSettle();
    });
  });
}
