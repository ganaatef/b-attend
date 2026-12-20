import 'package:battend_staff/src/auth/auth_controller.dart';
import 'package:battend_staff/src/auth/session_store.dart';
import 'package:battend_staff/src/clock/clock_service.dart';
import 'package:battend_staff/src/locale_controller.dart';
import 'package:battend_staff/src/ui/app.dart';
import 'package:battend_staff/src/ui/clock_widgets.dart';
import 'package:battend_staff/src/ui/fx.dart';
import 'package:battend_staff/src/ui/theme.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'helpers/fakes.dart';

final theme = buildAppTheme(Brightness.light);

/// Wraps [child] in the app theme, optionally asking for reduced motion.
Widget themed(Widget child, {bool reduceMotion = false}) => MaterialApp(
  theme: theme,
  builder: (context, app) => MediaQuery(
    data: MediaQuery.of(context).copyWith(disableAnimations: reduceMotion),
    child: app!,
  ),
  home: Scaffold(body: Center(child: child)),
);

Widget map(GeofenceStatus status, {bool reduceMotion = false}) => themed(
  SizedBox(
    width: 128,
    height: 128,
    child: GeofenceMap(status: status, semanticLabel: 'Branch area'),
  ),
  reduceMotion: reduceMotion,
);

Widget clockButton({
  bool clockedIn = false,
  bool busy = false,
  VoidCallback? onPressed,
  bool reduceMotion = false,
}) => themed(
  Padding(
    padding: const EdgeInsets.all(24),
    child: ClockActionButton(
      clockedIn: clockedIn,
      busy: busy,
      label: clockedIn ? 'Clock out' : 'Clock in',
      onPressed: onPressed ?? () {},
    ),
  ),
  reduceMotion: reduceMotion,
);

Map<String, dynamic> dashboard({Map<String, dynamic>? lastPunch}) => {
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
  'nextAction': lastPunch == null ? 'CLOCK_IN' : 'CLOCK_OUT',
  'lastPunch': lastPunch,
  'recentPunches': <Object>[],
};

