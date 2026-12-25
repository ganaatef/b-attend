// ignore: unused_import
import 'package:intl/intl.dart' as intl;
import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for English (`en`).
class AppLocalizationsEn extends AppLocalizations {
  AppLocalizationsEn([String locale = 'en']) : super(locale);

  @override
  String get appTitle => 'TeamLano';

  @override
  String get legalPrivacy => 'Privacy policy';

  @override
  String get legalDataRequests => 'Personal data requests';

  @override
  String get legalLinkFailed => 'Could not open the page. Please try again.';

  @override
  String get switchLanguage => 'العربية';

  @override
  String get loginTitle => 'Sign in';

  @override
  String get loginSubtitle =>
      'Use the email and password your company gave you.';

  @override
  String get email => 'Email';

  @override
  String get password => 'Password';

  @override
  String get workspaceCode => 'Company workspace code';

  @override
  String get workspaceHint => 'Ask HR for your company code';

  @override
  String get haveWorkspaceCode => 'I have a company workspace code';

  @override
  String get signIn => 'Sign in';

  @override
  String get signOut => 'Sign out';

  @override
  String get signOutConfirm => 'Sign out of TeamLano?';

  @override
  String get cancel => 'Cancel';

  @override
  String get ok => 'OK';

  @override
  String get retry => 'Try again';

  @override
  String get fieldRequired => 'Required';

  @override
  String get invalidEmail => 'Enter a valid email';

  @override
  String get errInvalidCredentials => 'Wrong email or password.';

  @override
  String get errWorkspaceRequired =>
      'This email belongs to more than one company. Enter your company workspace code.';

  @override
  String get errSubscriptionInactive =>
      'Your company\'s TeamLano subscription is not active. Please contact HR.';

  @override
  String get errSessionExpired => 'Your session ended. Please sign in again.';

  @override
  String get errNetwork =>
      'No connection to the server. Check your internet and try again.';

  @override
  String errUnknown(String code) {
    return 'Something went wrong ($code). Please try again.';
  }

  @override
  String get navHome => 'Home';

  @override
  String get navHistory => 'History';

  @override
  String get navRequests => 'Requests';

  @override
  String hello(String name) {
    return 'Hello, $name';
  }

  @override
  String get todayShift => 'Today\'s shift';

  @override
  String get noShiftToday => 'No shift scheduled today';

  @override
  String shiftTime(String start, String end) {
    return '$start – $end';
  }

  @override
  String get upcomingShifts => 'Upcoming shifts';

  @override
  String get noUpcomingShifts => 'No upcoming shifts';

  @override
  String get scheduleOff => 'Day off';

  @override
  String get scheduleLeave => 'On leave';

  @override
  String get statusClockedIn => 'You are clocked in';

  @override
  String get statusClockedOut => 'You are not clocked in';

  @override
  String lastPunchAt(String time) {
    return 'Last punch: $time';
  }

  @override
  String get clockIn => 'Clock in';

  @override
  String get clockOut => 'Clock out';

  @override
  String get mobileClockDisabledBanner =>
      'Your company has turned off clocking in from the app.';

  @override
  String get stageLocating => 'Getting your precise location…';

  @override
  String get stageVerifying => 'Verifying this device…';

  @override
  String get stageSending => 'Recording…';

  @override
  String get locServiceOff =>
      'Location is turned off. Turn on location (GPS) and try again.';

  @override
  String get locPermissionDenied =>
      'TeamLano needs location permission to record attendance.';

  @override
  String get locPermissionDeniedForever =>
      'Location permission is blocked. Allow it from the app settings.';

  @override
  String get locReducedAccuracy =>
      'Precise location is off. Allow precise location for TeamLano in settings.';

  @override
  String get locTimeout =>
      'Couldn\'t get a GPS fix. Move near a window or outdoors and try again.';

  @override
  String get openSettings => 'Open settings';

  @override
  String get mockLocationTitle => 'Fake location detected';

  @override
  String get mockLocationBody =>
      'Your phone is reporting a fake (mock) location. Turn off any fake-GPS app and developer mock location, then try again. Attendance was not recorded.';

  @override
  String get resultAcceptedTitle => 'Attendance recorded';

  @override
  String get resultReviewTitle => 'Sent to your manager for review';

  @override
  String get resultRejectedTitle => 'Attendance rejected';

  @override
  String resultClockIn(String time) {
    return 'Clock in at $time';
  }

  @override
  String resultClockOut(String time) {
    return 'Clock out at $time';
  }

  @override
  String resultDistance(int meters) {
    return 'Distance from your branch: $meters m';
  }

  @override
  String get resultOutsideGeofence => 'You are outside your branch area.';

  @override
  String get resultReasons => 'Why';

  @override
  String get reasonOutsideGeofence => 'Location is outside your branch area';

  @override
  String get reasonMockLocation => 'A fake (mock) location was detected';

  @override
  String get reasonWeakGps => 'GPS accuracy was weak';

  @override
  String get reasonDeviceIntegrityFailed => 'Device verification failed';

  @override
  String get reasonDeviceIntegrityRequired =>
      'Device verification is required but was not completed';

  @override
  String get errAlreadyClockedIn => 'You are already clocked in.';

  @override
  String get errClockInRequired => 'You need to clock in first.';

  @override
  String get errNoSchedule =>
      'You have no shift today. Ask your manager to add one.';

  @override
  String get errMobileClockDisabled =>
      'Clocking in from the app is turned off for you.';

  @override
  String get errVerificationRequired =>
      'Your company requires device verification for every punch.';

  @override
  String get errVerificationUnavailable =>
      'Attendance verification is temporarily unavailable. Please try again later or contact HR.';

  @override
  String get errVerificationFailed =>
      'Device verification could not be completed. Please try again.';

  @override
  String get errChallengeExpired =>
      'The verification took too long. Please try again.';

  @override
  String get errIntegrityUnavailable =>
      'This phone could not be verified with Google Play. Install the app from Google Play and keep Google Play services up to date.';

  @override
  String get errInvalidRequest =>
      'The app sent an invalid request. Please update the app.';

  @override
  String get historyTitle => 'Recent punches';

  @override
  String get noPunches => 'No punches yet';

  @override
  String get punchClockIn => 'Clock in';

  @override
  String get punchClockOut => 'Clock out';

  @override
  String get statusAccepted => 'Accepted';

  @override
  String get statusNeedsApproval => 'Pending review';

  @override
  String get statusRejected => 'Rejected';

  @override
  String get balancesTitle => 'Leave balances';

  @override
  String balanceRemaining(String remaining, String total) {
    return '$remaining of $total days left';
  }

  @override
  String get myRequests => 'My leave requests';

  @override
  String get noRequests => 'No leave requests yet';

  @override
  String get newLeaveRequest => 'New leave request';

  @override
  String get leaveType => 'Leave type';

  @override
  String get leaveDates => 'Dates';

  @override
  String get pickDates => 'Choose dates';

  @override
  String get leaveReason => 'Reason (optional)';

  @override
  String get submit => 'Submit';

