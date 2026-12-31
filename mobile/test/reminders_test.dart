import 'dart:convert';

import 'package:battend_staff/l10n/app_localizations.dart';
import 'package:battend_staff/src/reminders/reminders.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUpAll(() => initializeDateFormatting('en'));
  final l = lookupAppLocalizations(const Locale('en'));
  final now = DateTime(2026, 12, 24, 12); // Thursday
  final tomorrow = WorkShift(
    start: DateTime(2026, 12, 25, 9),
    end: DateTime(2026, 12, 25, 17),
    branch: 'Maadi',
  );
  List<Alert> plan({
    List<WorkShift> shifts = const [],
    int lead = 120,
    bool on = false,
    DateTime? inAt,
    List<NotebookItem> notebook = const [],
  }) => planAlerts(
    now: now,
    l: l,
    locale: 'en',
    shifts: shifts,
    shiftLead: lead,
    onTheClock: on,
    clockedInAt: inAt,
    notebook: notebook,
  );

  test('two hours before a shift, then every half hour', () {
    expect(
      [
        for (final a in plan(shifts: [tomorrow])) a.at,
      ],
      [
        DateTime(2026, 12, 25, 7),
        DateTime(2026, 12, 25, 7, 30),
        DateTime(2026, 12, 25, 8),
        DateTime(2026, 12, 25, 8, 30),
      ],
    );
    expect(plan(shifts: [tomorrow], lead: 0), isEmpty);
  });

  test('on the clock: no alert for this shift, one to clock out', () {
    final today = WorkShift(
      start: DateTime(2026, 12, 24, 13),
      end: DateTime(2026, 12, 24, 21),
    );
    final alerts = plan(shifts: [today], on: true, inAt: now);
    expect(alerts.single.at, DateTime(2026, 12, 24, 21, 10));
    expect(alerts.single.tag, 'out');
    expect(alerts.single.work, isTrue);
    expect(plan(on: true, inAt: now).single.at, DateTime(2026, 12, 24, 21));
  });

  test(
    'server current shift wins after midnight and during its grace period',
    () {
      final at = DateTime(2026, 12, 25, 6, 5);
      final night = WorkShift(
        start: DateTime(2026, 12, 24, 22),
        end: DateTime(2026, 12, 25, 6),
      );
      final later = WorkShift(
        start: DateTime(2026, 12, 25, 9),
        end: DateTime(2026, 12, 25, 17),
      );
      final alerts = planAlerts(
        now: at,
        l: l,
        locale: 'en',
        onTheClock: true,
        clockedInAt: DateTime(2026, 12, 24, 21, 55),
        activeShift: night,
        activeShiftKnown: true,
        shifts: [later],
      );
      expect(
        alerts.where((a) => a.tag == 'out').single.at,
        DateTime(2026, 12, 25, 6, 10),
      );
      expect(alerts.where((a) => a.tag == 'shift'), isNotEmpty);
      final inferred = planAlerts(
        now: at,
        l: l,
        locale: 'en',
        onTheClock: true,
        clockedInAt: DateTime(2026, 12, 24, 21, 55),
        shifts: [later, night],
      );
      expect(
        inferred.where((a) => a.tag == 'out').single.at,
        DateTime(2026, 12, 25, 6, 10),
      );
    },
  );

  test('known unscheduled clock-in does not borrow the next shift end', () {
    final upcoming = WorkShift(
      start: now.add(const Duration(hours: 2)),
      end: now.add(const Duration(hours: 10)),
    );
    final alerts = planAlerts(
      now: now,
      l: l,
      locale: 'en',
      onTheClock: true,
      clockedInAt: now,
      activeShiftKnown: true,
      shifts: [upcoming],
    );
    expect(
      alerts.where((a) => a.tag == 'out').single.at,
      now.add(const Duration(hours: 9)),
    );
  });

  test('present or expired clock-out does not schedule another alert', () {
    final ended = WorkShift(
      start: now.subtract(const Duration(hours: 9)),
      end: now.subtract(const Duration(minutes: 20)),
    );
    final alerts = planAlerts(
      now: now,
      l: l,
      locale: 'en',
      onTheClock: true,
      activeShift: ended,
      activeShiftKnown: true,
      clockedInAt: ended.start,
    );
    expect(alerts, isEmpty);
    expect(
      planAlerts(
        now: now,
        l: l,
        locale: 'en',
        onTheClock: false,
        activeShift: ended,
        activeShiftKnown: true,
      ),
      isEmpty,
    );
  });

  test(
    'confirmed checkout removes pending local checkout without losing future shifts',
    () async {
      SharedPreferences.setMockInitialValues({});
      const channel = MethodChannel('app.battend.staff/reminders');
      final messenger =
          TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
      List<dynamic> lastAlerts = [];
      messenger.setMockMethodCallHandler(channel, (call) async {
        if (call.method == 'replace') {
          lastAlerts = jsonDecode(call.arguments as String) as List<dynamic>;
        }
        return null;
      });
      final reminders = Reminders.instance;
      const en = Locale('en');
      final at = DateTime.now();
      final shift = WorkShift(
        start: at.subtract(const Duration(hours: 2)),
        end: at.add(const Duration(hours: 1)),
      );
      final future = WorkShift(
        start: at.add(const Duration(days: 1)),
        end: at.add(const Duration(days: 1, hours: 8)),
      );
      List<String> tags() =>
          lastAlerts.map((a) => (a as Map)['tag'] as String).toList();
      try {
        await reminders.open('fixture-checkout');
        await reminders.updateWork(
          shifts: [shift, future],
          onTheClock: true,
          clockedInAt: shift.start,
          activeShift: shift,
          activeShiftKnown: true,
          locale: en,
        );
        expect(tags(), containsAll(['out', 'shift']));
        await reminders.confirmClockOut('another-user', at, en);
        expect(tags(), contains('out'));
        await reminders.confirmClockOut(
          'fixture-checkout',
          shift.start.subtract(const Duration(minutes: 1)),
          en,
        );
        expect(tags(), contains('out'));
        await reminders.confirmClockOut('fixture-checkout', at, en);
        expect(tags(), isNot(contains('out')));
        expect(tags(), contains('shift'));
        await reminders.close();
        expect(tags(), isEmpty);
        await reminders.open('fixture-checkout');
        await reminders.sync(en);
        expect(tags(), isNot(contains('out')));
        expect(tags(), contains('shift'));
      } finally {
        await reminders.close();
        messenger.setMockMethodCallHandler(channel, null);
      }
    },
  );

  test('a weekly line repeats, a done or past one does not', () {
    const weekly = NotebookItem(
      id: 1,
      text: 'Work',
      minutes: 540,
      weekdays: {DateTime.friday},
      lead: 30,
    );
    expect(
      [
        for (final a in plan(notebook: [weekly]).take(3)) a.at,
      ],
      [
        DateTime(2026, 12, 25, 8, 30),
        DateTime(2026, 12, 25, 9),
        DateTime(2027, 1, 1, 8, 30),
      ],
    );
    final once = NotebookItem(
      id: 2,
      text: 'Bank',
      minutes: 780,
      date: DateTime(2026, 12, 24),
    );
    expect(plan(notebook: [once]).single.at, DateTime(2026, 12, 24, 13));
    expect(plan(notebook: [once.copyWith(done: true)]), isEmpty);
    expect(NotebookItem.fromJson(once.toJson())!.date, once.date);
  });
}
