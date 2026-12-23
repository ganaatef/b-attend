// Plain data classes for the B-Attend mobile API responses.
import 'dart:math' as math;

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
  static const String unknown = 'UNKNOWN';
}

class LoginResult {
  const LoginResult({
    required this.token,
    required this.expiresInSeconds,
    required this.workspace,
    required this.employeeName,
    this.employeeArabicName,
    this.managerOnly = false,
  });

  factory LoginResult.fromJson(Map<String, dynamic> json) {
    final employee = _map(json['employee']);
    return LoginResult(
      token: json['token'] as String,
      expiresInSeconds: (json['expiresInSeconds'] as num?)?.toInt() ?? 604800,
      workspace: _string(json['workspace']) ?? '',
      employeeName: _string(employee['name']) ?? '',
      employeeArabicName: _string(employee['arabicName']),
      managerOnly: json['managerOnly'] == true,
    );
  }

  final String token;
  final int expiresInSeconds;
  final String workspace;
  final String employeeName;
  final String? employeeArabicName;

  /// An owner or HR login with no employee record: team screens only.
  final bool managerOnly;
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
    status: _string(json['status']) ?? PunchStatus.unknown,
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
    this.clockZones = const [],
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
      clockZones: _list(
        json['clockZones'],
      ).map(ClockZone.fromJson).whereType<ClockZone>().toList(),
    );
  }

  /// Branch areas the employee may clock in. Empty: no check in the app.
  final List<ClockZone> clockZones;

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

/// A branch area (centre and radius) where the employee may clock.
class ClockZone {
  const ClockZone({
    required this.name,
    required this.latitude,
    required this.longitude,
    required this.radiusMeters,
  });

  static ClockZone? fromJson(Map<String, dynamic> json) {
    final lat = json['latitude'];
    final lng = json['longitude'];
    final radius = json['radiusMeters'];
    if (lat is! num || lng is! num || radius is! num) return null;
    return ClockZone(
      name: _string(json['name']) ?? '',
      latitude: lat.toDouble(),
      longitude: lng.toDouble(),
      radiusMeters: radius.toDouble(),
    );
  }

  final String name;
  final double latitude;
  final double longitude;
  final double radiusMeters;

  /// Great-circle distance in metres (same formula as the server).
  double distanceTo(double lat, double lng) {
    const earth = 6371000.0;
    double rad(double d) => d * math.pi / 180;
    final dLat = rad(lat - latitude);
    final dLng = rad(lng - longitude);
    final a =
        math.pow(math.sin(dLat / 2), 2) +
        math.cos(rad(latitude)) *
            math.cos(rad(lat)) *
            math.pow(math.sin(dLng / 2), 2);
    return earth * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a));
  }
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
    this.branchId,
    this.atOtherBranch = false,
    this.dayType,
    this.restDayWork = false,
    this.missionId,
    this.code,
    this.suggestedAction,
  });

  factory ClockResult.fromJson(Map<String, dynamic> json) {
    final trust = _map(json['trust']);
    final status = _string(json['status']) ?? PunchStatus.unknown;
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
      branchId: _string(json['branchId']),
      atOtherBranch: json['atOtherBranch'] == true,
      dayType: _string(json['dayType']),
      restDayWork: json['restDayWork'] == true,
      missionId: _string(json['missionId']),
      code: _string(json['code']),
      suggestedAction: _string(json['suggestedAction']),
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

  /// Branch the punch was recorded at (the nearest one for employees who may
  /// clock at any branch).
  final String? branchId;

  /// True when the punch was recorded at a branch other than the employee's.
  final bool atOtherBranch;

  /// [DayType] of the attendance day, e.g. a public holiday or a day off.
  final String? dayType;

  /// True when this counts as work on a day off or a public holiday.
  final bool restDayWork;

  /// The approved mission that covered a punch outside the work area.
  final String? missionId;

  /// `OUTSIDE_WORK_AREA` for an outside punch with no approved mission.
  final String? code;

  /// `REQUEST_MISSION` when the app should offer to ask for a mission.
  final String? suggestedAction;

  /// Outside the work area with no approved mission: offer "Request a
  /// mission".
  bool get suggestsMission =>
      code == 'OUTSIDE_WORK_AREA' && suggestedAction == 'REQUEST_MISSION';
}

