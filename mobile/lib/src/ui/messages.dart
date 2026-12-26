import 'package:intl/intl.dart';

import '../../l10n/app_localizations.dart';
import '../api/api_client.dart';
import '../api/models.dart';
import '../clock/clock_service.dart';
import '../clock/location_service.dart';

/// Turns any error from the API, location or verification layers into a
/// message for the employee, in the current language.
String errorMessage(AppLocalizations l, Object error) {
  if (error is MockLocationException) return l.mockLocationBody;
  if (error is LocationException) return locationMessage(l, error.failure);
  if (error is ClockVerificationException) {
    return error.code == 'INTEGRITY_UNAVAILABLE'
        ? l.errIntegrityUnavailable
        : l.errVerificationUnavailable;
  }
  if (error is ApiException) return apiErrorMessage(l, error);
  return l.errUnknown('APP');
}

String locationMessage(AppLocalizations l, LocationFailure failure) {
  switch (failure) {
    case LocationFailure.serviceDisabled:
      return l.locServiceOff;
    case LocationFailure.permissionDenied:
      return l.locPermissionDenied;
    case LocationFailure.permissionDeniedForever:
      return l.locPermissionDeniedForever;
    case LocationFailure.reducedAccuracy:
      return l.locReducedAccuracy;
    case LocationFailure.timeout:
      return l.locTimeout;
  }
}

/// The server's error code, or null for other failures.
String? errorCode(Object error) => error is ApiException ? error.code : null;

