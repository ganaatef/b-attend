// Month tracker, overtime requests, shift swaps and push registration.

import 'battend_api.dart';

int _int(Object? v) => v is num ? v.round() : 0;
int? _intOrNull(Object? v) => v is num ? v.round() : null;
String? _str(Object? v) => v is String ? v : null;
Map<String, dynamic> _map(Object? v) =>
    v is Map<String, dynamic> ? v : const <String, dynamic>{};
List<Map<String, dynamic>> _list(Object? v) => v is List
    ? v.whereType<Map<String, dynamic>>().toList()
    : const <Map<String, dynamic>>[];
DateTime? _day(Object? v) {
  if (v is! String || v.length < 10) return null;
  final parts = v.substring(0, 10).split('-').map(int.tryParse).toList();
  if (parts.length != 3 || parts.any((p) => p == null)) return null;
  return DateTime(parts[0]!, parts[1]!, parts[2]!);
}

DateTime? _instant(Object? v) =>
    v is String ? DateTime.tryParse(v)?.toLocal() : null;

class PenaltyItem {
  const PenaltyItem({
    required this.source,
    this.date,
    this.trigger,
    this.occurrence,
    this.minutes = 0,
    this.warningOnly = false,
    this.amount,
    this.reason,
  });

  factory PenaltyItem.fromJson(Map<String, dynamic> j) => PenaltyItem(
    source: _str(j['source']) ?? 'RULE',
    date: _day(j['date']),
    trigger: _str(j['trigger']) ?? _str(j['type']),
    occurrence: _intOrNull(j['occurrence']),
    minutes: _int(j['minutes']),
    warningOnly: j['warningOnly'] == true,
    amount: _intOrNull(j['amount']),
    reason: _str(j['reason']),
  );

  final String source;
  final DateTime? date;
  final String? trigger;
  final int? occurrence;
  final int minutes;
  final bool warningOnly;
  final int? amount;
  final String? reason;
}

class MonthTracker {
  const MonthTracker({
    required this.month,
    required this.running,
    required this.currency,
    required this.showMoney,
    required this.attendanceDays,
    required this.lateDays,
    required this.absenceDays,
    required this.absenceDates,
    required this.penalties,
    required this.deductionCount,
    this.deductionAmount,
    required this.overtimeApproved,
    required this.overtimePending,
    this.overtimeTracked = true,
    this.from,
    this.to,
    required this.restDays,
    required this.extraDays,
    this.extraItems = const [],
    required this.permissions,
    required this.permissionsPending,
    this.incentives,
    this.expectedNet,
    this.expected = const {},
  });

  factory MonthTracker.fromJson(Map<String, dynamic> j) {
    final t = _map(j['tiles']);
    final expected = j['expectedPay'];
    return MonthTracker(
      month: _str(j['month']) ?? '',
      running: j['running'] == true,
      currency: _str(j['currency']) ?? 'EGP',
      showMoney: j['showMoney'] == true,
      attendanceDays: _int(_map(t['attendance'])['days']),
      lateDays: _int(_map(t['attendance'])['lateDays']),
      absenceDays: _int(_map(t['absence'])['days']),
      absenceDates: (_map(t['absence'])['dates'] as List? ?? const [])
          .map(_day)
          .whereType<DateTime>()
          .toList(),
      penalties: _list(
        _map(t['penalties'])['items'],
      ).map(PenaltyItem.fromJson).toList(),
      deductionCount: _int(_map(t['deductions'])['count']),
      deductionAmount: _intOrNull(_map(t['deductions'])['amount']),
      overtimeApproved: _int(_map(t['overtime'])['approvedMinutes']),
      overtimePending: _int(_map(t['overtime'])['pendingMinutes']),
      from: _day(_map(j['period'])['from']),
      to: _day(_map(j['period'])['to']),
      overtimeTracked: _map(t['overtime'])['tracked'] != false,
      restDays: _int(_map(t['restDays'])['days']),
      extraDays: _int(_map(t['extraDays'])['days']),
      extraItems: _list(_map(t['extraDays'])['items'])
          .map(
            (item) => (
              date: _day(item['date']),
              holiday: item['kind'] == 'HOLIDAY',
              open: item['open'] == true,
            ),
          )
          .where((item) => item.date != null)
          .map(
            (item) =>
                (date: item.date!, holiday: item.holiday, open: item.open),
          )
          .toList(),
      permissions: _int(_map(t['permissions'])['count']),
      permissionsPending: _int(_map(t['permissions'])['pending']),
      incentives: _intOrNull(j['incentives']),
      expectedNet: expected is Map<String, dynamic>
          ? _intOrNull(expected['net'])
          : null,
      expected: expected is Map<String, dynamic>
          ? expected.map((k, v) => MapEntry(k, _int(v)))
          : const {},
    );
  }

