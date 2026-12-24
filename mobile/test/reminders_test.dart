import 'package:battend_staff/l10n/app_localizations.dart';
import 'package:battend_staff/src/reminders/reminders.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';

void main() {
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