Future<void> pumpHome(
  WidgetTester tester, {
  Map<String, dynamic>? lastPunch,
}) async {
  final server = FakeServer({
    'GET /api/mobile/dashboard': (_) => json(dashboard(lastPunch: lastPunch)),
    'GET /api/mobile/schedule': (_) => json({'schedules': <Object>[]}),
  });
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
}

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  group('GeofenceMap', () {
    testWidgets('shows no position before any punch', (tester) async {
      await tester.pumpWidget(map(GeofenceStatus.unknown));
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('geofence.unknown')), findsOneWidget);
      expect(find.byKey(const Key('geofence.you')), findsNothing);
    });

    testWidgets('places the employee inside or outside the area', (
      tester,
    ) async {
      await tester.pumpWidget(map(GeofenceStatus.inside));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('geofence.inside')), findsOneWidget);
      final center = tester.getCenter(find.byType(GeofenceMap));
      final inside = tester.getCenter(find.byKey(const Key('geofence.you')));

      await tester.pumpWidget(map(GeofenceStatus.outside));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('geofence.outside')), findsOneWidget);
      final outside = tester.getCenter(find.byKey(const Key('geofence.you')));

      // The ring's radius is 0.36 of the 128dp map: about 46dp.
      expect((inside - center).distance, lessThan(46));
      expect((outside - center).distance, greaterThan(46));
      expect(
        tester.getRect(find.byType(GeofenceMap)).contains(outside),
        isTrue,
      );
    });

    testWidgets('reads as one labelled image', (tester) async {
      final handle = tester.ensureSemantics();
      await tester.pumpWidget(map(GeofenceStatus.inside));
      await tester.pumpAndSettle();

      expect(
        tester.getSemantics(find.byKey(const Key('geofence.inside'))),
        matchesSemantics(label: 'Branch area', isImage: true),
      );
      handle.dispose();
    });

    testWidgets('pulses a few times, then rests', (tester) async {
      await tester.pumpWidget(map(GeofenceStatus.unknown));
      await tester.pump();
      expect(tester.hasRunningAnimations, isTrue);

      await tester.pump(AppMotion.pulse * AppMotion.pulseCount);
      await tester.pump(const Duration(milliseconds: 100));
      expect(tester.hasRunningAnimations, isFalse);
    });

    testWidgets('does not move with reduced motion', (tester) async {
      await tester.pumpWidget(map(GeofenceStatus.inside, reduceMotion: true));
      await tester.pump();
      expect(tester.hasRunningAnimations, isFalse);

      // Changing state does not start the pulse either.
      await tester.pumpWidget(map(GeofenceStatus.outside, reduceMotion: true));
      await tester.pump();
      expect(tester.hasRunningAnimations, isFalse);
    });
  });

  group('GeofencePill', () {
    testWidgets('shows its label in every state', (tester) async {
      for (final status in GeofenceStatus.values) {
        await tester.pumpWidget(
          themed(GeofencePill(status: status, label: 'status ${status.name}')),
        );
        await tester.pumpAndSettle();
        expect(find.text('status ${status.name}'), findsOneWidget);
      }
    });
  });

  group('ClockActionButton', () {
    testWidgets('is a big button that clocks on tap', (tester) async {
      var taps = 0;
      await tester.pumpWidget(clockButton(onPressed: () => taps++));
      await tester.pumpAndSettle();

      expect(
        tester.getSize(find.byKey(const Key('clock.button'))).height,
        greaterThanOrEqualTo(96),
      );
      await tester.tap(find.byKey(const Key('clock.button')));
      await tester.pumpAndSettle();
      expect(taps, 1);
    });

    testWidgets('ignores taps and shows progress while busy', (tester) async {
      var taps = 0;
      await tester.pumpWidget(clockButton(busy: true, onPressed: () => taps++));
      await tester.pump(AppMotion.emphasized);

      expect(find.byType(CircularProgressIndicator), findsOneWidget);
      expect(find.text('Clock in'), findsNothing);
      await tester.tap(find.byKey(const Key('clock.button')));
      await tester.pump();
      expect(taps, 0);
    });

    testWidgets('pulses again after clocking in, then settles', (tester) async {
      await tester.pumpWidget(clockButton());
      await tester.pumpAndSettle();
      expect(tester.hasRunningAnimations, isFalse);

      await tester.pumpWidget(clockButton(clockedIn: true));
      await tester.pump();
      expect(tester.hasRunningAnimations, isTrue);
      await tester.pumpAndSettle();

      expect(find.text('Clock out'), findsOneWidget);
      expect(find.text('Clock in'), findsNothing);
      expect(tester.hasRunningAnimations, isFalse);
    });

    testWidgets('has no running animation with reduced motion', (tester) async {
      await tester.pumpWidget(clockButton(reduceMotion: true));
      await tester.pump();
      expect(tester.hasRunningAnimations, isFalse);

      await tester.pumpWidget(clockButton(clockedIn: true, reduceMotion: true));
      await tester.pump();
      expect(tester.hasRunningAnimations, isFalse);
      expect(find.text('Clock out'), findsOneWidget);
    });
  });

  group('FadeSlideIn', () {
    testWidgets('shows the child at once with reduced motion', (tester) async {
      await tester.pumpWidget(
        themed(const FadeSlideIn(child: Text('hi')), reduceMotion: true),
      );
      expect(find.byType(TweenAnimationBuilder<double>), findsNothing);
      expect(find.text('hi'), findsOneWidget);
    });
  });

  group('home', () {
    testWidgets('says the location is checked at clocking, before a punch', (
      tester,
    ) async {
      await pumpHome(tester);

      expect(find.byKey(const Key('geofence.unknown')), findsOneWidget);
      expect(find.text('يُتحقَّق من موقعك عند التسجيل'), findsOneWidget);
    });

    testWidgets("shows today's last punch inside the area", (tester) async {
      await pumpHome(
        tester,
        lastPunch: {
          'type': 'CLOCK_IN',
          'status': 'ACCEPTED',
          'timestamp': DateTime.now().toUtc().toIso8601String(),
          'insideGeofence': true,
        },
      );

      expect(find.byKey(const Key('geofence.inside')), findsOneWidget);
      expect(find.textContaining('داخل نطاق الفرع عند بصمة'), findsOneWidget);
    });

    testWidgets("ignores an older day's punch", (tester) async {
      await pumpHome(
        tester,
        lastPunch: {
          'type': 'CLOCK_IN',
          'status': 'ACCEPTED',
          'timestamp': DateTime.now()
              .subtract(const Duration(days: 2))
              .toUtc()
              .toIso8601String(),
          'insideGeofence': false,
        },
      );

      expect(find.byKey(const Key('geofence.unknown')), findsOneWidget);
    });

    testWidgets('fits a small phone at 130% text without overflow', (
      tester,
    ) async {
      tester.view.physicalSize = const Size(1080, 2220);
      tester.view.devicePixelRatio = 3;
      tester.platformDispatcher.textScaleFactorTestValue = 1.3;
      addTearDown(tester.view.reset);
      addTearDown(tester.platformDispatcher.clearAllTestValues);

      await pumpHome(tester);

      expect(tester.takeException(), isNull);
      expect(find.byKey(const Key('clock.button')), findsOneWidget);
    });
  });
}
