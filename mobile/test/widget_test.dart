import 'dart:async';
import 'dart:convert';

import 'package:battend_staff/src/api/models.dart';
import 'package:battend_staff/src/auth/auth_controller.dart';
import 'package:battend_staff/src/auth/session_store.dart';
import 'package:battend_staff/src/clock/clock_service.dart';
import 'package:battend_staff/src/clock/location_service.dart';
import 'package:battend_staff/src/locale_controller.dart';
import 'package:battend_staff/src/reminders/reminders.dart';
import 'package:battend_staff/src/ui/app.dart';
import 'package:battend_staff/src/ui/login_screen.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'helpers/fakes.dart';

Map<String, dynamic> dashboardJson({String nextAction = 'CLOCK_IN'}) => {
  'employee': {
    'id': 'e1',
    'name': 'Mona Adel',
    'arabicName': 'منى عادل',
    'jobTitle': 'Cashier',
    'branch': {'id': 'b1', 'name': 'Nasr City'},
  },
  'mobileClockEnabled': true,
  'todaySchedule': {
    'id': 's1',
    'expectedStart': '2026-12-19T07:00:00.000Z',
    'expectedEnd': '2026-12-19T15:00:00.000Z',
    'branch': {'id': 'b1', 'name': 'Nasr City'},
    'shiftName': 'Morning',
    'allowsMobileClockIn': true,
  },
  'nextAction': nextAction,
  'lastPunch': null,
  'recentPunches': <Object>[],
};

class Harness {
  Harness(this.server, {StoredSession? session})
    : store = MemorySessionStore(session),
      location = FakeLocationService(genuineFix),
      integrity = FakeIntegrityService(),
      locale = LocaleController() {
    final api = server.api();
    auth = AuthController(store: store, login: api.login);
    // Same 401 wiring as main.dart.
    api.client.onUnauthorized = auth.handleUnauthorized;
    clock = ClockService(
      api: api,
      location: location,
      integrity: integrity,
      delay: (_) async {},
    );
    app = BAttendApp(api: api, auth: auth, clock: clock, locale: locale);
  }

  final FakeServer server;
  final MemorySessionStore store;
  final FakeLocationService location;
  final FakeIntegrityService integrity;
  final LocaleController locale;
  late final AuthController auth;
  late final ClockService clock;
  late final BAttendApp app;

  Future<void> pump(WidgetTester tester) async {
    await auth.restore();
    await tester.pumpWidget(app);
    await tester.pumpAndSettle();
  }
}