/// How the server classified an attendance day
/// (`DayType` in src/lib/attendance/work-rules.ts).
class DayType {
  static const String workday = 'WORKDAY';
  static const String dayOff = 'DAY_OFF';
  static const String holiday = 'HOLIDAY';
}

class LeaveType {
  const LeaveType({
    required this.id,
    required this.name,
    this.code,
    this.nameAr,
    this.requiresDocument = false,
  });

  factory LeaveType.fromJson(Map<String, dynamic> json) => LeaveType(
    id: json['id'] as String,
    name: _string(json['name']) ?? '',
    code: _string(json['code']),
    nameAr: _string(json['nameAr']),
    requiresDocument: json['requiresDocument'] == true,
  );

  final String id;
  final String name;
  final String? code;

  /// The employee must attach a document (sick leave: medical certificate).
  final bool requiresDocument;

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
    this.hasDocument = false,
  });

  factory LeaveRequest.fromJson(Map<String, dynamic> json) => LeaveRequest(
    hasDocument: json['hasDocument'] == true,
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
  final bool hasDocument;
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

/// `YYYY-MM-DD` from the server, as that calendar day (local midnight).
DateTime? parseApiDay(Object? value) {
  if (value is! String) return null;
  final match = RegExp(r'^(\d{4})-(\d{2})-(\d{2})$').firstMatch(value.trim());
  if (match == null) return null;
  final year = int.parse(match.group(1)!);
  final month = int.parse(match.group(2)!);
  final day = int.parse(match.group(3)!);
  final date = DateTime(year, month, day);
  // Rejects 2026-02-30 and the like instead of rolling over.
  if (date.month != month || date.day != day) return null;
  return date;
}

/// Calendar days from [from] to [to] (negative when [to] is earlier),
/// ignoring the time of day and daylight-saving shifts.
int daysBetween(DateTime from, DateTime to) => DateTime.utc(
  to.year,
  to.month,
  to.day,
).difference(DateTime.utc(from.year, from.month, from.day)).inDays;

class MissionStatus {
  static const String pending = 'PENDING';
  static const String approved = 'APPROVED';
  static const String rejected = 'REJECTED';
  static const String cancelled = 'CANCELLED';
}

/// A mission (مأمورية): approved work away from the branch. On an approved
/// mission day a punch outside the geofence is accepted.
class Mission {
  const Mission({
    required this.id,
    required this.date,
    required this.reason,
    required this.status,
    this.endDate,
    this.location,
    this.decisionNotes,
    this.decidedAt,
    this.createdAt,
  });

  factory Mission.fromJson(Map<String, dynamic> json) => Mission(
    id: json['id'] as String,
    date: parseApiDay(json['date']) ?? DateTime(1970),
    endDate: parseApiDay(json['endDate']),
    reason: _string(json['reason']) ?? '',
    location: _string(json['location']),
    status: _string(json['status']) ?? MissionStatus.pending,
    decisionNotes: _string(json['decisionNotes']),
    decidedAt: _date(json['decidedAt']),
    createdAt: _date(json['createdAt']),
  );

  final String id;

  /// First day (the company's calendar date).
  final DateTime date;

  /// Last day; null for a one-day mission.
  final DateTime? endDate;
  final String reason;
  final String? location;
  final String status;
  final String? decisionNotes;
  final DateTime? decidedAt;
  final DateTime? createdAt;

  DateTime get lastDay => endDate ?? date;

  int get days => daysBetween(date, lastDay) + 1;

  bool covers(DateTime day) =>
      daysBetween(date, day) >= 0 && daysBetween(day, lastDay) >= 0;

  /// Same rule as the server's `canCancelMission`: pending, or approved and
  /// not started yet.
  bool canCancel(DateTime today) =>
      status == MissionStatus.pending ||
      (status == MissionStatus.approved && daysBetween(today, date) > 0);
}

/// Answer of `GET /api/mobile/missions`.
class MissionsOverview {
  const MissionsOverview({
    required this.missions,
    this.today,
    this.approvedMissionToday,
  });

  factory MissionsOverview.fromJson(Map<String, dynamic> json) =>
      MissionsOverview(
        today: parseApiDay(json['today']),
        approvedMissionToday: _string(json['approvedMissionToday']),
        missions: _list(json['missions']).map(Mission.fromJson).toList(),
      );

  /// Today in the company's time zone.
  final DateTime? today;

  /// Id of the approved mission covering today, if any.
  final String? approvedMissionToday;
  final List<Mission> missions;

  bool get onMissionToday => approvedMissionToday != null;

  Mission? get missionToday {
    final id = approvedMissionToday;
    if (id == null) return null;
    for (final mission in missions) {
      if (mission.id == id) return mission;
    }
    return null;
  }
}

/// Mission date limits (src/lib/attendance/mission-rules.ts).
const int maxMissionDays = 31;
const int missionBackdateDays = 7;
const int missionAheadDays = 90;

/// The server's date check for a mission, run before sending: the error
/// code it would answer, or null when the dates are fine.
String? missionDateError({
  required DateTime start,
  DateTime? end,
  required DateTime today,
}) {
  final last = end ?? start;
  if (daysBetween(start, last) < 0) return 'END_BEFORE_START';
  if (daysBetween(start, last) > maxMissionDays - 1) return 'MISSION_TOO_LONG';
  if (daysBetween(start, today) > missionBackdateDays) return 'MISSION_TOO_OLD';
  if (daysBetween(today, start) > missionAheadDays) {
    return 'MISSION_TOO_FAR_AHEAD';
  }
  return null;
}

/// `GET /api/mobile/profile`: the employee's own work profile.
class EmployeeProfile {
  const EmployeeProfile({
    required this.name,
    this.employeeCode,
    this.arabicName,
    this.jobTitle,
    this.department,
    this.branch,
    this.managerName,
    this.managerArabicName,
    this.company,
    this.companyArabic,
    this.employmentType,
    this.startDate,
    this.phone,
    this.email,
    this.loginPhone,
    this.passwordMin = 6,
    this.lastPasswordChangeAt,
  });

  factory EmployeeProfile.fromJson(Map<String, dynamic> json) {
    final profile = _map(json['profile']);
    final manager = _map(profile['manager']);
    return EmployeeProfile(
      name: _string(profile['name']) ?? '',
      employeeCode: _string(profile['employeeCode']),
      arabicName: _string(profile['arabicName']),
      jobTitle: _string(profile['jobTitle']),
      department: _string(profile['department']),
      branch: _string(profile['branch']),
      managerName: _string(manager['name']),
      managerArabicName: _string(manager['arabicName']),
      company: _string(profile['company']),
      companyArabic: _string(profile['companyArabic']),
      employmentType: _string(profile['employmentType']),
      startDate: _date(profile['startDate']),
      phone: _string(profile['phone']),
      email: _string(profile['email']),
      passwordMin: (profile['passwordMin'] as num?)?.toInt() ?? 6,
      loginPhone: _string(profile['loginPhone']),
      lastPasswordChangeAt: _date(profile['lastPasswordChangeAt']),
    );
  }

  final String name;
  final String? employeeCode;
  final String? arabicName;
  final String? jobTitle;
  final String? department;
  final String? branch;
  final String? managerName;
  final String? managerArabicName;
  final String? company;
  final String? companyArabic;
  final String? employmentType;
  final DateTime? startDate;
  final String? phone;
  final String? email;
  final String? loginPhone;

  /// Email logins need a longer password than phone-only staff.
  final int passwordMin;
  final DateTime? lastPasswordChangeAt;

  String displayName({required bool arabic}) =>
      arabic && (arabicName?.isNotEmpty ?? false) ? arabicName! : name;
}

/// Totals of `GET /api/mobile/attendance/summary`.
class MonthTotals {
  const MonthTotals({
    this.daysWorked = 0,
    this.lateDays = 0,
    this.lateMinutes = 0,
    this.earlyLeaveDays = 0,
    this.earlyLeaveMinutes = 0,
    this.absentDays = 0,
    this.leaveDays = 0,
    this.missingClockOut = 0,
    this.workedMinutes = 0,
    this.overtimeMinutes = 0,
  });

  factory MonthTotals.fromJson(Map<String, dynamic> json) => MonthTotals(
    daysWorked: _int(json['daysWorked']) ?? 0,
    lateDays: _int(json['lateDays']) ?? 0,
    lateMinutes: _int(json['lateMinutes']) ?? 0,
    earlyLeaveDays: _int(json['earlyLeaveDays']) ?? 0,
    earlyLeaveMinutes: _int(json['earlyLeaveMinutes']) ?? 0,
    absentDays: _int(json['absentDays']) ?? 0,
    leaveDays: _int(json['leaveDays']) ?? 0,
    missingClockOut: _int(json['missingClockOut']) ?? 0,
    workedMinutes: _int(json['workedMinutes']) ?? 0,
    overtimeMinutes: _int(json['overtimeMinutes']) ?? 0,
  );

  final int daysWorked;
  final int lateDays;
  final int lateMinutes;
  final int earlyLeaveDays;
  final int earlyLeaveMinutes;
  final int absentDays;
  final int leaveDays;
  final int missingClockOut;
  final int workedMinutes;
  final int overtimeMinutes;
}

/// One recorded attendance day of the month summary.
class AttendanceDayRecord {
  const AttendanceDayRecord({
    required this.date,
    required this.status,
    this.scheduledStart,
    this.scheduledEnd,
    this.clockIn,
    this.clockOut,
    this.lateMinutes = 0,
    this.earlyLeaveMinutes = 0,
    this.workedMinutes = 0,
    this.overtimeMinutes = 0,
    this.pendingReview = false,
    this.outsideShift = false,
    this.branch,
  });

  factory AttendanceDayRecord.fromJson(Map<String, dynamic> json) {
    final ymd = _string(json['date']) ?? '';
    return AttendanceDayRecord(
      date: DateTime.tryParse(ymd) ?? DateTime(1970),
      status: _string(json['status']) ?? 'ON_TIME',
      scheduledStart: _date(json['scheduledStart']),
      scheduledEnd: _date(json['scheduledEnd']),
      clockIn: _date(json['clockIn']),
      clockOut: _date(json['clockOut']),
      lateMinutes: _int(json['lateMinutes']) ?? 0,
      earlyLeaveMinutes: _int(json['earlyLeaveMinutes']) ?? 0,
      workedMinutes: _int(json['workedMinutes']) ?? 0,
      overtimeMinutes: _int(json['overtimeMinutes']) ?? 0,
      pendingReview: json['pendingReview'] == true,
      outsideShift: json['flag'] == 'OUTSIDE_SHIFT',
      branch: _string(json['branch']),
    );
  }

  /// Calendar date (no time zone: the tenant's day).
  final DateTime date;
  final String status;
  final DateTime? scheduledStart;
  final DateTime? scheduledEnd;
  final DateTime? clockIn;
  final DateTime? clockOut;
  final int lateMinutes;
  final int earlyLeaveMinutes;
  final int workedMinutes;
  final int overtimeMinutes;
  final bool pendingReview;

  /// Worked at another time than the shift planned for the day.
  final bool outsideShift;
  final String? branch;
}

class MonthSummary {
  const MonthSummary({
    required this.month,
    required this.totals,
    required this.days,
  });

  factory MonthSummary.fromJson(Map<String, dynamic> json) => MonthSummary(
    month: _string(json['month']) ?? '',
    totals: MonthTotals.fromJson(_map(json['totals'])),
    days: _list(json['days']).map(AttendanceDayRecord.fromJson).toList(),
  );

  final String month;
  final MonthTotals totals;
  final List<AttendanceDayRecord> days;
}

/// `GET /api/mobile/biometrics/config`, only the parts the app shows.
class BiometricStatus {
  const BiometricStatus({required this.required, this.enrolled = false});

  factory BiometricStatus.fromJson(Map<String, dynamic> json) {
    final required = _map(json['required']);
    final enrollment = _map(json['enrollment']);
    return BiometricStatus(
      required: required['biometrics'] == true,
      enrolled: _string(enrollment['status']) == 'ACTIVE',
    );
  }

  /// The company requires a face check on every punch.
  final bool required;
  final bool enrolled;
}

/// `GET /api/mobile/me/warnings`.
class EmployeeWarningItem {
  const EmployeeWarningItem({
    required this.id,
    required this.type,
    required this.severity,
    required this.status,
    required this.reason,
    this.date,
    this.actionTaken,
    this.acknowledged = false,
    this.acknowledgedAt,
  });

  factory EmployeeWarningItem.fromJson(Map<String, dynamic> json) =>
      EmployeeWarningItem(
        id: _string(json['id']) ?? '',
        type: _string(json['type']) ?? 'OTHER',
        severity: _string(json['severity']) ?? 'MEDIUM',
        status: _string(json['status']) ?? 'OPEN',
        reason: _string(json['reason']) ?? '',
        date: _date(json['date']),
        actionTaken: _string(json['actionTaken']),
        acknowledged: json['acknowledgedByEmployee'] == true,
        acknowledgedAt: _date(json['acknowledgedAt']),
      );

  final String id;
  final String type;
  final String severity;
  final String status;
  final String reason;
  final DateTime? date;
  final String? actionTaken;
  final bool acknowledged;
  final DateTime? acknowledgedAt;
}

/// `GET /api/mobile/me/training`.
class TrainingItem {
  const TrainingItem({
    required this.id,
    required this.title,
    required this.status,
    this.description,
    this.category,
    this.dueDate,
    this.completedAt,
    this.score,
  });

  factory TrainingItem.fromJson(Map<String, dynamic> json) => TrainingItem(
    id: _string(json['id']) ?? '',
    title: _string(json['title']) ?? '',
    status: _string(json['status']) ?? 'ASSIGNED',
    description: _string(json['description']),
    category: _string(json['category']),
    dueDate: _date(json['dueDate']),
    completedAt: _date(json['completedAt']),
    score: _int(json['score']),
  );

  final String id;
  final String title;
  final String status;
  final String? description;
  final String? category;
  final DateTime? dueDate;
  final DateTime? completedAt;
  final int? score;
}

/// `GET /api/mobile/me/assets`.
class AssetItem {
  const AssetItem({
    required this.id,
    required this.name,
    required this.type,
    required this.status,
    this.code,
    this.assignedAt,
    this.returnedAt,
    this.condition,
  });

  factory AssetItem.fromJson(Map<String, dynamic> json) => AssetItem(
    id: _string(json['id']) ?? '',
    name: _string(json['name']) ?? '',
    type: _string(json['type']) ?? 'OTHER',
    status: _string(json['status']) ?? 'ASSIGNED',
    code: _string(json['code']),
    assignedAt: _date(json['assignedAt']),
    returnedAt: _date(json['returnedAt']),
    condition: _string(json['conditionOnAssign']),
  );

  final String id;
  final String name;
  final String type;
  final String status;
  final String? code;
  final DateTime? assignedAt;
  final DateTime? returnedAt;
  final String? condition;
}

/// One line of `GET /api/mobile/me/payslips`. Amounts in whole currency units.
class Payslip {
  const Payslip({
    required this.id,
    required this.month,
    required this.year,
    this.presentDays = 0,
    this.absentDays = 0,
    this.leaveDays = 0,
    this.workedHours = 0,
    this.overtimeHours = 0,
    this.lateMinutes = 0,
    this.baseSalary = 0,
    this.overtimePay = 0,
    this.absenceDeduction = 0,
    this.lateDeduction = 0,
    this.insuranceEmployee = 0,
    this.incomeTax = 0,
    this.martyrsFund = 0,
    this.statutoryCompanyPaid = 0,
    this.grossAdditions = 0,
    this.grossDeductions = 0,
    this.ruleDeductions = 0,
    this.ruleIncentives = 0,
    this.netAmount = 0,
  });

  factory Payslip.fromJson(Map<String, dynamic> json) => Payslip(
    id: _string(json['id']) ?? '',
    month: _int(json['month']) ?? 1,
    year: _int(json['year']) ?? 2000,
    presentDays: _int(json['presentDays']) ?? 0,
    absentDays: _int(json['absentDays']) ?? 0,
    leaveDays: _int(json['leaveDays']) ?? 0,
    workedHours: _double(json['workedHours']) ?? 0,
    overtimeHours: _double(json['overtimeHours']) ?? 0,
    lateMinutes: _int(json['lateMinutes']) ?? 0,
    baseSalary: _int(json['baseSalary']) ?? 0,
    overtimePay: _int(json['overtimePay']) ?? 0,
    absenceDeduction: _int(json['absenceDeduction']) ?? 0,
    lateDeduction: _int(json['lateDeduction']) ?? 0,
    insuranceEmployee: _int(json['insuranceEmployee']) ?? 0,
    incomeTax: _int(json['incomeTax']) ?? 0,
    martyrsFund: _int(json['martyrsFund']) ?? 0,
    statutoryCompanyPaid: _int(json['statutoryCompanyPaid']) ?? 0,
    grossAdditions: _int(json['grossAdditions']) ?? 0,
    grossDeductions: _int(json['grossDeductions']) ?? 0,
    ruleDeductions: _int(json['ruleDeductions']) ?? 0,
    ruleIncentives: _int(json['ruleIncentives']) ?? 0,
    netAmount: _int(json['netAmount']) ?? 0,
  );

  final String id;
  final int month;
  final int year;
  final int presentDays;
  final int absentDays;
  final int leaveDays;
  final double workedHours;
  final double overtimeHours;
  final int lateMinutes;
  final int baseSalary;
  final int overtimePay;
  final int absenceDeduction;
  final int lateDeduction;
  final int insuranceEmployee;
  final int incomeTax;
  final int martyrsFund;

  /// Insurance/tax the company paid on the employee's behalf (not deducted).
  final int statutoryCompanyPaid;
  final int grossAdditions;
  final int grossDeductions;
  final int ruleDeductions;
  final int ruleIncentives;
  final int netAmount;
}

/// One entry of `GET /api/mobile/me/updates`.
class UpdateItem {
  const UpdateItem({
    required this.id,
    required this.kind,
    required this.status,
    this.at,
    this.title,
    this.body,
    this.date,
    this.amount,
    this.minutes,
    this.taskId,
    this.team = false,
  });

  factory UpdateItem.fromJson(Map<String, dynamic> json) => UpdateItem(
    id: _string(json['id']) ?? '',
    kind: _string(json['kind']) ?? '',
    status: _string(json['status']) ?? '',
    at: _date(json['at']),
    title: _string(json['title']),
    body: _string(json['body']),
    date: _date(json['date']),
    amount: _int(json['amount']),
    minutes: _int(json['minutes']),
    taskId: _string(json['taskId']),
    team: json['team'] == true,
  );

  /// Tasks: which one, and whether the reader manages it.
  final String? taskId;
  final bool team;

  final String id;
  final String kind;
  final String status;
  final DateTime? at;
  final String? title;
  final String? body;
  final DateTime? date;
  final int? amount;
  final int? minutes;
}