String apiErrorMessage(AppLocalizations l, ApiException error) {
  switch (error.code) {
    case ApiException.networkError:
      return l.errNetwork;
    case 'OFFLINE_TOO_OLD':
      return l.errorOfflineTooOld;
    case 'OFFLINE_OUT_OF_ORDER':
      return l.errorOfflineOutOfOrder;
    case 'OFFLINE_TIME_INVALID':
      return l.errorOfflineTimeInvalid;
    case 'INVALID_CREDENTIALS':
      return l.errInvalidCredentials;
    case 'NO_APP_ACCESS':
      return l.errNoAppAccess;
    case 'WORKSPACE_REQUIRED':
      return l.errWorkspaceRequired;
    case 'PHONE_UNAVAILABLE':
      return l.errPhoneUnavailable;
    case 'PHONE_INVALID':
      return l.errPhoneInvalid;
    case 'PHONE_WAIT':
      return l.errPhoneWait;
    case 'PHONE_CODE_INVALID':
      return l.errPhoneCodeInvalid;
    case 'PHONE_EXPIRED':
      return l.errPhoneExpired;
    case 'SUBSCRIPTION_INACTIVE':
      return l.errSubscriptionInactive;
    case 'UNAUTHORIZED':
      return l.errSessionExpired;
    case 'ALREADY_CLOCKED_IN':
      return l.errAlreadyClockedIn;
    case 'USE_YOUR_PHONE':
      return l.errUseYourPhone;
    case 'DEVICE_OF_COLLEAGUE':
      return l.errDeviceOfColleague;
    case 'DEVICE_CHANGED':
      return l.errDeviceChanged;
    case 'DEVICE_ID_REQUIRED':
      return l.errDeviceUnknown;
    case 'SUSPENDED':
      return l.errSuspended;
    case 'WAITING_FOR_OTHER':
      return l.errTaskWaiting;
    case 'CLOCK_IN_REQUIRED':
      return l.errClockInRequired;
    case 'NO_SCHEDULE':
      return switch (error.body?['dayType']) {
        DayType.holiday => l.errNoScheduleHoliday,
        DayType.dayOff => l.errNoScheduleDayOff,
        _ => l.errNoSchedule,
      };
    case 'MOBILE_CLOCK_DISABLED':
      return l.errMobileClockDisabled;
    case 'VERIFICATION_REQUIRED':
      return l.errVerificationRequired;
    case 'VERIFICATION_PROVIDER_UNAVAILABLE':
    case 'VERIFICATION_PROVIDER_MISCONFIGURED':
    case 'VERIFICATION_PROVIDER_INVALID_RESPONSE':
    case 'VERIFICATION_NOT_SUPPORTED':
      return l.errVerificationUnavailable;
    case 'VERIFICATION_PROVIDER_FAILED':
    case 'VERIFICATION_CHALLENGE_INVALID':
    case 'VERIFICATION_CHALLENGE_ALREADY_USED':
      return l.errVerificationFailed;
    case 'VERIFICATION_CHALLENGE_EXPIRED':
      return l.errChallengeExpired;
    case 'INVALID_REQUEST':
      return l.errInvalidRequest;
    case 'INSUFFICIENT_LEAVE_BALANCE':
      return l.errInsufficientBalance;
    case 'WORKED_DURING_LEAVE':
      return l.errWorkedDuringLeave;
    case 'NO_OPEN_CLOCK_IN':
      return l.errNoOpenClockIn;
    case 'TIME_BEFORE_CLOCK_IN':
      return l.errTimeBeforeClockIn;
    case 'TIME_IN_FUTURE':
      return l.errTimeInFuture;
    case 'TOO_LONG':
      return l.errTooLong;
    case 'ALREADY_REQUESTED':
      return l.errAlreadyRequested;
    case 'DOCUMENT_REQUIRED':
      return l.errDocumentRequired;
    case 'FILE_TOO_LARGE':
      return l.docTooLarge;
    case 'FILE_TYPE_NOT_ALLOWED':
      return l.errFileType;
    case 'OVERLAPPING_LEAVE_REQUEST':
      return l.errOverlappingLeave;
    case 'LEAVE_FEATURE_UNAVAILABLE':
      return l.errLeaveUnavailable;
    case 'LEAVE_TYPE_NOT_FOUND':
      return l.errLeaveTypeNotFound;
    case 'INVALID_DATE_RANGE':
    case 'INVALID_LEAVE_REQUEST':
      return l.errInvalidDateRange;
    case 'ONLY_PUBLIC_HOLIDAYS':
      return l.errOnlyPublicHolidays;
    case 'INVALID_DATE':
    case 'END_BEFORE_START':
    case 'MISSION_TOO_LONG':
    case 'MISSION_TOO_OLD':
    case 'MISSION_TOO_FAR_AHEAD':
    case 'OVERLAPPING_MISSION':
    case 'NOT_CANCELLABLE':
      return missionCodeMessage(l, error.code)!;
    case 'ADVANCES_FEATURE_UNAVAILABLE':
      return l.errAdvancesUnavailable;
    case 'INVALID_ADVANCE_REQUEST':
      return l.errInvalidAdvance;
    case 'ADVANCE_ABOVE_LIMIT':
      final max = error.body?['maxAmount'];
      if (max is! num) return l.errAdvanceAboveSalary;
      if (max <= 0) return l.advancesNoneAvailable;
      return l.errAdvanceAboveLimit(formatMoney(l, max.round()));
    case 'OVERTIME_NO_DAY':
      return l.errOvertimeNoDay;
    case 'OVERTIME_BELOW_MINIMUM':
      return l.errOvertimeBelowMinimum;
    case 'OVERTIME_DUPLICATE':
      return l.errOvertimeDuplicate;
    case 'OVERTIME_PUNCH_UNDER_REVIEW':
      return l.errOvertimeReview;
    case 'OVERTIME_OFF':
      return l.errOvertimeOff;
    case 'SHIFT_STARTED':
    case 'SHIFT_HAS_PUNCHES':
      return l.errSwapStarted;
    case 'COLLEAGUE_BUSY':
      return l.errSwapBusy;
    case 'YOU_ARE_BUSY':
      return l.errSwapYouBusy;
    case 'ALREADY_ASKED':
      return l.errSwapAlreadyAsked;
    case 'OTHER_BRANCH':
      return l.errSwapOtherBranch;
    case 'PAYROLL_BUSY':
      return l.localeName.startsWith('ar')
          ? 'تجري الآن مراجعة الرواتب أو حفظ الحضور. حدّث الصفحة وحاول مرة أخرى.'
          : 'Payroll is being reviewed or attendance is being saved. Refresh and try again.';
    case 'OVERTIME_DATE_INVALID':
      return l.localeName.startsWith('ar')
          ? 'طلب العمل الإضافي بلا تاريخ عمل. ارفض الطلب واطلب التاريخ الفعلي.'
          : 'The overtime request has no work date. Reject it and ask for the actual date.';
    case 'ADVANCE_MONTH_CLOSED':
      return l.localeName.startsWith('ar')
          ? 'شهر خصم السلفة معتمد أو مقفل. اطلب من مسؤول الرواتب تحديد شهر مفتوح أو إعادة فتح المسير المعتمد.'
          : 'The deduction month is approved or locked. Ask payroll to choose an open month or reopen the approved run.';
    case 'PERIOD_CLOSED':
      return l.localeName.startsWith('ar')
          ? 'مسير الرواتب لهذه التواريخ معتمد أو مقفل. اطلب من مسؤول الرواتب مراجعته قبل تعديل الحضور.'
          : 'Payroll for these dates is approved or locked. Ask payroll to review it before changing attendance.';
    case 'CLOCK_FIX_INVALID':
      return l.localeName.startsWith('ar')
          ? 'تاريخ البصمة أو وقتها ناقص أو غير صحيح. ارفض الطلب واطلب من الموظف إرسال الوقت الفعلي.'
          : 'The punch date or time is missing or invalid. Reject the request and ask the employee to submit the actual time.';
    case 'CLOCK_FIX_FUTURE':
      return l.localeName.startsWith('ar')
          ? 'وقت البصمة المطلوب في المستقبل. راجع الوقت واطلب تصحيح الطلب.'
          : 'The requested punch is in the future. Check the time and ask for a corrected request.';
    case 'CLOCK_FIX_ALREADY_RECORDED':
      return l.localeName.startsWith('ar')
          ? 'البصمة المطلوبة مسجلة بالفعل. راجع الحضور وارفض الطلب المكرر.'
          : 'The requested punch is already recorded. Review attendance and reject the duplicate request.';
    case 'CLOCK_FIX_TOO_LONG':
      return l.localeName.startsWith('ar')
          ? 'الوقت المطلوب يتجاوز أقصى مدة وردية للشركة. راجع وقت الحضور والانصراف.'
          : 'The requested time exceeds the company\'s maximum shift length. Review the clock-in/out times.';
    case 'CLOCK_FIX_NO_IN':
      return l.localeName.startsWith('ar')
          ? 'لا توجد بصمة حضور سابقة صالحة. صحح الحضور أولًا.'
          : 'No valid preceding clock-in is recorded. Correct the clock-in first.';
    case 'CLOCK_FIX_CHANGED':
      return l.localeName.startsWith('ar')
          ? 'تغيّر الحضور أثناء الحفظ. حدّث الصفحة وراجع الطلب مرة أخرى.'
          : 'Attendance changed while saving. Refresh and review the request again.';
    case 'NOT_PENDING':
      return l.errSwapNotPending;
    default:
      return l.errUnknown(error.code);
  }
}

