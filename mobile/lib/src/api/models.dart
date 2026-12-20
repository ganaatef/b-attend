// Plain data classes for the B-Attend mobile API responses.

DateTime? _date(Object? value) =>
    value is String ? DateTime.tryParse(value)?.toLocal() : null;

double? _double(Object? value) => value is num ? value.toDouble() : null;

int? _int(Object? value) => value is num ? value.round() : null;

String? _string(Object? value) => value is String ? value : null;

Map<String, dynamic> _map(Object? value) =>
    value is Map<String, dynamic> ? value : const <String, dynamic>{};

List<Map<String, dynamic>> _list(Object? value) => value is List
    ? value.whereType<Map<String, dynamic>>().toList()
    : const <Map<String, dynamic>>[];

class PunchType {
  static const String clockIn = 'CLOCK_IN';
  static const String clockOut = 'CLOCK_OUT';
}

class PunchStatus {
  static const String accepted = 'ACCEPTED';
  static const String needsApproval = 'NEEDS_APPROVAL';
  static const String rejected = 'REJECTED';
}

class LoginResult {
  const LoginResult({
    required this.token,
    required this.expiresInSeconds,
    required this.workspace,
    required this.employeeName,
    this.employeeArabicName,
  });

  factory LoginResult.fromJson(Map<String, dynamic> json) {
    final employee = _map(json['employee']);
    return LoginResult(
      token: json['token'] as String,
      expiresInSeconds: (json['expiresInSeconds'] as num?)?.toInt() ?? 604800,
      workspace: _string(json['workspace']) ?? '',
      employeeName: _string(employee['name']) ?? '',
      employeeArabicName: _string(employee['arabicName']),
    );
  }

  final String token;
  final int expiresInSeconds;
  final String workspace;
  final String employeeName;
  final String? employeeArabicName;
}

class ScheduleDay {
  const ScheduleDay({
    this.id,
    this.date,
    this.expectedStart,
    this.expectedEnd,
    this.status,
    this.branchName,
    this.shiftName,
    this.allowsMobileClockIn = true,
  });

  factory ScheduleDay.fromJson(Map<String, dynamic> json) => ScheduleDay(
    id: _string(json['id']),
    date: _date(json['date']),
    expectedStart: _date(json['expectedStart']),
    expectedEnd: _date(json['expectedEnd']),
    status: _string(json['status']),
    branchName: _string(_map(json['branch'])['name']),
    shiftName: _string(json['shiftName']),
    allowsMobileClockIn: json['allowsMobileClockIn'] != false,
  );

  final String? id;
  final DateTime? date;
  final DateTime? expectedStart;
  final DateTime? expectedEnd;
  final String? status;
  final String? branchName;
  final String? shiftName;
  final bool allowsMobileClockIn;
}

class PunchSummary {
  const PunchSummary({
    required this.type,
    required this.status,
    this.id,
    this.timestamp,
    this.insideGeofence,
    this.distanceMeters,
  });

  factory PunchSummary.fromJson(Map<String, dynamic> json) => PunchSummary(
    id: _string(json['id']),
    type: _string(json['type']) ?? PunchType.clockIn,
    status: _string(json['status']) ?? PunchStatus.accepted,
    timestamp: _date(json['timestamp']),
    insideGeofence: json['insideGeofence'] as bool?,
    distanceMeters: _double(json['distanceMeters']),
  );

  final String? id;
  final String type;
  final String status;
  final DateTime? timestamp;
  final bool? insideGeofence;
  final double? distanceMeters;
}

class Dashboard {
  const Dashboard({
    required this.employeeName,
    required this.mobileClockEnabled,
    required this.nextAction,
    required this.recentPunches,
    this.employeeArabicName,
    this.jobTitle,
    this.branchName,
    this.todaySchedule,
    this.lastPunch,
  });

  factory Dashboard.fromJson(Map<String, dynamic> json) {
    final employee = _map(json['employee']);
    final today = json['todaySchedule'];
    final last = json['lastPunch'];
    return Dashboard(
      employeeName: _string(employee['name']) ?? '',
      employeeArabicName: _string(employee['arabicName']),
      jobTitle: _string(employee['jobTitle']),
      branchName: _string(_map(employee['branch'])['name']),
      mobileClockEnabled: json['mobileClockEnabled'] != false,
      todaySchedule: today is Map<String, dynamic>
          ? ScheduleDay.fromJson(today)
          : null,
      nextAction: _string(json['nextAction']) ?? PunchType.clockIn,
      lastPunch: last is Map<String, dynamic>
          ? PunchSummary.fromJson(last)
          : null,
      recentPunches: _list(
        json['recentPunches'],
      ).map(PunchSummary.fromJson).toList(),
    );
  }

