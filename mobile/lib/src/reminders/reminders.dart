import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:intl/intl.dart' show DateFormat;
import 'package:shared_preferences/shared_preferences.dart';

import '../../l10n/app_localizations.dart';
import '../push/web_notifications.dart';

/// A shift the employee should be reminded of.
class WorkShift {
  const WorkShift({required this.start, this.end, this.branch});

  static WorkShift? fromJson(Object? json) {
    if (json is! Map) return null;
    final start = DateTime.tryParse('${json['start']}');
    if (start == null) return null;
    return WorkShift(
      start: start,
      end: DateTime.tryParse('${json['end']}'),
      branch: json['branch'] as String?,
    );
  }

  final DateTime start;
  final DateTime? end;
  final String? branch;

  Map<String, dynamic> toJson() => {
    'start': start.toIso8601String(),
    if (end != null) 'end': end!.toIso8601String(),
    if (branch != null) 'branch': branch,
  };
}

/// One line of the employee's own notebook. Without a time it is only a note;
/// with one it alerts on [date], or every week on [weekdays].
class NotebookItem {
  const NotebookItem({
    required this.id,
    required this.text,
    this.minutes,
    this.date,
    this.weekdays = const {},
    this.lead = 0,
    this.done = false,
    this.work = false,
  });

  static NotebookItem? fromJson(Object? json) {
    if (json is! Map || json['id'] is! int || json['text'] is! String) {
      return null;
    }
    final days = json['days'];
    return NotebookItem(
      id: json['id'] as int,
      text: json['text'] as String,
      minutes: json['minutes'] as int?,
      date: DateTime.tryParse('${json['date']}'),
      weekdays: days is List ? days.whereType<int>().toSet() : const {},
      lead: json['lead'] as int? ?? 0,
      done: json['done'] == true,
      work: json['work'] == true,
    );
  }

  final int id;
  final String text;

  /// Minutes after midnight.
  final int? minutes;
  final DateTime? date;

  /// [DateTime.monday] to [DateTime.sunday].
  final Set<int> weekdays;

  /// The first alert comes this many minutes early, then one every half hour.
  final int lead;
  final bool done;

  /// The employee's own work times: sounds like a shift alert.
  final bool work;

  bool get repeats => weekdays.isNotEmpty;

  /// The next time it is due, from [now] on.
  DateTime? next(DateTime now) {
    final time = minutes;
    if (time == null || done) return null;
    DateTime on(DateTime day) =>
        DateTime(day.year, day.month, day.day, time ~/ 60, time % 60);
    if (!repeats) {
      final day = date;
      if (day == null) return null;
      return on(day).isBefore(now) ? null : on(day);
    }
    for (var i = 0; i <= 7; i++) {
      final at = on(DateTime(now.year, now.month, now.day + i));
      if (weekdays.contains(at.weekday) && !at.isBefore(now)) return at;
    }
    return null;
  }

  NotebookItem copyWith({bool? done}) => NotebookItem(
    id: id,
    text: text,
    minutes: minutes,
    date: date,
    weekdays: weekdays,
    lead: lead,
    done: done ?? this.done,
    work: work,
  );

  Map<String, dynamic> toJson() => {
    'id': id,
    'text': text,
    if (minutes != null) 'minutes': minutes,
    if (date != null) 'date': DateFormat('yyyy-MM-dd', 'en').format(date!),
    if (weekdays.isNotEmpty) 'days': weekdays.toList()..sort(),
    'lead': lead,
    if (done) 'done': true,
    if (work) 'work': true,
  };
}

/// What the phone will show and when. [tag]: a later alert about the same
/// thing takes the place of the earlier one. [work]: which sound it has.
typedef Alert = ({
  DateTime at,
  String title,
  String body,
  String tag,
  bool work,
});