/// Errors of the missions endpoints. `NOT_FOUND` there means the mission is
/// gone (elsewhere it is a missing route, so it is only mapped here).
String missionErrorMessage(AppLocalizations l, Object error) {
  if (error is ApiException && error.code == 'NOT_FOUND') {
    return l.errMissionNotFound;
  }
  return errorMessage(l, error);
}

/// Message for a mission error code from the server or from
/// [missionDateError]; null for other codes.
String? missionCodeMessage(AppLocalizations l, String code) => switch (code) {
  'INVALID_DATE' => l.errMissionInvalidDate,
  'END_BEFORE_START' => l.errMissionEndBeforeStart,
  'MISSION_TOO_LONG' => l.errMissionTooLong,
  'MISSION_TOO_OLD' => l.errMissionTooOld,
  'MISSION_TOO_FAR_AHEAD' => l.errMissionTooFarAhead,
  'OVERLAPPING_MISSION' => l.errOverlappingMission,
  'NOT_CANCELLABLE' => l.errMissionNotCancellable,
  _ => null,
};

String missionStatusLabel(AppLocalizations l, String status) {
  switch (status) {
    case MissionStatus.pending:
      return l.missionPending;
    case MissionStatus.approved:
      return l.missionApproved;
    case MissionStatus.rejected:
      return l.missionRejected;
    case MissionStatus.cancelled:
      return l.missionCancelled;
    default:
      return status;
  }
}

/// What the day type of a punch means for the employee, or null on a normal
/// working day.
String? dayTypeMessage(
  AppLocalizations l, {
  required String? dayType,
  required bool restDayWork,
}) => switch (dayType) {
  DayType.holiday => restDayWork ? l.dayTypeHolidayWork : l.dayTypeHoliday,
  DayType.dayOff => restDayWork ? l.dayTypeDayOffWork : l.dayTypeDayOff,
  _ => null,
};