  final String month;
  final bool running;
  final String currency;
  final bool showMoney;
  final int attendanceDays;
  final int lateDays;
  final int absenceDays;
  final List<DateTime> absenceDates;
  final List<PenaltyItem> penalties;
  final int deductionCount;
  final int? deductionAmount;
  final int overtimeApproved;
  final int overtimePending;

  /// False when the company does not pay overtime: the figure is not shown.
  final bool overtimeTracked;

  /// First and last day of the payroll period.
  final DateTime? from;
  final DateTime? to;
  final int restDays;
  final int extraDays;

  /// Each extra day: worked on the weekly rest day or a public holiday, and
  /// whether its clock-out is still missing.
  final List<({DateTime date, bool holiday, bool open})> extraItems;
  final int permissions;
  final int permissionsPending;
  final int? incentives;
  final int? expectedNet;

  /// Expected pay so far: net, base, overtimePay, absenceDeduction,
  /// lateDeduction, ruleDeductions, ruleIncentives (empty when hidden).
  final Map<String, int> expected;
}

class OvertimeRequestItem {
  const OvertimeRequestItem({
    required this.id,
    this.date,
    required this.status,
    this.waitingFor,
    this.proposedMinutes,
    this.approvedMinutes,
    this.managerNotes,
  });

  factory OvertimeRequestItem.fromJson(Map<String, dynamic> j) =>
      OvertimeRequestItem(
        id: _str(j['id']) ?? '',
        date: _day(j['date']),
        status: _str(j['status']) ?? 'PENDING',
        waitingFor: _str(j['waitingFor']),
        proposedMinutes: _intOrNull(j['proposedMinutes']),
        approvedMinutes: _intOrNull(j['approvedMinutes']),
        managerNotes: _str(j['managerNotes']),
      );

  final String id;
  final DateTime? date;
  final String status;
  final String? waitingFor;
  final int? proposedMinutes;
  final int? approvedMinutes;
  final String? managerNotes;
}

class OvertimeOverview {
  const OvertimeOverview({
    required this.active,
    required this.mode,
    required this.minMinutes,
    required this.steps,
    required this.eligibleDays,
    required this.requests,
  });

  factory OvertimeOverview.fromJson(Map<String, dynamic> j) {
    final p = _map(j['policy']);
    return OvertimeOverview(
      active: p['active'] == true,
      mode: _str(p['mode']) ?? 'OFF',
      minMinutes: _int(p['minMinutes']),
      steps: _int(p['steps']) == 2 ? 2 : 1,
      eligibleDays: _list(j['eligibleDays'])
          .map((d) => (date: _day(d['date']), minutes: _int(d['minutes'])))
          .where((d) => d.date != null)
          .map((d) => (date: d.date!, minutes: d.minutes))
          .toList(),
      requests: _list(j['requests']).map(OvertimeRequestItem.fromJson).toList(),
    );
  }

  final bool active;
  final String mode;
  final int minMinutes;
  final int steps;
  final List<({DateTime date, int minutes})> eligibleDays;
  final List<OvertimeRequestItem> requests;
}

class SwapShift {
  const SwapShift({required this.id, this.date, this.start, this.end});

  factory SwapShift.fromJson(Map<String, dynamic> j) => SwapShift(
    id: _str(j['id']) ?? '',
    date: _day(j['date']),
    start: _instant(j['start']),
    end: _instant(j['end']),
  );

  final String id;
  final DateTime? date;
  final DateTime? start;
  final DateTime? end;
}

class SwapPerson {
  const SwapPerson({required this.id, required this.name, this.arabicName});

  factory SwapPerson.fromJson(Map<String, dynamic> j) => SwapPerson(
    id: _str(j['id']) ?? '',
    name: _str(j['name']) ?? '',
    arabicName: _str(j['arabicName']),
  );

  final String id;
  final String name;
  final String? arabicName;
  String display(bool arabic) =>
      arabic && (arabicName?.isNotEmpty ?? false) ? arabicName! : name;
}