StoredSession validSession() => StoredSession(
  token: 'test-token',
  expiresAt: DateTime.now().add(const Duration(days: 3)),
  workspace: 'acme',
  employeeName: 'Mona Adel',
);

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  group('login', () {
    testWidgets('starts in Arabic, right-to-left, and switches to English', (
      tester,
    ) async {
      final harness = Harness(FakeServer({}));
      await harness.pump(tester);

      expect(find.byType(LoginScreen), findsOneWidget);
      expect(find.text('دخول'), findsOneWidget);
      expect(
        Directionality.of(tester.element(find.byType(LoginScreen))),
        TextDirection.rtl,
      );

      await tester.tap(find.byKey(const Key('language.toggle')));
      await tester.pumpAndSettle();

      expect(find.text('Sign in'), findsWidgets);
      expect(
        Directionality.of(tester.element(find.byType(LoginScreen))),
        TextDirection.ltr,
      );
    });

    testWidgets(
      'pilot puts phone first and rotates the password before entering the app',
      (tester) async {
        tester.view.physicalSize = const Size(390, 844);
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);
        var calls = 0;
        final harness = Harness(
          FakeServer({
            'GET /api/mobile/auth/phone': (_) =>
                json({'enabled': false, 'passwordPilot': true}),
            'POST /api/mobile/auth/login': (request) {
              calls++;
              expect(request.body?['phone'], '٠١٠١٢٣٤٥٦٧٨');
              expect(request.body?['email'], isNull);
              if (calls == 1) {
                return json({'error': 'PASSWORD_CHANGE_REQUIRED'}, 409);
              }
              expect(request.body?['newPassword'], 'QaT3s7');
              return json({
                'token': 'pilot-fixture-token',
                'expiresInSeconds': 604800,
                'workspace': 'qa',
                'employee': {'id': 'e1', 'name': 'Test'},
              });
            },
            'GET /api/mobile/dashboard': (_) => json(dashboardJson()),
          }),
        );
        await harness.pump(tester);
        final phone = find.byKey(const Key('login.phonePasswordNumber'));
        final email = find.byKey(const Key('login.email'));
        final toggle = find.byKey(const Key('login.togglePhonePassword'));
        expect(phone, findsOneWidget);
        expect(email, findsNothing);
        await tester.ensureVisible(toggle);
        await tester.tap(toggle);
        await tester.pumpAndSettle();
        expect(email, findsOneWidget);
        await tester.tap(toggle);
        await tester.pumpAndSettle();
        await tester.enterText(phone, '٠١٠١٢٣٤٥٦٧٨');
        await tester.enterText(
          find.byKey(const Key('login.password')),
          'QA-Temporary1!',
        );
        final submit = find.byKey(const Key('login.submit'));
        await tester.ensureVisible(submit);
        await tester.tap(submit);
        await tester.pumpAndSettle();
        final newPassword = find.byKey(const Key('login.newPassword'));
        expect(newPassword, findsOneWidget);
        expect(harness.auth.status, AuthStatus.signedOut);
        await tester.enterText(newPassword, 'QaT3s7');
        await tester.ensureVisible(submit);
        await tester.tap(submit);
        await tester.pumpAndSettle();
        expect(harness.auth.status, AuthStatus.signedIn);
        expect(calls, 2);
        expect(tester.takeException(), isNull);
      },
    );

    testWidgets('phone first only when enabled; password remains available', (
      tester,
    ) async {
      final harness = Harness(
        FakeServer({
          'GET /api/mobile/auth/phone': (_) => json({'enabled': true}),
        }),
      );
      await harness.pump(tester);
      expect(find.byKey(const Key('login.phone.number')), findsOneWidget);
      expect(find.byKey(const Key('login.email')), findsNothing);

      final password = find.byKey(const Key('login.usePassword'));
      await tester.ensureVisible(password);
      await tester.tap(password);
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('login.email')), findsOneWidget);
      expect(find.byKey(const Key('login.password')), findsOneWidget);
      expect(find.byKey(const Key('login.usePhone')), findsOneWidget);
    });

    testWidgets('disabled feature keeps the password form', (tester) async {
      final harness = Harness(
        FakeServer({
          'GET /api/mobile/auth/phone': (_) => json({'enabled': false}),
        }),
      );
      await harness.pump(tester);
      expect(find.byKey(const Key('login.email')), findsOneWidget);
      expect(find.byKey(const Key('login.usePhone')), findsNothing);
    });

    testWidgets('manual code retry and workspace selection complete login', (
      tester,
    ) async {
      var verificationAttempts = 0;
      final harness = Harness(
        FakeServer({
          'GET /api/mobile/auth/phone': (_) => json({'enabled': true}),
          'POST /api/mobile/auth/phone/start': (request) {
            expect(request.body, {'phone': '+201012345678'});
            return json({'requestId': 'r1', 'retryAfterSeconds': 30});
          },
          'POST /api/mobile/auth/phone/verify': (request) {
            expect(request.body!['requestId'], 'r1');
            expect(request.body!['code'], '123456');
            if (++verificationAttempts == 1) {
              return json({'error': 'PHONE_CODE_INVALID'}, 400);
            }
            return json({
              'selectionToken': 's1',
              'workspaces': [
                {'id': 'w1', 'name': 'North'},
                {'id': 'w2', 'name': 'South'},
              ],
            });
          },
          'POST /api/mobile/auth/phone/select': (request) {
            expect(request.body, {'selectionToken': 's1', 'workspaceId': 'w2'});
            return json({
              'token': 'jwt',
              'expiresInSeconds': 604800,
              'workspace': 'south',
              'employee': {'id': 'e1', 'name': 'Mona Adel'},
            });
          },
          'GET /api/mobile/dashboard': (_) => json(dashboardJson()),
        }),
      );
      await harness.pump(tester);
      final phone = find.byKey(const Key('login.phone.number'));
      final send = find.byKey(const Key('login.phone.send'));
      await tester.enterText(phone, '٠١٠١٢٣٤٥٦٧٨');
      await tester.ensureVisible(send);
      await tester.tap(send);
      await tester.pumpAndSettle();

      final code = find.byKey(const Key('login.phone.code'));
      final verify = find.byKey(const Key('login.phone.verify'));
      final resend = find.byKey(const Key('login.phone.resend'));
      expect(tester.widget<TextButton>(resend).onPressed, isNull);
      expect(find.text('South'), findsNothing);
      await tester.enterText(code, '١٢٣٤٥٦');
      await tester.ensureVisible(verify);
      await tester.tap(verify);
      await tester.pumpAndSettle();
      expect(
        find.text('اكتب كود التحقق الصحيح المكوّن من 6 أرقام.'),
        findsOneWidget,
      );
      await tester.ensureVisible(verify);
      await tester.tap(verify);
      await tester.pumpAndSettle();

      final workspace = find.byKey(const ValueKey('login.phone.workspace.w2'));
      await tester.ensureVisible(workspace);
      await tester.tap(workspace);
      await tester.pumpAndSettle();
      expect(harness.auth.status, AuthStatus.signedIn);
      expect(harness.auth.session?.workspace, 'south');
    });

    testWidgets('asks for the workspace code when the server requires it', (
      tester,
    ) async {
      final server = FakeServer({
        'POST /api/mobile/auth/login': (request) =>
            request.body!['workspace'] == null
            ? json({'error': 'WORKSPACE_REQUIRED'}, 409)
            : json({
                'token': 'jwt',
                'expiresInSeconds': 604800,
                'workspace': 'acme',
                'employee': {'id': 'e1', 'name': 'Mona Adel'},
              }),
        'GET /api/mobile/dashboard': (_) => json(dashboardJson()),
        'GET /api/mobile/schedule': (_) => json({'schedules': <Object>[]}),
        'GET /api/mobile/requests': (_) => json({
          'leaveTypes': <Object>[],
          'balances': <Object>[],
          'requests': <Object>[],
        }),
        'GET /api/mobile/advances': (_) => json({
          'canRequest': true,
          'currency': 'EGP',
          'maxAmount': null,
          'outstanding': 0,
          'advances': <Object>[],
        }),
      });
      final harness = Harness(server);
      await harness.pump(tester);

      expect(find.byKey(const Key('login.workspace')), findsNothing);
      await tester.enterText(
        find.byKey(const Key('login.email')),
        'mona@acme.com',
      );
      await tester.enterText(find.byKey(const Key('login.password')), 'pw');
      await tester.tap(find.byKey(const Key('login.submit')));
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('login.workspace')), findsOneWidget);
      expect(
        find.text('هذا البريد مسجل في أكثر من شركة. اكتب كود الشركة.'),
        findsOneWidget,
      );

      await tester.enterText(find.byKey(const Key('login.workspace')), 'acme');
      // The extra field pushes the button below the 800x600 test screen.
      await tester.ensureVisible(find.byKey(const Key('login.submit')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('login.submit')));
      await tester.pumpAndSettle();

      expect(harness.auth.status, AuthStatus.signedIn);
      expect(
        server.to('/api/mobile/auth/login').last.body!['workspace'],
        'acme',
      );
      expect(find.byKey(const Key('clock.button')), findsOneWidget);
    });

    testWidgets('explains an inactive subscription', (tester) async {
      final harness = Harness(
        FakeServer({
          'POST /api/mobile/auth/login': (_) =>
              json({'error': 'SUBSCRIPTION_INACTIVE'}, 403),
        }),
      );
      await harness.pump(tester);
      await tester.enterText(find.byKey(const Key('login.email')), 'a@b.co');
      await tester.enterText(find.byKey(const Key('login.password')), 'pw');
      await tester.tap(find.byKey(const Key('login.submit')));
      await tester.pumpAndSettle();

      expect(
        find.text(
          'اشتراك شركتك في TeamLano غير مفعّل. تواصل مع الموارد البشرية.',
        ),
        findsOneWidget,
      );
      expect(harness.auth.status, AuthStatus.signedOut);
    });
  });

  group('home', () {
    Map<String, Responder> routes({String nextAction = 'CLOCK_IN'}) => {
      'GET /api/mobile/dashboard': (_) =>
          json(dashboardJson(nextAction: nextAction)),
      'GET /api/mobile/schedule': (_) => json({'schedules': <Object>[]}),
      'GET /api/mobile/requests': (_) => json({
        'leaveTypes': <Object>[],
        'balances': <Object>[],
        'requests': <Object>[],
      }),
      'GET /api/mobile/advances': (_) => json({
        'canRequest': true,
        'currency': 'EGP',
        'maxAmount': null,
        'outstanding': 0,
        'advances': <Object>[],
      }),
      'POST /api/mobile/clock/challenge': (_) => json({
        'verificationRequired': false,
        'provider': 'none',
        'capabilities': <String>[],
        'challenge': null,
      }),
      'POST /api/mobile/clock': (_) => json(acceptedPunch(), 201),
    };

    testWidgets(
      'home clock appears while optional tasks are slow and tabs are lazy',
      (tester) async {
        final taskGate = Completer<void>();
        final server = FakeServer({
          ...routes(),
          'GET /api/mobile/tasks': (_) async {
            await taskGate.future;
            return json({'open': <Object>[], 'checklists': <Object>[]});
          },
        });
        final harness = Harness(server, session: validSession());
        await harness.auth.restore();
        await tester.pumpWidget(harness.app);
        // Do not settle the loading indicator while the optional request waits.
        for (var i = 0; i < 10; i++) {
          await tester.pump(const Duration(milliseconds: 20));
        }

        expect(server.to('/api/mobile/tasks'), hasLength(1));
        expect(find.byKey(const Key('clock.button')), findsOneWidget);
        // The requests tab has not been opened; no requests or advances yet.
        expect(server.to('/api/mobile/requests'), isEmpty);
        expect(server.to('/api/mobile/advances'), isEmpty);
        taskGate.complete();
        await tester.pumpAndSettle();

        await tester.tap(find.byKey(const Key('nav.schedule')));
        await tester.pumpAndSettle();
        final scheduleCount = server.to('/api/mobile/schedule').length;
        expect(scheduleCount, greaterThan(1));
        await tester.tap(find.byKey(const Key('nav.requests')));
        await tester.pumpAndSettle();
        expect(server.to('/api/mobile/requests'), isNotEmpty);
        // Selecting Requests must not destroy and reload the Schedule too.
        expect(server.to('/api/mobile/schedule'), hasLength(scheduleCount));
        expect(tester.takeException(), isNull);
      },
    );

    testWidgets(
      'hanging location becomes a retryable error; late result ignored',
      (tester) async {
        tester.view.physicalSize = const Size(430, 1500);
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);
        final gate = Completer<LocationFix>();
        final server = FakeServer({
          ...routes(),
          'GET /api/mobile/dashboard': (_) => json({
            ...dashboardJson(),
            'clockZones': [
              {
                'name': 'QA',
                'latitude': genuineFix.latitude,
                'longitude': genuineFix.longitude,
                'radiusMeters': 100,
              },
            ],
          }),
        });
        final harness = Harness(server, session: validSession());
        harness.location.pendingFix = gate.future;
        await harness.auth.restore();
        await tester.pumpWidget(harness.app);
        for (var i = 0; i < 10; i++) {
          await tester.pump(const Duration(milliseconds: 20));
        }
        expect(find.byKey(const Key('home.zoneChecking')), findsOneWidget);
        expect(find.byKey(const Key('clock.button')), findsNothing);
        await tester.pump(const Duration(seconds: 19));
        await tester.pump();
        expect(find.byKey(const Key('home.zoneFailed')), findsOneWidget);
        gate.complete(genuineFix);
        await tester.pumpAndSettle();
        expect(find.byKey(const Key('home.zoneFailed')), findsOneWidget);
        harness.location.pendingFix = null;
        final retry = find.byKey(const Key('home.zoneRecheck'));
        await tester.ensureVisible(retry);
        await tester.tap(retry);
        await tester.pumpAndSettle();
        expect(find.byKey(const Key('clock.button')), findsOneWidget);
      },
    );

    testWidgets('shows the shift and a big clock-in button', (tester) async {
      final harness = Harness(FakeServer(routes()), session: validSession());
      await harness.pump(tester);

      expect(find.text('أهلًا، منى عادل'), findsOneWidget);
      expect(find.text('تسجيل الحضور'), findsOneWidget);
      final size = tester.getSize(find.byKey(const Key('clock.button')));
      expect(size.height, greaterThanOrEqualTo(72));
    });

    testWidgets(
      'Arabic mobile groups shift, branch and action without confirming review',
      (tester) async {
        tester.view.devicePixelRatio = 1;
        tester.view.physicalSize = const Size(390, 900);
        addTearDown(tester.view.resetDevicePixelRatio);
        addTearDown(tester.view.resetPhysicalSize);
        final stamp = DateTime.now().toIso8601String();
        final harness = Harness(
          FakeServer({
            ...routes(),
            'GET /api/mobile/dashboard': (_) => json({
              ...dashboardJson(nextAction: 'CLOCK_OUT'),
              'lastPunch': {
                'type': 'CLOCK_IN',
                'status': 'NEEDS_APPROVAL',
                'timestamp': stamp,
              },
              'recentPunches': [
                {
                  'type': 'CLOCK_IN',
                  'status': 'NEEDS_APPROVAL',
                  'timestamp': stamp,
                },
                {'type': 'CLOCK_IN', 'timestamp': stamp},
              ],
            }),
          }),
          session: validSession(),
        );
        await harness.pump(tester);
        final today = find.byKey(const Key('home.today'));
        expect(Directionality.of(tester.element(today)), TextDirection.rtl);
        expect(
          find.descendant(
            of: today,
            matching: find.byKey(const Key('home.branch')),
          ),
          findsOneWidget,
        );
        expect(
          find.descendant(
            of: today,
            matching: find.byKey(const Key('clock.button')),
          ),
          findsOneWidget,
        );
        expect(find.text('آخر محاولة قيد المراجعة'), findsOneWidget);
        expect(find.text('لا يوجد تسجيل حضور مؤكد'), findsOneWidget);
        expect(find.text('آخر تسجيل مؤكد'), findsNothing);
        expect(tester.takeException(), isNull);
      },
    );

    testWidgets('a rejection stays distinct from an earlier accepted punch', (
      tester,
    ) async {
      final now = DateTime.now();
      final harness = Harness(
        FakeServer({
          ...routes(),
          'GET /api/mobile/dashboard': (_) => json({
            ...dashboardJson(),
            'lastPunch': {
              'type': 'CLOCK_IN',
              'status': 'REJECTED',
              'timestamp': now.toIso8601String(),
            },
            'recentPunches': [
              {
                'type': 'CLOCK_IN',
                'status': 'REJECTED',
                'timestamp': now.toIso8601String(),
              },
              {
                'type': 'CLOCK_OUT',
                'status': 'ACCEPTED',
                'timestamp': now
                    .subtract(const Duration(hours: 2))
                    .toIso8601String(),
              },
            ],
          }),
        }),
        session: validSession(),
      );
      await harness.pump(tester);
      final attempt = find.byKey(const Key('home.attempt'));
      await tester.scrollUntilVisible(attempt, 200);
      await tester.pumpAndSettle();
      expect(
        find.descendant(of: attempt, matching: find.text('رُفضت آخر محاولة')),
        findsOneWidget,
      );
      expect(find.text('آخر تسجيل مؤكد'), findsOneWidget);
    });

    testWidgets('refuses to clock with a mocked location', (tester) async {
      final harness = Harness(FakeServer(routes()), session: validSession());
      harness.location.fix = mockedFix;
      await harness.pump(tester);

      await tester.tap(find.byKey(const Key('clock.button')));
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('clock.mockLocationDialog')), findsOneWidget);
      expect(find.text('تم اكتشاف موقع مزيّف'), findsOneWidget);
      expect(harness.server.to('/api/mobile/clock'), isEmpty);
    });

    testWidgets('shows the accepted verdict after clocking in', (tester) async {
      final harness = Harness(FakeServer(routes()), session: validSession());
      await harness.pump(tester);

      await tester.tap(find.byKey(const Key('clock.button')));
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('clock.result.ACCEPTED')), findsOneWidget);
      expect(find.text('تم تسجيل البصمة'), findsOneWidget);
      final body = harness.server.to('/api/mobile/clock').single.body!;
      expect(body['type'], PunchType.clockIn);
      expect(body['locationSignals'], {'isMocked': false});
    });

    testWidgets(
      'confirmed checkout cancels reminder when the schedule and refresh fail',
      (tester) async {
        const channel = MethodChannel('app.battend.staff/reminders');
        final messenger =
            TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
        List<dynamic> alerts = [];
        messenger.setMockMethodCallHandler(channel, (call) async {
          if (call.method == 'replace') {
            alerts = jsonDecode(call.arguments as String) as List<dynamic>;
          }
          return null;
        });
        addTearDown(() async {
          await Reminders.instance.close();
          messenger.setMockMethodCallHandler(channel, null);
        });
        await Reminders.instance.close();
        final now = DateTime.now();
        final start = now
            .subtract(const Duration(hours: 2))
            .toUtc()
            .toIso8601String();
        final end = now.add(const Duration(hours: 1)).toUtc().toIso8601String();
        final fakePayload = base64Url
            .encode(utf8.encode(jsonEncode({'sub': 'checkout-widget-fixture'})))
            .replaceAll('=', '');
        final session = StoredSession(
          token: 'e30.$fakePayload.stub',
          expiresAt: now.add(const Duration(days: 1)),
          workspace: 'acme',
          employeeName: 'Mona Adel',
        );
        var checkedOut = false;
        final server = FakeServer({
          ...routes(),
          'GET /api/mobile/dashboard': (_) => checkedOut
              ? json({'error': 'SERVER_ERROR'}, 503)
              : json({
                  ...dashboardJson(nextAction: PunchType.clockOut),
                  'todaySchedule': {
                    'id': 'qa',
                    'expectedStart': start,
                    'expectedEnd': end,
                  },
                  'lastPunch': {
                    'type': PunchType.clockIn,
                    'timestamp': start,
                    'status': PunchStatus.accepted,
                  },
                }),
          'GET /api/mobile/schedule': (_) =>
              json({'error': 'SERVER_ERROR'}, 503),
          'POST /api/mobile/clock': (_) {
            checkedOut = true;
            return json({
              ...acceptedPunch(type: PunchType.clockOut),
              'timestamp': now.toUtc().toIso8601String(),
            }, 201);
          },
        });
        final harness = Harness(server, session: session);
        await harness.pump(tester);
        Iterable<dynamic> outAlerts() =>
            alerts.where((a) => (a as Map)['tag'] == 'out');
        expect(outAlerts(), hasLength(1));
        await tester.tap(find.byKey(const Key('clock.button')));
        await tester.pumpAndSettle();
        expect(checkedOut, isTrue);
        expect(outAlerts(), isEmpty);
        expect(
          server.to('/api/mobile/clock').single.body!['type'],
          PunchType.clockOut,
        );
      },
    );

    testWidgets('shows review reasons in Arabic', (tester) async {
      final server = FakeServer({
        ...routes(),
        'POST /api/mobile/clock': (_) => json({
          ...acceptedPunch(),
          'status': 'NEEDS_APPROVAL',
          'insideGeofence': false,
          'distanceMeters': 420,
          'trust': {
            'score': 60,
            'riskLevel': 'MEDIUM',
            'decision': 'REVIEW',
            'reasons': ['Location is outside the configured geofence'],
          },
        }, 201),
      });
      final harness = Harness(server, session: validSession());
      await harness.pump(tester);

      await tester.tap(find.byKey(const Key('clock.button')));
      await tester.pumpAndSettle();

      expect(
        find.byKey(const Key('clock.result.NEEDS_APPROVAL')),
        findsOneWidget,
      );
      expect(find.text('• الموقع خارج نطاق الفرع'), findsOneWidget);
      expect(find.text('المسافة من الفرع: 420 متر'), findsOneWidget);
    });

    testWidgets('a 401 sends the employee back to login', (tester) async {
      final harness = Harness(
        FakeServer({
          ...routes(),
          'GET /api/mobile/dashboard': (_) =>
              json({'error': 'UNAUTHORIZED'}, 401),
        }),
        session: validSession(),
      );
      await harness.pump(tester);

      expect(find.byType(LoginScreen), findsOneWidget);
      expect(find.text('انتهت الجلسة. سجّل الدخول مرة أخرى.'), findsOneWidget);
      expect(await harness.store.read(), isNull);
    });
  });
}