  final String employeeName;
  final String? employeeArabicName;
  final String? jobTitle;
  final String? branchName;
  final bool mobileClockEnabled;
  final ScheduleDay? todaySchedule;
  final String nextAction;
  final PunchSummary? lastPunch;
  final List<PunchSummary> recentPunches;

  String displayName({required bool arabic}) =>
      arabic && (employeeArabicName?.isNotEmpty ?? false)
      ? employeeArabicName!
      : employeeName;
}

/// Answer of `POST /api/mobile/clock/challenge`.
class ClockChallenge {
  const ClockChallenge({
    required this.verificationRequired,
    required this.provider,
    required this.capabilities,
    this.challengeId,
    this.challengeValue,
    this.expiresAt,
  });

  factory ClockChallenge.fromJson(Map<String, dynamic> json) {
    final challenge = json['challenge'];
    final challengeMap = challenge is Map<String, dynamic> ? challenge : null;
    return ClockChallenge(
      verificationRequired: json['verificationRequired'] == true,
      provider: _string(json['provider']) ?? 'none',
      capabilities: (json['capabilities'] is List)
          ? (json['capabilities'] as List).whereType<String>().toList()
          : const <String>[],
      challengeId: _string(challengeMap?['id']),
      challengeValue: _string(challengeMap?['value']),
      expiresAt: _date(challengeMap?['expiresAt']),
    );
  }

  final bool verificationRequired;
  final String provider;
  final List<String> capabilities;
  final String? challengeId;
  final String? challengeValue;
  final DateTime? expiresAt;

  bool get hasChallenge => challengeId != null && challengeValue != null;

  /// The provider key may combine adapters, e.g.
  /// `google_play_integrity+aws_rekognition`.
  bool get usesPlayIntegrity =>
      provider.split('+').contains('google_play_integrity') &&
      capabilities.contains('DEVICE_INTEGRITY');
}

/// Answer of `POST /api/mobile/clock` (new punch or idempotent replay).
class ClockResult {
  const ClockResult({
    required this.type,
    required this.status,
    required this.reasons,
    this.id,
    this.timestamp,
    this.insideGeofence,
    this.distanceMeters,
    this.trustScore,
    this.riskLevel,
    this.decision,
    this.approvalRequired = false,
    this.idempotentReplay = false,
  });

  factory ClockResult.fromJson(Map<String, dynamic> json) {
    final trust = _map(json['trust']);
    final status = _string(json['status']) ?? PunchStatus.accepted;
    return ClockResult(
      id: _string(json['id']),
      type: _string(json['type']) ?? PunchType.clockIn,
      status: status,
      timestamp: _date(json['timestamp']),
      insideGeofence: json['insideGeofence'] as bool?,
      distanceMeters: _double(json['distanceMeters']),
      trustScore: (trust['score'] as num?)?.toInt(),
      riskLevel: _string(trust['riskLevel']),
      decision: _string(trust['decision']),
      reasons: (trust['reasons'] is List)
          ? (trust['reasons'] as List).whereType<String>().toList()
          : const <String>[],
      approvalRequired:
          json['approvalRequired'] == true ||
          status == PunchStatus.needsApproval,
      idempotentReplay: json['idempotentReplay'] == true,
    );
  }

  final String? id;
  final String type;
  final String status;
  final DateTime? timestamp;
  final bool? insideGeofence;
  final double? distanceMeters;
  final int? trustScore;
  final String? riskLevel;
  final String? decision;
  final List<String> reasons;
  final bool approvalRequired;
  final bool idempotentReplay;
}

class LeaveType {
  const LeaveType({
    required this.id,
    required this.name,
    this.code,
    this.nameAr,
  });

  factory LeaveType.fromJson(Map<String, dynamic> json) => LeaveType(
    id: json['id'] as String,
    name: _string(json['name']) ?? '',
    code: _string(json['code']),
    nameAr: _string(json['nameAr']),
  );

  final String id;
  final String name;
  final String? code;

  /// Arabic name of a built-in leave type; null for names HR typed.
  final String? nameAr;

  String displayName({required bool arabic}) =>
      arabic && (nameAr?.isNotEmpty ?? false) ? nameAr! : name;
}

class LeaveBalance {
  const LeaveBalance({
    required this.leaveType,
    required this.remaining,
    required this.used,
    required this.pending,
    required this.total,
  });

  factory LeaveBalance.fromJson(Map<String, dynamic> json) => LeaveBalance(
    leaveType: LeaveType.fromJson(_map(json['leaveType'])),
    remaining: _double(json['remaining']) ?? 0,
    used: _double(json['used']) ?? 0,
    pending: _double(json['pending']) ?? 0,
    total: _double(json['total']) ?? 0,
  );