/// The trust engine's reasons are English sentences
/// (src/lib/attendance/trust-engine.ts); translate the ones employees see
/// most and fall back to the server text.
String trustReason(AppLocalizations l, String reason) {
  final lower = reason.toLowerCase();
  if (lower.contains('outside the configured geofence')) {
    return l.reasonOutsideGeofence;
  }
  if (lower.contains('mock-location')) return l.reasonMockLocation;
  if (lower.startsWith('gps accuracy')) return l.reasonWeakGps;
  if (lower.contains('device integrity verification is required')) {
    return l.reasonDeviceIntegrityRequired;
  }
  if (lower.contains('device integrity verification failed')) {
    return l.reasonDeviceIntegrityFailed;
  }
  return reason;
}

String punchStatusLabel(AppLocalizations l, String status) {
  switch (status) {
    case PunchStatus.accepted:
      return l.statusAccepted;
    case PunchStatus.needsApproval:
      return l.statusNeedsApproval;
    case PunchStatus.rejected:
      return l.statusRejected;
    default:
      return status;
  }
}

String leaveStatusLabel(AppLocalizations l, String status) {
  switch (status) {
    case 'PENDING':
      return l.leavePending;
    case 'APPROVED':
      return l.leaveApproved;
    case 'REJECTED':
      return l.leaveRejected;
    case 'CANCELLED':
      return l.leaveCancelled;
    default:
      return status;
  }
}

String advanceStatusLabel(AppLocalizations l, String status) {
  switch (status) {
    case AdvanceStatus.pending:
      return l.advancePending;
    case AdvanceStatus.approved:
      return l.advanceApproved;
    case AdvanceStatus.rejected:
      return l.advanceRejected;
    case AdvanceStatus.cancelled:
      return l.advanceCancelled;
    case AdvanceStatus.deducted:
      return l.advanceDeducted;
    default:
      return status;
  }
}

/// Whole pounds with the currency: "1,500 ج.م" / "1,500 EGP".
String formatMoney(AppLocalizations l, int amount, [String currency = 'EGP']) {
  final number = NumberFormat.decimalPattern(l.localeName).format(amount);
  return l.moneyAmount(number, currency == 'EGP' ? l.currencyEgp : currency);
}

/// "January 2027" / "يناير 2027".
String formatMonth(String locale, DateTime? value) =>
    value == null ? '—' : DateFormat.yMMMM(locale).format(value);

/// Reads a typed amount, accepting Arabic-Indic digits and thousands
/// separators. Null when it is not a whole number.
int? parseWholeAmount(String text) {
  final buffer = StringBuffer();
  for (final rune in text.trim().runes) {
    if (rune >= 0x30 && rune <= 0x39) {
      buffer.writeCharCode(rune);
    } else if (rune >= 0x0660 && rune <= 0x0669) {
      buffer.writeCharCode(rune - 0x0660 + 0x30); // ٠–٩
    } else if (rune >= 0x06F0 && rune <= 0x06F9) {
      buffer.writeCharCode(rune - 0x06F0 + 0x30); // ۰–۹
    } else if (rune == 0x2C || rune == 0x066C || rune == 0x20) {
      continue; // , ٬ and spaces between thousands
    } else {
      return null;
    }
  }
  return buffer.isEmpty ? null : int.tryParse(buffer.toString());
}

String formatTime(String locale, DateTime? value) =>
    value == null ? '—' : DateFormat.jm(locale).format(value);

String formatDate(String locale, DateTime? value) =>
    value == null ? '—' : DateFormat.MMMEd(locale).format(value);

String formatDateTime(String locale, DateTime? value) => value == null
    ? '—'
    : '${DateFormat.MMMd(locale).format(value)}${locale.startsWith('ar') ? '، ' : ', '}${DateFormat.jm(locale).format(value)}';

/// 2.0 -> "2", 1.5 -> "1.5".
String formatDays(double value) => value == value.roundToDouble()
    ? value.toInt().toString()
    : value.toStringAsFixed(1);

/// Short weekday name ("Mon", "الإثنين").
String formatWeekday(String locale, DateTime value) =>
    DateFormat.E(locale).format(value);

/// "21 September 2026".
String formatLongDate(String locale, DateTime value) =>
    DateFormat.yMMMMd(locale).format(value);