class ShiftSwap {
  const ShiftSwap({
    required this.id,
    required this.status,
    this.reason,
    this.managerNotes,
    this.requester,
    this.colleague,
    this.myShift,
    this.theirShift,
  });

  factory ShiftSwap.fromJson(Map<String, dynamic> j) => ShiftSwap(
    id: _str(j['id']) ?? '',
    status: _str(j['status']) ?? '',
    reason: _str(j['reason']),
    managerNotes: _str(j['managerNotes']),
    requester: j['requester'] is Map<String, dynamic>
        ? SwapPerson.fromJson(j['requester'])
        : null,
    colleague: j['colleague'] is Map<String, dynamic>
        ? SwapPerson.fromJson(j['colleague'])
        : null,
    myShift: j['myShift'] is Map<String, dynamic>
        ? SwapShift.fromJson(j['myShift'])
        : null,
    theirShift: j['theirShift'] is Map<String, dynamic>
        ? SwapShift.fromJson(j['theirShift'])
        : null,
  );

  final String id;
  final String status;
  final String? reason;
  final String? managerNotes;
  final SwapPerson? requester;
  final SwapPerson? colleague;
  final SwapShift? myShift;
  final SwapShift? theirShift;
  bool get open => status == 'PENDING_PEER' || status == 'PENDING_MANAGER';
}

class SwapColleague {
  const SwapColleague({
    required this.person,
    this.jobTitle,
    required this.freeThatDay,
    required this.shifts,
  });

  factory SwapColleague.fromJson(Map<String, dynamic> j) => SwapColleague(
    person: SwapPerson.fromJson(j),
    jobTitle: _str(j['jobTitle']),
    freeThatDay: j['freeThatDay'] == true,
    shifts: _list(j['shifts']).map(SwapShift.fromJson).toList(),
  );

  final SwapPerson person;
  final String? jobTitle;
  final bool freeThatDay;
  final List<SwapShift> shifts;
}

String _ymd(DateTime d) =>
    '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

extension StaffExtras on BAttendApi {
  /// The payroll month running today; the company sets its closing day.
  Future<MonthTracker> monthTracker() async =>
      MonthTracker.fromJson(await client.get('/api/mobile/month'));

  Future<OvertimeOverview> overtime() async =>
      OvertimeOverview.fromJson(await client.get('/api/mobile/overtime'));

  Future<void> requestOvertime(DateTime date, String reason) async {
    await client.post('/api/mobile/overtime', {
      'date': _ymd(date),
      'reason': reason.trim(),
    });
  }

  Future<({List<ShiftSwap> outgoing, List<ShiftSwap> incoming})>
  shiftSwaps() async {
    final json = await client.get('/api/mobile/shift-swaps');
    return (
      outgoing: _list(json['outgoing']).map(ShiftSwap.fromJson).toList(),
      incoming: _list(json['incoming']).map(ShiftSwap.fromJson).toList(),
    );
  }

  Future<List<SwapColleague>> swapColleagues(String scheduleId) async {
    final json = await client.get(
      '/api/mobile/shift-swaps/colleagues',
      query: {'scheduleId': scheduleId},
    );
    return _list(json['colleagues']).map(SwapColleague.fromJson).toList();
  }

  Future<void> requestShiftSwap({
    required String scheduleId,
    required String colleagueId,
    String? theirScheduleId,
    String? reason,
  }) async {
    await client.post('/api/mobile/shift-swaps', {
      'scheduleId': scheduleId,
      'targetEmployeeId': colleagueId,
      'targetScheduleId': ?theirScheduleId,
      if (reason != null && reason.trim().isNotEmpty) 'reason': reason.trim(),
    });
  }

  Future<void> answerShiftSwap(String id, String action) async {
    await client.post('/api/mobile/shift-swaps/${Uri.encodeComponent(id)}', {
      'action': action,
    });
  }

  Future<void> registerPushToken(String token, String locale) async {
    await client.post('/api/mobile/push', {
      'token': token,
      'platform': 'android',
      'locale': locale,
    });
  }
}

// ------------------------------------------------------------------ Manager

class ManagerSummary {
  const ManagerSummary({
    required this.isManager,
    required this.can,
    required this.pending,
    this.tasksToReview = 0,
  });