  final LeaveType leaveType;
  final double remaining;
  final double used;
  final double pending;
  final double total;
}

class LeaveRequest {
  const LeaveRequest({
    required this.id,
    required this.leaveType,
    required this.status,
    required this.daysCount,
    this.startDate,
    this.endDate,
    this.reason,
    this.createdAt,
  });

  factory LeaveRequest.fromJson(Map<String, dynamic> json) => LeaveRequest(
    id: json['id'] as String,
    leaveType: LeaveType.fromJson(_map(json['leaveType'])),
    status: _string(json['status']) ?? 'PENDING',
    daysCount: _double(json['daysCount']) ?? 0,
    startDate: _date(json['startDate']),
    endDate: _date(json['endDate']),
    reason: _string(json['reason']),
    createdAt: _date(json['createdAt']),
  );

  final String id;
  final LeaveType leaveType;
  final String status;
  final double daysCount;
  final DateTime? startDate;
  final DateTime? endDate;
  final String? reason;
  final DateTime? createdAt;
}

class RequestsOverview {
  const RequestsOverview({
    required this.leaveTypes,
    required this.balances,
    required this.requests,
  });

  factory RequestsOverview.fromJson(Map<String, dynamic> json) =>
      RequestsOverview(
        leaveTypes: _list(json['leaveTypes']).map(LeaveType.fromJson).toList(),
        balances: _list(json['balances']).map(LeaveBalance.fromJson).toList(),
        requests: _list(json['requests']).map(LeaveRequest.fromJson).toList(),
      );

  final List<LeaveType> leaveTypes;
  final List<LeaveBalance> balances;
  final List<LeaveRequest> requests;
}

class AdvanceStatus {
  static const String pending = 'PENDING';
  static const String approved = 'APPROVED';
  static const String rejected = 'REJECTED';
  static const String cancelled = 'CANCELLED';
  static const String deducted = 'DEDUCTED';
}

/// A salary advance (سلفة). Amounts are whole Egyptian pounds.
class SalaryAdvance {
  const SalaryAdvance({
    required this.id,
    required this.amount,
    required this.currency,
    required this.status,
    this.reason,
    this.decisionNote,
    this.decidedAt,
    this.deductMonth,
    this.createdAt,
  });

  factory SalaryAdvance.fromJson(Map<String, dynamic> json) => SalaryAdvance(
    id: json['id'] as String,
    amount: _int(json['amount']) ?? 0,
    currency: _string(json['currency']) ?? 'EGP',
    status: _string(json['status']) ?? AdvanceStatus.pending,
    reason: _string(json['reason']),
    decisionNote: _string(json['decisionNote']),
    decidedAt: _date(json['decidedAt']),
    deductMonth: parseApiMonth(json['deductMonth']),
    createdAt: _date(json['createdAt']),
  );

  final String id;
  final int amount;
  final String currency;
  final String status;
  final String? reason;
  final String? decisionNote;
  final DateTime? decidedAt;

  /// First day of the payroll month it is (or will be) deducted in.
  final DateTime? deductMonth;
  final DateTime? createdAt;
}

/// Answer of `GET /api/mobile/advances`.
class AdvancesOverview {
  const AdvancesOverview({
    required this.canRequest,
    required this.currency,
    required this.outstanding,
    required this.advances,
    this.maxAmount,
  });

  factory AdvancesOverview.fromJson(Map<String, dynamic> json) =>
      AdvancesOverview(
        canRequest: json['canRequest'] == true,
        currency: _string(json['currency']) ?? 'EGP',
        maxAmount: _int(json['maxAmount']),
        outstanding: _int(json['outstanding']) ?? 0,
        advances: _list(json['advances']).map(SalaryAdvance.fromJson).toList(),
      );

  /// False when the company's plan does not include advances.
  final bool canRequest;
  final String currency;

  /// Most the employee can ask for now; null when no salary is on file
  /// (the server then applies no salary limit).
  final int? maxAmount;

  /// Pending and approved advances not yet deducted.
  final int outstanding;
  final List<SalaryAdvance> advances;
}

/// `YYYY-MM` from the server, as the first day of that month.
DateTime? parseApiMonth(Object? value) {
  if (value is! String) return null;
  final match = RegExp(r'^(\d{4})-(\d{2})$').firstMatch(value.trim());
  if (match == null) return null;
  final month = int.parse(match.group(2)!);
  if (month < 1 || month > 12) return null;
  return DateTime(int.parse(match.group(1)!), month);
}