/// Every alert of the coming weeks, soonest first.
List<Alert> planAlerts({
  required DateTime now,
  required AppLocalizations l,
  required String locale,
  List<WorkShift> shifts = const [],
  int shiftLead = 120,
  bool onTheClock = false,
  DateTime? clockedInAt,
  bool clockOutReminder = true,
  WorkShift? activeShift,
  bool activeShiftKnown = false,
  List<NotebookItem> notebook = const [],
  int days = 21,
  int limit = 200,
}) {
  String time(DateTime at) => DateFormat.jm(locale).format(at);
  String left(int minutes) => switch (minutes) {
    30 => l.reminderHalfHour,
    60 => l.reminderHour,
    90 => l.reminderHourAndHalf,
    _ => l.reminderTwoHours,
  };
  final alerts = <Alert>[];

  // Prefer the server's current shift (including a shift ending just before
  // now). Older saved state can still infer it from the confirmed clock-in,
  // not from the time at which the page happens to refresh.
  WorkShift? current = onTheClock ? activeShift : null;
  if (onTheClock && current == null && !activeShiftKnown) {
    final anchor = clockedInAt ?? now;
    final candidates =
        shifts
            .where(
              (s) =>
                  !s.start.isAfter(anchor.add(const Duration(hours: 4))) &&
                  (s.end?.isAfter(anchor) ?? false),
            )
            .toList()
          ..sort(
            (a, b) => a.start
                .difference(anchor)
                .abs()
                .compareTo(b.start.difference(anchor).abs()),
          );
    current = candidates.firstOrNull;
  }
  for (final shift in shifts) {
    if (!shift.start.isAfter(now) ||
        (current != null && shift.start == current.start)) {
      continue;
    }
    for (var early = shiftLead; early > 0; early -= 30) {
      alerts.add((
        at: shift.start.subtract(Duration(minutes: early)),
        title: l.reminderShiftTitle(left(early)),
        body: [
          l.reminderShiftBody(time(shift.start)),
          ?shift.branch,
        ].join(' · '),
        tag: 'shift',
        work: true,
      ));
    }
  }

  if (onTheClock && clockOutReminder) {
    final at =
        current?.end?.add(const Duration(minutes: 10)) ??
        clockedInAt?.add(const Duration(hours: 9));
    if (at != null) {
      alerts.add((
        at: at,
        title: l.clockOutReminderTitle,
        body: l.clockOutReminderBody,
        tag: 'out',
        work: true,
      ));
    }
  }

  final horizon = DateTime(now.year, now.month, now.day + days);
  for (final item in notebook) {
    // A repeating line is due several times before the horizon.
    for (
      var due = item.next(now);
      due != null && due.isBefore(horizon);
      due = item.repeats ? item.next(due.add(const Duration(minutes: 1))) : null
    ) {
      for (var early = item.lead; early >= 0; early -= 30) {
        alerts.add((
          at: due.subtract(Duration(minutes: early)),
          title: item.text,
          body: early == 0
              ? l.reminderNow(time(due))
              : l.reminderLeft(left(early), time(due)),
          tag: 'note${item.id}',
          work: item.work,
        ));
      }
    }
  }

  alerts
    ..removeWhere((a) => !a.at.isAfter(now))
    ..sort((a, b) => a.at.compareTo(b.at));
  return alerts.take(limit).toList();
}

/// The employee's reminders: their choices and notebook, kept on this phone
/// for each login, and the alerts handed to Android.
class Reminders extends ChangeNotifier {
  Reminders._();
  static final Reminders instance = Reminders._();

  static const _channel = MethodChannel('app.battend.staff/reminders');

  /// Android keeps the alarms itself; on iPhone they come as notifications,
  /// once those are allowed.
  static bool get supported =>
      !kIsWeb || WebNotifications.instance.status == WebPushStatus.on;

  String? _owner;
  Future<void> _opening = Future.value();
  int shiftLead = 120;
  bool clockOut = true;
  List<NotebookItem> notebook = const [];

  List<WorkShift> _shifts = const [];
  bool _onTheClock = false;
  DateTime? _clockedInAt;
  WorkShift? _activeShift;
  bool _activeShiftKnown = false;
  bool get hasShifts => _shifts.isNotEmpty;

  /// Reads what [owner] saved. Safe to call on every build.
  Future<void> open(String? owner) {
    if (owner == null) return Future.value();
    if (owner == _owner) return _opening;
    _owner = owner;
    // Everyone waits for the same read: saving before it ends would write an
    // empty notebook over the real one.
    return _opening = _read(owner);
  }

  Future<void> _read(String owner) async {
    shiftLead = 120;
    clockOut = true;
    notebook = const [];
    _shifts = const [];
    _onTheClock = false;
    _clockedInAt = null;
    _activeShift = null;
    _activeShiftKnown = false;
    try {
      final raw = (await SharedPreferences.getInstance()).getString(
        'reminders_v1:$owner',
      );
      final json = raw == null ? null : jsonDecode(raw);
      if (json is Map && owner == _owner) {
        shiftLead = json['shiftLead'] as int? ?? 120;
        clockOut = json['clockOut'] != false;
        final items = json['notebook'];
        if (items is List) {
          notebook = items
              .map(NotebookItem.fromJson)
              .whereType<NotebookItem>()
              .toList();
        }
        // Known shifts, so a change made without internet keeps their alerts.
        final shifts = json['shifts'];
        if (shifts is List) {
          _shifts = shifts
              .map(WorkShift.fromJson)
              .whereType<WorkShift>()
              .toList();
        }
        _onTheClock = json['on'] == true;
        _clockedInAt = DateTime.tryParse('${json['in']}');
        _activeShift = WorkShift.fromJson(json['activeShift']);
        _activeShiftKnown = json['activeShiftKnown'] == true;
      }
    } on Object {
      // Start with the defaults.
    }
    notifyListeners();
  }