  factory ManagerSummary.fromJson(Map<String, dynamic> j) => ManagerSummary(
    isManager: j['isManager'] == true,
    can: _map(j['can']).map((k, v) => MapEntry(k, v == true)),
    pending: _int(j['pending']),
    tasksToReview: _int(j['tasksToReview']),
  );

  final bool isManager;
  final Map<String, bool> can;
  final int pending;

  /// Team task reports waiting for this manager's decision.
  final int tasksToReview;
}

class InboxItem {
  const InboxItem({
    required this.kind,
    required this.id,
    required this.employee,
    this.date,
    this.endDate,
    this.minutes,
    this.step = 1,
    this.days,
    this.leaveType,
    this.leaveTypeAr,
    this.documentId,
    this.documentMime,
    this.amount,
    this.currency = 'EGP',
    this.reason,
    this.colleague,
    this.exchange = false,
    this.fixType,
    this.fixTime,
    this.fixAt,
    this.clockIn,
    this.clockOut,
    this.steps = 1,
    this.firstApprover,
    this.location,
    this.device,
    this.deviceNow,
    this.workedDays = const [],
  });

  factory InboxItem.fromJson(Map<String, dynamic> j) => InboxItem(
    kind: _str(j['kind']) ?? '',
    id: _str(j['id']) ?? '',
    employee: SwapPerson.fromJson(_map(j['employee'])),
    date: _day(j['date']),
    endDate: _day(j['endDate']),
    minutes: _intOrNull(j['minutes']),
    step: _int(j['step']) == 0 ? 1 : _int(j['step']),
    days: _intOrNull(j['days']),
    leaveType: _str(j['leaveType']),
    leaveTypeAr: _str(j['leaveTypeAr']),
    documentId: _str(_map(j['document'])['id']),
    documentMime: _str(_map(j['document'])['mimeType']),
    amount: _intOrNull(j['amount']),
    currency: _str(j['currency']) ?? 'EGP',
    reason: _str(j['reason']),
    colleague: _str(_map(j['swap'])['colleague']),
    exchange: _map(j['swap'])['exchange'] == true,
    fixType: _str(_map(j['fix'])['type']),
    fixTime: _str(_map(j['fix'])['time']),
    fixAt: DateTime.tryParse(_str(_map(j['fix'])['at']) ?? '')?.toLocal(),
    clockIn: DateTime.tryParse(
      _str(_map(j['day'])['clockIn']) ?? _str(_map(j['fix'])['clockIn']) ?? '',
    )?.toLocal(),
    clockOut: DateTime.tryParse(
      _str(_map(j['day'])['clockOut']) ?? '',
    )?.toLocal(),
    steps: _int(j['steps']) == 0 ? 1 : _int(j['steps']),
    firstApprover: _str(j['firstApprover']),
    location: _str(j['location']),
    device: _str(_map(j['device'])['label']),
    deviceNow: _str(_map(j['device'])['current']),
    workedDays: (j['workedDays'] as List? ?? [])
        .whereType<String>()
        .map(DateTime.tryParse)
        .nonNulls
        .toList(),
  );

  /// LEAVE: days inside it on which they clocked in.
  final List<DateTime> workedDays;

  final String kind;

  /// DEVICE: the new phone, and the one it would replace.
  final String? device;
  final String? deviceNow;
  final String id;
  final SwapPerson employee;
  final DateTime? date;
  final DateTime? endDate;
  final int? minutes;
  final int step;
  final int? days;
  final String? leaveType;
  final String? leaveTypeAr;

  /// Supporting document (e.g. medical certificate) for a leave request.
  final String? documentId;
  final String? documentMime;
  final int? amount;
  final String currency;
  final String? reason;
  final String? colleague;
  final bool exchange;

  /// CLOCK_FIX: MANUAL_CLOCK_IN / MANUAL_CLOCK_OUT / MISSING_CLOCK_OUT and the asked time (HH:mm).
  final String? fixType;
  final String? fixTime;

  /// The full date and time approving would record.
  final DateTime? fixAt;

  /// That day's punches, for overtime and punch fixes.
  final DateTime? clockIn;
  final DateTime? clockOut;

  /// Overtime: approval steps in this company, and who approved first.
  final int steps;
  final String? firstApprover;
  final String? location;
}

class TeamMember {
  const TeamMember({
    required this.person,
    this.code,
    this.jobTitle,
    this.branch,
  });