  @override
  String daysCount(num count) {
    final intl.NumberFormat countNumberFormat = intl.NumberFormat.compact(
      locale: localeName,
    );
    final String countString = countNumberFormat.format(count);

    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$countString days',
      two: '2 days',
      one: '1 day',
    );
    return '$_temp0';
  }

  @override
  String get leavePending => 'Pending';

  @override
  String get leaveApproved => 'Approved';

  @override
  String get leaveRejected => 'Rejected';

  @override
  String get leaveCancelled => 'Cancelled';

  @override
  String get requestSubmitted => 'Leave request sent';

  @override
  String get noLeaveTypes => 'Your company hasn\'t set up leave types yet.';

  @override
  String get errInsufficientBalance =>
      'You don\'t have enough leave balance for these days.';

  @override
  String get errOverlappingLeave =>
      'You already have a leave request on these days.';

  @override
  String get errLeaveUnavailable =>
      'Leave requests are not enabled for your company.';

  @override
  String get errLeaveTypeNotFound => 'This leave type is no longer available.';

  @override
  String get errInvalidDateRange =>
      'Check the dates: the end date must be on or after the start date.';

  @override
  String get navAdvances => 'Advances';

  @override
  String get currencyEgp => 'EGP';

  @override
  String moneyAmount(String amount, String currency) {
    return '$amount $currency';
  }

  @override
  String get advancesAvailableTitle => 'You can request up to';

  @override
  String get advancesNoLimit => 'Your company reviews each request.';

  @override
  String advancesOutstanding(String amount) {
    return 'Not yet deducted from your salary: $amount';
  }

  @override
  String get advancesNoneAvailable =>
      'You can\'t request a new advance until your current advances are deducted from your salary.';

  @override
  String get myAdvances => 'My advances';

  @override
  String get noAdvances => 'No advance requests yet';

  @override
  String get newAdvance => 'Request an advance';

  @override
  String get advanceAmount => 'Amount';

  @override
  String get advanceAmountHelper => 'Whole Egyptian pounds, no piasters';

  @override
  String advanceMaxHint(String amount) {
    return 'Available to you: $amount';
  }

  @override
  String get advanceReason => 'Reason (optional)';

  @override
  String advanceRequestedOn(String date) {
    return 'Requested $date';
  }

  @override
  String advanceDeductIn(String month) {
    return 'To be deducted from $month payroll';
  }

  @override
  String advanceDeductedIn(String month) {
    return 'Deducted from $month payroll';
  }

  @override
  String advanceDecisionNote(String note) {
    return 'HR note: $note';
  }

  @override
  String get advancePending => 'Pending';

  @override
  String get advanceApproved => 'Approved';

  @override
  String get advanceRejected => 'Rejected';

  @override
  String get advanceCancelled => 'Cancelled';

  @override
  String get advanceDeducted => 'Deducted';

  @override
  String get advanceSubmitted => 'Advance request sent';

  @override
  String get errAdvanceAmountInvalid => 'Enter a whole amount above zero.';

  @override
  String get errAdvanceAmountTooLarge => 'This amount is too large.';

  @override
  String errAdvanceAboveLimit(String amount) {
    return 'The most you can request right now is $amount.';
  }

  @override
  String get errAdvanceAboveSalary =>
      'This amount is more than your monthly salary allows.';

  @override
  String get errAdvancesUnavailable =>
      'Salary advances are not enabled for your company.';

  @override
  String get errInvalidAdvance =>
      'Check the amount: it must be a whole number of pounds above zero.';

  @override
  String get errOnlyPublicHolidays =>
      'Every day you picked is a public holiday, so you don\'t need leave for them.';

  @override
  String get navMissions => 'Missions';

  @override
  String get missionsIntro =>
      'A mission lets you clock in away from your branch on the days your manager approves.';

  @override
  String get myMissions => 'My missions';

  @override
  String get noMissions => 'No mission requests yet';

  @override
  String get newMission => 'Request a mission';

  @override
  String missionStartDate(String date) {
    return 'Date: $date';
  }

  @override
  String missionEndDate(String date) {
    return 'Until: $date';
  }

  @override
  String get missionAddEndDate => 'Add an end date (more than one day)';

  @override
  String get missionRemoveEndDate => 'Remove the end date';

  @override
  String get missionReason => 'Reason';

  @override
  String get missionReasonHint => 'e.g. Visiting a client in Maadi';

  @override
  String get missionLocation => 'Place (optional)';

  @override
  String missionDecisionNote(String note) {
    return 'Manager\'s note: $note';
  }

  @override
  String get missionPending => 'Pending';

  @override
  String get missionApproved => 'Approved';

  @override
  String get missionRejected => 'Rejected';

  @override
  String get missionCancelled => 'Cancelled';

  @override
  String get missionCancel => 'Cancel mission';

  @override
  String get missionCancelConfirm => 'Cancel this mission request?';

  @override
  String get missionKeep => 'Keep it';

  @override
  String get missionCancelledNotice => 'Mission cancelled';

  @override
  String get missionSubmitted => 'Mission request sent to your manager';

  @override
  String get missionTodayTitle => 'Approved mission today';

  @override
  String get missionTodayBody =>
      'You can clock in from outside your branch today.';

  @override
  String missionTodayPlace(String place) {
    return 'Place: $place';
  }

  @override
  String get errMissionReasonShort => 'Write at least 3 characters.';

  @override
  String get errMissionInvalidDate => 'This date is not valid.';

  @override
  String get errMissionEndBeforeStart =>
      'The end date must be on or after the start date.';

  @override
  String get errMissionTooLong => 'A mission can be at most 31 days.';

  @override
  String get errMissionTooOld => 'A mission can start at most 7 days ago.';

  @override
  String get errMissionTooFarAhead =>
      'A mission can start at most 90 days from today.';

  @override
  String get errOverlappingMission =>
      'You already have a mission on these days.';

  @override
  String get errMissionNotFound => 'This mission no longer exists.';

  @override
  String get errMissionNotCancellable =>
      'This mission can no longer be cancelled.';

  @override
  String get outsideWorkAreaTitle => 'You\'re outside the work area';

  @override
  String get outsideWorkAreaBody =>
      'You have no approved mission today. If you\'re working away from the branch, request a mission so your manager can approve it.';

  @override
  String get resultOnMission => 'Recorded on your approved mission.';

  @override
  String get resultAtOtherBranch => 'Recorded at a branch other than yours.';

  @override
  String get dayTypeHoliday => 'Today is a public holiday.';

  @override
  String get dayTypeDayOff => 'Today is your day off.';

  @override
  String get dayTypeHolidayWork =>
      'Today is a public holiday — clocking in counts as work on a public holiday.';

  @override
  String get dayTypeDayOffWork =>
      'Today is your day off — clocking in counts as work on a day off.';

  @override
  String get errNoScheduleHoliday =>
      'Today is a public holiday, and clocking in isn\'t open to you today. If you were asked to work, ask your manager to add a shift.';

  @override
  String get errNoScheduleDayOff =>
      'Today is your day off, and clocking in isn\'t open to you today. If you were asked to work, ask your manager to add a shift.';

  @override
  String get nowLabel => 'Now';

  @override
  String get geofenceMapLabel => 'Branch area';

  @override
  String geofenceInside(String time) {
    return 'Inside the branch area at your $time punch';
  }

  @override
  String geofenceOutside(String time) {
    return 'Outside the branch area at your $time punch';
  }

  @override
  String get geofenceUnknown => 'Your location is checked when you clock';

  @override
  String get loginUsePhone => 'Sign in by phone';

  @override
  String get loginUsePassword => 'Use email and password instead';

  @override
  String get loginPhoneNumber => 'Mobile number';

  @override
  String get loginSendCode => 'Send verification code';

  @override
  String get loginCode => 'Verification code';

  @override
  String get loginCodeInstructions =>
      'Enter the code sent to your mobile number.';

  @override
  String get loginVerifyCode => 'Verify code';

  @override
  String get loginResendCode => 'Send another code';

  @override
  String loginResendAfter(int seconds) {
    return 'Send again in $seconds s';
  }

  @override
  String get loginChangeNumber => 'Change mobile number';

  @override
  String get loginChooseWorkspace => 'Choose your workspace';

  @override
  String get errPhoneUnavailable =>
      'Phone sign-in is unavailable. Use email and password.';

  @override
  String get errPhoneInvalid =>
      'Enter a valid mobile number. Outside Egypt, include the country code, e.g. +966.';

  @override
  String get errPhoneWait => 'Please wait before requesting another code.';

  @override
  String get errPhoneCodeInvalid => 'Enter the correct six-digit code.';

  @override
  String get errPhoneExpired =>
      'The code or sign-in session expired. Request a new code.';

  @override
  String get homeConfirmedPunch => 'Last confirmed attendance';

  @override
  String get homeNoConfirmedPunch => 'No confirmed attendance shown';

  @override
  String get homeAttemptRejected => 'Latest attempt rejected';

  @override
  String get homeAttemptReview => 'Latest attempt under review';

  @override
  String get homeAttemptUnconfirmed => 'Latest attempt not confirmed';

  @override
  String get loginPilotUseEmail => 'Use email and password';

  @override
  String get loginPilotUseMobile => 'Use mobile number and password';

  @override
  String get loginPilotFirstSignIn =>
      'First sign-in: replace the temporary password before continuing.';

  @override
  String get loginPilotNewPassword => 'New password';

  @override
  String get loginPilotPasswordRequirements =>
      'Choose at least 6 characters with a letter and a digit (0–9).';

  @override
  String get loginPilotPasswordExpired =>
      'The temporary password expired. Ask your company owner for a new one.';

  @override
  String get loginPilotMobileSubtitle =>
      'Enter the mobile number and password from your company.';

  @override
  String get loginPilotInvalidCredentials =>
      'The mobile number or password is incorrect.';

  @override
  String get navAttendance => 'Attendance';

  @override
  String get navSchedule => 'Schedule';

  @override
  String get navProfile => 'Account';

  @override
  String get requestsLeave => 'Leave';

  @override
  String get monthSummaryTitle => 'This month';

  @override
  String get prevMonth => 'Previous month';

  @override
  String get nextMonth => 'Next month';

  @override
  String get statDaysWorked => 'Days worked';

  @override
  String get statLate => 'Late';

  @override
  String get statAbsent => 'Absent';

  @override
  String get statHours => 'Hours worked';

  @override
  String get statOvertime => 'Overtime';

  @override
  String get statEarlyLeave => 'Left early';

  @override
  String get statLeaveDays => 'Leave days';

  @override
  String get statMissingOut => 'No clock-out';

  @override
  String lateTimes(int count, int minutes) {
    return '$count times · $minutes min';
  }

  @override
  String hoursValue(String hours) {
    return '$hours h';
  }

  @override
  String minutesValue(int minutes) {
    return '$minutes min';
  }

  @override
  String get daysTitle => 'Day by day';

  @override
  String get noDaysThisMonth => 'No attendance recorded this month yet.';

  @override
  String get pendingReview => 'Pending review';

  @override
  String get recentPunchesButton => 'Latest punches';

  @override
  String get dayOn_ON_TIME => 'On time';

  @override
  String get dayOn_LATE => 'Late';

  @override
  String get dayOn_ABSENT => 'Absent';

  @override
  String get dayOn_EARLY_LEAVE => 'Left early';

  @override
  String get dayOn_LATE_AND_EARLY_LEAVE => 'Late & left early';

  @override
  String get dayOn_OVERTIME => 'Overtime';

  @override
  String get dayOn_MISSING_CLOCK_OUT => 'No clock-out';

  @override
  String get dayOn_OUTSIDE_GEOFENCE => 'Outside area';

  @override
  String get dayOn_NO_SCHEDULE => 'No shift';

  @override
  String get dayOn_PENDING_APPROVAL => 'Pending approval';

  @override
  String get dayOn_OFF => 'Day off';

  @override
  String get dayOn_LEAVE => 'Leave';

  @override
  String get dayOn_REST_DAY_WORK => 'Worked on day off';

  @override
  String get dayOn_HOLIDAY => 'Holiday';

  @override
  String get dayOn_HOLIDAY_WORK => 'Worked on holiday';

  @override
  String get scheduleTitle => 'My schedule';

  @override
  String get noShiftsThisMonth => 'No shifts scheduled this month.';

  @override
  String get today => 'Today';

  @override
  String get shiftOff => 'Day off';

  @override
  String get shiftLeave => 'Leave';

  @override
  String get profileTitle => 'My account';

  @override
  String get profileCode => 'Employee code';

  @override
  String get profileJob => 'Job title';

  @override
  String get profileDepartment => 'Department';

  @override
  String get profileBranch => 'Branch';

  @override
  String get profileManager => 'Manager';

  @override
  String get profileCompany => 'Company';

  @override
  String get profileStartDate => 'Start date';

  @override
  String get profilePhone => 'Phone';

  @override
  String get profileEmail => 'Email';

  @override
  String get profileWorkInfo => 'Work details';

  @override
  String get profileContact => 'Contact';

  @override
  String get profileSettings => 'Settings';

  @override
  String get profileDataHint => 'To correct any of this, contact HR.';

  @override
  String get changePassword => 'Change password';

  @override
  String get currentPassword => 'Current password';

  @override
  String get newPasswordLabel => 'New password';

  @override
  String get confirmNewPassword => 'Confirm new password';

  @override
  String get passwordsDoNotMatch => 'The two passwords do not match.';

  @override
  String passwordRuleHint(int min) {
    return 'At least $min characters with a letter and a number.';
  }

  @override
  String get passwordChanged => 'Password changed.';

  @override
  String get save => 'Save';

  @override
  String get language => 'Language';

  @override
  String get errInvalidCurrentPassword => 'The current password is wrong.';

  @override
  String get errAccountLocked =>
      'Too many wrong attempts. Try again in 15 minutes.';

  @override
  String get faceCheckRequiredTitle => 'Face check is required';

  @override
  String get faceCheckRequiredBody =>
      'Your company asks for a face check when you clock in. This version of the app cannot do it yet, so clocking in may fail. Please contact HR.';

  @override
  String get myRecords => 'My records';

  @override
  String get warningsTitle => 'Warnings';

  @override
  String get trainingTitle => 'Training';

  @override
  String get assetsTitle => 'Items in my custody';

  @override
  String get payslipsTitle => 'Payslips';

  @override
  String get updatesTitle => 'Updates';

  @override
  String get noWarnings => 'No warnings. Keep it up!';

  @override
  String get noTraining => 'No training assigned to you.';

  @override
  String get noAssets => 'No company items in your custody.';

  @override
  String get noPayslips => 'No approved payslips yet.';

  @override
  String get noUpdates => 'Nothing new in the last 30 days.';

  @override
  String get featureNotInPlan =>
      'This isn\'t included in your company\'s plan.';

  @override
  String get payslipsDisabled =>
      'Your company hasn\'t turned on payslips in the app.';

  @override
  String get acknowledge => 'I have read it';

  @override
  String get acknowledged => 'Acknowledged';

  @override
  String get actionTaken => 'Action taken';

  @override
  String get warningOpen => 'Open';

  @override
  String get warningResolved => 'Resolved';

  @override
  String get severity_LOW => 'Low';

  @override
  String get severity_MEDIUM => 'Medium';

  @override
  String get severity_HIGH => 'High';

  @override
  String get severity_CRITICAL => 'Critical';

  @override
  String get warnType_ATTENDANCE => 'Attendance';

  @override
  String get warnType_BEHAVIOR => 'Behaviour';

  @override
  String get warnType_POLICY => 'Policy';

  @override
  String get warnType_SAFETY => 'Safety';

  @override
  String get warnType_CASHIER => 'Cashier';

  @override
  String get warnType_CUSTOMER_COMPLAINT => 'Customer complaint';

  @override
  String get warnType_OTHER => 'Other';

  @override
  String get training_ASSIGNED => 'Assigned';

  @override
  String get training_IN_PROGRESS => 'In progress';

  @override
  String get training_COMPLETED => 'Completed';

  @override
  String get training_OVERDUE => 'Overdue';

  @override
  String dueOn(String date) {
    return 'Due $date';
  }

  @override
  String completedOn(String date) {
    return 'Completed $date';
  }

  @override
  String scoreValue(int score) {
    return 'Score $score';
  }

  @override
  String get asset_ASSIGNED => 'With you';

  @override
  String get asset_RETURNED => 'Returned';

  @override
  String get asset_LOST => 'Lost';

  @override
  String get asset_DAMAGED => 'Damaged';

  @override
  String receivedOn(String date) {
    return 'Received $date';
  }

  @override
  String returnedOn(String date) {
    return 'Returned $date';
  }

  @override
  String get netSalary => 'Net salary';

  @override
  String get baseSalary => 'Basic salary';

  @override
  String get overtimePay => 'Overtime';

  @override
  String get otherAdditions => 'Other additions';

  @override
  String get absenceDeduction => 'Absence deduction';

  @override
  String get lateDeduction => 'Lateness deduction';

  @override
  String get insurance => 'Social insurance';

  @override
  String get incomeTax => 'Income tax';

  @override
  String get martyrsFund => 'Martyrs fund';

  @override
  String get totalDeductions => 'Total deductions';

  @override
  String payslipDays(int present, int absent, int leave) {
    return '$present days present · $absent absent · $leave leave';
  }

  @override
  String get update_LEAVE_APPROVED => 'Leave approved';

  @override
  String get update_LEAVE_REJECTED => 'Leave rejected';

  @override
  String get update_MISSION_APPROVED => 'Mission approved';

  @override
  String get update_MISSION_REJECTED => 'Mission rejected';

  @override
  String get update_ADVANCE_APPROVED => 'Advance approved';

  @override
  String get update_ADVANCE_REJECTED => 'Advance rejected';

  @override
  String get update_WARNING => 'New warning';

  @override
  String get update_TRAINING => 'New training assigned';

  @override
  String get update_ASSET => 'Item handed to you';

  @override
  String get update_OTHER => 'Request updated';

  @override
  String get update_OVERTIME_APPROVED => 'Overtime approved';

  @override
  String get update_OVERTIME_REJECTED => 'Overtime rejected';

  @override
  String get navMyRequests => 'My requests';

  @override
  String get navMore => 'More';

  @override
  String get monthTitle => 'Follow your month';

  @override
  String get monthAttendance => 'Attendance';

  @override
  String get monthAbsence => 'Absence';

  @override
  String get monthPenalties => 'Penalties';

  @override
  String get monthEstimatedDeductions => 'Estimated deductions';

  @override
  String get monthPotentialDeductions => 'Potential deductions';

  @override
  String get monthDeductionEstimateHint =>
      'Absences and penalties below are calculation indicators, not approved financial deductions. The approved payslip is the final record.';

  @override
  String get monthDeductions => 'Deductions';

  @override
  String get monthOvertime => 'Overtime';

  @override
  String get monthRestDays => 'Rest days';

  @override
  String get monthExtraDays => 'Rest-day work';

  @override
  String get monthPermissions => 'Permissions';

  @override
  String monthDays(int count) {
    return '$count days';
  }

  @override
  String monthTimes(int count) {
    return '$count times';
  }

  @override
  String monthHours(String hours) {
    return '$hours h';
  }

  @override
  String monthExpectedPay(String amount) {
    return 'Expected pay so far: $amount';
  }

  @override
  String monthIncentives(String amount) {
    return 'Incentives: $amount';
  }

  @override
  String monthPendingOvertime(int minutes) {
    return '$minutes min waiting for approval';
  }

  @override
  String monthApprovedOvertime(int minutes) {
    return '$minutes min approved';
  }

  @override
  String monthLateDays(int count) {
    return 'Late on $count days';
  }

  @override
  String get monthNothing => 'Nothing recorded this month.';

  @override
  String get monthMoneyHidden =>
      'Your company shows amounts on the payslip only.';

  @override
  String get penaltyWarning => 'Warning (no deduction)';

  @override
  String penaltyTime(int n) {
    return 'Time $n this month';
  }

  @override
  String penaltyLateMinutes(int minutes) {
    return 'Late $minutes min';
  }

  @override
  String get trigger_LATE => 'Late arrival';

  @override
  String get trigger_EARLY_LEAVE => 'Early leave';

  @override
  String get trigger_ABSENT => 'Absence';

  @override
  String get trigger_MISSING_CLOCK_OUT => 'No clock-out';

  @override
  String get trigger_WARNING => 'Warning from HR';

  @override
  String get overtimeTab => 'Overtime';

  @override
  String get overtimeOff => 'Your company does not use overtime requests.';

  @override
  String get overtimeAuto =>
      'Overtime requests open by themselves after your clock-out. You can follow them here.';

  @override
  String get overtimeCanAsk => 'Days you can ask for';

  @override
  String get overtimeNoDays => 'No overtime to ask for in the last 14 days.';

  @override
  String get overtimeAsk => 'Ask';

  @override
  String get overtimeReason => 'What was the extra work?';

  @override
  String get overtimeSent => 'Request sent to your manager.';

  @override
  String overtimeMinutes(int minutes) {
    return '$minutes min';
  }

  @override
  String get overtimeMyRequests => 'My overtime requests';

  @override
  String get overtimeWaitingManager => 'Waiting for your manager';

  @override
  String get overtimeWaitingHr => 'Manager approved, waiting for HR';

  @override
  String overtimeApprovedMinutes(int minutes) {
    return 'Approved: $minutes min';
  }

  @override
  String get overtimeRejected => 'Rejected';

  @override
  String get swapsTab => 'Swaps';

  @override
  String get swapsIncoming => 'Asked of you';

  @override
  String get swapsOutgoing => 'You asked';

  @override
  String get swapsNone =>
      'No shift swaps. Open a future shift in Schedule to ask a colleague.';

  @override
  String swapCover(String name) {
    return '$name takes your shift';
  }

  @override
  String swapCoverIncoming(String name) {
    return '$name asks you to take their shift';
  }

  @override
  String swapExchange(String name) {
    return 'Exchange with $name';
  }

  @override
  String get swapAccept => 'Accept';

  @override
  String get swapDecline => 'Decline';

  @override
  String get swapCancel => 'Cancel request';

  @override
  String get swapStatus_PENDING_PEER => 'Waiting for colleague';

  @override
  String get swapStatus_PENDING_MANAGER => 'Waiting for manager';

  @override
  String get swapStatus_APPROVED => 'Approved';

  @override
  String get swapStatus_REJECTED => 'Rejected by manager';

  @override
  String get swapStatus_DECLINED => 'Colleague declined';

  @override
  String get swapStatus_CANCELLED => 'Cancelled';

  @override
  String get swapStatus_EXPIRED => 'Expired';

  @override
  String get swapAskTitle => 'Swap this shift';

  @override
  String get swapAskButton => 'Swap with a colleague';

  @override
  String get swapFree => 'Free that day: can take your shift';

  @override
  String get swapBusy => 'Has a shift: pick one to exchange';

  @override
  String get swapNoColleagues => 'No colleagues in your branch.';

  @override
  String get swapReason => 'Reason (optional)';

  @override
  String get swapSent => 'Sent. Your colleague will answer in the app.';

  @override
  String get moreAttendance => 'My attendance';

  @override
  String get moreAccount => 'My account';

  @override
  String get moreUpdates => 'Updates';

  @override
  String get send => 'Send';

  @override
  String get errOvertimeNoDay => 'No recorded overtime on that day.';

  @override
  String get errOvertimeBelowMinimum =>
      'Overtime is below the company minimum.';

  @override
  String get errOvertimeDuplicate => 'You already asked for that day.';

  @override
  String get errOvertimeReview =>
      'A punch of that shift is still under review.';

  @override
  String get errOvertimeOff => 'Overtime requests are off.';

  @override
  String get errSwapStarted => 'This shift has already started.';

  @override
  String get errSwapBusy => 'This colleague already works that day.';

  @override
  String get errSwapYouBusy => 'You already work on that day.';

  @override
  String get errSwapAlreadyAsked =>
      'This shift already has an open swap request.';

  @override
  String get errSwapOtherBranch => 'The colleague must be in the same branch.';

  @override
  String get errSwapNotPending => 'This swap was already answered.';

  @override
  String get salaryTitle => 'Salary';

  @override
  String salaryThisMonth(String month) {
    return '$month (so far)';
  }

  @override
  String get salaryNet => 'Final net salary';

  @override
  String get salaryNetEstimate => 'Expected net so far';

  @override
  String get salaryDetails => 'Salary details';

  @override
  String get salaryBasic => 'Basic salary';

  @override
  String get salaryAdditions => 'Total additions';

  @override
  String get salaryDeductions => 'Total deductions';

  @override
  String get salaryOvertime => 'Overtime and rest-day work';

  @override
  String get salaryBonuses => 'Bonuses and allowances';

  @override
  String get salaryIncentives => 'Company incentives';

  @override
  String get salaryAbsence => 'Absence';

  @override
  String get salaryLate => 'Lateness';

  @override
  String get salaryPenalties => 'Company penalties';

  @override
  String get salaryOtherDeductions => 'Advances and other deductions';

  @override
  String get salaryInsurance => 'Social insurance';

  @override
  String get salaryTax => 'Income tax';

  @override
  String get salaryMartyrs => 'Martyrs fund';

  @override
  String get salaryHidden =>
      'Your company has not turned on salary viewing in the app.';

  @override
  String get salaryEstimateNote =>
      'An estimate from attendance so far. The final amount is on the approved payslip.';

  @override
  String get teamInbox => 'My team\'s requests';

  @override
  String teamInboxCount(int count) {
    return 'My team\'s requests ($count)';
  }

  @override
  String get teamEmployees => 'Employees';

  @override
  String get teamNoRequests => 'Nothing waiting for you.';

  @override
  String get kind_OVERTIME => 'Overtime';

  @override
  String get kind_LEAVE => 'Leave';

  @override
  String get kind_ADVANCE => 'Advance';

  @override
  String get kind_SWAP => 'Shift swap';

  @override
  String get teamStepHr => 'Manager approved: final HR approval';

  @override
  String get teamApprove => 'Approve';

  @override
  String get teamReject => 'Reject';

  @override
  String get teamRejectReason => 'Reason for rejecting';

  @override
  String get teamDone => 'Decision saved.';

  @override
  String get teamMinutesToApprove => 'Minutes to approve';

  @override
  String teamLeaveDays(int days) {
    return '$days days';
  }

  @override
  String teamSwapWith(String name) {
    return 'With $name';
  }

  @override
  String get teamSearch => 'Search by name or code';

  @override
  String get fileData => 'Employee data';

  @override
  String get fileRoles => 'Roles and permissions';

  @override
  String get fileDocuments => 'Company files';

  @override
  String get fileAdvances => 'Advances';

  @override
  String get fileBasic => 'Basic data';

  @override
  String get filePersonal => 'Personal data';

  @override
  String get fileContact => 'Contact';

  @override
  String get fileEmployment => 'Employment';

  @override
  String get fileNoData => 'No data';

  @override
  String get filePersonalHidden =>
      'Personal details need the \'sensitive employee data\' permission.';

  @override
  String get fileAdvancesHidden => 'Advances need the payroll permission.';

  @override
  String get fileUnderReview => 'Under review';

  @override
  String get fileApproved => 'Approved';

  @override
  String get fileRejected => 'Rejected';

  @override
  String get fieldName => 'Name';

  @override
  String get fieldCode => 'Code';

  @override
  String get fieldJob => 'Job title';

  @override
  String get fieldBranch => 'Branch';

  @override
  String get fieldDepartment => 'Department';

  @override
  String get fieldNationalId => 'National ID';

  @override
  String get fieldBirth => 'Date of birth';

  @override
  String get fieldAge => 'Age';

  @override
  String get fieldGender => 'Gender';

  @override
  String get fieldPhone => 'Mobile';

  @override
  String get fieldEmail => 'Email';

  @override
  String get fieldStart => 'Start date';

  @override
  String get fieldProbation => 'Probation ends';

  @override
  String get fieldContract => 'Contract';

  @override
  String get fieldManager => 'Manager';

  @override
  String get copied => 'Copied';

  @override
  String docExpires(String date) {
    return 'Expires $date';
  }

  @override
  String get zoneInsideNow => 'You are inside your branch area';

  @override
  String get zoneChecking => 'Finding your location…';

  @override
  String get zoneOutsideTitle => 'You are outside the branch area';

  @override
  String zoneOutsideBody(String name) {
    return 'The clock-in button appears when you are inside $name.';
  }

  @override
  String zoneDistance(int meters, int radius) {
    return 'About $meters m away (allowed: $radius m)';
  }

  @override
  String get zoneRecheck => 'Check my location again';

  @override
  String get zoneUnknown =>
      'We could not get your location, so the clock-in button is hidden.';

  @override
  String get docRequiredTitle => 'Medical certificate (required)';

  @override
  String get docOptionalTitle => 'Document (optional)';

  @override
  String get docRequiredHint =>
      'Take a clear photo of the certificate, or upload a PDF.';

  @override
  String get docTakePhoto => 'Take photo';

  @override
  String get docFromGallery => 'From photos';

  @override
  String get docPdf => 'PDF file';

  @override
  String get docRemove => 'Remove';

  @override
  String get docAttached => 'Document attached';

  @override
  String get docView => 'View document';

  @override
  String get docMissing => 'No document';

  @override
  String get docMustAttach => 'Attach the document before sending.';

  @override
  String get docTooLarge => 'The file is larger than 4 MB.';

  @override
  String get errDocumentRequired =>
      'This leave type needs a document. Attach the medical certificate.';

  @override
  String get errFileType => 'Only photos or PDF files are accepted.';

  @override
  String get docPdfOpenOnWeb => 'This is a PDF; open it on the website.';

  @override
  String get docType_NATIONAL_ID => 'National ID';

  @override
  String get docType_PASSPORT => 'Passport';

  @override
  String get docType_WORK_PERMIT => 'Work permit';

  @override
  String get docType_HEALTH_CERTIFICATE => 'Health certificate';

  @override
  String get docType_FOOD_SAFETY_CERTIFICATE => 'Food safety certificate';

  @override
  String get docType_CONTRACT => 'Contract';

  @override
  String get docType_INSURANCE_FORM => 'Insurance form';

  @override
  String get docType_MEDICAL_CERTIFICATE => 'Medical certificate';

  @override
  String get docType_OTHER => 'Other document';

  @override
  String get docStatus_VALID => 'Accepted';

  @override
  String get docStatus_EXPIRED => 'Expired';

  @override
  String get docStatus_MISSING => 'Missing';

  @override
  String get docStatus_PENDING_REVIEW => 'Under review';

  @override
  String get docStatus_REJECTED => 'Rejected';

  @override
  String get myDocumentsTitle => 'My documents';

  @override
  String get myDocumentsEmpty =>
      'No documents yet. Upload your health certificate or ID.';

  @override
  String get myDocumentsAdd => 'Upload a document';

  @override
  String get myDocumentsUpload => 'Upload file';

  @override
  String get myDocumentsReupload => 'Upload again';

  @override
  String get docTypeLabel => 'Document type';

  @override
  String get docNumberLabel => 'Document number (optional)';

  @override
  String get docExpiryLabel => 'Expiry date (optional)';

  @override
  String get docPickExpiry => 'Choose expiry date';

  @override
  String get docUploaded => 'Uploaded. HR will review it.';

  @override
  String get docChooseFile => 'Choose the file first.';

  @override
  String get docFileTitle => 'Document file';

  @override
  String get paidByCompany => 'Paid by the company (insurance/tax)';

  @override
  String get forgotOutTitle => 'Forgot to clock out?';

  @override
  String forgotOutBody(Object date, Object time) {
    return 'You clocked in on $date at $time with no clock-out. Pick when you actually left; your manager will review it.';
  }

  @override
  String get forgotOutTimeLabel => 'Time you left';

  @override
  String get forgotOutReasonLabel => 'Note (optional)';

  @override
  String get forgotOutDefaultReason => 'Forgot to clock out in the app';

  @override
  String get forgotOutSend => 'Send to manager';

  @override
  String get forgotOutNote => 'Hours count only after your manager approves.';

  @override
  String get forgotOutPickTime => 'Pick the time first.';

  @override
  String forgotOutBanner(Object date) {
    return '$date: clocked in, no clock-out.';
  }

  @override
  String forgotOutPending(Object date) {
    return 'Clock-out request for $date is waiting for your manager.';
  }

  @override
  String get forgotOutButton => 'Enter clock-out time';

  @override
  String get forgotOutSent => 'Sent to your manager.';

  @override
  String get forgotOutFromGate => 'Forgot to clock out before leaving?';

  @override
  String get errNoOpenClockIn => 'No open clock-in on that day.';

  @override
  String get errTimeBeforeClockIn => 'That time is before your clock-in.';

  @override
  String get errTimeInFuture => 'That time hasn\'t come yet.';

  @override
  String get errTooLong =>
      'That makes the shift longer than 16 hours. Check the time or talk to your manager.';

  @override
  String get errAlreadyRequested =>
      'A request for that day is already waiting.';

  @override
  String get kind_CLOCK_FIX => 'Punch fix';

  @override
  String teamFixIn(Object time) {
    return 'clock-in at $time';
  }

  @override
  String teamFixOut(Object time) {
    return 'clock-out at $time';
  }

  @override
  String get closingTitle => 'Month closing';

  @override
  String get closingEmpty => 'No issues this month. All clear.';

  @override
  String get closingAllBranches => 'All branches';

  @override
  String get closingSearch => 'Search by name or code';

  @override
  String closingCount(Object count) {
    return '$count employees with open items';
  }

  @override
  String closingAbsent(Object count) {
    return '$count absent days';
  }

  @override
  String closingMissingOut(Object count) {
    return '$count missing clock-outs';
  }

  @override
  String closingPending(Object count) {
    return '$count requests to review';
  }

  @override
  String closingTabAbsent(Object count) {
    return 'Absent days ($count)';
  }

  @override
  String closingTabRequests(Object count) {
    return 'Requests to review ($count)';
  }

  @override
  String get closingSelectAll => 'Select all';

  @override
  String get closingToLeave => 'Make it leave';

  @override
  String get closingToDayOff => 'Make it a day off';

  @override
  String closingSettled(Object ok) {
    return '$ok days saved';
  }

  @override
  String closingSomeFailed(Object failed) {
    return '$failed days not saved (not enough leave balance or the day changed)';
  }

  @override
  String get closingNoAbsences => 'No absent days.';

  @override
  String get closingNoRequests => 'No requests.';

  @override
  String get closingMissingOutTitle => 'Days without a clock-out';

  @override
  String get closingMissingOutWaiting =>
      'Waiting for the employee to enter the clock-out time in the app';

  @override
  String get closingMissingOutHasRequest => 'A request is waiting for review';

  @override
  String get closingAbsentNote =>
      'Absences left as they are are deducted from pay.';

  @override
  String closingClockedIn(Object time) {
    return 'Clock-in $time';
  }

  @override
  String get teamInboxNav => 'Month closing';

  @override
  String get payslipPdf => 'Payslip PDF';

  @override
  String get offlineSavedTitle => 'Saved offline';

  @override
  String offlineSavedBody(String time) {
    return 'No internet right now. The punch was saved on the phone at $time and will be sent automatically when you\'re back online; your manager will review it.';
  }

  @override
  String get offlineBannerTitle => 'No internet';

  @override
  String get offlineBannerBody =>
      'You\'re seeing the last saved data. You can still clock; it will be sent when you\'re back online.';

  @override
  String offlineQueued(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count punches waiting to be sent',
      one: '1 punch waiting to be sent',
    );
    return '$_temp0';
  }

  @override
  String offlineSynced(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count offline punches were sent',
      one: 'Your offline punch was sent',
    );
    return '$_temp0';
  }

  @override
  String offlineRejected(String time, String reason) {
    return 'The $time punch was refused: $reason';
  }

  @override
  String get errorOfflineTooOld =>
      'The punch is more than 24 hours old. Ask your manager for an attendance fix.';

  @override
  String get errorOfflineOutOfOrder =>
      'A later punch is already recorded. Ask for an attendance fix if needed.';

  @override
  String get errorOfflineTimeInvalid =>
      'The phone\'s clock is wrong. Turn on automatic time and try again.';

  @override
  String get myTasksTitle => 'My tasks';

  @override
  String get myTasksEmpty => 'No open tasks right now.';

  @override
  String get myTasksClosed => 'Recently completed or cancelled';

  @override
  String get taskDetailTitle => 'Task';

  @override
  String get taskStatus_ASSIGNED => 'Assigned';

  @override
  String get taskStatus_IN_PROGRESS => 'In progress';

  @override
  String get taskStatus_SUBMITTED => 'Submitted for review';

  @override
  String get taskStatus_CHANGES_REQUESTED => 'Changes requested';

  @override
  String get taskStatus_COMPLETED => 'Completed';

  @override
  String get taskStatus_CANCELLED => 'Cancelled';

  @override
  String get taskPriority_LOW => 'Low';

  @override
  String get taskPriority_MEDIUM => 'Medium';

  @override
  String get taskPriority_HIGH => 'High';

  @override
  String get taskPriority_URGENT => 'Urgent';

  @override
  String get taskEvent_CREATED => 'assigned the task';

  @override
  String get taskEvent_STARTED => 'started work';

  @override
  String get taskEvent_SUBMITTED => 'submitted for review';

  @override
  String get taskEvent_APPROVED => 'approved as completed';

  @override
  String get taskEvent_CHANGES_REQUESTED => 'requested changes';

  @override
  String get taskEvent_CANCELLED => 'cancelled the task';

  @override
  String get taskEvent_COMMENTED => 'commented';

  @override
  String get taskEvent_REMINDED => 'due-date reminder';

  @override
  String get taskOverdue => 'Overdue';

  @override
  String get taskNoDue => 'No due date';

  @override
  String taskDueOn(String when) {
    return 'Due $when';
  }

  @override
  String taskAssignedBy(String name) {
    return 'Assigned by $name';
  }

  @override
  String get taskStart => 'Start';

  @override
  String get taskCompletionNote => 'What was done?';

  @override
  String get taskCompletionHint => 'Briefly describe what you completed';

  @override
  String get taskProof => 'Photo or file as proof (optional)';

  @override
  String get taskSubmit => 'Submit for review';

  @override
  String get taskWaitingReview =>
      'Submitted; waiting for your manager\'s review.';

  @override
  String get taskComment => 'Comment';

  @override
  String get taskPostComment => 'Add comment';

  @override
  String get taskHistory => 'History';

  @override
  String get taskYou => 'You';

  @override
  String get taskSystem => 'System';

  @override
  String get taskErrCommentRequired => 'Describe what was done.';

  @override
  String get taskErrChanged => 'The task changed. Refresh.';

  @override
  String get taskErrNotFound => 'Task not found.';

  @override
  String get update_TASK_ASSIGNED => 'New task for you';

  @override
  String get update_TASK_DUE_SOON => 'Task due soon';

  @override
  String get update_TASK_APPROVED => 'Your task was approved';

  @override
  String get update_TASK_CHANGES_REQUESTED => 'Changes requested on a task';

  @override
  String get update_TASK_CANCELLED => 'A task was cancelled';

  @override
  String get taskStatus_NOT_COMPLETED => 'Not done';

  @override
  String get taskEvent_CHECKLIST => 'ticked a step';

  @override
  String get taskErrChecklist =>
      'Some steps aren\'t done. Finish them or report “Not done”.';

  @override
  String get taskErrPhoto => 'This task needs a photo of the work.';

  @override
  String get taskErrTooManyFiles => 'Up to 5 files.';

  @override
  String get taskReportTitle => 'Completion report';

  @override
  String get taskOutcomeDone => 'Done';

  @override
  String get taskOutcomeNotDone => 'Not done';

  @override
  String taskOpenStepsHint(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count steps',
      one: '1 step',
    );
    return '$_temp0 left to tick before reporting “Done”.';
  }

  @override
  String taskChecklistProgress(int done, int total) {
    return 'Steps: $done of $total';
  }

  @override
  String get taskRemoveFile => 'Remove file';

  @override
  String get taskProofRequired => 'Photo of the work (required when done)';

  @override
  String get update_TASK_CLOSED_NOT_DONE => 'Task closed as not done';

  @override
  String get monthExtraExplain =>
      'Days you worked on your weekly rest day or a public holiday. Counted per company policy.';

  @override
  String get monthExtraRestDay => 'your rest day';

  @override
  String get monthExtraHoliday => 'public holiday';

  @override
  String get monthExtraOpen => 'clock-out not recorded yet';

  @override
  String get teamTasksTitle => 'Team tasks';

  @override
  String teamTasksCount(int count) {
    return 'Team tasks ($count to review)';
  }

  @override
  String get teamTasksReview => 'To review';

  @override
  String get teamTasksOpen => 'Open';

  @override
  String get teamTasksOverdue => 'Overdue';

  @override
  String get teamTasksEmpty => 'Nothing here.';

  @override
  String get teamTaskComment => 'Your comment (required to request changes)';

  @override
  String get teamTaskCommentNeeded => 'Write what needs changing.';

  @override
  String get teamTaskApprove => 'Approve as done';

  @override
  String get teamTaskCloseNotDone => 'Close as not done';

  @override
  String get teamTaskRequestChanges => 'Request changes';

  @override
  String get teamTaskNotDoneHint =>
      'The employee reported it could not be done. Close it, or ask them to finish it.';

  @override
  String forgotOutPreview(String when, String duration) {
    return 'Clock-out will be recorded as $when ($duration after clock-in)';
  }

  @override
  String get navTeam => 'Team';

  @override
  String get teamNow => 'At work now';

  @override
  String get updateOpen => 'Open';

  @override
  String get teamDirect => 'My direct team';

  @override
  String get teamEveryone => 'All teams';

  @override
  String teamOf(String name) {
    return '$name\'s team';
  }

  @override
  String teamPresentOf(int present, int total) {
    return '$present of $total present';
  }

  @override
  String get teamBack => 'Up one level';

  @override
  String get teamAll => 'All';

  @override
  String get teamTodayPeople => 'The team today';

  @override
  String teamOfTotal(int count) {
    return 'of $count';
  }

  @override
  String teamLateCount(int count) {
    return '$count late';
  }

  @override
  String teamWaiting(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count requests are waiting',
      one: '1 request is waiting',
      zero: 'Nothing is waiting',
    );
    return '$_temp0';
  }

  @override
  String teamAbsentRun(String name, int days) {
    return '$name has been absent $days days in a row. Get in touch.';
  }

  @override
  String get teamStateIn => 'On time';

  @override
  String get teamStateLate => 'Late';

  @override
  String get teamStateOut => 'Done';

  @override
  String get teamStateNotYet => 'Not in yet';

  @override
  String get teamStateNoShow => 'No-show';

  @override
  String get teamStateLeave => 'On leave';

  @override
  String get teamStateOff => 'Day off';

  @override
  String get teamStateAway => 'Off';

  @override
  String teamInAt(String time) {
    return 'In $time';
  }

  @override
  String teamOutAt(String time) {
    return 'Out $time';
  }

  @override
  String teamLateBy(int minutes) {
    return '$minutes min late';
  }

  @override
  String teamShiftAt(String time) {
    return 'Shift at $time';
  }

  @override
  String get teamRecordIn => 'Record a clock-in';

  @override
  String get teamRecordOut => 'Record a clock-out';

  @override
  String get teamOpenFile => 'Open file';

  @override
  String teamPunchFor(String name) {
    return 'Punch for $name';
  }

  @override
  String get teamPunchNow => 'Now';

  @override
  String teamPunchAt(String time) {
    return 'At $time';
  }

  @override
  String get teamPunchReason => 'Reason (required for a past time)';

  @override
  String get teamPunchReasonNeeded => 'Enter a reason.';

  @override
  String get teamPunchSave => 'Record';

  @override
  String get teamErrAlreadyIn =>
      'Already clocked in. Record a clock-out first.';

  @override
  String get teamErrNotIn => 'Not clocked in yet.';

  @override
  String get teamErrLater => 'There is a later punch.';

  @override
  String get teamErrFuture => 'That time is in the future.';

  @override
  String get teamErrTooOld => 'At most 12 hours back.';

  @override
  String get teamErrDayOff => 'That is their weekly day off.';

  @override
  String get teamErrOverlap => 'Overlaps another shift.';

  @override
  String get teamErrOnLeave => 'On leave that day.';

  @override
  String get teamErrWorked => 'Already clocked in that day.';

  @override
  String get teamErrPast => 'Past days cannot change.';

  @override
  String get teamErrNoBranch => 'No branch set for this employee.';

  @override
  String get teamErrOwn => 'Not for yourself.';

  @override
  String get teamErrScope => 'Outside your scope.';

  @override
  String get teamWeekTitle => 'Team schedule';

  @override
  String get teamWeekCopy => 'Repeat last week';

  @override
  String get teamWeekCopyBody =>
      'Last week\'s shifts are copied onto empty days only. Planned days stay.';

  @override
  String get teamWeekCopyYes => 'Repeat';

  @override
  String teamWeekCopied(int created, int skipped) {
    return '$created added, $skipped left as they were';
  }

  @override
  String get teamWeekPrevious => 'Previous week';

  @override
  String get teamWeekNext => 'Next week';

  @override
  String teamWeekPlanned(int planned, int total) {
    return '$planned of $total have a shift';
  }

  @override
  String get teamWeekHoliday => 'Public holiday';

  @override
  String get teamWeekPast => 'Past day, view only';

  @override
  String get teamWeekNone => 'No shift';

  @override
  String get teamWeekDayOff => 'Weekly day off';

  @override
  String get teamWeekClear => 'Remove shift';

  @override
  String get teamPenaltiesTitle => 'Penalties';

  @override
  String get penaltyNew => 'Record a violation';

  @override
  String get penaltyNone => 'No violations recorded.';

  @override
  String penaltyNth(int n) {
    return 'Time $n';
  }

  @override
  String get penaltyWarningOnly => 'Written warning';

  @override
  String get penaltyApproved => 'Approved';

  @override
  String get penaltyDropped => 'Dropped';

  @override
  String get penaltyPending => 'Waiting';

  @override
  String get penaltyStatementLabel => 'Employee\'s statement';

  @override
  String get penaltyEmployee => 'Employee';

  @override
  String get penaltyViolation => 'Violation';

  @override
  String penaltyOn(String date) {
    return 'On $date';
  }

  @override
  String get penaltyDetails => 'What happened';

  @override
  String penaltyPreview(int n, String penalty) {
    return 'Time $n within a year. Policy penalty: $penalty';
  }

  @override
  String get penaltyHow =>
      'The employee is asked for their side, and HR makes the final decision.';

  @override
  String get penaltySend => 'Send to HR';

  @override
  String get penaltySent => 'Recorded and sent.';

  @override
  String get penaltyNoPolicy =>
      'Your company has no penalty policy yet. HR adds it on the website.';

  @override
  String get penaltyErrDate => 'The date must be within the last 30 days.';

  @override
  String get penaltyErrTitle => 'Choose the employee and the violation.';

  @override
  String get penaltyYourSide => 'Write your side';

  @override
  String get penaltyYourSideEdit => 'Edit your statement';

  @override
  String get penaltyYourSideHint => 'Tell us what happened';

  @override
  String get penaltyYourSideSent => 'Your statement was sent.';

  @override
  String get rulesTitle => 'Company rules and holidays';

  @override
  String get rulesMyCases => 'Violations recorded for you';

  @override
  String get rulesPolicy => 'Penalty policy';

  @override
  String get rulesSignedFile => 'Approved policy';

  @override
  String get rulesNoPolicy => 'Your company has not published a policy yet.';

  @override
  String get rulesHolidays => 'Public holidays';

  @override
  String get rulesEstimated => 'estimated';

  @override
  String get moreWork => 'My work';

  @override
  String get moreCompany => 'My company';

  @override
  String get moreSettings => 'Settings';

  @override
  String get inboxPick => 'Select';

  @override
  String get inboxPickAll => 'Select all';

  @override
  String inboxPicked(int count) {
    return '$count selected';
  }

  @override
  String get inboxWaiting => 'Waiting';

  @override
  String get inboxHistory => 'Decided';

  @override
  String get inboxNoHistory => 'No decisions in the last two months.';

  @override
  String inboxApproveMany(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'Approve $count requests?',
      one: 'Approve 1 request?',
    );
    return '$_temp0';
  }

  @override
  String get inboxApproveManyBody =>
      'Overtime is approved in full, as recorded.';

  @override
  String inboxSomeFailed(int ok, int failed) {
    return '$ok saved, $failed not saved.';
  }

  @override
  String inboxBy(String name) {
    return 'by $name';
  }

  @override
  String get inboxApproved => 'Approved';

  @override
  String get inboxRejected => 'Rejected';

  @override
  String get inboxIn => 'In';

  @override
  String get inboxOut => 'Out';

  @override
  String get inboxStepOne => 'Step 1 of 2: HR decides after you';

  @override
  String inboxStepTwo(String name) {
    return '$name approved. This is the final step';
  }

  @override
  String get kind_MISSION => 'Mission';

  @override
  String hoursAndMinutes(int hours, int minutes) {
    return '${hours}h ${minutes}m';
  }

  @override
  String get docPdfFailed => 'The file could not be opened. Try again.';

  @override
  String get docChooseType => 'Choose the document type.';

  @override
  String get docType_BIRTH_CERTIFICATE => 'Birth certificate';

  @override
  String get docType_EDUCATION_CERTIFICATE => 'Education certificate';

  @override
  String get docType_MILITARY_STATUS => 'Military service status';

  @override
  String get docType_CRIMINAL_RECORD => 'Criminal record certificate';

  @override
  String get docType_PERSONAL_PHOTOS => 'Personal photos';

  @override
  String get docType_WORK_STUB => 'Work stub';

  @override
  String get docType_INSURANCE_PRINT => 'Social insurance statement';

  @override
  String get docType_SKILL_CERTIFICATE => 'Skill level certificate';

  @override
  String get teamWorking => 'Working';

  @override
  String hoursOnly(int hours) {
    String _temp0 = intl.Intl.pluralLogic(
      hours,
      locale: localeName,
      other: '$hours hours',
      one: '1 hour',
    );
    return '$_temp0';
  }

  @override
  String get stepWarning => 'Warning';

  @override
  String get stepQuarter => '¼ day';

  @override
  String get stepHalf => '½ day';

  @override
  String stepDays(int days) {
    String _temp0 = intl.Intl.pluralLogic(
      days,
      locale: localeName,
      other: '$days days',
      one: '1 day',
    );
    return '$_temp0';
  }

  @override
  String penaltyDeduct(String amount) {
    return '$amount deducted';
  }

  @override
  String get errDeviceOfColleague =>
      'This phone is registered to another employee. Clock in from your own phone.';

  @override
  String get errDeviceChanged =>
      'This isn\'t your registered phone. Your manager has been asked to approve it; try again after that.';

  @override
  String get errDeviceUnknown =>
      'We couldn\'t identify this phone. Update the app and try again.';

  @override
  String get errSuspended =>
      'You are suspended during the investigation, with full pay.';

  @override
  String get errTaskWaiting =>
      'This task is waiting for another one to finish.';

  @override
  String get kind_DEVICE => 'New phone';

  @override
  String get teamStateSuspended => 'Suspended';

  @override
  String get deviceReset => 'Remove registered phone';

  @override
  String get deviceResetDone =>
      'Removed. The next phone they use will be registered.';

  @override
  String get investigationsTitle => 'Investigations';

  @override
  String get investigationsNone => 'No investigations.';

  @override
  String get investigationRefer => 'Refer to investigation';

  @override
  String get investigationOpen => 'Open';

  @override
  String get investigationClosed => 'Closed';

  @override
  String get investigationPenalty => 'Penalty';

  @override
  String get investigationCourt => 'Labour court';

  @override
  String get investigationNoAction => 'No action';

  @override
  String get investigationErrTitle =>
      'Choose the employee and write the subject.';

  @override
  String get investigationSent => 'Sent to HR; the employee was notified.';

  @override
  String get investigationSubject => 'Subject';

  @override
  String get investigationSubjectHint => 'Example: cash shortage';

  @override
  String get investigationHow =>
      'HR runs the investigation and decides. Everything stays in the employee\'s file.';

  @override
  String get investigationSend => 'Refer';

  @override
  String get investigationAnswer => 'Write your answer';

  @override
  String get investigationAnswerSend => 'Send answer';

  @override
  String get overtimeLogTitle => 'Overtime log';

  @override
  String get overtimeLogPaid => 'Total overtime recorded for the team.';

  @override
  String get overtimeLogUnpaid =>
      'For follow-up only. The company does not pay overtime and employees do not see this.';

  @override
  String get overtimeLogNone => 'No overtime this month.';

  @override
  String get update_INVESTIGATION_OPENED =>
      'You were referred to an investigation';

  @override
  String get update_INVESTIGATION_QUESTION =>
      'New investigation question. Answer under Company rules';

  @override
  String get update_INVESTIGATION_CLOSED => 'The investigation was closed';

  @override
  String get update_EMPLOYEE_SUSPENDED => 'Temporary suspension with full pay';

  @override
  String get update_PENALTY_STATEMENT_ASKED =>
      'A violation was recorded. Write your side';

  @override
  String get update_DEVICE_APPROVED => 'Your new phone was approved';

  @override
  String get update_DEVICE_REJECTED => 'Your new phone was refused';

  @override
  String get update_TASK_COMMENTED => 'New comment on a task';

  @override
  String get update_TASK_EDITED => 'A task was changed';

  @override
  String deviceInstead(String next, String current) {
    return '$next instead of $current';
  }

  @override
  String deviceResetAsk(String name) {
    return 'The next phone $name clocks in from will be registered to them.';
  }

  @override
  String investigationNumber(int n) {
    return 'Investigation $n';
  }

  @override
  String investigationOn(String date) {
    return 'Incident: $date';
  }

  @override
  String investigationSuspended(String date) {
    return 'Suspended with full pay until $date';
  }

  @override
  String periodRange(String from, String to) {
    return '$from to $to';
  }

  @override
  String get seeAll => 'All';

  @override
  String homeTasks(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count tasks for you',
      one: '1 task for you',
    );
    return '$_temp0';
  }

  @override
  String homePunchIn(String time) {
    return 'In $time';
  }

  @override
  String homePunchOut(String time) {
    return 'Out $time';
  }

  @override
  String get taskNew => 'New task';

  @override
  String get taskGive => 'Give a task';

  @override
  String get taskEdit => 'Edit task';

  @override
  String get taskFromTemplate => 'Start from a template';

  @override
  String get taskTitleField => 'What needs doing?';

  @override
  String get taskTitleHint => 'e.g. Count the main fridge';

  @override
  String get taskWho => 'Who?';

  @override
  String get taskWhoPick => 'Choose people';

  @override
  String taskWhoCount(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count people',
      one: '1 person',
    );
    return '$_temp0';
  }

  @override
  String get taskWhoEach =>
      'Each person gets their own copy and closes it themselves.';

  @override
  String get taskWhoSearch => 'Search by name or code';

  @override
  String get taskWhoAll => 'Select all';

  @override
  String get taskWhoNone => 'Clear';

  @override
  String get taskWhoNoLogin => 'No app account yet';

  @override
  String get taskWhoNoLoginHint =>
      'People without an account won\'t get the task. Invite them first from their file on the website.';

  @override
  String taskWhoDone(int count) {
    return 'Done ($count)';
  }

  @override
  String get taskWhoEmpty => 'There is nobody in your scope.';

  @override
  String get taskDue => 'When is it due?';

  @override
  String get taskDueToday => 'Today';

  @override
  String get taskDueTomorrow => 'Tomorrow';

  @override
  String get taskDueOther => 'Another day';

  @override
  String taskDueTime(String time) {
    return 'At $time';
  }

  @override
  String get taskPriority => 'Priority';

  @override
  String get taskDetails => 'Details';

  @override
  String get taskSteps => 'Steps';

  @override
  String taskStepField(int n) {
    return 'Step $n';
  }

  @override
  String get taskStepAdd => 'Add a step';

  @override
  String get taskNeedsPhoto => 'Photo needed to finish';

  @override
  String get taskNeedsPhotoHint => 'They can\'t mark it done without a photo.';

  @override
  String get taskAttach => 'Photo or file with the task';

  @override
  String get taskProject => 'Project';

  @override
  String get taskProjectNone => 'No project';

  @override
  String get taskAfter => 'Starts after another task';

  @override
  String get taskAfterNone => 'Can start right away';

  @override
  String get taskMore => 'Repeat, template and project';

  @override
  String get taskRepeat => 'Repeat';

  @override
  String get taskRepeatNone => 'Once';

  @override
  String get taskRepeatDaily => 'Every day';

  @override
  String get taskRepeatWeekly => 'Every week';

  @override
  String get taskRepeatMonthly => 'Every month';

  @override
  String taskRepeatMonthDay(int day) {
    return 'Day $day of every month';
  }

  @override
  String taskRepeatUntil(String date) {
    return 'Until $date';
  }

  @override
  String get taskRepeatForever => 'No end date';

  @override
  String get taskRepeatNoFiles => 'Repeating tasks have no files or project.';

  @override
  String get taskSaveTemplate => 'Save as a template (name)';

  @override
  String get taskTemplateNotSaved =>
      'The task was sent, but the template wasn\'t saved: that name is taken.';

  @override
  String taskSend(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'Give it to $count people',
      one: 'Give the task',
      zero: 'Give the task',
    );
    return '$_temp0';
  }

  @override
  String get taskSent => 'Task sent.';

  @override
  String get taskSaved => 'Changes saved.';

  @override
  String get taskErrTitle => 'Write what needs doing.';

  @override
  String get taskErrWho => 'Choose at least one person.';

  @override
  String get taskErrPast => 'That time has passed. Choose a later one.';

  @override
  String get taskErrScope => 'Someone is outside your scope.';

  @override
  String get taskErrNoLogin => 'Someone has no app account.';

  @override
  String get taskErrWeekdays => 'Choose the days of the week.';

  @override
  String get taskErrTooLong => 'The text is too long.';

  @override
  String get taskErrDates => 'Check the repeat dates.';

  @override
  String get taskErrWaiting =>
      'This task waits for another one to finish first.';

  @override
  String get taskErrClosed => 'This task is closed and can\'t be changed.';

  @override
  String get taskErrProjectName => 'Enter a project name that isn\'t used yet.';

  @override
  String get taskEvent_EDITED => 'edited the task';

  @override
  String get taskCancel => 'Cancel task';

  @override
  String get taskCancelAsk =>
      'The task will close and the employee will be told it was cancelled.';

  @override
  String get taskCancelReason => 'Reason (optional)';

  @override
  String get taskKeep => 'Keep it';

  @override
  String taskWaitsFor(String title) {
    return 'Waiting for: $title';
  }

  @override
  String get teamTasksDone => 'Done';

  @override
  String get teamTasksProjects => 'Projects';

  @override
  String get teamTasksRecurring => 'Repeating tasks';

  @override
  String get teamTasksEmptyReview => 'No reports are waiting for you.';

  @override
  String teamTasksOf(String name) {
    return '$name\'s tasks';
  }

  @override
  String get projectNew => 'New project';

  @override
  String get projectName => 'Project name';

  @override
  String projectDue(String date) {
    return 'Due by $date';
  }

  @override
  String get projectNoDue => 'No due date';

  @override
  String projectProgress(int done, int total) {
    return '$done of $total done';
  }

  @override
  String projectOverdue(int count) {
    return '$count overdue';
  }

  @override
  String get projectClosed => 'Closed';

  @override
  String get projectClose => 'Close project';

  @override
  String get projectReopen => 'Reopen';

  @override
  String get projectsEmpty =>
      'No projects. A project groups the tasks of one job, like opening a branch.';

  @override
  String get recurringEmpty =>
      'No repeating tasks. Choose Repeat when you give a task.';

  @override
  String recurringAt(String time) {
    return 'At $time';
  }

  @override
  String get recurringPaused => 'Paused';

  @override
  String get recurringPause => 'Pause';

  @override
  String get recurringResume => 'Resume';

  @override
  String get update_TASK_SUBMITTED => 'A task report is waiting for you';

  @override
  String get update_LEAVE_REQUESTED => 'New leave request';

  @override
  String get update_MISSION_REQUESTED => 'New mission request';

  @override
  String get update_ADVANCE_REQUESTED => 'New advance request';

  @override
  String get update_OVERTIME_REQUESTED => 'Overtime needs your approval';

  @override
  String get update_SWAP_REQUESTED => 'A shift swap needs your approval';

  @override
  String get update_CLOCK_OUT_REQUESTED => 'An employee forgot to clock out';

  @override
  String get update_DEVICE_REQUESTED => 'An employee wants to use a new phone';

  @override
  String get update_DEVICE_MISUSE => 'Clock-in tried from a colleague\'s phone';

  @override
  String get update_PENALTY_REQUESTED => 'A penalty needs your approval';

  @override
  String get update_INVESTIGATION_REFERRED =>
      'An employee was referred for investigation';

  @override
  String get update_INVESTIGATION_ANSWERED =>
      'An employee answered in an investigation';

  @override
  String get teamTools => 'Manager tools';

  @override
  String teamTasksWaiting(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count reports to review',
      one: '1 report to review',
      zero: 'No reports to review',
    );
    return '$_temp0';
  }

  @override
  String get comma => ', ';

  @override
  String get errNoAppAccess =>
      'This login has no employee record and no team. Ask HR to link it to an employee.';

  @override
  String get noTeamYet =>
      'Your account works, but no branch or management permission is set for you yet. Ask the owner or HR to set it. Until then, your tasks and account are under More.';

  @override
  String get payrollTitle => 'Payroll';

  @override
  String get payrollEmpty =>
      'No payroll run yet. Runs are created on the website.';

  @override
  String get payrollNet => 'Net pay';

  @override
  String get payrollBase => 'Base';

  @override
  String get payrollAdditions => 'Additions';

  @override
  String get payrollDeductions => 'Deductions';

  @override
  String get payrollSearch => 'Name or code';

  @override
  String get payrollReadOnly => 'View only. Edit and approve on the website.';

  @override
  String get payrollStatusDraft => 'Draft';

  @override
  String get payrollStatusReview => 'In review';

  @override
  String get payrollStatusApproved => 'Approved';

  @override
  String get payrollStatusLocked => 'Closed';

  @override
  String get payrollStatusCancelled => 'Cancelled';

  @override
  String payrollEmployees(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count employees',
      one: '$count employee',
    );
    return '$_temp0';
  }

  @override
  String showMorePeople(int count) {
    return 'Show more ($count left)';
  }

  @override
  String absenceWhat(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'What were these $count days?',
      one: 'What was this day?',
    );
    return '$_temp0';
  }

  @override
  String absenceDecide(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'Say what these $count days were',
      one: 'Say what this day was',
    );
    return '$_temp0';
  }

  @override
  String get absenceRest => 'Weekly rest';

  @override
  String absenceRestLeft(int left) {
    return 'Weekly rest ($left left)';
  }

  @override
  String get absenceRestHint => 'Nothing is deducted.';

  @override
  String get absenceNoRestLeft => 'No rest days left this month.';

  @override
  String get absenceExcused => 'Absent with permission';

  @override
  String get absenceExcusedHint => 'The day is deducted, with no penalty.';

  @override
  String get absenceUnexcused => 'Absent without permission';

  @override
  String get absenceUnexcusedHint =>
      'The day is deducted, plus the company’s penalty if it has one.';

  @override
  String get absencePresent => 'They were at work';

  @override
  String get absencePresentHint => 'For phone or internet trouble.';

  @override
  String get absenceMission => 'Mission';

  @override
  String get absenceMissionHint => 'They were working off-site.';

  @override
  String absenceRestSummary(int used, int limit, int left) {
    return 'Weekly rest: $used of $limit taken this month, $left left.';
  }

  @override
  String absenceFixedSummary(int limit, int left) {
    return 'Fixed rest days: $limit this month, counted by themselves. $left left to move.';
  }

  @override
  String get absenceRestGiven => 'Days turned into rest';

  @override
  String get absenceUndo => 'Back to absent';

  @override
  String get absenceCameAt => 'Came at';

  @override
  String get absenceLeftAt => 'Left at';

  @override
  String get absenceReason => 'Reason';

  @override
  String get absenceMissionReason => 'What and where the mission was';

  @override
  String get absenceReasonRequired => 'Enter the reason.';

  @override
  String get absenceSave => 'Save';

  @override
  String get absenceErrClosed =>
      'This month’s payroll is approved, so it cannot change.';

  @override
  String get absenceErrNoRest =>
      'No rest days are left; the others stay absent.';

  @override
  String get absenceErrBalance => 'Not enough leave balance.';

  @override
  String get absenceErrFuture => 'The leaving time is in the future.';

  @override
  String get absenceErrTooLong => 'Longer than the company’s longest shift.';

  @override
  String get absenceErrHasPunches => 'There is another clock-in at that time.';

  @override
  String get absenceErrChanged => 'A day changed or cannot be converted.';

  @override
  String get leaveWorkedTitle => 'Some of these days were worked';

  @override
  String leaveWorkedDays(String days) {
    return 'They clocked in on days inside this leave: $days.';
  }

  @override
  String get leaveWorkedBody =>
      'If you approve, these days become leave instead of attendance and come off the balance.';

  @override
  String get leaveWorkedMany =>
      'In some of these leaves the employee clocked in. If you approve, those days become leave.';

  @override
  String get leaveWorkedConfirm => 'Approve anyway';

  @override
  String get closingSetOut => 'Tap to set when they left';

  @override
  String get absenceErrWaiting =>
      'They already sent a clock-out request for this day. Review it in Requests.';

  @override
  String get errWorkedDuringLeave =>
      'They clocked in during this leave. Refresh and review it.';

  @override
  String get reminderHalfHour => '30 minutes';

  @override
  String get reminderHour => '1 hour';

  @override
  String get reminderHourAndHalf => '1 hour 30 minutes';

  @override
  String get reminderTwoHours => '2 hours';

  @override
  String get reminderOff => 'Off';

  @override
  String get reminderAtTime => 'On time';

  @override
  String reminderShiftTitle(String left) {
    return '$left until you start work';
  }

  @override
  String reminderShiftBody(String time) {
    return 'Your shift starts at $time';
  }

  @override
  String reminderNow(String time) {
    return 'Now: $time';
  }

  @override
  String reminderLeft(String left, String time) {
    return '$left to go, at $time';
  }

  @override
  String get checklistsTitle => 'Daily checklists';

  @override
  String get checklistsOne => 'Daily checklist';

  @override
  String get checklistsHint => 'What each employee does every day';

  @override
  String get checklistNew => 'New checklist';

  @override
  String get checklistEdit => 'Edit checklist';

  @override
  String get checklistName => 'Checklist name';

  @override
  String get checklistNameHint => 'e.g. Opening the branch';

  @override
  String get checklistItems => 'Items';

  @override
  String checklistItem(int n) {
    return 'Item $n';
  }

  @override
  String get checklistAddItem => 'Add an item';

  @override
  String get checklistErrItems => 'Add at least one item.';

  @override
  String get checklistErrName => 'Write the checklist name.';

  @override
  String get checklistDays => 'Days';

  @override
  String get checklistDaysHint =>
      'The checklist is not shown on rest days or leave.';

  @override
  String checklistDue(String time) {
    return 'Ends at $time';
  }

  @override
  String get checklistEach =>
      'Each employee gets their own copy that can be changed alone.';

  @override
  String get checklistsEmpty =>
      'No checklists yet. Create a list of what the employee does every day.';

  @override
  String get checklistNoToday => 'No checklist today';

  @override
  String get checklistDone => 'Complete';

  @override
  String get checklistAllDone => 'Well done, everything is complete';

  @override
  String get checklistStopped => 'Stopped';

  @override
  String get checklistStop => 'Stop checklist';

  @override
  String get checklistStopAsk =>
      'The employee will no longer see it. You can start it again later.';

  @override
  String get checklistResume => 'Start again';

  @override
  String get checklistToday => 'Today';

  @override
  String get checklistHistory => 'Previous days';

  @override
  String get checklistNoHistory => 'No previous days yet.';

  @override
  String checklistMissed(String items) {
    return 'Not done: $items';
  }

  @override
  String get checklistSaved => 'Checklist saved';

  @override
  String get checklistNeedsManager =>
      'This stopped because the manager who made it is no longer in charge. Open edit and save it to continue under your name.';

  @override
  String get errUseYourPhone =>
      'Clock in from the TeamLano app on your registered phone.';

  @override
  String get notebookNoAlerts =>
      'To get alerts on iPhone, add TeamLano to the Home Screen and open it from its icon. iOS 16.4 or later is needed.';

  @override
  String get notebookPrivateWeb =>
      'What you write stays on this phone only; your manager and company do not see it. Only the alert times are sent to TeamLano\'s server, so the alerts can reach you.';

  @override
  String get webPushAsk =>
      'Turn on notifications to get requests, approvals and a reminder before work.';

  @override
  String get webPushTurnOn => 'Turn on notifications';

  @override
  String get webPushLater => 'Later';

  @override
  String get webPushOn => 'Notifications are on.';

  @override
  String get webPushDenied =>
      'Notifications are off for this app. To turn them on: phone Settings, Notifications, TeamLano.';

  @override
  String get webPushFailed =>
      'Notifications could not be turned on. Check your internet connection and try again.';

  @override
  String get notebookTitle => 'Notebook and reminders';

  @override
  String get notebookAdd => 'Add';

  @override
  String get notebookShift => 'Before a shift';

  @override
  String get notebookShiftHint =>
      'Alerts start this long before the shift, then repeat every half hour until you clock in.';

  @override
  String get notebookShiftOff => 'No alerts before a shift.';

  @override
  String get notebookNoShifts =>
      'You have no scheduled shifts now. You can set your own work times.';

  @override
  String get notebookWorkTimes => 'Set my work times';

  @override
  String get notebookWorkText => 'Work';

  @override
  String get notebookClockOut => 'Remind me to clock out';

  @override
  String get notebookSounds => 'Notification sounds';

  @override
  String get notebookSoundsHint =>
      'Each kind has its own sound. Change or silence it in the phone settings.';

  @override
  String get notebookMine => 'My notebook';

  @override
  String get notebookEmpty =>
      'Nothing here yet. Add a note, or a time with an alert.';

  @override
  String get notebookPrivate =>
      'Your notebook stays on this phone. Your manager and company cannot see it.';

  @override
  String get notebookExact =>
      'Allow alerts at the exact time. Without this they may be late.';

  @override
  String get notebookItem => 'Note';

  @override
  String get notebookText => 'Your note or appointment';

  @override
  String get notebookAlert => 'Alert me';

  @override
  String get notebookOnce => 'Once';

  @override
  String get notebookWeekly => 'Weekly';

  @override
  String get notebookEveryDay => 'Every day';

  @override
  String get notebookLead => 'Start alerting';

  @override
  String get notebookLeadHint =>
      'When you pick a time ahead, it repeats every half hour until then.';

  @override
  String get notebookDelete => 'Delete';

  @override
  String get notebookDeleted => 'Deleted';

  @override
  String get notebookUndo => 'Undo';

  @override
  String get notebookErrText => 'Write the note first.';

  @override
  String get notebookErrDays => 'Pick at least one day.';

  @override
  String get notebookErrPast => 'That time has passed. Pick a later one.';

  @override
  String get clockOutReminderTitle => 'Finished for today?';

  @override
  String get clockOutReminderBody => 'Don\'t forget to clock out in the app.';

  @override
  String homeWorked(String time) {
    return 'Worked: $time';
  }

  @override
  String get homeNoShift => 'No shift today. Clock in as usual';

  @override
  String get outsideShift => 'Outside shift time';

  @override
  String teamNoShiftCount(int count) {
    return '$count in with no shift';
  }

  @override
  String teamOutsideShiftCount(int count) {
    return '$count in outside their shift';
  }
}