  /// What the server says about the coming shifts and the current punch.
  Future<void> updateWork({
    List<WorkShift>? shifts,
    required bool onTheClock,
    required DateTime? clockedInAt,
    required Locale locale,
    WorkShift? activeShift,
    bool activeShiftKnown = false,
  }) async {
    final owner = _owner;
    if (owner == null) return;
    // A fresh punch dashboard remains authoritative even if the separate
    // schedule request failed. Retain previously known future shifts.
    if (shifts != null) _shifts = shifts;
    _onTheClock = onTheClock;
    _clockedInAt = onTheClock ? clockedInAt : null;
    _activeShift = onTheClock ? activeShift : null;
    _activeShiftKnown = activeShiftKnown;
    notifyListeners();
    await _save();
    if (owner == _owner) await sync(locale);
  }

  /// A fresh, accepted clock-out cancels pending local checkout alerts even
  /// if the next dashboard or schedule fetch cannot reach the server.
  Future<void> confirmClockOut(
    String? owner,
    DateTime? at,
    Locale locale,
  ) async {
    if (owner == null || owner != _owner || at == null) return;
    await _opening;
    if (owner != _owner || (_clockedInAt?.isAfter(at) ?? false)) return;
    await updateWork(
      onTheClock: false,
      clockedInAt: null,
      locale: locale,
      activeShiftKnown: true,
    );
  }

  Future<void> change(
    Locale locale, {
    int? shiftLead,
    bool? clockOut,
    List<NotebookItem>? notebook,
  }) async {
    final owner = _owner;
    await _opening;
    if (owner == null || owner != _owner) return;
    this.shiftLead = shiftLead ?? this.shiftLead;
    this.clockOut = clockOut ?? this.clockOut;
    this.notebook = notebook ?? this.notebook;
    notifyListeners();
    await _save();
    if (owner == _owner) await sync(locale);
  }

  Future<void> _save() async {
    final owner = _owner;
    if (owner != null) {
      try {
        // Snapshot before awaiting storage so an account switch cannot save
        // another employee's notebook or shifts under this owner's key.
        final snapshot = jsonEncode({
          'shiftLead': shiftLead,
          'clockOut': clockOut,
          'notebook': [for (final item in notebook) item.toJson()],
          'shifts': [for (final shift in _shifts) shift.toJson()],
          'on': _onTheClock,
          if (_clockedInAt != null) 'in': _clockedInAt!.toIso8601String(),
          if (_activeShift != null) 'activeShift': _activeShift!.toJson(),
          'activeShiftKnown': _activeShiftKnown,
        });
        await (await SharedPreferences.getInstance()).setString(
          'reminders_v1:$owner',
          snapshot,
        );
      } on Object {
        // Still works until the app is closed.
      }
    }
  }

  Future<void> sync(Locale locale) async {
    final owner = _owner;
    if (owner == null) return;
    await _opening;
    if (owner != _owner) return;
    final alerts = planAlerts(
      now: DateTime.now(),
      l: lookupAppLocalizations(locale),
      locale: locale.toLanguageTag(),
      shifts: _shifts,
      shiftLead: shiftLead,
      onTheClock: _onTheClock,
      clockedInAt: _clockedInAt,
      clockOutReminder: clockOut,
      activeShift: _activeShift,
      activeShiftKnown: _activeShiftKnown,
      notebook: notebook,
    );
    await _replace(alerts);
  }

  /// Signed out: nothing more is shown. The notebook stays for next time.
  Future<void> close() async {
    _owner = null;
    await _replace(const []);
  }

  Future<void> _replace(List<Alert> alerts) async {
    final json = jsonEncode([
      for (final a in alerts)
        {
          'at': a.at.millisecondsSinceEpoch,
          'title': a.title,
          'body': a.body,
          'tag': a.tag,
          'work': a.work,
        },
    ]);
    if (kIsWeb) return WebNotifications.instance.replace(alerts, json);
    try {
      await _channel.invokeMethod<void>('replace', json);
    } on Object {
      // Not on Android: no reminders.
    }
  }

  /// Whether Android lets the alerts come on the minute.
  Future<bool> exact() async {
    try {
      return await _channel.invokeMethod<bool>('exact') ?? true;
    } on Object {
      return true;
    }
  }

  Future<void> askExact() async {
    try {
      await _channel.invokeMethod<void>('askExact');
    } on Object {
      // The settings page is not on this phone.
    }
  }

  /// The phone's own page for this app's notification sounds.
  Future<void> openSounds() async {
    try {
      await _channel.invokeMethod<void>('sounds');
    } on Object {
      // Not on Android.
    }
  }
}