  factory TeamMember.fromJson(Map<String, dynamic> j) => TeamMember(
    person: SwapPerson.fromJson(j),
    code: _str(j['code']),
    jobTitle: _str(j['jobTitle']),
    branch: _str(j['branch']),
  );

  final SwapPerson person;
  final String? code;
  final String? jobTitle;
  final String? branch;
}

/// One employee's file as the manager may see it (sections can be null).
class EmployeeFile {
  const EmployeeFile(this.json);
  final Map<String, dynamic> json;

  Map<String, dynamic> get basic => _map(json['basic']);
  Map<String, dynamic>? get personal =>
      json['personal'] is Map<String, dynamic> ? json['personal'] : null;
  Map<String, dynamic> get contact => _map(json['contact']);
  Map<String, dynamic> get employment => _map(json['employment']);
  List<String> get legacyRoles =>
      (_map(json['roles'])['legacyRoles'] as List? ?? const [])
          .whereType<String>()
          .toList();
  List<({String name, String scope, List<String> permissions})> get roles =>
      _list(_map(json['roles'])['assigned'])
          .map(
            (r) => (
              name: _str(r['name']) ?? '',
              scope: _str(r['scopeType']) ?? '',
              permissions: (r['permissions'] as List? ?? const [])
                  .whereType<String>()
                  .toList(),
            ),
          )
          .toList();
  List<Map<String, dynamic>> get documents => _list(json['documents']);
  List<Map<String, dynamic>>? get advances =>
      json['advances'] is List ? _list(json['advances']) : null;
}

extension ManagerApi on BAttendApi {
  Future<ManagerSummary> managerSummary() async =>
      ManagerSummary.fromJson(await client.get('/api/mobile/manager'));

  Future<List<InboxItem>> managerInbox() async => _list(
    (await client.get('/api/mobile/manager/inbox'))['items'],
  ).map(InboxItem.fromJson).toList();

  /// Decisions of the last two months on my team's requests.
  Future<List<Map<String, dynamic>>> managerHistory() async => _list(
    (await client.get('/api/mobile/manager/inbox?view=history'))['items'],
  );

  Future<void> managerDecide({
    required String kind,
    required String id,
    required bool approve,
    String? notes,
    int? minutes,
    bool workedConfirmed = false,
  }) async {
    await client.post('/api/mobile/manager/inbox', {
      'kind': kind,
      'id': id,
      'decision': approve ? 'APPROVE' : 'REJECT',
      if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
      'minutes': ?minutes,
      if (workedConfirmed) 'workedConfirmed': true,
    });
  }

  Future<List<TeamMember>> team(String query) async => _list(
    (await client.get(
      '/api/mobile/manager/employees',
      query: query.trim().isEmpty ? null : {'q': query.trim()},
    ))['employees'],
  ).map(TeamMember.fromJson).toList();

  Future<EmployeeFile> employeeFile(String id, {String lang = 'ar'}) async =>
      EmployeeFile(
        await client.get(
          '/api/mobile/manager/employees/${Uri.encodeComponent(id)}',
          query: {'lang': lang},
        ),
      );
}

/// Month closing (manager): a team member with open items this month.
class ClosingRow {
  const ClosingRow({
    required this.id,
    required this.name,
    this.arabicName,
    required this.code,
    this.jobTitle,
    this.branch,
    required this.absent,
    required this.missingOut,
    required this.pending,
  });

  factory ClosingRow.fromJson(Map<String, dynamic> j) => ClosingRow(
    id: _str(j['id']) ?? '',
    name: _str(j['name']) ?? '',
    arabicName: _str(j['arabicName']),
    code: _str(j['code']) ?? '',
    jobTitle: _str(j['jobTitle']),
    branch: _str(j['branch']),
    absent: _int(j['absent']),
    missingOut: _int(j['missingOut']),
    pending: _int(j['pending']),
  );

  final String id;
  final String name;
  final String? arabicName;
  final String code;
  final String? jobTitle;
  final String? branch;
  final int absent;
  final int missingOut;
  final int pending;

  String display(bool arabic) =>
      arabic && (arabicName?.isNotEmpty ?? false) ? arabicName! : name;
}

class ClosingOverview {
  const ClosingOverview({
    required this.month,
    required this.branches,
    required this.employees,
    this.current,
    this.from,
    this.to,
  });

  /// "YYYY-MM" of the payroll month running today, and the days shown.
  final String? current;
  final DateTime? from;
  final DateTime? to;
  final String month;
  final List<({String id, String name})> branches;
  final List<ClosingRow> employees;
}

class ClosingDetail {
  const ClosingDetail({
    required this.absentDays,
    required this.missingOut,
    required this.requests,
    required this.leaveTypes,
    required this.canConvertToLeave,
    required this.canMarkDayOff,
    this.kinds = const {},
    this.restDays = const [],
    this.restLimit,
    this.restUsed = 0,
    this.restFixed = false,
  });

  final List<String> absentDays;
  final List<({String date, DateTime? clockIn, bool pendingFix})> missingOut;
  final List<InboxItem> requests;
  final List<({String id, String name, String? nameAr})> leaveTypes;
  final bool canConvertToLeave;
  final bool canMarkDayOff;

  /// What was decided for an absent day: EXCUSED or UNEXCUSED.
  final Map<String, String> kinds;

  /// Rest days given here, which can go back to absences.
  final List<String> restDays;

  /// Weekly rest days this month; null from an older server.
  final int? restLimit;
  final int restUsed;
  final bool restFixed;
  int get restLeft =>
      restLimit == null ? 99 : (restLimit! - restUsed).clamp(0, 99);
}

extension ClosingApi on BAttendApi {
  Future<ClosingOverview> closing({String? month, String? branchId}) async {
    final query = [
      if (month != null) 'month=$month',
      if (branchId != null) 'branchId=$branchId',
    ].join('&');
    final j = await client.get('/api/mobile/manager/closing?$query');
    return ClosingOverview(
      month: _str(j['month']) ?? month ?? '',
      current: _str(j['current']),
      from: _day(_map(j['period'])['from']),
      to: _day(_map(j['period'])['to']),
      branches: _list(j['branches'])
          .map((b) => (id: _str(b['id']) ?? '', name: _str(b['name']) ?? ''))
          .toList(),
      employees: _list(j['employees']).map(ClosingRow.fromJson).toList(),
    );
  }

  Future<ClosingDetail> closingDetail(String employeeId, String month) async {
    final j = await client.get(
      '/api/mobile/manager/closing/$employeeId?month=$month',
    );
    return ClosingDetail(
      absentDays: (j['absentDays'] as List? ?? []).whereType<String>().toList(),
      missingOut: _list(j['missingOut'])
          .map(
            (m) => (
              date: _str(m['date']) ?? '',
              clockIn: DateTime.tryParse(_str(m['clockIn']) ?? '')?.toLocal(),
              pendingFix: m['pendingFix'] == true,
            ),
          )
          .toList(),
      requests: _list(j['requests']).map(InboxItem.fromJson).toList(),
      leaveTypes: _list(j['leaveTypes'])
          .map(
            (t) => (
              id: _str(t['id']) ?? '',
              name: _str(t['name']) ?? '',
              nameAr: _str(t['nameAr']),
            ),
          )
          .toList(),
      canConvertToLeave: j['canConvertToLeave'] == true,
      canMarkDayOff: j['canMarkDayOff'] == true,
      kinds: {
        for (final a in _list(j['absences']))
          _str(a['date']) ?? '': ?_str(a['kind']),
      },
      restDays: (j['restDays'] as List? ?? []).whereType<String>().toList(),
      restLimit: j['rest'] == null ? null : _int(_map(j['rest'])['limit']),
      restUsed: _int(_map(j['rest'])['used']),
      restFixed: _map(j['rest'])['fixed'] == true,
    );
  }

  /// Settles absent days; returns how many were saved and how many failed.
  /// [action]: DAY_OFF, LEAVE, EXCUSED, UNEXCUSED, PRESENT, CLOCK_OUT or UNDO_DAY_OFF,
  /// with the details each needs. Errors come back as codes, one per kind.
  Future<({int ok, Set<String> errors})> settleAbsences(
    String employeeId,
    List<String> dates,
    String action, [
    Map<String, Object> details = const {},
  ]) async {
    final j = await client.post('/api/mobile/manager/closing/$employeeId', {
      'action': action,
      'dates': dates,
      ...details,
    });
    final results = _list(j['results']);
    return (
      ok: results.where((r) => r['ok'] == true).length,
      errors: {for (final r in results) ?_str(r['error'])},
    );
  }
}
