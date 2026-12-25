import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:intl/intl.dart' as intl;

import 'app_localizations_ar.dart';
import 'app_localizations_en.dart';

// ignore_for_file: type=lint

/// Callers can lookup localized strings with an instance of AppLocalizations
/// returned by `AppLocalizations.of(context)`.
///
/// Applications need to include `AppLocalizations.delegate()` in their app's
/// `localizationDelegates` list, and the locales they support in the app's
/// `supportedLocales` list. For example:
///
/// ```dart
/// import 'l10n/app_localizations.dart';
///
/// return MaterialApp(
///   localizationsDelegates: AppLocalizations.localizationsDelegates,
///   supportedLocales: AppLocalizations.supportedLocales,
///   home: MyApplicationHome(),
/// );
/// ```
///
/// ## Update pubspec.yaml
///
/// Please make sure to update your pubspec.yaml to include the following
/// packages:
///
/// ```yaml
/// dependencies:
///   # Internationalization support.
///   flutter_localizations:
///     sdk: flutter
///   intl: any # Use the pinned version from flutter_localizations
///
///   # Rest of dependencies
/// ```
///
/// ## iOS Applications
///
/// iOS applications define key application metadata, including supported
/// locales, in an Info.plist file that is built into the application bundle.
/// To configure the locales supported by your app, you’ll need to edit this
/// file.
///
/// First, open your project’s ios/Runner.xcworkspace Xcode workspace file.
/// Then, in the Project Navigator, open the Info.plist file under the Runner
/// project’s Runner folder.
///
/// Next, select the Information Property List item, select Add Item from the
/// Editor menu, then select Localizations from the pop-up menu.
///
/// Select and expand the newly-created Localizations item then, for each
/// locale your application supports, add a new item and select the locale
/// you wish to add from the pop-up menu in the Value field. This list should
/// be consistent with the languages listed in the AppLocalizations.supportedLocales
/// property.
abstract class AppLocalizations {
  AppLocalizations(String locale)
    : localeName = intl.Intl.canonicalizedLocale(locale.toString());

  final String localeName;

  static AppLocalizations of(BuildContext context) {
    return Localizations.of<AppLocalizations>(context, AppLocalizations)!;
  }

  static const LocalizationsDelegate<AppLocalizations> delegate =
      _AppLocalizationsDelegate();

  /// A list of this localizations delegate along with the default localizations
  /// delegates.
  ///
  /// Returns a list of localizations delegates containing this delegate along with
  /// GlobalMaterialLocalizations.delegate, GlobalCupertinoLocalizations.delegate,
  /// and GlobalWidgetsLocalizations.delegate.
  ///
  /// Additional delegates can be added by appending to this list in
  /// MaterialApp. This list does not have to be used at all if a custom list
  /// of delegates is preferred or required.
  static const List<LocalizationsDelegate<dynamic>> localizationsDelegates =
      <LocalizationsDelegate<dynamic>>[
        delegate,
        GlobalMaterialLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
      ];

  /// A list of this localizations delegate's supported locales.
  static const List<Locale> supportedLocales = <Locale>[
    Locale('ar'),
    Locale('en'),
  ];

  /// No description provided for @appTitle.
  ///
  /// In en, this message translates to:
  /// **'TeamLano'**
  String get appTitle;

  /// No description provided for @legalPrivacy.
  ///
  /// In en, this message translates to:
  /// **'Privacy policy'**
  String get legalPrivacy;

  /// No description provided for @legalDataRequests.
  ///
  /// In en, this message translates to:
  /// **'Personal data requests'**
  String get legalDataRequests;

  /// No description provided for @legalLinkFailed.
  ///
  /// In en, this message translates to:
  /// **'Could not open the page. Please try again.'**
  String get legalLinkFailed;

  /// Label of the button that switches to the other language; always the other language's own name.
  ///
  /// In en, this message translates to:
  /// **'العربية'**
  String get switchLanguage;

  /// No description provided for @loginTitle.
  ///
  /// In en, this message translates to:
  /// **'Sign in'**
  String get loginTitle;

  /// No description provided for @loginSubtitle.
  ///
  /// In en, this message translates to:
  /// **'Use the email and password your company gave you.'**
  String get loginSubtitle;

  /// No description provided for @email.
  ///
  /// In en, this message translates to:
  /// **'Email'**
  String get email;

  /// No description provided for @password.
  ///
  /// In en, this message translates to:
  /// **'Password'**
  String get password;

  /// No description provided for @workspaceCode.
  ///
  /// In en, this message translates to:
  /// **'Company workspace code'**
  String get workspaceCode;

  /// No description provided for @workspaceHint.
  ///
  /// In en, this message translates to:
  /// **'Ask HR for your company code'**
  String get workspaceHint;

  /// No description provided for @haveWorkspaceCode.
  ///
  /// In en, this message translates to:
  /// **'I have a company workspace code'**
  String get haveWorkspaceCode;

  /// No description provided for @signIn.
  ///
  /// In en, this message translates to:
  /// **'Sign in'**
  String get signIn;

  /// No description provided for @signOut.
  ///
  /// In en, this message translates to:
  /// **'Sign out'**
  String get signOut;

  /// No description provided for @signOutConfirm.
  ///
  /// In en, this message translates to:
  /// **'Sign out of TeamLano?'**
  String get signOutConfirm;

  /// No description provided for @cancel.
  ///
  /// In en, this message translates to:
  /// **'Cancel'**
  String get cancel;

  /// No description provided for @ok.
  ///
  /// In en, this message translates to:
  /// **'OK'**
  String get ok;

  /// No description provided for @retry.
  ///
  /// In en, this message translates to:
  /// **'Try again'**
  String get retry;

  /// No description provided for @fieldRequired.
  ///
  /// In en, this message translates to:
  /// **'Required'**
  String get fieldRequired;

  /// No description provided for @invalidEmail.
  ///
  /// In en, this message translates to:
  /// **'Enter a valid email'**
  String get invalidEmail;

  /// No description provided for @errInvalidCredentials.
  ///
  /// In en, this message translates to:
  /// **'Wrong email or password.'**
  String get errInvalidCredentials;

  /// No description provided for @errWorkspaceRequired.
  ///
  /// In en, this message translates to:
  /// **'This email belongs to more than one company. Enter your company workspace code.'**
  String get errWorkspaceRequired;

  /// No description provided for @errSubscriptionInactive.
  ///
  /// In en, this message translates to:
  /// **'Your company\'s TeamLano subscription is not active. Please contact HR.'**
  String get errSubscriptionInactive;

  /// No description provided for @errSessionExpired.
  ///
  /// In en, this message translates to:
  /// **'Your session ended. Please sign in again.'**
  String get errSessionExpired;

  /// No description provided for @errNetwork.
  ///
  /// In en, this message translates to:
  /// **'No connection to the server. Check your internet and try again.'**
  String get errNetwork;

  /// No description provided for @errUnknown.
  ///
  /// In en, this message translates to:
  /// **'Something went wrong ({code}). Please try again.'**
  String errUnknown(String code);

  /// No description provided for @navHome.
  ///
  /// In en, this message translates to:
  /// **'Home'**
  String get navHome;

  /// No description provided for @navHistory.
  ///
  /// In en, this message translates to:
  /// **'History'**
  String get navHistory;

  /// No description provided for @navRequests.
  ///
  /// In en, this message translates to:
  /// **'Requests'**
  String get navRequests;

  /// No description provided for @hello.
  ///
  /// In en, this message translates to:
  /// **'Hello, {name}'**
  String hello(String name);

  /// No description provided for @todayShift.
  ///
  /// In en, this message translates to:
  /// **'Today\'s shift'**
  String get todayShift;

  /// No description provided for @noShiftToday.
  ///
  /// In en, this message translates to:
  /// **'No shift scheduled today'**
  String get noShiftToday;

  /// No description provided for @shiftTime.
  ///
  /// In en, this message translates to:
  /// **'{start} – {end}'**
  String shiftTime(String start, String end);

  /// No description provided for @upcomingShifts.
  ///
  /// In en, this message translates to:
  /// **'Upcoming shifts'**
  String get upcomingShifts;

  /// No description provided for @noUpcomingShifts.
  ///
  /// In en, this message translates to:
  /// **'No upcoming shifts'**
  String get noUpcomingShifts;

  /// No description provided for @scheduleOff.
  ///
  /// In en, this message translates to:
  /// **'Day off'**
  String get scheduleOff;

  /// No description provided for @scheduleLeave.
  ///
  /// In en, this message translates to:
  /// **'On leave'**
  String get scheduleLeave;

  /// No description provided for @statusClockedIn.
  ///
  /// In en, this message translates to:
  /// **'You are clocked in'**
  String get statusClockedIn;

  /// No description provided for @statusClockedOut.
  ///
  /// In en, this message translates to:
  /// **'You are not clocked in'**
  String get statusClockedOut;

  /// No description provided for @lastPunchAt.
  ///
  /// In en, this message translates to:
  /// **'Last punch: {time}'**
  String lastPunchAt(String time);

  /// No description provided for @clockIn.
  ///
  /// In en, this message translates to:
  /// **'Clock in'**
  String get clockIn;

  /// No description provided for @clockOut.
  ///
  /// In en, this message translates to:
  /// **'Clock out'**
  String get clockOut;

  /// No description provided for @mobileClockDisabledBanner.
  ///
  /// In en, this message translates to:
  /// **'Your company has turned off clocking in from the app.'**
  String get mobileClockDisabledBanner;

  /// No description provided for @stageLocating.
  ///
  /// In en, this message translates to:
  /// **'Getting your precise location…'**
  String get stageLocating;

  /// No description provided for @stageVerifying.
  ///
  /// In en, this message translates to:
  /// **'Verifying this device…'**
  String get stageVerifying;

  /// No description provided for @stageSending.
  ///
  /// In en, this message translates to:
  /// **'Recording…'**
  String get stageSending;

  /// No description provided for @locServiceOff.
  ///
  /// In en, this message translates to:
  /// **'Location is turned off. Turn on location (GPS) and try again.'**
  String get locServiceOff;

  /// No description provided for @locPermissionDenied.
  ///
  /// In en, this message translates to:
  /// **'TeamLano needs location permission to record attendance.'**
  String get locPermissionDenied;

  /// No description provided for @locPermissionDeniedForever.
  ///
  /// In en, this message translates to:
  /// **'Location permission is blocked. Allow it from the app settings.'**
  String get locPermissionDeniedForever;

  /// No description provided for @locReducedAccuracy.
  ///
  /// In en, this message translates to:
  /// **'Precise location is off. Allow precise location for TeamLano in settings.'**
  String get locReducedAccuracy;

  /// No description provided for @locTimeout.
  ///
  /// In en, this message translates to:
  /// **'Couldn\'t get a GPS fix. Move near a window or outdoors and try again.'**
  String get locTimeout;

  /// No description provided for @openSettings.
  ///
  /// In en, this message translates to:
  /// **'Open settings'**
  String get openSettings;

  /// No description provided for @mockLocationTitle.
  ///
  /// In en, this message translates to:
  /// **'Fake location detected'**
  String get mockLocationTitle;

  /// No description provided for @mockLocationBody.
  ///
  /// In en, this message translates to:
  /// **'Your phone is reporting a fake (mock) location. Turn off any fake-GPS app and developer mock location, then try again. Attendance was not recorded.'**
  String get mockLocationBody;

  /// No description provided for @resultAcceptedTitle.
  ///
  /// In en, this message translates to:
  /// **'Attendance recorded'**
  String get resultAcceptedTitle;

  /// No description provided for @resultReviewTitle.
  ///
  /// In en, this message translates to:
  /// **'Sent to your manager for review'**
  String get resultReviewTitle;

  /// No description provided for @resultRejectedTitle.
  ///
  /// In en, this message translates to:
  /// **'Attendance rejected'**
  String get resultRejectedTitle;

  /// No description provided for @resultClockIn.
  ///
  /// In en, this message translates to:
  /// **'Clock in at {time}'**
  String resultClockIn(String time);

  /// No description provided for @resultClockOut.
  ///
  /// In en, this message translates to:
  /// **'Clock out at {time}'**
  String resultClockOut(String time);

  /// No description provided for @resultDistance.
  ///
  /// In en, this message translates to:
  /// **'Distance from your branch: {meters} m'**
  String resultDistance(int meters);

  /// No description provided for @resultOutsideGeofence.
  ///
  /// In en, this message translates to:
  /// **'You are outside your branch area.'**
  String get resultOutsideGeofence;

  /// No description provided for @resultReasons.
  ///
  /// In en, this message translates to:
  /// **'Why'**
  String get resultReasons;

  /// No description provided for @reasonOutsideGeofence.
  ///
  /// In en, this message translates to:
  /// **'Location is outside your branch area'**
  String get reasonOutsideGeofence;

  /// No description provided for @reasonMockLocation.
  ///
  /// In en, this message translates to:
  /// **'A fake (mock) location was detected'**
  String get reasonMockLocation;

  /// No description provided for @reasonWeakGps.
  ///
  /// In en, this message translates to:
  /// **'GPS accuracy was weak'**
  String get reasonWeakGps;

  /// No description provided for @reasonDeviceIntegrityFailed.
  ///
  /// In en, this message translates to:
  /// **'Device verification failed'**
  String get reasonDeviceIntegrityFailed;

  /// No description provided for @reasonDeviceIntegrityRequired.
  ///
  /// In en, this message translates to:
  /// **'Device verification is required but was not completed'**
  String get reasonDeviceIntegrityRequired;

  /// No description provided for @errAlreadyClockedIn.
  ///
  /// In en, this message translates to:
  /// **'You are already clocked in.'**
  String get errAlreadyClockedIn;

  /// No description provided for @errClockInRequired.
  ///
  /// In en, this message translates to:
  /// **'You need to clock in first.'**
  String get errClockInRequired;

  /// No description provided for @errNoSchedule.
  ///
  /// In en, this message translates to:
  /// **'You have no shift today. Ask your manager to add one.'**
  String get errNoSchedule;

  /// No description provided for @errMobileClockDisabled.
  ///
  /// In en, this message translates to:
  /// **'Clocking in from the app is turned off for you.'**
  String get errMobileClockDisabled;

  /// No description provided for @errVerificationRequired.
  ///
  /// In en, this message translates to:
  /// **'Your company requires device verification for every punch.'**
  String get errVerificationRequired;

  /// No description provided for @errVerificationUnavailable.
  ///
  /// In en, this message translates to:
  /// **'Attendance verification is temporarily unavailable. Please try again later or contact HR.'**
  String get errVerificationUnavailable;

  /// No description provided for @errVerificationFailed.
  ///
  /// In en, this message translates to:
  /// **'Device verification could not be completed. Please try again.'**
  String get errVerificationFailed;

  /// No description provided for @errChallengeExpired.
  ///
  /// In en, this message translates to:
  /// **'The verification took too long. Please try again.'**
  String get errChallengeExpired;

  /// No description provided for @errIntegrityUnavailable.
  ///
  /// In en, this message translates to:
  /// **'This phone could not be verified with Google Play. Install the app from Google Play and keep Google Play services up to date.'**
  String get errIntegrityUnavailable;

  /// No description provided for @errInvalidRequest.
  ///
  /// In en, this message translates to:
  /// **'The app sent an invalid request. Please update the app.'**
  String get errInvalidRequest;

  /// No description provided for @historyTitle.
  ///
  /// In en, this message translates to:
  /// **'Recent punches'**
  String get historyTitle;

  /// No description provided for @noPunches.
  ///
  /// In en, this message translates to:
  /// **'No punches yet'**
  String get noPunches;

  /// No description provided for @punchClockIn.
  ///
  /// In en, this message translates to:
  /// **'Clock in'**
  String get punchClockIn;

  /// No description provided for @punchClockOut.
  ///
  /// In en, this message translates to:
  /// **'Clock out'**
  String get punchClockOut;

  /// No description provided for @statusAccepted.
  ///
  /// In en, this message translates to:
  /// **'Accepted'**
  String get statusAccepted;

  /// No description provided for @statusNeedsApproval.
  ///
  /// In en, this message translates to:
  /// **'Pending review'**
  String get statusNeedsApproval;

  /// No description provided for @statusRejected.
  ///
  /// In en, this message translates to:
  /// **'Rejected'**
  String get statusRejected;

  /// No description provided for @balancesTitle.
  ///
  /// In en, this message translates to:
  /// **'Leave balances'**
  String get balancesTitle;

  /// No description provided for @balanceRemaining.
  ///
  /// In en, this message translates to:
  /// **'{remaining} of {total} days left'**
  String balanceRemaining(String remaining, String total);

  /// No description provided for @myRequests.
  ///
  /// In en, this message translates to:
  /// **'My leave requests'**
  String get myRequests;

  /// No description provided for @noRequests.
  ///
  /// In en, this message translates to:
  /// **'No leave requests yet'**
  String get noRequests;

  /// No description provided for @newLeaveRequest.
  ///
  /// In en, this message translates to:
  /// **'New leave request'**
  String get newLeaveRequest;

  /// No description provided for @leaveType.
  ///
  /// In en, this message translates to:
  /// **'Leave type'**
  String get leaveType;

  /// No description provided for @leaveDates.
  ///
  /// In en, this message translates to:
  /// **'Dates'**
  String get leaveDates;

  /// No description provided for @pickDates.
  ///
  /// In en, this message translates to:
  /// **'Choose dates'**
  String get pickDates;

  /// No description provided for @leaveReason.
  ///
  /// In en, this message translates to:
  /// **'Reason (optional)'**
  String get leaveReason;

  /// No description provided for @submit.
  ///
  /// In en, this message translates to:
  /// **'Submit'**
  String get submit;

  /// No description provided for @daysCount.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 day} =2{2 days} other{{count} days}}'**
  String daysCount(num count);

  /// No description provided for @leavePending.
  ///
  /// In en, this message translates to:
  /// **'Pending'**
  String get leavePending;

  /// No description provided for @leaveApproved.
  ///
  /// In en, this message translates to:
  /// **'Approved'**
  String get leaveApproved;

  /// No description provided for @leaveRejected.
  ///
  /// In en, this message translates to:
  /// **'Rejected'**
  String get leaveRejected;

  /// No description provided for @leaveCancelled.
  ///
  /// In en, this message translates to:
  /// **'Cancelled'**
  String get leaveCancelled;

  /// No description provided for @requestSubmitted.
  ///
  /// In en, this message translates to:
  /// **'Leave request sent'**
  String get requestSubmitted;

  /// No description provided for @noLeaveTypes.
  ///
  /// In en, this message translates to:
  /// **'Your company hasn\'t set up leave types yet.'**
  String get noLeaveTypes;

  /// No description provided for @errInsufficientBalance.
  ///
  /// In en, this message translates to:
  /// **'You don\'t have enough leave balance for these days.'**
  String get errInsufficientBalance;

  /// No description provided for @errOverlappingLeave.
  ///
  /// In en, this message translates to:
  /// **'You already have a leave request on these days.'**
  String get errOverlappingLeave;

  /// No description provided for @errLeaveUnavailable.
  ///
  /// In en, this message translates to:
  /// **'Leave requests are not enabled for your company.'**
  String get errLeaveUnavailable;

  /// No description provided for @errLeaveTypeNotFound.
  ///
  /// In en, this message translates to:
  /// **'This leave type is no longer available.'**
  String get errLeaveTypeNotFound;

  /// No description provided for @errInvalidDateRange.
  ///
  /// In en, this message translates to:
  /// **'Check the dates: the end date must be on or after the start date.'**
  String get errInvalidDateRange;

  /// No description provided for @navAdvances.
  ///
  /// In en, this message translates to:
  /// **'Advances'**
  String get navAdvances;

  /// Short label for Egyptian pounds shown after amounts.
  ///
  /// In en, this message translates to:
  /// **'EGP'**
  String get currencyEgp;

  /// An amount with its currency, e.g. 1,500 EGP.
  ///
  /// In en, this message translates to:
  /// **'{amount} {currency}'**
  String moneyAmount(String amount, String currency);

  /// No description provided for @advancesAvailableTitle.
  ///
  /// In en, this message translates to:
  /// **'You can request up to'**
  String get advancesAvailableTitle;

  /// No description provided for @advancesNoLimit.
  ///
  /// In en, this message translates to:
  /// **'Your company reviews each request.'**
  String get advancesNoLimit;

  /// No description provided for @advancesOutstanding.
  ///
  /// In en, this message translates to:
  /// **'Not yet deducted from your salary: {amount}'**
  String advancesOutstanding(String amount);

  /// No description provided for @advancesNoneAvailable.
  ///
  /// In en, this message translates to:
  /// **'You can\'t request a new advance until your current advances are deducted from your salary.'**
  String get advancesNoneAvailable;

  /// No description provided for @myAdvances.
  ///
  /// In en, this message translates to:
  /// **'My advances'**
  String get myAdvances;

  /// No description provided for @noAdvances.
  ///
  /// In en, this message translates to:
  /// **'No advance requests yet'**
  String get noAdvances;

  /// No description provided for @newAdvance.
  ///
  /// In en, this message translates to:
  /// **'Request an advance'**
  String get newAdvance;

  /// No description provided for @advanceAmount.
  ///
  /// In en, this message translates to:
  /// **'Amount'**
  String get advanceAmount;

  /// No description provided for @advanceAmountHelper.
  ///
  /// In en, this message translates to:
  /// **'Whole Egyptian pounds, no piasters'**
  String get advanceAmountHelper;

  /// No description provided for @advanceMaxHint.
  ///
  /// In en, this message translates to:
  /// **'Available to you: {amount}'**
  String advanceMaxHint(String amount);

  /// No description provided for @advanceReason.
  ///
  /// In en, this message translates to:
  /// **'Reason (optional)'**
  String get advanceReason;

  /// No description provided for @advanceRequestedOn.
  ///
  /// In en, this message translates to:
  /// **'Requested {date}'**
  String advanceRequestedOn(String date);

  /// No description provided for @advanceDeductIn.
  ///
  /// In en, this message translates to:
  /// **'To be deducted from {month} payroll'**
  String advanceDeductIn(String month);

  /// No description provided for @advanceDeductedIn.
  ///
  /// In en, this message translates to:
  /// **'Deducted from {month} payroll'**
  String advanceDeductedIn(String month);

  /// No description provided for @advanceDecisionNote.
  ///
  /// In en, this message translates to:
  /// **'HR note: {note}'**
  String advanceDecisionNote(String note);

  /// No description provided for @advancePending.
  ///
  /// In en, this message translates to:
  /// **'Pending'**
  String get advancePending;

  /// No description provided for @advanceApproved.
  ///
  /// In en, this message translates to:
  /// **'Approved'**
  String get advanceApproved;

  /// No description provided for @advanceRejected.
  ///
  /// In en, this message translates to:
  /// **'Rejected'**
  String get advanceRejected;

  /// No description provided for @advanceCancelled.
  ///
  /// In en, this message translates to:
  /// **'Cancelled'**
  String get advanceCancelled;

  /// No description provided for @advanceDeducted.
  ///
  /// In en, this message translates to:
  /// **'Deducted'**
  String get advanceDeducted;

  /// No description provided for @advanceSubmitted.
  ///
  /// In en, this message translates to:
  /// **'Advance request sent'**
  String get advanceSubmitted;

  /// No description provided for @errAdvanceAmountInvalid.
  ///
  /// In en, this message translates to:
  /// **'Enter a whole amount above zero.'**
  String get errAdvanceAmountInvalid;

  /// No description provided for @errAdvanceAmountTooLarge.
  ///
  /// In en, this message translates to:
  /// **'This amount is too large.'**
  String get errAdvanceAmountTooLarge;

  /// No description provided for @errAdvanceAboveLimit.
  ///
  /// In en, this message translates to:
  /// **'The most you can request right now is {amount}.'**
  String errAdvanceAboveLimit(String amount);

  /// No description provided for @errAdvanceAboveSalary.
  ///
  /// In en, this message translates to:
  /// **'This amount is more than your monthly salary allows.'**
  String get errAdvanceAboveSalary;

  /// No description provided for @errAdvancesUnavailable.
  ///
  /// In en, this message translates to:
  /// **'Salary advances are not enabled for your company.'**
  String get errAdvancesUnavailable;

  /// No description provided for @errInvalidAdvance.
  ///
  /// In en, this message translates to:
  /// **'Check the amount: it must be a whole number of pounds above zero.'**
  String get errInvalidAdvance;

  /// No description provided for @errOnlyPublicHolidays.
  ///
  /// In en, this message translates to:
  /// **'Every day you picked is a public holiday, so you don\'t need leave for them.'**
  String get errOnlyPublicHolidays;

  /// No description provided for @navMissions.
  ///
  /// In en, this message translates to:
  /// **'Missions'**
  String get navMissions;

  /// No description provided for @missionsIntro.
  ///
  /// In en, this message translates to:
  /// **'A mission lets you clock in away from your branch on the days your manager approves.'**
  String get missionsIntro;

  /// No description provided for @myMissions.
  ///
  /// In en, this message translates to:
  /// **'My missions'**
  String get myMissions;

  /// No description provided for @noMissions.
  ///
  /// In en, this message translates to:
  /// **'No mission requests yet'**
  String get noMissions;

  /// No description provided for @newMission.
  ///
  /// In en, this message translates to:
  /// **'Request a mission'**
  String get newMission;

  /// No description provided for @missionStartDate.
  ///
  /// In en, this message translates to:
  /// **'Date: {date}'**
  String missionStartDate(String date);

  /// No description provided for @missionEndDate.
  ///
  /// In en, this message translates to:
  /// **'Until: {date}'**
  String missionEndDate(String date);

  /// No description provided for @missionAddEndDate.
  ///
  /// In en, this message translates to:
  /// **'Add an end date (more than one day)'**
  String get missionAddEndDate;

  /// No description provided for @missionRemoveEndDate.
  ///
  /// In en, this message translates to:
  /// **'Remove the end date'**
  String get missionRemoveEndDate;

  /// No description provided for @missionReason.
  ///
  /// In en, this message translates to:
  /// **'Reason'**
  String get missionReason;

  /// No description provided for @missionReasonHint.
  ///
  /// In en, this message translates to:
  /// **'e.g. Visiting a client in Maadi'**
  String get missionReasonHint;

  /// No description provided for @missionLocation.
  ///
  /// In en, this message translates to:
  /// **'Place (optional)'**
  String get missionLocation;

  /// No description provided for @missionDecisionNote.
  ///
  /// In en, this message translates to:
  /// **'Manager\'s note: {note}'**
  String missionDecisionNote(String note);

  /// No description provided for @missionPending.
  ///
  /// In en, this message translates to:
  /// **'Pending'**
  String get missionPending;

  /// No description provided for @missionApproved.
  ///
  /// In en, this message translates to:
  /// **'Approved'**
  String get missionApproved;

  /// No description provided for @missionRejected.
  ///
  /// In en, this message translates to:
  /// **'Rejected'**
  String get missionRejected;

  /// No description provided for @missionCancelled.
  ///
  /// In en, this message translates to:
  /// **'Cancelled'**
  String get missionCancelled;

  /// No description provided for @missionCancel.
  ///
  /// In en, this message translates to:
  /// **'Cancel mission'**
  String get missionCancel;

  /// No description provided for @missionCancelConfirm.
  ///
  /// In en, this message translates to:
  /// **'Cancel this mission request?'**
  String get missionCancelConfirm;

  /// No description provided for @missionKeep.
  ///
  /// In en, this message translates to:
  /// **'Keep it'**
  String get missionKeep;

  /// No description provided for @missionCancelledNotice.
  ///
  /// In en, this message translates to:
  /// **'Mission cancelled'**
  String get missionCancelledNotice;

  /// No description provided for @missionSubmitted.
  ///
  /// In en, this message translates to:
  /// **'Mission request sent to your manager'**
  String get missionSubmitted;

  /// No description provided for @missionTodayTitle.
  ///
  /// In en, this message translates to:
  /// **'Approved mission today'**
  String get missionTodayTitle;

  /// No description provided for @missionTodayBody.
  ///
  /// In en, this message translates to:
  /// **'You can clock in from outside your branch today.'**
  String get missionTodayBody;

  /// No description provided for @missionTodayPlace.
  ///
  /// In en, this message translates to:
  /// **'Place: {place}'**
  String missionTodayPlace(String place);

  /// No description provided for @errMissionReasonShort.
  ///
  /// In en, this message translates to:
  /// **'Write at least 3 characters.'**
  String get errMissionReasonShort;

  /// No description provided for @errMissionInvalidDate.
  ///
  /// In en, this message translates to:
  /// **'This date is not valid.'**
  String get errMissionInvalidDate;

  /// No description provided for @errMissionEndBeforeStart.
  ///
  /// In en, this message translates to:
  /// **'The end date must be on or after the start date.'**
  String get errMissionEndBeforeStart;

  /// No description provided for @errMissionTooLong.
  ///
  /// In en, this message translates to:
  /// **'A mission can be at most 31 days.'**
  String get errMissionTooLong;

  /// No description provided for @errMissionTooOld.
  ///
  /// In en, this message translates to:
  /// **'A mission can start at most 7 days ago.'**
  String get errMissionTooOld;

  /// No description provided for @errMissionTooFarAhead.
  ///
  /// In en, this message translates to:
  /// **'A mission can start at most 90 days from today.'**
  String get errMissionTooFarAhead;

  /// No description provided for @errOverlappingMission.
  ///
  /// In en, this message translates to:
  /// **'You already have a mission on these days.'**
  String get errOverlappingMission;

  /// No description provided for @errMissionNotFound.
  ///
  /// In en, this message translates to:
  /// **'This mission no longer exists.'**
  String get errMissionNotFound;

  /// No description provided for @errMissionNotCancellable.
  ///
  /// In en, this message translates to:
  /// **'This mission can no longer be cancelled.'**
  String get errMissionNotCancellable;

  /// No description provided for @outsideWorkAreaTitle.
  ///
  /// In en, this message translates to:
  /// **'You\'re outside the work area'**
  String get outsideWorkAreaTitle;

  /// No description provided for @outsideWorkAreaBody.
  ///
  /// In en, this message translates to:
  /// **'You have no approved mission today. If you\'re working away from the branch, request a mission so your manager can approve it.'**
  String get outsideWorkAreaBody;

  /// No description provided for @resultOnMission.
  ///
  /// In en, this message translates to:
  /// **'Recorded on your approved mission.'**
  String get resultOnMission;

  /// No description provided for @resultAtOtherBranch.
  ///
  /// In en, this message translates to:
  /// **'Recorded at a branch other than yours.'**
  String get resultAtOtherBranch;

  /// No description provided for @dayTypeHoliday.
  ///
  /// In en, this message translates to:
  /// **'Today is a public holiday.'**
  String get dayTypeHoliday;

  /// No description provided for @dayTypeDayOff.
  ///
  /// In en, this message translates to:
  /// **'Today is your day off.'**
  String get dayTypeDayOff;

  /// No description provided for @dayTypeHolidayWork.
  ///
  /// In en, this message translates to:
  /// **'Today is a public holiday — clocking in counts as work on a public holiday.'**
  String get dayTypeHolidayWork;

  /// No description provided for @dayTypeDayOffWork.
  ///
  /// In en, this message translates to:
  /// **'Today is your day off — clocking in counts as work on a day off.'**
  String get dayTypeDayOffWork;

  /// No description provided for @errNoScheduleHoliday.
  ///
  /// In en, this message translates to:
  /// **'Today is a public holiday, and clocking in isn\'t open to you today. If you were asked to work, ask your manager to add a shift.'**
  String get errNoScheduleHoliday;

  /// No description provided for @errNoScheduleDayOff.
  ///
  /// In en, this message translates to:
  /// **'Today is your day off, and clocking in isn\'t open to you today. If you were asked to work, ask your manager to add a shift.'**
  String get errNoScheduleDayOff;

  /// No description provided for @nowLabel.
  ///
  /// In en, this message translates to:
  /// **'Now'**
  String get nowLabel;

  /// No description provided for @geofenceMapLabel.
  ///
  /// In en, this message translates to:
  /// **'Branch area'**
  String get geofenceMapLabel;

  /// No description provided for @geofenceInside.
  ///
  /// In en, this message translates to:
  /// **'Inside the branch area at your {time} punch'**
  String geofenceInside(String time);

  /// No description provided for @geofenceOutside.
  ///
  /// In en, this message translates to:
  /// **'Outside the branch area at your {time} punch'**
  String geofenceOutside(String time);

  /// No description provided for @geofenceUnknown.
  ///
  /// In en, this message translates to:
  /// **'Your location is checked when you clock'**
  String get geofenceUnknown;

  /// No description provided for @loginUsePhone.
  ///
  /// In en, this message translates to:
  /// **'Sign in by phone'**
  String get loginUsePhone;

  /// No description provided for @loginUsePassword.
  ///
  /// In en, this message translates to:
  /// **'Use email and password instead'**
  String get loginUsePassword;

  /// No description provided for @loginPhoneNumber.
  ///
  /// In en, this message translates to:
  /// **'Mobile number'**
  String get loginPhoneNumber;

  /// No description provided for @loginSendCode.
  ///
  /// In en, this message translates to:
  /// **'Send verification code'**
  String get loginSendCode;

  /// No description provided for @loginCode.
  ///
  /// In en, this message translates to:
  /// **'Verification code'**
  String get loginCode;

  /// No description provided for @loginCodeInstructions.
  ///
  /// In en, this message translates to:
  /// **'Enter the code sent to your mobile number.'**
  String get loginCodeInstructions;

  /// No description provided for @loginVerifyCode.
  ///
  /// In en, this message translates to:
  /// **'Verify code'**
  String get loginVerifyCode;

  /// No description provided for @loginResendCode.
  ///
  /// In en, this message translates to:
  /// **'Send another code'**
  String get loginResendCode;

  /// No description provided for @loginResendAfter.
  ///
  /// In en, this message translates to:
  /// **'Send again in {seconds} s'**
  String loginResendAfter(int seconds);

  /// No description provided for @loginChangeNumber.
  ///
  /// In en, this message translates to:
  /// **'Change mobile number'**
  String get loginChangeNumber;

  /// No description provided for @loginChooseWorkspace.
  ///
  /// In en, this message translates to:
  /// **'Choose your workspace'**
  String get loginChooseWorkspace;

  /// No description provided for @errPhoneUnavailable.
  ///
  /// In en, this message translates to:
  /// **'Phone sign-in is unavailable. Use email and password.'**
  String get errPhoneUnavailable;

  /// No description provided for @errPhoneInvalid.
  ///
  /// In en, this message translates to:
  /// **'Enter a valid mobile number. Outside Egypt, include the country code, e.g. +966.'**
  String get errPhoneInvalid;

  /// No description provided for @errPhoneWait.
  ///
  /// In en, this message translates to:
  /// **'Please wait before requesting another code.'**
  String get errPhoneWait;

  /// No description provided for @errPhoneCodeInvalid.
  ///
  /// In en, this message translates to:
  /// **'Enter the correct six-digit code.'**
  String get errPhoneCodeInvalid;

  /// No description provided for @errPhoneExpired.
  ///
  /// In en, this message translates to:
  /// **'The code or sign-in session expired. Request a new code.'**
  String get errPhoneExpired;

  /// No description provided for @homeConfirmedPunch.
  ///
  /// In en, this message translates to:
  /// **'Last confirmed attendance'**
  String get homeConfirmedPunch;

  /// No description provided for @homeNoConfirmedPunch.
  ///
  /// In en, this message translates to:
  /// **'No confirmed attendance shown'**
  String get homeNoConfirmedPunch;

  /// No description provided for @homeAttemptRejected.
  ///
  /// In en, this message translates to:
  /// **'Latest attempt rejected'**
  String get homeAttemptRejected;

  /// No description provided for @homeAttemptReview.
  ///
  /// In en, this message translates to:
  /// **'Latest attempt under review'**
  String get homeAttemptReview;

  /// No description provided for @homeAttemptUnconfirmed.
  ///
  /// In en, this message translates to:
  /// **'Latest attempt not confirmed'**
  String get homeAttemptUnconfirmed;

  /// No description provided for @loginPilotUseEmail.
  ///
  /// In en, this message translates to:
  /// **'Use email and password'**
  String get loginPilotUseEmail;

  /// No description provided for @loginPilotUseMobile.
  ///
  /// In en, this message translates to:
  /// **'Use mobile number and password'**
  String get loginPilotUseMobile;

  /// No description provided for @loginPilotFirstSignIn.
  ///
  /// In en, this message translates to:
  /// **'First sign-in: replace the temporary password before continuing.'**
  String get loginPilotFirstSignIn;

  /// No description provided for @loginPilotNewPassword.
  ///
  /// In en, this message translates to:
  /// **'New password'**
  String get loginPilotNewPassword;

  /// No description provided for @loginPilotPasswordRequirements.
  ///
  /// In en, this message translates to:
  /// **'Choose at least 6 characters with a letter and a digit (0–9).'**
  String get loginPilotPasswordRequirements;

  /// No description provided for @loginPilotPasswordExpired.
  ///
  /// In en, this message translates to:
  /// **'The temporary password expired. Ask your company owner for a new one.'**
  String get loginPilotPasswordExpired;

  /// No description provided for @loginPilotMobileSubtitle.
  ///
  /// In en, this message translates to:
  /// **'Enter the mobile number and password from your company.'**
  String get loginPilotMobileSubtitle;

  /// No description provided for @loginPilotInvalidCredentials.
  ///
  /// In en, this message translates to:
  /// **'The mobile number or password is incorrect.'**
  String get loginPilotInvalidCredentials;

  /// No description provided for @navAttendance.
  ///
  /// In en, this message translates to:
  /// **'Attendance'**
  String get navAttendance;

  /// No description provided for @navSchedule.
  ///
  /// In en, this message translates to:
  /// **'Schedule'**
  String get navSchedule;

  /// No description provided for @navProfile.
  ///
  /// In en, this message translates to:
  /// **'Account'**
  String get navProfile;

  /// No description provided for @requestsLeave.
  ///
  /// In en, this message translates to:
  /// **'Leave'**
  String get requestsLeave;

  /// No description provided for @monthSummaryTitle.
  ///
  /// In en, this message translates to:
  /// **'This month'**
  String get monthSummaryTitle;

  /// No description provided for @prevMonth.
  ///
  /// In en, this message translates to:
  /// **'Previous month'**
  String get prevMonth;

  /// No description provided for @nextMonth.
  ///
  /// In en, this message translates to:
  /// **'Next month'**
  String get nextMonth;

  /// No description provided for @statDaysWorked.
  ///
  /// In en, this message translates to:
  /// **'Days worked'**
  String get statDaysWorked;

  /// No description provided for @statLate.
  ///
  /// In en, this message translates to:
  /// **'Late'**
  String get statLate;

  /// No description provided for @statAbsent.
  ///
  /// In en, this message translates to:
  /// **'Absent'**
  String get statAbsent;

  /// No description provided for @statHours.
  ///
  /// In en, this message translates to:
  /// **'Hours worked'**
  String get statHours;

  /// No description provided for @statOvertime.
  ///
  /// In en, this message translates to:
  /// **'Overtime'**
  String get statOvertime;

  /// No description provided for @statEarlyLeave.
  ///
  /// In en, this message translates to:
  /// **'Left early'**
  String get statEarlyLeave;

  /// No description provided for @statLeaveDays.
  ///
  /// In en, this message translates to:
  /// **'Leave days'**
  String get statLeaveDays;

  /// No description provided for @statMissingOut.
  ///
  /// In en, this message translates to:
  /// **'No clock-out'**
  String get statMissingOut;

  /// No description provided for @lateTimes.
  ///
  /// In en, this message translates to:
  /// **'{count} times · {minutes} min'**
  String lateTimes(int count, int minutes);

  /// No description provided for @hoursValue.
  ///
  /// In en, this message translates to:
  /// **'{hours} h'**
  String hoursValue(String hours);

  /// No description provided for @minutesValue.
  ///
  /// In en, this message translates to:
  /// **'{minutes} min'**
  String minutesValue(int minutes);

  /// No description provided for @daysTitle.
  ///
  /// In en, this message translates to:
  /// **'Day by day'**
  String get daysTitle;

  /// No description provided for @noDaysThisMonth.
  ///
  /// In en, this message translates to:
  /// **'No attendance recorded this month yet.'**
  String get noDaysThisMonth;

  /// No description provided for @pendingReview.
  ///
  /// In en, this message translates to:
  /// **'Pending review'**
  String get pendingReview;

  /// No description provided for @recentPunchesButton.
  ///
  /// In en, this message translates to:
  /// **'Latest punches'**
  String get recentPunchesButton;

  /// No description provided for @dayOn_ON_TIME.
  ///
  /// In en, this message translates to:
  /// **'On time'**
  String get dayOn_ON_TIME;

  /// No description provided for @dayOn_LATE.
  ///
  /// In en, this message translates to:
  /// **'Late'**
  String get dayOn_LATE;

  /// No description provided for @dayOn_ABSENT.
  ///
  /// In en, this message translates to:
  /// **'Absent'**
  String get dayOn_ABSENT;

  /// No description provided for @dayOn_EARLY_LEAVE.
  ///
  /// In en, this message translates to:
  /// **'Left early'**
  String get dayOn_EARLY_LEAVE;

  /// No description provided for @dayOn_LATE_AND_EARLY_LEAVE.
  ///
  /// In en, this message translates to:
  /// **'Late & left early'**
  String get dayOn_LATE_AND_EARLY_LEAVE;

  /// No description provided for @dayOn_OVERTIME.
  ///
  /// In en, this message translates to:
  /// **'Overtime'**
  String get dayOn_OVERTIME;

  /// No description provided for @dayOn_MISSING_CLOCK_OUT.
  ///
  /// In en, this message translates to:
  /// **'No clock-out'**
  String get dayOn_MISSING_CLOCK_OUT;

  /// No description provided for @dayOn_OUTSIDE_GEOFENCE.
  ///
  /// In en, this message translates to:
  /// **'Outside area'**
  String get dayOn_OUTSIDE_GEOFENCE;

  /// No description provided for @dayOn_NO_SCHEDULE.
  ///
  /// In en, this message translates to:
  /// **'No shift'**
  String get dayOn_NO_SCHEDULE;

  /// No description provided for @dayOn_PENDING_APPROVAL.
  ///
  /// In en, this message translates to:
  /// **'Pending approval'**
  String get dayOn_PENDING_APPROVAL;

  /// No description provided for @dayOn_OFF.
  ///
  /// In en, this message translates to:
  /// **'Day off'**
  String get dayOn_OFF;

  /// No description provided for @dayOn_LEAVE.
  ///
  /// In en, this message translates to:
  /// **'Leave'**
  String get dayOn_LEAVE;

  /// No description provided for @dayOn_REST_DAY_WORK.
  ///
  /// In en, this message translates to:
  /// **'Worked on day off'**
  String get dayOn_REST_DAY_WORK;

  /// No description provided for @dayOn_HOLIDAY.
  ///
  /// In en, this message translates to:
  /// **'Holiday'**
  String get dayOn_HOLIDAY;

  /// No description provided for @dayOn_HOLIDAY_WORK.
  ///
  /// In en, this message translates to:
  /// **'Worked on holiday'**
  String get dayOn_HOLIDAY_WORK;

  /// No description provided for @scheduleTitle.
  ///
  /// In en, this message translates to:
  /// **'My schedule'**
  String get scheduleTitle;

  /// No description provided for @noShiftsThisMonth.
  ///
  /// In en, this message translates to:
  /// **'No shifts scheduled this month.'**
  String get noShiftsThisMonth;

  /// No description provided for @today.
  ///
  /// In en, this message translates to:
  /// **'Today'**
  String get today;

  /// No description provided for @shiftOff.
  ///
  /// In en, this message translates to:
  /// **'Day off'**
  String get shiftOff;

  /// No description provided for @shiftLeave.
  ///
  /// In en, this message translates to:
  /// **'Leave'**
  String get shiftLeave;

  /// No description provided for @profileTitle.
  ///
  /// In en, this message translates to:
  /// **'My account'**
  String get profileTitle;

  /// No description provided for @profileCode.
  ///
  /// In en, this message translates to:
  /// **'Employee code'**
  String get profileCode;

  /// No description provided for @profileJob.
  ///
  /// In en, this message translates to:
  /// **'Job title'**
  String get profileJob;

  /// No description provided for @profileDepartment.
  ///
  /// In en, this message translates to:
  /// **'Department'**
  String get profileDepartment;

  /// No description provided for @profileBranch.
  ///
  /// In en, this message translates to:
  /// **'Branch'**
  String get profileBranch;

  /// No description provided for @profileManager.
  ///
  /// In en, this message translates to:
  /// **'Manager'**
  String get profileManager;

  /// No description provided for @profileCompany.
  ///
  /// In en, this message translates to:
  /// **'Company'**
  String get profileCompany;

  /// No description provided for @profileStartDate.
  ///
  /// In en, this message translates to:
  /// **'Start date'**
  String get profileStartDate;

  /// No description provided for @profilePhone.
  ///
  /// In en, this message translates to:
  /// **'Phone'**
  String get profilePhone;

  /// No description provided for @profileEmail.
  ///
  /// In en, this message translates to:
  /// **'Email'**
  String get profileEmail;

  /// No description provided for @profileWorkInfo.
  ///
  /// In en, this message translates to:
  /// **'Work details'**
  String get profileWorkInfo;

  /// No description provided for @profileContact.
  ///
  /// In en, this message translates to:
  /// **'Contact'**
  String get profileContact;

  /// No description provided for @profileSettings.
  ///
  /// In en, this message translates to:
  /// **'Settings'**
  String get profileSettings;

  /// No description provided for @profileDataHint.
  ///
  /// In en, this message translates to:
  /// **'To correct any of this, contact HR.'**
  String get profileDataHint;

  /// No description provided for @changePassword.
  ///
  /// In en, this message translates to:
  /// **'Change password'**
  String get changePassword;

  /// No description provided for @currentPassword.
  ///
  /// In en, this message translates to:
  /// **'Current password'**
  String get currentPassword;

  /// No description provided for @newPasswordLabel.
  ///
  /// In en, this message translates to:
  /// **'New password'**
  String get newPasswordLabel;

  /// No description provided for @confirmNewPassword.
  ///
  /// In en, this message translates to:
  /// **'Confirm new password'**
  String get confirmNewPassword;

  /// No description provided for @passwordsDoNotMatch.
  ///
  /// In en, this message translates to:
  /// **'The two passwords do not match.'**
  String get passwordsDoNotMatch;

  /// No description provided for @passwordRuleHint.
  ///
  /// In en, this message translates to:
  /// **'At least {min} characters with a letter and a number.'**
  String passwordRuleHint(int min);

  /// No description provided for @passwordChanged.
  ///
  /// In en, this message translates to:
  /// **'Password changed.'**
  String get passwordChanged;

  /// No description provided for @save.
  ///
  /// In en, this message translates to:
  /// **'Save'**
  String get save;

  /// No description provided for @language.
  ///
  /// In en, this message translates to:
  /// **'Language'**
  String get language;

  /// No description provided for @errInvalidCurrentPassword.
  ///
  /// In en, this message translates to:
  /// **'The current password is wrong.'**
  String get errInvalidCurrentPassword;

  /// No description provided for @errAccountLocked.
  ///
  /// In en, this message translates to:
  /// **'Too many wrong attempts. Try again in 15 minutes.'**
  String get errAccountLocked;

  /// No description provided for @faceCheckRequiredTitle.
  ///
  /// In en, this message translates to:
  /// **'Face check is required'**
  String get faceCheckRequiredTitle;

  /// No description provided for @faceCheckRequiredBody.
  ///
  /// In en, this message translates to:
  /// **'Your company asks for a face check when you clock in. This version of the app cannot do it yet, so clocking in may fail. Please contact HR.'**
  String get faceCheckRequiredBody;

  /// No description provided for @myRecords.
  ///
  /// In en, this message translates to:
  /// **'My records'**
  String get myRecords;

  /// No description provided for @warningsTitle.
  ///
  /// In en, this message translates to:
  /// **'Warnings'**
  String get warningsTitle;

  /// No description provided for @trainingTitle.
  ///
  /// In en, this message translates to:
  /// **'Training'**
  String get trainingTitle;

  /// No description provided for @assetsTitle.
  ///
  /// In en, this message translates to:
  /// **'Items in my custody'**
  String get assetsTitle;

  /// No description provided for @payslipsTitle.
  ///
  /// In en, this message translates to:
  /// **'Payslips'**
  String get payslipsTitle;

  /// No description provided for @updatesTitle.
  ///
  /// In en, this message translates to:
  /// **'Updates'**
  String get updatesTitle;

  /// No description provided for @noWarnings.
  ///
  /// In en, this message translates to:
  /// **'No warnings. Keep it up!'**
  String get noWarnings;

  /// No description provided for @noTraining.
  ///
  /// In en, this message translates to:
  /// **'No training assigned to you.'**
  String get noTraining;

  /// No description provided for @noAssets.
  ///
  /// In en, this message translates to:
  /// **'No company items in your custody.'**
  String get noAssets;

  /// No description provided for @noPayslips.
  ///
  /// In en, this message translates to:
  /// **'No approved payslips yet.'**
  String get noPayslips;

  /// No description provided for @noUpdates.
  ///
  /// In en, this message translates to:
  /// **'Nothing new in the last 30 days.'**
  String get noUpdates;

  /// No description provided for @featureNotInPlan.
  ///
  /// In en, this message translates to:
  /// **'This isn\'t included in your company\'s plan.'**
  String get featureNotInPlan;

  /// No description provided for @payslipsDisabled.
  ///
  /// In en, this message translates to:
  /// **'Your company hasn\'t turned on payslips in the app.'**
  String get payslipsDisabled;

  /// No description provided for @acknowledge.
  ///
  /// In en, this message translates to:
  /// **'I have read it'**
  String get acknowledge;

  /// No description provided for @acknowledged.
  ///
  /// In en, this message translates to:
  /// **'Acknowledged'**
  String get acknowledged;

  /// No description provided for @actionTaken.
  ///
  /// In en, this message translates to:
  /// **'Action taken'**
  String get actionTaken;

  /// No description provided for @warningOpen.
  ///
  /// In en, this message translates to:
  /// **'Open'**
  String get warningOpen;

  /// No description provided for @warningResolved.
  ///
  /// In en, this message translates to:
  /// **'Resolved'**
  String get warningResolved;

  /// No description provided for @severity_LOW.
  ///
  /// In en, this message translates to:
  /// **'Low'**
  String get severity_LOW;

  /// No description provided for @severity_MEDIUM.
  ///
  /// In en, this message translates to:
  /// **'Medium'**
  String get severity_MEDIUM;

  /// No description provided for @severity_HIGH.
  ///
  /// In en, this message translates to:
  /// **'High'**
  String get severity_HIGH;

  /// No description provided for @severity_CRITICAL.
  ///
  /// In en, this message translates to:
  /// **'Critical'**
  String get severity_CRITICAL;

  /// No description provided for @warnType_ATTENDANCE.
  ///
  /// In en, this message translates to:
  /// **'Attendance'**
  String get warnType_ATTENDANCE;

  /// No description provided for @warnType_BEHAVIOR.
  ///
  /// In en, this message translates to:
  /// **'Behaviour'**
  String get warnType_BEHAVIOR;

  /// No description provided for @warnType_POLICY.
  ///
  /// In en, this message translates to:
  /// **'Policy'**
  String get warnType_POLICY;

  /// No description provided for @warnType_SAFETY.
  ///
  /// In en, this message translates to:
  /// **'Safety'**
  String get warnType_SAFETY;

  /// No description provided for @warnType_CASHIER.
  ///
  /// In en, this message translates to:
  /// **'Cashier'**
  String get warnType_CASHIER;

  /// No description provided for @warnType_CUSTOMER_COMPLAINT.
  ///
  /// In en, this message translates to:
  /// **'Customer complaint'**
  String get warnType_CUSTOMER_COMPLAINT;

  /// No description provided for @warnType_OTHER.
  ///
  /// In en, this message translates to:
  /// **'Other'**
  String get warnType_OTHER;

  /// No description provided for @training_ASSIGNED.
  ///
  /// In en, this message translates to:
  /// **'Assigned'**
  String get training_ASSIGNED;

  /// No description provided for @training_IN_PROGRESS.
  ///
  /// In en, this message translates to:
  /// **'In progress'**
  String get training_IN_PROGRESS;

  /// No description provided for @training_COMPLETED.
  ///
  /// In en, this message translates to:
  /// **'Completed'**
  String get training_COMPLETED;

  /// No description provided for @training_OVERDUE.
  ///
  /// In en, this message translates to:
  /// **'Overdue'**
  String get training_OVERDUE;

  /// No description provided for @dueOn.
  ///
  /// In en, this message translates to:
  /// **'Due {date}'**
  String dueOn(String date);

  /// No description provided for @completedOn.
  ///
  /// In en, this message translates to:
  /// **'Completed {date}'**
  String completedOn(String date);

  /// No description provided for @scoreValue.
  ///
  /// In en, this message translates to:
  /// **'Score {score}'**
  String scoreValue(int score);

  /// No description provided for @asset_ASSIGNED.
  ///
  /// In en, this message translates to:
  /// **'With you'**
  String get asset_ASSIGNED;

  /// No description provided for @asset_RETURNED.
  ///
  /// In en, this message translates to:
  /// **'Returned'**
  String get asset_RETURNED;

  /// No description provided for @asset_LOST.
  ///
  /// In en, this message translates to:
  /// **'Lost'**
  String get asset_LOST;

  /// No description provided for @asset_DAMAGED.
  ///
  /// In en, this message translates to:
  /// **'Damaged'**
  String get asset_DAMAGED;

  /// No description provided for @receivedOn.
  ///
  /// In en, this message translates to:
  /// **'Received {date}'**
  String receivedOn(String date);

  /// No description provided for @returnedOn.
  ///
  /// In en, this message translates to:
  /// **'Returned {date}'**
  String returnedOn(String date);

  /// No description provided for @netSalary.
  ///
  /// In en, this message translates to:
  /// **'Net salary'**
  String get netSalary;

  /// No description provided for @baseSalary.
  ///
  /// In en, this message translates to:
  /// **'Basic salary'**
  String get baseSalary;

  /// No description provided for @overtimePay.
  ///
  /// In en, this message translates to:
  /// **'Overtime'**
  String get overtimePay;

  /// No description provided for @otherAdditions.
  ///
  /// In en, this message translates to:
  /// **'Other additions'**
  String get otherAdditions;

  /// No description provided for @absenceDeduction.
  ///
  /// In en, this message translates to:
  /// **'Absence deduction'**
  String get absenceDeduction;

  /// No description provided for @lateDeduction.
  ///
  /// In en, this message translates to:
  /// **'Lateness deduction'**
  String get lateDeduction;

  /// No description provided for @insurance.
  ///
  /// In en, this message translates to:
  /// **'Social insurance'**
  String get insurance;

  /// No description provided for @incomeTax.
  ///
  /// In en, this message translates to:
  /// **'Income tax'**
  String get incomeTax;

  /// No description provided for @martyrsFund.
  ///
  /// In en, this message translates to:
  /// **'Martyrs fund'**
  String get martyrsFund;

  /// No description provided for @totalDeductions.
  ///
  /// In en, this message translates to:
  /// **'Total deductions'**
  String get totalDeductions;

  /// No description provided for @payslipDays.
  ///
  /// In en, this message translates to:
  /// **'{present} days present · {absent} absent · {leave} leave'**
  String payslipDays(int present, int absent, int leave);

  /// No description provided for @update_LEAVE_APPROVED.
  ///
  /// In en, this message translates to:
  /// **'Leave approved'**
  String get update_LEAVE_APPROVED;

  /// No description provided for @update_LEAVE_REJECTED.
  ///
  /// In en, this message translates to:
  /// **'Leave rejected'**
  String get update_LEAVE_REJECTED;

  /// No description provided for @update_MISSION_APPROVED.
  ///
  /// In en, this message translates to:
  /// **'Mission approved'**
  String get update_MISSION_APPROVED;

  /// No description provided for @update_MISSION_REJECTED.
  ///
  /// In en, this message translates to:
  /// **'Mission rejected'**
  String get update_MISSION_REJECTED;

  /// No description provided for @update_ADVANCE_APPROVED.
  ///
  /// In en, this message translates to:
  /// **'Advance approved'**
  String get update_ADVANCE_APPROVED;

  /// No description provided for @update_ADVANCE_REJECTED.
  ///
  /// In en, this message translates to:
  /// **'Advance rejected'**
  String get update_ADVANCE_REJECTED;

  /// No description provided for @update_WARNING.
  ///
  /// In en, this message translates to:
  /// **'New warning'**
  String get update_WARNING;

  /// No description provided for @update_TRAINING.
  ///
  /// In en, this message translates to:
  /// **'New training assigned'**
  String get update_TRAINING;

  /// No description provided for @update_ASSET.
  ///
  /// In en, this message translates to:
  /// **'Item handed to you'**
  String get update_ASSET;

  /// No description provided for @update_OTHER.
  ///
  /// In en, this message translates to:
  /// **'Request updated'**
  String get update_OTHER;

  /// No description provided for @update_OVERTIME_APPROVED.
  ///
  /// In en, this message translates to:
  /// **'Overtime approved'**
  String get update_OVERTIME_APPROVED;

  /// No description provided for @update_OVERTIME_REJECTED.
  ///
  /// In en, this message translates to:
  /// **'Overtime rejected'**
  String get update_OVERTIME_REJECTED;

  /// No description provided for @navMyRequests.
  ///
  /// In en, this message translates to:
  /// **'My requests'**
  String get navMyRequests;

  /// No description provided for @navMore.
  ///
  /// In en, this message translates to:
  /// **'More'**
  String get navMore;

  /// No description provided for @monthTitle.
  ///
  /// In en, this message translates to:
  /// **'Follow your month'**
  String get monthTitle;

  /// No description provided for @monthAttendance.
  ///
  /// In en, this message translates to:
  /// **'Attendance'**
  String get monthAttendance;

  /// No description provided for @monthAbsence.
  ///
  /// In en, this message translates to:
  /// **'Absence'**
  String get monthAbsence;

  /// No description provided for @monthPenalties.
  ///
  /// In en, this message translates to:
  /// **'Penalties'**
  String get monthPenalties;

  /// No description provided for @monthEstimatedDeductions.
  ///
  /// In en, this message translates to:
  /// **'Estimated deductions'**
  String get monthEstimatedDeductions;

  /// No description provided for @monthPotentialDeductions.
  ///
  /// In en, this message translates to:
  /// **'Potential deductions'**
  String get monthPotentialDeductions;

  /// No description provided for @monthDeductionEstimateHint.
  ///
  /// In en, this message translates to:
  /// **'Absences and penalties below are calculation indicators, not approved financial deductions. The approved payslip is the final record.'**
  String get monthDeductionEstimateHint;

  /// No description provided for @monthDeductions.
  ///
  /// In en, this message translates to:
  /// **'Deductions'**
  String get monthDeductions;

  /// No description provided for @monthOvertime.
  ///
  /// In en, this message translates to:
  /// **'Overtime'**
  String get monthOvertime;

  /// No description provided for @monthRestDays.
  ///
  /// In en, this message translates to:
  /// **'Rest days'**
  String get monthRestDays;

  /// No description provided for @monthExtraDays.
  ///
  /// In en, this message translates to:
  /// **'Rest-day work'**
  String get monthExtraDays;

  /// No description provided for @monthPermissions.
  ///
  /// In en, this message translates to:
  /// **'Permissions'**
  String get monthPermissions;

  /// No description provided for @monthDays.
  ///
  /// In en, this message translates to:
  /// **'{count} days'**
  String monthDays(int count);

  /// No description provided for @monthTimes.
  ///
  /// In en, this message translates to:
  /// **'{count} times'**
  String monthTimes(int count);

  /// No description provided for @monthHours.
  ///
  /// In en, this message translates to:
  /// **'{hours} h'**
  String monthHours(String hours);

  /// No description provided for @monthExpectedPay.
  ///
  /// In en, this message translates to:
  /// **'Expected pay so far: {amount}'**
  String monthExpectedPay(String amount);

  /// No description provided for @monthIncentives.
  ///
  /// In en, this message translates to:
  /// **'Incentives: {amount}'**
  String monthIncentives(String amount);

  /// No description provided for @monthPendingOvertime.
  ///
  /// In en, this message translates to:
  /// **'{minutes} min waiting for approval'**
  String monthPendingOvertime(int minutes);

  /// No description provided for @monthApprovedOvertime.
  ///
  /// In en, this message translates to:
  /// **'{minutes} min approved'**
  String monthApprovedOvertime(int minutes);

  /// No description provided for @monthLateDays.
  ///
  /// In en, this message translates to:
  /// **'Late on {count} days'**
  String monthLateDays(int count);

  /// No description provided for @monthNothing.
  ///
  /// In en, this message translates to:
  /// **'Nothing recorded this month.'**
  String get monthNothing;

  /// No description provided for @monthMoneyHidden.
  ///
  /// In en, this message translates to:
  /// **'Your company shows amounts on the payslip only.'**
  String get monthMoneyHidden;

  /// No description provided for @penaltyWarning.
  ///
  /// In en, this message translates to:
  /// **'Warning (no deduction)'**
  String get penaltyWarning;

  /// No description provided for @penaltyTime.
  ///
  /// In en, this message translates to:
  /// **'Time {n} this month'**
  String penaltyTime(int n);

  /// No description provided for @penaltyLateMinutes.
  ///
  /// In en, this message translates to:
  /// **'Late {minutes} min'**
  String penaltyLateMinutes(int minutes);

  /// No description provided for @trigger_LATE.
  ///
  /// In en, this message translates to:
  /// **'Late arrival'**
  String get trigger_LATE;

  /// No description provided for @trigger_EARLY_LEAVE.
  ///
  /// In en, this message translates to:
  /// **'Early leave'**
  String get trigger_EARLY_LEAVE;

  /// No description provided for @trigger_ABSENT.
  ///
  /// In en, this message translates to:
  /// **'Absence'**
  String get trigger_ABSENT;

  /// No description provided for @trigger_MISSING_CLOCK_OUT.
  ///
  /// In en, this message translates to:
  /// **'No clock-out'**
  String get trigger_MISSING_CLOCK_OUT;

  /// No description provided for @trigger_WARNING.
  ///
  /// In en, this message translates to:
  /// **'Warning from HR'**
  String get trigger_WARNING;

  /// No description provided for @overtimeTab.
  ///
  /// In en, this message translates to:
  /// **'Overtime'**
  String get overtimeTab;

  /// No description provided for @overtimeOff.
  ///
  /// In en, this message translates to:
  /// **'Your company does not use overtime requests.'**
  String get overtimeOff;

  /// No description provided for @overtimeAuto.
  ///
  /// In en, this message translates to:
  /// **'Overtime requests open by themselves after your clock-out. You can follow them here.'**
  String get overtimeAuto;

  /// No description provided for @overtimeCanAsk.
  ///
  /// In en, this message translates to:
  /// **'Days you can ask for'**
  String get overtimeCanAsk;

  /// No description provided for @overtimeNoDays.
  ///
  /// In en, this message translates to:
  /// **'No overtime to ask for in the last 14 days.'**
  String get overtimeNoDays;

  /// No description provided for @overtimeAsk.
  ///
  /// In en, this message translates to:
  /// **'Ask'**
  String get overtimeAsk;

  /// No description provided for @overtimeReason.
  ///
  /// In en, this message translates to:
  /// **'What was the extra work?'**
  String get overtimeReason;

  /// No description provided for @overtimeSent.
  ///
  /// In en, this message translates to:
  /// **'Request sent to your manager.'**
  String get overtimeSent;

  /// No description provided for @overtimeMinutes.
  ///
  /// In en, this message translates to:
  /// **'{minutes} min'**
  String overtimeMinutes(int minutes);

  /// No description provided for @overtimeMyRequests.
  ///
  /// In en, this message translates to:
  /// **'My overtime requests'**
  String get overtimeMyRequests;

  /// No description provided for @overtimeWaitingManager.
  ///
  /// In en, this message translates to:
  /// **'Waiting for your manager'**
  String get overtimeWaitingManager;

  /// No description provided for @overtimeWaitingHr.
  ///
  /// In en, this message translates to:
  /// **'Manager approved, waiting for HR'**
  String get overtimeWaitingHr;

  /// No description provided for @overtimeApprovedMinutes.
  ///
  /// In en, this message translates to:
  /// **'Approved: {minutes} min'**
  String overtimeApprovedMinutes(int minutes);

  /// No description provided for @overtimeRejected.
  ///
  /// In en, this message translates to:
  /// **'Rejected'**
  String get overtimeRejected;

  /// No description provided for @swapsTab.
  ///
  /// In en, this message translates to:
  /// **'Swaps'**
  String get swapsTab;

  /// No description provided for @swapsIncoming.
  ///
  /// In en, this message translates to:
  /// **'Asked of you'**
  String get swapsIncoming;

  /// No description provided for @swapsOutgoing.
  ///
  /// In en, this message translates to:
  /// **'You asked'**
  String get swapsOutgoing;

  /// No description provided for @swapsNone.
  ///
  /// In en, this message translates to:
  /// **'No shift swaps. Open a future shift in Schedule to ask a colleague.'**
  String get swapsNone;

  /// No description provided for @swapCover.
  ///
  /// In en, this message translates to:
  /// **'{name} takes your shift'**
  String swapCover(String name);

  /// No description provided for @swapCoverIncoming.
  ///
  /// In en, this message translates to:
  /// **'{name} asks you to take their shift'**
  String swapCoverIncoming(String name);

  /// No description provided for @swapExchange.
  ///
  /// In en, this message translates to:
  /// **'Exchange with {name}'**
  String swapExchange(String name);

  /// No description provided for @swapAccept.
  ///
  /// In en, this message translates to:
  /// **'Accept'**
  String get swapAccept;

  /// No description provided for @swapDecline.
  ///
  /// In en, this message translates to:
  /// **'Decline'**
  String get swapDecline;

  /// No description provided for @swapCancel.
  ///
  /// In en, this message translates to:
  /// **'Cancel request'**
  String get swapCancel;

  /// No description provided for @swapStatus_PENDING_PEER.
  ///
  /// In en, this message translates to:
  /// **'Waiting for colleague'**
  String get swapStatus_PENDING_PEER;

  /// No description provided for @swapStatus_PENDING_MANAGER.
  ///
  /// In en, this message translates to:
  /// **'Waiting for manager'**
  String get swapStatus_PENDING_MANAGER;

  /// No description provided for @swapStatus_APPROVED.
  ///
  /// In en, this message translates to:
  /// **'Approved'**
  String get swapStatus_APPROVED;

  /// No description provided for @swapStatus_REJECTED.
  ///
  /// In en, this message translates to:
  /// **'Rejected by manager'**
  String get swapStatus_REJECTED;

  /// No description provided for @swapStatus_DECLINED.
  ///
  /// In en, this message translates to:
  /// **'Colleague declined'**
  String get swapStatus_DECLINED;

  /// No description provided for @swapStatus_CANCELLED.
  ///
  /// In en, this message translates to:
  /// **'Cancelled'**
  String get swapStatus_CANCELLED;

  /// No description provided for @swapStatus_EXPIRED.
  ///
  /// In en, this message translates to:
  /// **'Expired'**
  String get swapStatus_EXPIRED;

  /// No description provided for @swapAskTitle.
  ///
  /// In en, this message translates to:
  /// **'Swap this shift'**
  String get swapAskTitle;

  /// No description provided for @swapAskButton.
  ///
  /// In en, this message translates to:
  /// **'Swap with a colleague'**
  String get swapAskButton;

  /// No description provided for @swapFree.
  ///
  /// In en, this message translates to:
  /// **'Free that day: can take your shift'**
  String get swapFree;

  /// No description provided for @swapBusy.
  ///
  /// In en, this message translates to:
  /// **'Has a shift: pick one to exchange'**
  String get swapBusy;

  /// No description provided for @swapNoColleagues.
  ///
  /// In en, this message translates to:
  /// **'No colleagues in your branch.'**
  String get swapNoColleagues;

  /// No description provided for @swapReason.
  ///
  /// In en, this message translates to:
  /// **'Reason (optional)'**
  String get swapReason;

  /// No description provided for @swapSent.
  ///
  /// In en, this message translates to:
  /// **'Sent. Your colleague will answer in the app.'**
  String get swapSent;

  /// No description provided for @moreAttendance.
  ///
  /// In en, this message translates to:
  /// **'My attendance'**
  String get moreAttendance;

  /// No description provided for @moreAccount.
  ///
  /// In en, this message translates to:
  /// **'My account'**
  String get moreAccount;

  /// No description provided for @moreUpdates.
  ///
  /// In en, this message translates to:
  /// **'Updates'**
  String get moreUpdates;

  /// No description provided for @send.
  ///
  /// In en, this message translates to:
  /// **'Send'**
  String get send;

  /// No description provided for @errOvertimeNoDay.
  ///
  /// In en, this message translates to:
  /// **'No recorded overtime on that day.'**
  String get errOvertimeNoDay;

  /// No description provided for @errOvertimeBelowMinimum.
  ///
  /// In en, this message translates to:
  /// **'Overtime is below the company minimum.'**
  String get errOvertimeBelowMinimum;

  /// No description provided for @errOvertimeDuplicate.
  ///
  /// In en, this message translates to:
  /// **'You already asked for that day.'**
  String get errOvertimeDuplicate;

  /// No description provided for @errOvertimeReview.
  ///
  /// In en, this message translates to:
  /// **'A punch of that shift is still under review.'**
  String get errOvertimeReview;

  /// No description provided for @errOvertimeOff.
  ///
  /// In en, this message translates to:
  /// **'Overtime requests are off.'**
  String get errOvertimeOff;

  /// No description provided for @errSwapStarted.
  ///
  /// In en, this message translates to:
  /// **'This shift has already started.'**
  String get errSwapStarted;

  /// No description provided for @errSwapBusy.
  ///
  /// In en, this message translates to:
  /// **'This colleague already works that day.'**
  String get errSwapBusy;

  /// No description provided for @errSwapYouBusy.
  ///
  /// In en, this message translates to:
  /// **'You already work on that day.'**
  String get errSwapYouBusy;

  /// No description provided for @errSwapAlreadyAsked.
  ///
  /// In en, this message translates to:
  /// **'This shift already has an open swap request.'**
  String get errSwapAlreadyAsked;

  /// No description provided for @errSwapOtherBranch.
  ///
  /// In en, this message translates to:
  /// **'The colleague must be in the same branch.'**
  String get errSwapOtherBranch;

  /// No description provided for @errSwapNotPending.
  ///
  /// In en, this message translates to:
  /// **'This swap was already answered.'**
  String get errSwapNotPending;

  /// No description provided for @salaryTitle.
  ///
  /// In en, this message translates to:
  /// **'Salary'**
  String get salaryTitle;

  /// No description provided for @salaryThisMonth.
  ///
  /// In en, this message translates to:
  /// **'{month} (so far)'**
  String salaryThisMonth(String month);

  /// No description provided for @salaryNet.
  ///
  /// In en, this message translates to:
  /// **'Final net salary'**
  String get salaryNet;

  /// No description provided for @salaryNetEstimate.
  ///
  /// In en, this message translates to:
  /// **'Expected net so far'**
  String get salaryNetEstimate;

  /// No description provided for @salaryDetails.
  ///
  /// In en, this message translates to:
  /// **'Salary details'**
  String get salaryDetails;

  /// No description provided for @salaryBasic.
  ///
  /// In en, this message translates to:
  /// **'Basic salary'**
  String get salaryBasic;

  /// No description provided for @salaryAdditions.
  ///
  /// In en, this message translates to:
  /// **'Total additions'**
  String get salaryAdditions;

  /// No description provided for @salaryDeductions.
  ///
  /// In en, this message translates to:
  /// **'Total deductions'**
  String get salaryDeductions;

  /// No description provided for @salaryOvertime.
  ///
  /// In en, this message translates to:
  /// **'Overtime and rest-day work'**
  String get salaryOvertime;

  /// No description provided for @salaryBonuses.
  ///
  /// In en, this message translates to:
  /// **'Bonuses and allowances'**
  String get salaryBonuses;

  /// No description provided for @salaryIncentives.
  ///
  /// In en, this message translates to:
  /// **'Company incentives'**
  String get salaryIncentives;

  /// No description provided for @salaryAbsence.
  ///
  /// In en, this message translates to:
  /// **'Absence'**
  String get salaryAbsence;

  /// No description provided for @salaryLate.
  ///
  /// In en, this message translates to:
  /// **'Lateness'**
  String get salaryLate;

  /// No description provided for @salaryPenalties.
  ///
  /// In en, this message translates to:
  /// **'Company penalties'**
  String get salaryPenalties;

  /// No description provided for @salaryOtherDeductions.
  ///
  /// In en, this message translates to:
  /// **'Advances and other deductions'**
  String get salaryOtherDeductions;

  /// No description provided for @salaryInsurance.
  ///
  /// In en, this message translates to:
  /// **'Social insurance'**
  String get salaryInsurance;

  /// No description provided for @salaryTax.
  ///
  /// In en, this message translates to:
  /// **'Income tax'**
  String get salaryTax;

  /// No description provided for @salaryMartyrs.
  ///
  /// In en, this message translates to:
  /// **'Martyrs fund'**
  String get salaryMartyrs;

  /// No description provided for @salaryHidden.
  ///
  /// In en, this message translates to:
  /// **'Your company has not turned on salary viewing in the app.'**
  String get salaryHidden;

  /// No description provided for @salaryEstimateNote.
  ///
  /// In en, this message translates to:
  /// **'An estimate from attendance so far. The final amount is on the approved payslip.'**
  String get salaryEstimateNote;

  /// No description provided for @teamInbox.
  ///
  /// In en, this message translates to:
  /// **'My team\'s requests'**
  String get teamInbox;

  /// No description provided for @teamInboxCount.
  ///
  /// In en, this message translates to:
  /// **'My team\'s requests ({count})'**
  String teamInboxCount(int count);

  /// No description provided for @teamEmployees.
  ///
  /// In en, this message translates to:
  /// **'Employees'**
  String get teamEmployees;

  /// No description provided for @teamNoRequests.
  ///
  /// In en, this message translates to:
  /// **'Nothing waiting for you.'**
  String get teamNoRequests;

  /// No description provided for @kind_OVERTIME.
  ///
  /// In en, this message translates to:
  /// **'Overtime'**
  String get kind_OVERTIME;

  /// No description provided for @kind_LEAVE.
  ///
  /// In en, this message translates to:
  /// **'Leave'**
  String get kind_LEAVE;

  /// No description provided for @kind_ADVANCE.
  ///
  /// In en, this message translates to:
  /// **'Advance'**
  String get kind_ADVANCE;

  /// No description provided for @kind_SWAP.
  ///
  /// In en, this message translates to:
  /// **'Shift swap'**
  String get kind_SWAP;

  /// No description provided for @teamStepHr.
  ///
  /// In en, this message translates to:
  /// **'Manager approved: final HR approval'**
  String get teamStepHr;

  /// No description provided for @teamApprove.
  ///
  /// In en, this message translates to:
  /// **'Approve'**
  String get teamApprove;

  /// No description provided for @teamReject.
  ///
  /// In en, this message translates to:
  /// **'Reject'**
  String get teamReject;

  /// No description provided for @teamRejectReason.
  ///
  /// In en, this message translates to:
  /// **'Reason for rejecting'**
  String get teamRejectReason;

  /// No description provided for @teamDone.
  ///
  /// In en, this message translates to:
  /// **'Decision saved.'**
  String get teamDone;

  /// No description provided for @teamMinutesToApprove.
  ///
  /// In en, this message translates to:
  /// **'Minutes to approve'**
  String get teamMinutesToApprove;

  /// No description provided for @teamLeaveDays.
  ///
  /// In en, this message translates to:
  /// **'{days} days'**
  String teamLeaveDays(int days);

  /// No description provided for @teamSwapWith.
  ///
  /// In en, this message translates to:
  /// **'With {name}'**
  String teamSwapWith(String name);

  /// No description provided for @teamSearch.
  ///
  /// In en, this message translates to:
  /// **'Search by name or code'**
  String get teamSearch;

  /// No description provided for @fileData.
  ///
  /// In en, this message translates to:
  /// **'Employee data'**
  String get fileData;

  /// No description provided for @fileRoles.
  ///
  /// In en, this message translates to:
  /// **'Roles and permissions'**
  String get fileRoles;

  /// No description provided for @fileDocuments.
  ///
  /// In en, this message translates to:
  /// **'Company files'**
  String get fileDocuments;

  /// No description provided for @fileAdvances.
  ///
  /// In en, this message translates to:
  /// **'Advances'**
  String get fileAdvances;

  /// No description provided for @fileBasic.
  ///
  /// In en, this message translates to:
  /// **'Basic data'**
  String get fileBasic;

  /// No description provided for @filePersonal.
  ///
  /// In en, this message translates to:
  /// **'Personal data'**
  String get filePersonal;

  /// No description provided for @fileContact.
  ///
  /// In en, this message translates to:
  /// **'Contact'**
  String get fileContact;

  /// No description provided for @fileEmployment.
  ///
  /// In en, this message translates to:
  /// **'Employment'**
  String get fileEmployment;

  /// No description provided for @fileNoData.
  ///
  /// In en, this message translates to:
  /// **'No data'**
  String get fileNoData;

  /// No description provided for @filePersonalHidden.
  ///
  /// In en, this message translates to:
  /// **'Personal details need the \'sensitive employee data\' permission.'**
  String get filePersonalHidden;

  /// No description provided for @fileAdvancesHidden.
  ///
  /// In en, this message translates to:
  /// **'Advances need the payroll permission.'**
  String get fileAdvancesHidden;

  /// No description provided for @fileUnderReview.
  ///
  /// In en, this message translates to:
  /// **'Under review'**
  String get fileUnderReview;

  /// No description provided for @fileApproved.
  ///
  /// In en, this message translates to:
  /// **'Approved'**
  String get fileApproved;

  /// No description provided for @fileRejected.
  ///
  /// In en, this message translates to:
  /// **'Rejected'**
  String get fileRejected;

  /// No description provided for @fieldName.
  ///
  /// In en, this message translates to:
  /// **'Name'**
  String get fieldName;

  /// No description provided for @fieldCode.
  ///
  /// In en, this message translates to:
  /// **'Code'**
  String get fieldCode;

  /// No description provided for @fieldJob.
  ///
  /// In en, this message translates to:
  /// **'Job title'**
  String get fieldJob;

  /// No description provided for @fieldBranch.
  ///
  /// In en, this message translates to:
  /// **'Branch'**
  String get fieldBranch;

  /// No description provided for @fieldDepartment.
  ///
  /// In en, this message translates to:
  /// **'Department'**
  String get fieldDepartment;

  /// No description provided for @fieldNationalId.
  ///
  /// In en, this message translates to:
  /// **'National ID'**
  String get fieldNationalId;

  /// No description provided for @fieldBirth.
  ///
  /// In en, this message translates to:
  /// **'Date of birth'**
  String get fieldBirth;

  /// No description provided for @fieldAge.
  ///
  /// In en, this message translates to:
  /// **'Age'**
  String get fieldAge;

  /// No description provided for @fieldGender.
  ///
  /// In en, this message translates to:
  /// **'Gender'**
  String get fieldGender;

  /// No description provided for @fieldPhone.
  ///
  /// In en, this message translates to:
  /// **'Mobile'**
  String get fieldPhone;

  /// No description provided for @fieldEmail.
  ///
  /// In en, this message translates to:
  /// **'Email'**
  String get fieldEmail;

  /// No description provided for @fieldStart.
  ///
  /// In en, this message translates to:
  /// **'Start date'**
  String get fieldStart;

  /// No description provided for @fieldProbation.
  ///
  /// In en, this message translates to:
  /// **'Probation ends'**
  String get fieldProbation;

  /// No description provided for @fieldContract.
  ///
  /// In en, this message translates to:
  /// **'Contract'**
  String get fieldContract;

  /// No description provided for @fieldManager.
  ///
  /// In en, this message translates to:
  /// **'Manager'**
  String get fieldManager;

  /// No description provided for @copied.
  ///
  /// In en, this message translates to:
  /// **'Copied'**
  String get copied;

  /// No description provided for @docExpires.
  ///
  /// In en, this message translates to:
  /// **'Expires {date}'**
  String docExpires(String date);

  /// No description provided for @zoneInsideNow.
  ///
  /// In en, this message translates to:
  /// **'You are inside your branch area'**
  String get zoneInsideNow;

  /// No description provided for @zoneChecking.
  ///
  /// In en, this message translates to:
  /// **'Finding your location…'**
  String get zoneChecking;

  /// No description provided for @zoneOutsideTitle.
  ///
  /// In en, this message translates to:
  /// **'You are outside the branch area'**
  String get zoneOutsideTitle;

  /// No description provided for @zoneOutsideBody.
  ///
  /// In en, this message translates to:
  /// **'The clock-in button appears when you are inside {name}.'**
  String zoneOutsideBody(String name);

  /// No description provided for @zoneDistance.
  ///
  /// In en, this message translates to:
  /// **'About {meters} m away (allowed: {radius} m)'**
  String zoneDistance(int meters, int radius);

  /// No description provided for @zoneRecheck.
  ///
  /// In en, this message translates to:
  /// **'Check my location again'**
  String get zoneRecheck;

  /// No description provided for @zoneUnknown.
  ///
  /// In en, this message translates to:
  /// **'We could not get your location, so the clock-in button is hidden.'**
  String get zoneUnknown;

  /// No description provided for @docRequiredTitle.
  ///
  /// In en, this message translates to:
  /// **'Medical certificate (required)'**
  String get docRequiredTitle;

  /// No description provided for @docOptionalTitle.
  ///
  /// In en, this message translates to:
  /// **'Document (optional)'**
  String get docOptionalTitle;

  /// No description provided for @docRequiredHint.
  ///
  /// In en, this message translates to:
  /// **'Take a clear photo of the certificate, or upload a PDF.'**
  String get docRequiredHint;

  /// No description provided for @docTakePhoto.
  ///
  /// In en, this message translates to:
  /// **'Take photo'**
  String get docTakePhoto;

  /// No description provided for @docFromGallery.
  ///
  /// In en, this message translates to:
  /// **'From photos'**
  String get docFromGallery;

  /// No description provided for @docPdf.
  ///
  /// In en, this message translates to:
  /// **'PDF file'**
  String get docPdf;

  /// No description provided for @docRemove.
  ///
  /// In en, this message translates to:
  /// **'Remove'**
  String get docRemove;

  /// No description provided for @docAttached.
  ///
  /// In en, this message translates to:
  /// **'Document attached'**
  String get docAttached;

  /// No description provided for @docView.
  ///
  /// In en, this message translates to:
  /// **'View document'**
  String get docView;

  /// No description provided for @docMissing.
  ///
  /// In en, this message translates to:
  /// **'No document'**
  String get docMissing;

  /// No description provided for @docMustAttach.
  ///
  /// In en, this message translates to:
  /// **'Attach the document before sending.'**
  String get docMustAttach;

  /// No description provided for @docTooLarge.
  ///
  /// In en, this message translates to:
  /// **'The file is larger than 4 MB.'**
  String get docTooLarge;

  /// No description provided for @errDocumentRequired.
  ///
  /// In en, this message translates to:
  /// **'This leave type needs a document. Attach the medical certificate.'**
  String get errDocumentRequired;

  /// No description provided for @errFileType.
  ///
  /// In en, this message translates to:
  /// **'Only photos or PDF files are accepted.'**
  String get errFileType;

  /// No description provided for @docPdfOpenOnWeb.
  ///
  /// In en, this message translates to:
  /// **'This is a PDF; open it on the website.'**
  String get docPdfOpenOnWeb;

  /// No description provided for @docType_NATIONAL_ID.
  ///
  /// In en, this message translates to:
  /// **'National ID'**
  String get docType_NATIONAL_ID;

  /// No description provided for @docType_PASSPORT.
  ///
  /// In en, this message translates to:
  /// **'Passport'**
  String get docType_PASSPORT;

  /// No description provided for @docType_WORK_PERMIT.
  ///
  /// In en, this message translates to:
  /// **'Work permit'**
  String get docType_WORK_PERMIT;

  /// No description provided for @docType_HEALTH_CERTIFICATE.
  ///
  /// In en, this message translates to:
  /// **'Health certificate'**
  String get docType_HEALTH_CERTIFICATE;

  /// No description provided for @docType_FOOD_SAFETY_CERTIFICATE.
  ///
  /// In en, this message translates to:
  /// **'Food safety certificate'**
  String get docType_FOOD_SAFETY_CERTIFICATE;

  /// No description provided for @docType_CONTRACT.
  ///
  /// In en, this message translates to:
  /// **'Contract'**
  String get docType_CONTRACT;

  /// No description provided for @docType_INSURANCE_FORM.
  ///
  /// In en, this message translates to:
  /// **'Insurance form'**
  String get docType_INSURANCE_FORM;

  /// No description provided for @docType_MEDICAL_CERTIFICATE.
  ///
  /// In en, this message translates to:
  /// **'Medical certificate'**
  String get docType_MEDICAL_CERTIFICATE;

  /// No description provided for @docType_OTHER.
  ///
  /// In en, this message translates to:
  /// **'Other document'**
  String get docType_OTHER;

  /// No description provided for @docStatus_VALID.
  ///
  /// In en, this message translates to:
  /// **'Accepted'**
  String get docStatus_VALID;

  /// No description provided for @docStatus_EXPIRED.
  ///
  /// In en, this message translates to:
  /// **'Expired'**
  String get docStatus_EXPIRED;

  /// No description provided for @docStatus_MISSING.
  ///
  /// In en, this message translates to:
  /// **'Missing'**
  String get docStatus_MISSING;

  /// No description provided for @docStatus_PENDING_REVIEW.
  ///
  /// In en, this message translates to:
  /// **'Under review'**
  String get docStatus_PENDING_REVIEW;

  /// No description provided for @docStatus_REJECTED.
  ///
  /// In en, this message translates to:
  /// **'Rejected'**
  String get docStatus_REJECTED;

  /// No description provided for @myDocumentsTitle.
  ///
  /// In en, this message translates to:
  /// **'My documents'**
  String get myDocumentsTitle;

  /// No description provided for @myDocumentsEmpty.
  ///
  /// In en, this message translates to:
  /// **'No documents yet. Upload your health certificate or ID.'**
  String get myDocumentsEmpty;

  /// No description provided for @myDocumentsAdd.
  ///
  /// In en, this message translates to:
  /// **'Upload a document'**
  String get myDocumentsAdd;

  /// No description provided for @myDocumentsUpload.
  ///
  /// In en, this message translates to:
  /// **'Upload file'**
  String get myDocumentsUpload;

  /// No description provided for @myDocumentsReupload.
  ///
  /// In en, this message translates to:
  /// **'Upload again'**
  String get myDocumentsReupload;

  /// No description provided for @docTypeLabel.
  ///
  /// In en, this message translates to:
  /// **'Document type'**
  String get docTypeLabel;

  /// No description provided for @docNumberLabel.
  ///
  /// In en, this message translates to:
  /// **'Document number (optional)'**
  String get docNumberLabel;

  /// No description provided for @docExpiryLabel.
  ///
  /// In en, this message translates to:
  /// **'Expiry date (optional)'**
  String get docExpiryLabel;

  /// No description provided for @docPickExpiry.
  ///
  /// In en, this message translates to:
  /// **'Choose expiry date'**
  String get docPickExpiry;

  /// No description provided for @docUploaded.
  ///
  /// In en, this message translates to:
  /// **'Uploaded. HR will review it.'**
  String get docUploaded;

  /// No description provided for @docChooseFile.
  ///
  /// In en, this message translates to:
  /// **'Choose the file first.'**
  String get docChooseFile;

  /// No description provided for @docFileTitle.
  ///
  /// In en, this message translates to:
  /// **'Document file'**
  String get docFileTitle;

  /// No description provided for @paidByCompany.
  ///
  /// In en, this message translates to:
  /// **'Paid by the company (insurance/tax)'**
  String get paidByCompany;

  /// No description provided for @forgotOutTitle.
  ///
  /// In en, this message translates to:
  /// **'Forgot to clock out?'**
  String get forgotOutTitle;

  /// No description provided for @forgotOutBody.
  ///
  /// In en, this message translates to:
  /// **'You clocked in on {date} at {time} with no clock-out. Pick when you actually left; your manager will review it.'**
  String forgotOutBody(Object date, Object time);

  /// No description provided for @forgotOutTimeLabel.
  ///
  /// In en, this message translates to:
  /// **'Time you left'**
  String get forgotOutTimeLabel;

  /// No description provided for @forgotOutReasonLabel.
  ///
  /// In en, this message translates to:
  /// **'Note (optional)'**
  String get forgotOutReasonLabel;

  /// No description provided for @forgotOutDefaultReason.
  ///
  /// In en, this message translates to:
  /// **'Forgot to clock out in the app'**
  String get forgotOutDefaultReason;

  /// No description provided for @forgotOutSend.
  ///
  /// In en, this message translates to:
  /// **'Send to manager'**
  String get forgotOutSend;

  /// No description provided for @forgotOutNote.
  ///
  /// In en, this message translates to:
  /// **'Hours count only after your manager approves.'**
  String get forgotOutNote;

  /// No description provided for @forgotOutPickTime.
  ///
  /// In en, this message translates to:
  /// **'Pick the time first.'**
  String get forgotOutPickTime;

  /// No description provided for @forgotOutBanner.
  ///
  /// In en, this message translates to:
  /// **'{date}: clocked in, no clock-out.'**
  String forgotOutBanner(Object date);

  /// No description provided for @forgotOutPending.
  ///
  /// In en, this message translates to:
  /// **'Clock-out request for {date} is waiting for your manager.'**
  String forgotOutPending(Object date);

  /// No description provided for @forgotOutButton.
  ///
  /// In en, this message translates to:
  /// **'Enter clock-out time'**
  String get forgotOutButton;

  /// No description provided for @forgotOutSent.
  ///
  /// In en, this message translates to:
  /// **'Sent to your manager.'**
  String get forgotOutSent;

  /// No description provided for @forgotOutFromGate.
  ///
  /// In en, this message translates to:
  /// **'Forgot to clock out before leaving?'**
  String get forgotOutFromGate;

  /// No description provided for @errNoOpenClockIn.
  ///
  /// In en, this message translates to:
  /// **'No open clock-in on that day.'**
  String get errNoOpenClockIn;

  /// No description provided for @errTimeBeforeClockIn.
  ///
  /// In en, this message translates to:
  /// **'That time is before your clock-in.'**
  String get errTimeBeforeClockIn;

  /// No description provided for @errTimeInFuture.
  ///
  /// In en, this message translates to:
  /// **'That time hasn\'t come yet.'**
  String get errTimeInFuture;

  /// No description provided for @errTooLong.
  ///
  /// In en, this message translates to:
  /// **'That makes the shift longer than 16 hours. Check the time or talk to your manager.'**
  String get errTooLong;

  /// No description provided for @errAlreadyRequested.
  ///
  /// In en, this message translates to:
  /// **'A request for that day is already waiting.'**
  String get errAlreadyRequested;

  /// No description provided for @kind_CLOCK_FIX.
  ///
  /// In en, this message translates to:
  /// **'Punch fix'**
  String get kind_CLOCK_FIX;

  /// No description provided for @teamFixIn.
  ///
  /// In en, this message translates to:
  /// **'clock-in at {time}'**
  String teamFixIn(Object time);

  /// No description provided for @teamFixOut.
  ///
  /// In en, this message translates to:
  /// **'clock-out at {time}'**
  String teamFixOut(Object time);

  /// No description provided for @closingTitle.
  ///
  /// In en, this message translates to:
  /// **'Month closing'**
  String get closingTitle;

  /// No description provided for @closingEmpty.
  ///
  /// In en, this message translates to:
  /// **'No issues this month. All clear.'**
  String get closingEmpty;

  /// No description provided for @closingAllBranches.
  ///
  /// In en, this message translates to:
  /// **'All branches'**
  String get closingAllBranches;

  /// No description provided for @closingSearch.
  ///
  /// In en, this message translates to:
  /// **'Search by name or code'**
  String get closingSearch;

  /// No description provided for @closingCount.
  ///
  /// In en, this message translates to:
  /// **'{count} employees with open items'**
  String closingCount(Object count);

  /// No description provided for @closingAbsent.
  ///
  /// In en, this message translates to:
  /// **'{count} absent days'**
  String closingAbsent(Object count);

  /// No description provided for @closingMissingOut.
  ///
  /// In en, this message translates to:
  /// **'{count} missing clock-outs'**
  String closingMissingOut(Object count);

  /// No description provided for @closingPending.
  ///
  /// In en, this message translates to:
  /// **'{count} requests to review'**
  String closingPending(Object count);

  /// No description provided for @closingTabAbsent.
  ///
  /// In en, this message translates to:
  /// **'Absent days ({count})'**
  String closingTabAbsent(Object count);

  /// No description provided for @closingTabRequests.
  ///
  /// In en, this message translates to:
  /// **'Requests to review ({count})'**
  String closingTabRequests(Object count);

  /// No description provided for @closingSelectAll.
  ///
  /// In en, this message translates to:
  /// **'Select all'**
  String get closingSelectAll;

  /// No description provided for @closingToLeave.
  ///
  /// In en, this message translates to:
  /// **'Make it leave'**
  String get closingToLeave;

  /// No description provided for @closingToDayOff.
  ///
  /// In en, this message translates to:
  /// **'Make it a day off'**
  String get closingToDayOff;

  /// No description provided for @closingSettled.
  ///
  /// In en, this message translates to:
  /// **'{ok} days saved'**
  String closingSettled(Object ok);

  /// No description provided for @closingSomeFailed.
  ///
  /// In en, this message translates to:
  /// **'{failed} days not saved (not enough leave balance or the day changed)'**
  String closingSomeFailed(Object failed);

  /// No description provided for @closingNoAbsences.
  ///
  /// In en, this message translates to:
  /// **'No absent days.'**
  String get closingNoAbsences;

  /// No description provided for @closingNoRequests.
  ///
  /// In en, this message translates to:
  /// **'No requests.'**
  String get closingNoRequests;

  /// No description provided for @closingMissingOutTitle.
  ///
  /// In en, this message translates to:
  /// **'Days without a clock-out'**
  String get closingMissingOutTitle;

  /// No description provided for @closingMissingOutWaiting.
  ///
  /// In en, this message translates to:
  /// **'Waiting for the employee to enter the clock-out time in the app'**
  String get closingMissingOutWaiting;

  /// No description provided for @closingMissingOutHasRequest.
  ///
  /// In en, this message translates to:
  /// **'A request is waiting for review'**
  String get closingMissingOutHasRequest;

  /// No description provided for @closingAbsentNote.
  ///
  /// In en, this message translates to:
  /// **'Absences left as they are are deducted from pay.'**
  String get closingAbsentNote;

  /// No description provided for @closingClockedIn.
  ///
  /// In en, this message translates to:
  /// **'Clock-in {time}'**
  String closingClockedIn(Object time);

  /// No description provided for @teamInboxNav.
  ///
  /// In en, this message translates to:
  /// **'Month closing'**
  String get teamInboxNav;

  /// No description provided for @payslipPdf.
  ///
  /// In en, this message translates to:
  /// **'Payslip PDF'**
  String get payslipPdf;

  /// No description provided for @offlineSavedTitle.
  ///
  /// In en, this message translates to:
  /// **'Saved offline'**
  String get offlineSavedTitle;

  /// No description provided for @offlineSavedBody.
  ///
  /// In en, this message translates to:
  /// **'No internet right now. The punch was saved on the phone at {time} and will be sent automatically when you\'re back online; your manager will review it.'**
  String offlineSavedBody(String time);

  /// No description provided for @offlineBannerTitle.
  ///
  /// In en, this message translates to:
  /// **'No internet'**
  String get offlineBannerTitle;

  /// No description provided for @offlineBannerBody.
  ///
  /// In en, this message translates to:
  /// **'You\'re seeing the last saved data. You can still clock; it will be sent when you\'re back online.'**
  String get offlineBannerBody;

  /// No description provided for @offlineQueued.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 punch waiting to be sent} other{{count} punches waiting to be sent}}'**
  String offlineQueued(int count);

  /// No description provided for @offlineSynced.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{Your offline punch was sent} other{{count} offline punches were sent}}'**
  String offlineSynced(int count);

  /// No description provided for @offlineRejected.
  ///
  /// In en, this message translates to:
  /// **'The {time} punch was refused: {reason}'**
  String offlineRejected(String time, String reason);

  /// No description provided for @errorOfflineTooOld.
  ///
  /// In en, this message translates to:
  /// **'The punch is more than 24 hours old. Ask your manager for an attendance fix.'**
  String get errorOfflineTooOld;

  /// No description provided for @errorOfflineOutOfOrder.
  ///
  /// In en, this message translates to:
  /// **'A later punch is already recorded. Ask for an attendance fix if needed.'**
  String get errorOfflineOutOfOrder;

  /// No description provided for @errorOfflineTimeInvalid.
  ///
  /// In en, this message translates to:
  /// **'The phone\'s clock is wrong. Turn on automatic time and try again.'**
  String get errorOfflineTimeInvalid;

  /// No description provided for @myTasksTitle.
  ///
  /// In en, this message translates to:
  /// **'My tasks'**
  String get myTasksTitle;

  /// No description provided for @myTasksEmpty.
  ///
  /// In en, this message translates to:
  /// **'No open tasks right now.'**
  String get myTasksEmpty;

  /// No description provided for @myTasksClosed.
  ///
  /// In en, this message translates to:
  /// **'Recently completed or cancelled'**
  String get myTasksClosed;

  /// No description provided for @taskDetailTitle.
  ///
  /// In en, this message translates to:
  /// **'Task'**
  String get taskDetailTitle;

  /// No description provided for @taskStatus_ASSIGNED.
  ///
  /// In en, this message translates to:
  /// **'Assigned'**
  String get taskStatus_ASSIGNED;

  /// No description provided for @taskStatus_IN_PROGRESS.
  ///
  /// In en, this message translates to:
  /// **'In progress'**
  String get taskStatus_IN_PROGRESS;

  /// No description provided for @taskStatus_SUBMITTED.
  ///
  /// In en, this message translates to:
  /// **'Submitted for review'**
  String get taskStatus_SUBMITTED;

  /// No description provided for @taskStatus_CHANGES_REQUESTED.
  ///
  /// In en, this message translates to:
  /// **'Changes requested'**
  String get taskStatus_CHANGES_REQUESTED;

  /// No description provided for @taskStatus_COMPLETED.
  ///
  /// In en, this message translates to:
  /// **'Completed'**
  String get taskStatus_COMPLETED;

  /// No description provided for @taskStatus_CANCELLED.
  ///
  /// In en, this message translates to:
  /// **'Cancelled'**
  String get taskStatus_CANCELLED;

  /// No description provided for @taskPriority_LOW.
  ///
  /// In en, this message translates to:
  /// **'Low'**
  String get taskPriority_LOW;

  /// No description provided for @taskPriority_MEDIUM.
  ///
  /// In en, this message translates to:
  /// **'Medium'**
  String get taskPriority_MEDIUM;

  /// No description provided for @taskPriority_HIGH.
  ///
  /// In en, this message translates to:
  /// **'High'**
  String get taskPriority_HIGH;

  /// No description provided for @taskPriority_URGENT.
  ///
  /// In en, this message translates to:
  /// **'Urgent'**
  String get taskPriority_URGENT;

  /// No description provided for @taskEvent_CREATED.
  ///
  /// In en, this message translates to:
  /// **'assigned the task'**
  String get taskEvent_CREATED;

  /// No description provided for @taskEvent_STARTED.
  ///
  /// In en, this message translates to:
  /// **'started work'**
  String get taskEvent_STARTED;

  /// No description provided for @taskEvent_SUBMITTED.
  ///
  /// In en, this message translates to:
  /// **'submitted for review'**
  String get taskEvent_SUBMITTED;

  /// No description provided for @taskEvent_APPROVED.
  ///
  /// In en, this message translates to:
  /// **'approved as completed'**
  String get taskEvent_APPROVED;

  /// No description provided for @taskEvent_CHANGES_REQUESTED.
  ///
  /// In en, this message translates to:
  /// **'requested changes'**
  String get taskEvent_CHANGES_REQUESTED;

  /// No description provided for @taskEvent_CANCELLED.
  ///
  /// In en, this message translates to:
  /// **'cancelled the task'**
  String get taskEvent_CANCELLED;

  /// No description provided for @taskEvent_COMMENTED.
  ///
  /// In en, this message translates to:
  /// **'commented'**
  String get taskEvent_COMMENTED;

  /// No description provided for @taskEvent_REMINDED.
  ///
  /// In en, this message translates to:
  /// **'due-date reminder'**
  String get taskEvent_REMINDED;

  /// No description provided for @taskOverdue.
  ///
  /// In en, this message translates to:
  /// **'Overdue'**
  String get taskOverdue;

  /// No description provided for @taskNoDue.
  ///
  /// In en, this message translates to:
  /// **'No due date'**
  String get taskNoDue;

  /// No description provided for @taskDueOn.
  ///
  /// In en, this message translates to:
  /// **'Due {when}'**
  String taskDueOn(String when);

  /// No description provided for @taskAssignedBy.
  ///
  /// In en, this message translates to:
  /// **'Assigned by {name}'**
  String taskAssignedBy(String name);

  /// No description provided for @taskStart.
  ///
  /// In en, this message translates to:
  /// **'Start'**
  String get taskStart;

  /// No description provided for @taskCompletionNote.
  ///
  /// In en, this message translates to:
  /// **'What was done?'**
  String get taskCompletionNote;

  /// No description provided for @taskCompletionHint.
  ///
  /// In en, this message translates to:
  /// **'Briefly describe what you completed'**
  String get taskCompletionHint;

  /// No description provided for @taskProof.
  ///
  /// In en, this message translates to:
  /// **'Photo or file as proof (optional)'**
  String get taskProof;

  /// No description provided for @taskSubmit.
  ///
  /// In en, this message translates to:
  /// **'Submit for review'**
  String get taskSubmit;

  /// No description provided for @taskWaitingReview.
  ///
  /// In en, this message translates to:
  /// **'Submitted; waiting for your manager\'s review.'**
  String get taskWaitingReview;

  /// No description provided for @taskComment.
  ///
  /// In en, this message translates to:
  /// **'Comment'**
  String get taskComment;

  /// No description provided for @taskPostComment.
  ///
  /// In en, this message translates to:
  /// **'Add comment'**
  String get taskPostComment;

  /// No description provided for @taskHistory.
  ///
  /// In en, this message translates to:
  /// **'History'**
  String get taskHistory;

  /// No description provided for @taskYou.
  ///
  /// In en, this message translates to:
  /// **'You'**
  String get taskYou;

  /// No description provided for @taskSystem.
  ///
  /// In en, this message translates to:
  /// **'System'**
  String get taskSystem;

  /// No description provided for @taskErrCommentRequired.
  ///
  /// In en, this message translates to:
  /// **'Describe what was done.'**
  String get taskErrCommentRequired;

  /// No description provided for @taskErrChanged.
  ///
  /// In en, this message translates to:
  /// **'The task changed. Refresh.'**
  String get taskErrChanged;

  /// No description provided for @taskErrNotFound.
  ///
  /// In en, this message translates to:
  /// **'Task not found.'**
  String get taskErrNotFound;

  /// No description provided for @update_TASK_ASSIGNED.
  ///
  /// In en, this message translates to:
  /// **'New task for you'**
  String get update_TASK_ASSIGNED;

  /// No description provided for @update_TASK_DUE_SOON.
  ///
  /// In en, this message translates to:
  /// **'Task due soon'**
  String get update_TASK_DUE_SOON;

  /// No description provided for @update_TASK_APPROVED.
  ///
  /// In en, this message translates to:
  /// **'Your task was approved'**
  String get update_TASK_APPROVED;

  /// No description provided for @update_TASK_CHANGES_REQUESTED.
  ///
  /// In en, this message translates to:
  /// **'Changes requested on a task'**
  String get update_TASK_CHANGES_REQUESTED;

  /// No description provided for @update_TASK_CANCELLED.
  ///
  /// In en, this message translates to:
  /// **'A task was cancelled'**
  String get update_TASK_CANCELLED;

  /// No description provided for @taskStatus_NOT_COMPLETED.
  ///
  /// In en, this message translates to:
  /// **'Not done'**
  String get taskStatus_NOT_COMPLETED;

  /// No description provided for @taskEvent_CHECKLIST.
  ///
  /// In en, this message translates to:
  /// **'ticked a step'**
  String get taskEvent_CHECKLIST;

  /// No description provided for @taskErrChecklist.
  ///
  /// In en, this message translates to:
  /// **'Some steps aren\'t done. Finish them or report “Not done”.'**
  String get taskErrChecklist;

  /// No description provided for @taskErrPhoto.
  ///
  /// In en, this message translates to:
  /// **'This task needs a photo of the work.'**
  String get taskErrPhoto;

  /// No description provided for @taskErrTooManyFiles.
  ///
  /// In en, this message translates to:
  /// **'Up to 5 files.'**
  String get taskErrTooManyFiles;

  /// No description provided for @taskReportTitle.
  ///
  /// In en, this message translates to:
  /// **'Completion report'**
  String get taskReportTitle;

  /// No description provided for @taskOutcomeDone.
  ///
  /// In en, this message translates to:
  /// **'Done'**
  String get taskOutcomeDone;

  /// No description provided for @taskOutcomeNotDone.
  ///
  /// In en, this message translates to:
  /// **'Not done'**
  String get taskOutcomeNotDone;

  /// No description provided for @taskOpenStepsHint.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 step} other{{count} steps}} left to tick before reporting “Done”.'**
  String taskOpenStepsHint(int count);

  /// No description provided for @taskChecklistProgress.
  ///
  /// In en, this message translates to:
  /// **'Steps: {done} of {total}'**
  String taskChecklistProgress(int done, int total);

  /// No description provided for @taskRemoveFile.
  ///
  /// In en, this message translates to:
  /// **'Remove file'**
  String get taskRemoveFile;

  /// No description provided for @taskProofRequired.
  ///
  /// In en, this message translates to:
  /// **'Photo of the work (required when done)'**
  String get taskProofRequired;

  /// No description provided for @update_TASK_CLOSED_NOT_DONE.
  ///
  /// In en, this message translates to:
  /// **'Task closed as not done'**
  String get update_TASK_CLOSED_NOT_DONE;

  /// No description provided for @monthExtraExplain.
  ///
  /// In en, this message translates to:
  /// **'Days you worked on your weekly rest day or a public holiday. Counted per company policy.'**
  String get monthExtraExplain;

  /// No description provided for @monthExtraRestDay.
  ///
  /// In en, this message translates to:
  /// **'your rest day'**
  String get monthExtraRestDay;

  /// No description provided for @monthExtraHoliday.
  ///
  /// In en, this message translates to:
  /// **'public holiday'**
  String get monthExtraHoliday;

  /// No description provided for @monthExtraOpen.
  ///
  /// In en, this message translates to:
  /// **'clock-out not recorded yet'**
  String get monthExtraOpen;

  /// No description provided for @teamTasksTitle.
  ///
  /// In en, this message translates to:
  /// **'Team tasks'**
  String get teamTasksTitle;

  /// No description provided for @teamTasksCount.
  ///
  /// In en, this message translates to:
  /// **'Team tasks ({count} to review)'**
  String teamTasksCount(int count);

  /// No description provided for @teamTasksReview.
  ///
  /// In en, this message translates to:
  /// **'To review'**
  String get teamTasksReview;

  /// No description provided for @teamTasksOpen.
  ///
  /// In en, this message translates to:
  /// **'Open'**
  String get teamTasksOpen;

  /// No description provided for @teamTasksOverdue.
  ///
  /// In en, this message translates to:
  /// **'Overdue'**
  String get teamTasksOverdue;

  /// No description provided for @teamTasksEmpty.
  ///
  /// In en, this message translates to:
  /// **'Nothing here.'**
  String get teamTasksEmpty;

  /// No description provided for @teamTaskComment.
  ///
  /// In en, this message translates to:
  /// **'Your comment (required to request changes)'**
  String get teamTaskComment;

  /// No description provided for @teamTaskCommentNeeded.
  ///
  /// In en, this message translates to:
  /// **'Write what needs changing.'**
  String get teamTaskCommentNeeded;

  /// No description provided for @teamTaskApprove.
  ///
  /// In en, this message translates to:
  /// **'Approve as done'**
  String get teamTaskApprove;

  /// No description provided for @teamTaskCloseNotDone.
  ///
  /// In en, this message translates to:
  /// **'Close as not done'**
  String get teamTaskCloseNotDone;

  /// No description provided for @teamTaskRequestChanges.
  ///
  /// In en, this message translates to:
  /// **'Request changes'**
  String get teamTaskRequestChanges;

  /// No description provided for @teamTaskNotDoneHint.
  ///
  /// In en, this message translates to:
  /// **'The employee reported it could not be done. Close it, or ask them to finish it.'**
  String get teamTaskNotDoneHint;

  /// No description provided for @forgotOutPreview.
  ///
  /// In en, this message translates to:
  /// **'Clock-out will be recorded as {when} ({duration} after clock-in)'**
  String forgotOutPreview(String when, String duration);

  /// No description provided for @navTeam.
  ///
  /// In en, this message translates to:
  /// **'Team'**
  String get navTeam;

  /// No description provided for @teamNow.
  ///
  /// In en, this message translates to:
  /// **'At work now'**
  String get teamNow;

  /// No description provided for @updateOpen.
  ///
  /// In en, this message translates to:
  /// **'Open'**
  String get updateOpen;

  /// No description provided for @teamDirect.
  ///
  /// In en, this message translates to:
  /// **'My direct team'**
  String get teamDirect;

  /// No description provided for @teamEveryone.
  ///
  /// In en, this message translates to:
  /// **'All teams'**
  String get teamEveryone;

  /// No description provided for @teamOf.
  ///
  /// In en, this message translates to:
  /// **'{name}\'s team'**
  String teamOf(String name);

  /// No description provided for @teamPresentOf.
  ///
  /// In en, this message translates to:
  /// **'{present} of {total} present'**
  String teamPresentOf(int present, int total);

  /// No description provided for @teamBack.
  ///
  /// In en, this message translates to:
  /// **'Up one level'**
  String get teamBack;

  /// No description provided for @teamAll.
  ///
  /// In en, this message translates to:
  /// **'All'**
  String get teamAll;

  /// No description provided for @teamTodayPeople.
  ///
  /// In en, this message translates to:
  /// **'The team today'**
  String get teamTodayPeople;

  /// No description provided for @teamOfTotal.
  ///
  /// In en, this message translates to:
  /// **'of {count}'**
  String teamOfTotal(int count);

  /// No description provided for @teamLateCount.
  ///
  /// In en, this message translates to:
  /// **'{count} late'**
  String teamLateCount(int count);

  /// No description provided for @teamWaiting.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =0{Nothing is waiting} one{1 request is waiting} other{{count} requests are waiting}}'**
  String teamWaiting(int count);

  /// No description provided for @teamAbsentRun.
  ///
  /// In en, this message translates to:
  /// **'{name} has been absent {days} days in a row. Get in touch.'**
  String teamAbsentRun(String name, int days);

  /// No description provided for @teamStateIn.
  ///
  /// In en, this message translates to:
  /// **'On time'**
  String get teamStateIn;

  /// No description provided for @teamStateLate.
  ///
  /// In en, this message translates to:
  /// **'Late'**
  String get teamStateLate;

  /// No description provided for @teamStateOut.
  ///
  /// In en, this message translates to:
  /// **'Done'**
  String get teamStateOut;

  /// No description provided for @teamStateNotYet.
  ///
  /// In en, this message translates to:
  /// **'Not in yet'**
  String get teamStateNotYet;

  /// No description provided for @teamStateNoShow.
  ///
  /// In en, this message translates to:
  /// **'No-show'**
  String get teamStateNoShow;

  /// No description provided for @teamStateLeave.
  ///
  /// In en, this message translates to:
  /// **'On leave'**
  String get teamStateLeave;

  /// No description provided for @teamStateOff.
  ///
  /// In en, this message translates to:
  /// **'Day off'**
  String get teamStateOff;

  /// No description provided for @teamStateAway.
  ///
  /// In en, this message translates to:
  /// **'Off'**
  String get teamStateAway;

  /// No description provided for @teamInAt.
  ///
  /// In en, this message translates to:
  /// **'In {time}'**
  String teamInAt(String time);

  /// No description provided for @teamOutAt.
  ///
  /// In en, this message translates to:
  /// **'Out {time}'**
  String teamOutAt(String time);

  /// No description provided for @teamLateBy.
  ///
  /// In en, this message translates to:
  /// **'{minutes} min late'**
  String teamLateBy(int minutes);

  /// No description provided for @teamShiftAt.
  ///
  /// In en, this message translates to:
  /// **'Shift at {time}'**
  String teamShiftAt(String time);

  /// No description provided for @teamRecordIn.
  ///
  /// In en, this message translates to:
  /// **'Record a clock-in'**
  String get teamRecordIn;

  /// No description provided for @teamRecordOut.
  ///
  /// In en, this message translates to:
  /// **'Record a clock-out'**
  String get teamRecordOut;

  /// No description provided for @teamOpenFile.
  ///
  /// In en, this message translates to:
  /// **'Open file'**
  String get teamOpenFile;

  /// No description provided for @teamPunchFor.
  ///
  /// In en, this message translates to:
  /// **'Punch for {name}'**
  String teamPunchFor(String name);

  /// No description provided for @teamPunchNow.
  ///
  /// In en, this message translates to:
  /// **'Now'**
  String get teamPunchNow;

  /// No description provided for @teamPunchAt.
  ///
  /// In en, this message translates to:
  /// **'At {time}'**
  String teamPunchAt(String time);

  /// No description provided for @teamPunchReason.
  ///
  /// In en, this message translates to:
  /// **'Reason (required for a past time)'**
  String get teamPunchReason;

  /// No description provided for @teamPunchReasonNeeded.
  ///
  /// In en, this message translates to:
  /// **'Enter a reason.'**
  String get teamPunchReasonNeeded;

  /// No description provided for @teamPunchSave.
  ///
  /// In en, this message translates to:
  /// **'Record'**
  String get teamPunchSave;

  /// No description provided for @teamErrAlreadyIn.
  ///
  /// In en, this message translates to:
  /// **'Already clocked in. Record a clock-out first.'**
  String get teamErrAlreadyIn;

  /// No description provided for @teamErrNotIn.
  ///
  /// In en, this message translates to:
  /// **'Not clocked in yet.'**
  String get teamErrNotIn;

  /// No description provided for @teamErrLater.
  ///
  /// In en, this message translates to:
  /// **'There is a later punch.'**
  String get teamErrLater;

  /// No description provided for @teamErrFuture.
  ///
  /// In en, this message translates to:
  /// **'That time is in the future.'**
  String get teamErrFuture;

  /// No description provided for @teamErrTooOld.
  ///
  /// In en, this message translates to:
  /// **'At most 12 hours back.'**
  String get teamErrTooOld;

  /// No description provided for @teamErrDayOff.
  ///
  /// In en, this message translates to:
  /// **'That is their weekly day off.'**
  String get teamErrDayOff;

  /// No description provided for @teamErrOverlap.
  ///
  /// In en, this message translates to:
  /// **'Overlaps another shift.'**
  String get teamErrOverlap;

  /// No description provided for @teamErrOnLeave.
  ///
  /// In en, this message translates to:
  /// **'On leave that day.'**
  String get teamErrOnLeave;

  /// No description provided for @teamErrWorked.
  ///
  /// In en, this message translates to:
  /// **'Already clocked in that day.'**
  String get teamErrWorked;

  /// No description provided for @teamErrPast.
  ///
  /// In en, this message translates to:
  /// **'Past days cannot change.'**
  String get teamErrPast;

  /// No description provided for @teamErrNoBranch.
  ///
  /// In en, this message translates to:
  /// **'No branch set for this employee.'**
  String get teamErrNoBranch;

  /// No description provided for @teamErrOwn.
  ///
  /// In en, this message translates to:
  /// **'Not for yourself.'**
  String get teamErrOwn;

  /// No description provided for @teamErrScope.
  ///
  /// In en, this message translates to:
  /// **'Outside your scope.'**
  String get teamErrScope;

  /// No description provided for @teamWeekTitle.
  ///
  /// In en, this message translates to:
  /// **'Team schedule'**
  String get teamWeekTitle;

  /// No description provided for @teamWeekCopy.
  ///
  /// In en, this message translates to:
  /// **'Repeat last week'**
  String get teamWeekCopy;

  /// No description provided for @teamWeekCopyBody.
  ///
  /// In en, this message translates to:
  /// **'Last week\'s shifts are copied onto empty days only. Planned days stay.'**
  String get teamWeekCopyBody;

  /// No description provided for @teamWeekCopyYes.
  ///
  /// In en, this message translates to:
  /// **'Repeat'**
  String get teamWeekCopyYes;

  /// No description provided for @teamWeekCopied.
  ///
  /// In en, this message translates to:
  /// **'{created} added, {skipped} left as they were'**
  String teamWeekCopied(int created, int skipped);

  /// No description provided for @teamWeekPrevious.
  ///
  /// In en, this message translates to:
  /// **'Previous week'**
  String get teamWeekPrevious;

  /// No description provided for @teamWeekNext.
  ///
  /// In en, this message translates to:
  /// **'Next week'**
  String get teamWeekNext;

  /// No description provided for @teamWeekPlanned.
  ///
  /// In en, this message translates to:
  /// **'{planned} of {total} have a shift'**
  String teamWeekPlanned(int planned, int total);

  /// No description provided for @teamWeekHoliday.
  ///
  /// In en, this message translates to:
  /// **'Public holiday'**
  String get teamWeekHoliday;

  /// No description provided for @teamWeekPast.
  ///
  /// In en, this message translates to:
  /// **'Past day, view only'**
  String get teamWeekPast;

  /// No description provided for @teamWeekNone.
  ///
  /// In en, this message translates to:
  /// **'No shift'**
  String get teamWeekNone;

  /// No description provided for @teamWeekDayOff.
  ///
  /// In en, this message translates to:
  /// **'Weekly day off'**
  String get teamWeekDayOff;

  /// No description provided for @teamWeekClear.
  ///
  /// In en, this message translates to:
  /// **'Remove shift'**
  String get teamWeekClear;

  /// No description provided for @teamPenaltiesTitle.
  ///
  /// In en, this message translates to:
  /// **'Penalties'**
  String get teamPenaltiesTitle;

  /// No description provided for @penaltyNew.
  ///
  /// In en, this message translates to:
  /// **'Record a violation'**
  String get penaltyNew;

  /// No description provided for @penaltyNone.
  ///
  /// In en, this message translates to:
  /// **'No violations recorded.'**
  String get penaltyNone;

  /// No description provided for @penaltyNth.
  ///
  /// In en, this message translates to:
  /// **'Time {n}'**
  String penaltyNth(int n);

  /// No description provided for @penaltyWarningOnly.
  ///
  /// In en, this message translates to:
  /// **'Written warning'**
  String get penaltyWarningOnly;

  /// No description provided for @penaltyApproved.
  ///
  /// In en, this message translates to:
  /// **'Approved'**
  String get penaltyApproved;

  /// No description provided for @penaltyDropped.
  ///
  /// In en, this message translates to:
  /// **'Dropped'**
  String get penaltyDropped;

  /// No description provided for @penaltyPending.
  ///
  /// In en, this message translates to:
  /// **'Waiting'**
  String get penaltyPending;

  /// No description provided for @penaltyStatementLabel.
  ///
  /// In en, this message translates to:
  /// **'Employee\'s statement'**
  String get penaltyStatementLabel;

  /// No description provided for @penaltyEmployee.
  ///
  /// In en, this message translates to:
  /// **'Employee'**
  String get penaltyEmployee;

  /// No description provided for @penaltyViolation.
  ///
  /// In en, this message translates to:
  /// **'Violation'**
  String get penaltyViolation;

  /// No description provided for @penaltyOn.
  ///
  /// In en, this message translates to:
  /// **'On {date}'**
  String penaltyOn(String date);

  /// No description provided for @penaltyDetails.
  ///
  /// In en, this message translates to:
  /// **'What happened'**
  String get penaltyDetails;

  /// No description provided for @penaltyPreview.
  ///
  /// In en, this message translates to:
  /// **'Time {n} within a year. Policy penalty: {penalty}'**
  String penaltyPreview(int n, String penalty);

  /// No description provided for @penaltyHow.
  ///
  /// In en, this message translates to:
  /// **'The employee is asked for their side, and HR makes the final decision.'**
  String get penaltyHow;

  /// No description provided for @penaltySend.
  ///
  /// In en, this message translates to:
  /// **'Send to HR'**
  String get penaltySend;

  /// No description provided for @penaltySent.
  ///
  /// In en, this message translates to:
  /// **'Recorded and sent.'**
  String get penaltySent;

  /// No description provided for @penaltyNoPolicy.
  ///
  /// In en, this message translates to:
  /// **'Your company has no penalty policy yet. HR adds it on the website.'**
  String get penaltyNoPolicy;

  /// No description provided for @penaltyErrDate.
  ///
  /// In en, this message translates to:
  /// **'The date must be within the last 30 days.'**
  String get penaltyErrDate;

  /// No description provided for @penaltyErrTitle.
  ///
  /// In en, this message translates to:
  /// **'Choose the employee and the violation.'**
  String get penaltyErrTitle;

  /// No description provided for @penaltyYourSide.
  ///
  /// In en, this message translates to:
  /// **'Write your side'**
  String get penaltyYourSide;

  /// No description provided for @penaltyYourSideEdit.
  ///
  /// In en, this message translates to:
  /// **'Edit your statement'**
  String get penaltyYourSideEdit;

  /// No description provided for @penaltyYourSideHint.
  ///
  /// In en, this message translates to:
  /// **'Tell us what happened'**
  String get penaltyYourSideHint;

  /// No description provided for @penaltyYourSideSent.
  ///
  /// In en, this message translates to:
  /// **'Your statement was sent.'**
  String get penaltyYourSideSent;

  /// No description provided for @rulesTitle.
  ///
  /// In en, this message translates to:
  /// **'Company rules and holidays'**
  String get rulesTitle;

  /// No description provided for @rulesMyCases.
  ///
  /// In en, this message translates to:
  /// **'Violations recorded for you'**
  String get rulesMyCases;

  /// No description provided for @rulesPolicy.
  ///
  /// In en, this message translates to:
  /// **'Penalty policy'**
  String get rulesPolicy;

  /// No description provided for @rulesSignedFile.
  ///
  /// In en, this message translates to:
  /// **'Approved policy'**
  String get rulesSignedFile;

  /// No description provided for @rulesNoPolicy.
  ///
  /// In en, this message translates to:
  /// **'Your company has not published a policy yet.'**
  String get rulesNoPolicy;

  /// No description provided for @rulesHolidays.
  ///
  /// In en, this message translates to:
  /// **'Public holidays'**
  String get rulesHolidays;

  /// No description provided for @rulesEstimated.
  ///
  /// In en, this message translates to:
  /// **'estimated'**
  String get rulesEstimated;

  /// No description provided for @moreWork.
  ///
  /// In en, this message translates to:
  /// **'My work'**
  String get moreWork;

  /// No description provided for @moreCompany.
  ///
  /// In en, this message translates to:
  /// **'My company'**
  String get moreCompany;

  /// No description provided for @moreSettings.
  ///
  /// In en, this message translates to:
  /// **'Settings'**
  String get moreSettings;

  /// No description provided for @inboxPick.
  ///
  /// In en, this message translates to:
  /// **'Select'**
  String get inboxPick;

  /// No description provided for @inboxPickAll.
  ///
  /// In en, this message translates to:
  /// **'Select all'**
  String get inboxPickAll;

  /// No description provided for @inboxPicked.
  ///
  /// In en, this message translates to:
  /// **'{count} selected'**
  String inboxPicked(int count);

  /// No description provided for @inboxWaiting.
  ///
  /// In en, this message translates to:
  /// **'Waiting'**
  String get inboxWaiting;

  /// No description provided for @inboxHistory.
  ///
  /// In en, this message translates to:
  /// **'Decided'**
  String get inboxHistory;

  /// No description provided for @inboxNoHistory.
  ///
  /// In en, this message translates to:
  /// **'No decisions in the last two months.'**
  String get inboxNoHistory;

  /// No description provided for @inboxApproveMany.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, one{Approve 1 request?} other{Approve {count} requests?}}'**
  String inboxApproveMany(int count);

  /// No description provided for @inboxApproveManyBody.
  ///
  /// In en, this message translates to:
  /// **'Overtime is approved in full, as recorded.'**
  String get inboxApproveManyBody;

  /// No description provided for @inboxSomeFailed.
  ///
  /// In en, this message translates to:
  /// **'{ok} saved, {failed} not saved.'**
  String inboxSomeFailed(int ok, int failed);

  /// No description provided for @inboxBy.
  ///
  /// In en, this message translates to:
  /// **'by {name}'**
  String inboxBy(String name);

  /// No description provided for @inboxApproved.
  ///
  /// In en, this message translates to:
  /// **'Approved'**
  String get inboxApproved;

  /// No description provided for @inboxRejected.
  ///
  /// In en, this message translates to:
  /// **'Rejected'**
  String get inboxRejected;

  /// No description provided for @inboxIn.
  ///
  /// In en, this message translates to:
  /// **'In'**
  String get inboxIn;

  /// No description provided for @inboxOut.
  ///
  /// In en, this message translates to:
  /// **'Out'**
  String get inboxOut;

  /// No description provided for @inboxStepOne.
  ///
  /// In en, this message translates to:
  /// **'Step 1 of 2: HR decides after you'**
  String get inboxStepOne;

  /// No description provided for @inboxStepTwo.
  ///
  /// In en, this message translates to:
  /// **'{name} approved. This is the final step'**
  String inboxStepTwo(String name);

  /// No description provided for @kind_MISSION.
  ///
  /// In en, this message translates to:
  /// **'Mission'**
  String get kind_MISSION;

  /// No description provided for @hoursAndMinutes.
  ///
  /// In en, this message translates to:
  /// **'{hours}h {minutes}m'**
  String hoursAndMinutes(int hours, int minutes);

  /// No description provided for @docPdfFailed.
  ///
  /// In en, this message translates to:
  /// **'The file could not be opened. Try again.'**
  String get docPdfFailed;

  /// No description provided for @docChooseType.
  ///
  /// In en, this message translates to:
  /// **'Choose the document type.'**
  String get docChooseType;

  /// No description provided for @docType_BIRTH_CERTIFICATE.
  ///
  /// In en, this message translates to:
  /// **'Birth certificate'**
  String get docType_BIRTH_CERTIFICATE;

  /// No description provided for @docType_EDUCATION_CERTIFICATE.
  ///
  /// In en, this message translates to:
  /// **'Education certificate'**
  String get docType_EDUCATION_CERTIFICATE;

  /// No description provided for @docType_MILITARY_STATUS.
  ///
  /// In en, this message translates to:
  /// **'Military service status'**
  String get docType_MILITARY_STATUS;

  /// No description provided for @docType_CRIMINAL_RECORD.
  ///
  /// In en, this message translates to:
  /// **'Criminal record certificate'**
  String get docType_CRIMINAL_RECORD;

  /// No description provided for @docType_PERSONAL_PHOTOS.
  ///
  /// In en, this message translates to:
  /// **'Personal photos'**
  String get docType_PERSONAL_PHOTOS;

  /// No description provided for @docType_WORK_STUB.
  ///
  /// In en, this message translates to:
  /// **'Work stub'**
  String get docType_WORK_STUB;

  /// No description provided for @docType_INSURANCE_PRINT.
  ///
  /// In en, this message translates to:
  /// **'Social insurance statement'**
  String get docType_INSURANCE_PRINT;

  /// No description provided for @docType_SKILL_CERTIFICATE.
  ///
  /// In en, this message translates to:
  /// **'Skill level certificate'**
  String get docType_SKILL_CERTIFICATE;

  /// No description provided for @teamWorking.
  ///
  /// In en, this message translates to:
  /// **'Working'**
  String get teamWorking;

  /// No description provided for @hoursOnly.
  ///
  /// In en, this message translates to:
  /// **'{hours, plural, one{1 hour} other{{hours} hours}}'**
  String hoursOnly(int hours);

  /// No description provided for @stepWarning.
  ///
  /// In en, this message translates to:
  /// **'Warning'**
  String get stepWarning;

  /// No description provided for @stepQuarter.
  ///
  /// In en, this message translates to:
  /// **'¼ day'**
  String get stepQuarter;

  /// No description provided for @stepHalf.
  ///
  /// In en, this message translates to:
  /// **'½ day'**
  String get stepHalf;

  /// No description provided for @stepDays.
  ///
  /// In en, this message translates to:
  /// **'{days, plural, one{1 day} other{{days} days}}'**
  String stepDays(int days);

  /// No description provided for @penaltyDeduct.
  ///
  /// In en, this message translates to:
  /// **'{amount} deducted'**
  String penaltyDeduct(String amount);

  /// No description provided for @errDeviceOfColleague.
  ///
  /// In en, this message translates to:
  /// **'This phone is registered to another employee. Clock in from your own phone.'**
  String get errDeviceOfColleague;

  /// No description provided for @errDeviceChanged.
  ///
  /// In en, this message translates to:
  /// **'This isn\'t your registered phone. Your manager has been asked to approve it; try again after that.'**
  String get errDeviceChanged;

  /// No description provided for @errDeviceUnknown.
  ///
  /// In en, this message translates to:
  /// **'We couldn\'t identify this phone. Update the app and try again.'**
  String get errDeviceUnknown;

  /// No description provided for @errSuspended.
  ///
  /// In en, this message translates to:
  /// **'You are suspended during the investigation, with full pay.'**
  String get errSuspended;

  /// No description provided for @errTaskWaiting.
  ///
  /// In en, this message translates to:
  /// **'This task is waiting for another one to finish.'**
  String get errTaskWaiting;

  /// No description provided for @kind_DEVICE.
  ///
  /// In en, this message translates to:
  /// **'New phone'**
  String get kind_DEVICE;

  /// No description provided for @teamStateSuspended.
  ///
  /// In en, this message translates to:
  /// **'Suspended'**
  String get teamStateSuspended;

  /// No description provided for @deviceReset.
  ///
  /// In en, this message translates to:
  /// **'Remove registered phone'**
  String get deviceReset;

  /// No description provided for @deviceResetDone.
  ///
  /// In en, this message translates to:
  /// **'Removed. The next phone they use will be registered.'**
  String get deviceResetDone;

  /// No description provided for @investigationsTitle.
  ///
  /// In en, this message translates to:
  /// **'Investigations'**
  String get investigationsTitle;

  /// No description provided for @investigationsNone.
  ///
  /// In en, this message translates to:
  /// **'No investigations.'**
  String get investigationsNone;

  /// No description provided for @investigationRefer.
  ///
  /// In en, this message translates to:
  /// **'Refer to investigation'**
  String get investigationRefer;

  /// No description provided for @investigationOpen.
  ///
  /// In en, this message translates to:
  /// **'Open'**
  String get investigationOpen;

  /// No description provided for @investigationClosed.
  ///
  /// In en, this message translates to:
  /// **'Closed'**
  String get investigationClosed;

  /// No description provided for @investigationPenalty.
  ///
  /// In en, this message translates to:
  /// **'Penalty'**
  String get investigationPenalty;

  /// No description provided for @investigationCourt.
  ///
  /// In en, this message translates to:
  /// **'Labour court'**
  String get investigationCourt;

  /// No description provided for @investigationNoAction.
  ///
  /// In en, this message translates to:
  /// **'No action'**
  String get investigationNoAction;

  /// No description provided for @investigationErrTitle.
  ///
  /// In en, this message translates to:
  /// **'Choose the employee and write the subject.'**
  String get investigationErrTitle;

  /// No description provided for @investigationSent.
  ///
  /// In en, this message translates to:
  /// **'Sent to HR; the employee was notified.'**
  String get investigationSent;

  /// No description provided for @investigationSubject.
  ///
  /// In en, this message translates to:
  /// **'Subject'**
  String get investigationSubject;

  /// No description provided for @investigationSubjectHint.
  ///
  /// In en, this message translates to:
  /// **'Example: cash shortage'**
  String get investigationSubjectHint;

  /// No description provided for @investigationHow.
  ///
  /// In en, this message translates to:
  /// **'HR runs the investigation and decides. Everything stays in the employee\'s file.'**
  String get investigationHow;

  /// No description provided for @investigationSend.
  ///
  /// In en, this message translates to:
  /// **'Refer'**
  String get investigationSend;

  /// No description provided for @investigationAnswer.
  ///
  /// In en, this message translates to:
  /// **'Write your answer'**
  String get investigationAnswer;

  /// No description provided for @investigationAnswerSend.
  ///
  /// In en, this message translates to:
  /// **'Send answer'**
  String get investigationAnswerSend;

  /// No description provided for @overtimeLogTitle.
  ///
  /// In en, this message translates to:
  /// **'Overtime log'**
  String get overtimeLogTitle;

  /// No description provided for @overtimeLogPaid.
  ///
  /// In en, this message translates to:
  /// **'Total overtime recorded for the team.'**
  String get overtimeLogPaid;

  /// No description provided for @overtimeLogUnpaid.
  ///
  /// In en, this message translates to:
  /// **'For follow-up only. The company does not pay overtime and employees do not see this.'**
  String get overtimeLogUnpaid;

  /// No description provided for @overtimeLogNone.
  ///
  /// In en, this message translates to:
  /// **'No overtime this month.'**
  String get overtimeLogNone;

  /// No description provided for @update_INVESTIGATION_OPENED.
  ///
  /// In en, this message translates to:
  /// **'You were referred to an investigation'**
  String get update_INVESTIGATION_OPENED;

  /// No description provided for @update_INVESTIGATION_QUESTION.
  ///
  /// In en, this message translates to:
  /// **'New investigation question. Answer under Company rules'**
  String get update_INVESTIGATION_QUESTION;

  /// No description provided for @update_INVESTIGATION_CLOSED.
  ///
  /// In en, this message translates to:
  /// **'The investigation was closed'**
  String get update_INVESTIGATION_CLOSED;

  /// No description provided for @update_EMPLOYEE_SUSPENDED.
  ///
  /// In en, this message translates to:
  /// **'Temporary suspension with full pay'**
  String get update_EMPLOYEE_SUSPENDED;

  /// No description provided for @update_PENALTY_STATEMENT_ASKED.
  ///
  /// In en, this message translates to:
  /// **'A violation was recorded. Write your side'**
  String get update_PENALTY_STATEMENT_ASKED;

  /// No description provided for @update_DEVICE_APPROVED.
  ///
  /// In en, this message translates to:
  /// **'Your new phone was approved'**
  String get update_DEVICE_APPROVED;

  /// No description provided for @update_DEVICE_REJECTED.
  ///
  /// In en, this message translates to:
  /// **'Your new phone was refused'**
  String get update_DEVICE_REJECTED;

  /// No description provided for @update_TASK_COMMENTED.
  ///
  /// In en, this message translates to:
  /// **'New comment on a task'**
  String get update_TASK_COMMENTED;

  /// No description provided for @update_TASK_EDITED.
  ///
  /// In en, this message translates to:
  /// **'A task was changed'**
  String get update_TASK_EDITED;

  /// No description provided for @deviceInstead.
  ///
  /// In en, this message translates to:
  /// **'{next} instead of {current}'**
  String deviceInstead(String next, String current);

  /// No description provided for @deviceResetAsk.
  ///
  /// In en, this message translates to:
  /// **'The next phone {name} clocks in from will be registered to them.'**
  String deviceResetAsk(String name);

  /// No description provided for @investigationNumber.
  ///
  /// In en, this message translates to:
  /// **'Investigation {n}'**
  String investigationNumber(int n);

  /// No description provided for @investigationOn.
  ///
  /// In en, this message translates to:
  /// **'Incident: {date}'**
  String investigationOn(String date);

  /// No description provided for @investigationSuspended.
  ///
  /// In en, this message translates to:
  /// **'Suspended with full pay until {date}'**
  String investigationSuspended(String date);

  /// No description provided for @periodRange.
  ///
  /// In en, this message translates to:
  /// **'{from} to {to}'**
  String periodRange(String from, String to);

  /// No description provided for @seeAll.
  ///
  /// In en, this message translates to:
  /// **'All'**
  String get seeAll;

  /// No description provided for @homeTasks.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 task for you} other{{count} tasks for you}}'**
  String homeTasks(int count);

  /// No description provided for @homePunchIn.
  ///
  /// In en, this message translates to:
  /// **'In {time}'**
  String homePunchIn(String time);

  /// No description provided for @homePunchOut.
  ///
  /// In en, this message translates to:
  /// **'Out {time}'**
  String homePunchOut(String time);

  /// No description provided for @taskNew.
  ///
  /// In en, this message translates to:
  /// **'New task'**
  String get taskNew;

  /// No description provided for @taskGive.
  ///
  /// In en, this message translates to:
  /// **'Give a task'**
  String get taskGive;

  /// No description provided for @taskEdit.
  ///
  /// In en, this message translates to:
  /// **'Edit task'**
  String get taskEdit;

  /// No description provided for @taskFromTemplate.
  ///
  /// In en, this message translates to:
  /// **'Start from a template'**
  String get taskFromTemplate;

  /// No description provided for @taskTitleField.
  ///
  /// In en, this message translates to:
  /// **'What needs doing?'**
  String get taskTitleField;

  /// No description provided for @taskTitleHint.
  ///
  /// In en, this message translates to:
  /// **'e.g. Count the main fridge'**
  String get taskTitleHint;

  /// No description provided for @taskWho.
  ///
  /// In en, this message translates to:
  /// **'Who?'**
  String get taskWho;

  /// No description provided for @taskWhoPick.
  ///
  /// In en, this message translates to:
  /// **'Choose people'**
  String get taskWhoPick;

  /// No description provided for @taskWhoCount.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 person} other{{count} people}}'**
  String taskWhoCount(int count);

  /// No description provided for @taskWhoEach.
  ///
  /// In en, this message translates to:
  /// **'Each person gets their own copy and closes it themselves.'**
  String get taskWhoEach;

  /// No description provided for @taskWhoSearch.
  ///
  /// In en, this message translates to:
  /// **'Search by name or code'**
  String get taskWhoSearch;

  /// No description provided for @taskWhoAll.
  ///
  /// In en, this message translates to:
  /// **'Select all'**
  String get taskWhoAll;

  /// No description provided for @taskWhoNone.
  ///
  /// In en, this message translates to:
  /// **'Clear'**
  String get taskWhoNone;

  /// No description provided for @taskWhoNoLogin.
  ///
  /// In en, this message translates to:
  /// **'No app account yet'**
  String get taskWhoNoLogin;

  /// No description provided for @taskWhoNoLoginHint.
  ///
  /// In en, this message translates to:
  /// **'People without an account won\'t get the task. Invite them first from their file on the website.'**
  String get taskWhoNoLoginHint;

  /// No description provided for @taskWhoDone.
  ///
  /// In en, this message translates to:
  /// **'Done ({count})'**
  String taskWhoDone(int count);

  /// No description provided for @taskWhoEmpty.
  ///
  /// In en, this message translates to:
  /// **'There is nobody in your scope.'**
  String get taskWhoEmpty;

  /// No description provided for @taskDue.
  ///
  /// In en, this message translates to:
  /// **'When is it due?'**
  String get taskDue;

  /// No description provided for @taskDueToday.
  ///
  /// In en, this message translates to:
  /// **'Today'**
  String get taskDueToday;

  /// No description provided for @taskDueTomorrow.
  ///
  /// In en, this message translates to:
  /// **'Tomorrow'**
  String get taskDueTomorrow;

  /// No description provided for @taskDueOther.
  ///
  /// In en, this message translates to:
  /// **'Another day'**
  String get taskDueOther;

  /// No description provided for @taskDueTime.
  ///
  /// In en, this message translates to:
  /// **'At {time}'**
  String taskDueTime(String time);

  /// No description provided for @taskPriority.
  ///
  /// In en, this message translates to:
  /// **'Priority'**
  String get taskPriority;

  /// No description provided for @taskDetails.
  ///
  /// In en, this message translates to:
  /// **'Details'**
  String get taskDetails;

  /// No description provided for @taskSteps.
  ///
  /// In en, this message translates to:
  /// **'Steps'**
  String get taskSteps;

  /// No description provided for @taskStepField.
  ///
  /// In en, this message translates to:
  /// **'Step {n}'**
  String taskStepField(int n);

  /// No description provided for @taskStepAdd.
  ///
  /// In en, this message translates to:
  /// **'Add a step'**
  String get taskStepAdd;

  /// No description provided for @taskNeedsPhoto.
  ///
  /// In en, this message translates to:
  /// **'Photo needed to finish'**
  String get taskNeedsPhoto;

  /// No description provided for @taskNeedsPhotoHint.
  ///
  /// In en, this message translates to:
  /// **'They can\'t mark it done without a photo.'**
  String get taskNeedsPhotoHint;

  /// No description provided for @taskAttach.
  ///
  /// In en, this message translates to:
  /// **'Photo or file with the task'**
  String get taskAttach;

  /// No description provided for @taskProject.
  ///
  /// In en, this message translates to:
  /// **'Project'**
  String get taskProject;

  /// No description provided for @taskProjectNone.
  ///
  /// In en, this message translates to:
  /// **'No project'**
  String get taskProjectNone;

  /// No description provided for @taskAfter.
  ///
  /// In en, this message translates to:
  /// **'Starts after another task'**
  String get taskAfter;

  /// No description provided for @taskAfterNone.
  ///
  /// In en, this message translates to:
  /// **'Can start right away'**
  String get taskAfterNone;

  /// No description provided for @taskMore.
  ///
  /// In en, this message translates to:
  /// **'Repeat, template and project'**
  String get taskMore;

  /// No description provided for @taskRepeat.
  ///
  /// In en, this message translates to:
  /// **'Repeat'**
  String get taskRepeat;

  /// No description provided for @taskRepeatNone.
  ///
  /// In en, this message translates to:
  /// **'Once'**
  String get taskRepeatNone;

  /// No description provided for @taskRepeatDaily.
  ///
  /// In en, this message translates to:
  /// **'Every day'**
  String get taskRepeatDaily;

  /// No description provided for @taskRepeatWeekly.
  ///
  /// In en, this message translates to:
  /// **'Every week'**
  String get taskRepeatWeekly;

  /// No description provided for @taskRepeatMonthly.
  ///
  /// In en, this message translates to:
  /// **'Every month'**
  String get taskRepeatMonthly;

  /// No description provided for @taskRepeatMonthDay.
  ///
  /// In en, this message translates to:
  /// **'Day {day} of every month'**
  String taskRepeatMonthDay(int day);

  /// No description provided for @taskRepeatUntil.
  ///
  /// In en, this message translates to:
  /// **'Until {date}'**
  String taskRepeatUntil(String date);

  /// No description provided for @taskRepeatForever.
  ///
  /// In en, this message translates to:
  /// **'No end date'**
  String get taskRepeatForever;

  /// No description provided for @taskRepeatNoFiles.
  ///
  /// In en, this message translates to:
  /// **'Repeating tasks have no files or project.'**
  String get taskRepeatNoFiles;

  /// No description provided for @taskSaveTemplate.
  ///
  /// In en, this message translates to:
  /// **'Save as a template (name)'**
  String get taskSaveTemplate;

  /// No description provided for @taskTemplateNotSaved.
  ///
  /// In en, this message translates to:
  /// **'The task was sent, but the template wasn\'t saved: that name is taken.'**
  String get taskTemplateNotSaved;

  /// No description provided for @taskSend.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =0{Give the task} =1{Give the task} other{Give it to {count} people}}'**
  String taskSend(int count);

  /// No description provided for @taskSent.
  ///
  /// In en, this message translates to:
  /// **'Task sent.'**
  String get taskSent;

  /// No description provided for @taskSaved.
  ///
  /// In en, this message translates to:
  /// **'Changes saved.'**
  String get taskSaved;

  /// No description provided for @taskErrTitle.
  ///
  /// In en, this message translates to:
  /// **'Write what needs doing.'**
  String get taskErrTitle;

  /// No description provided for @taskErrWho.
  ///
  /// In en, this message translates to:
  /// **'Choose at least one person.'**
  String get taskErrWho;

  /// No description provided for @taskErrPast.
  ///
  /// In en, this message translates to:
  /// **'That time has passed. Choose a later one.'**
  String get taskErrPast;

  /// No description provided for @taskErrScope.
  ///
  /// In en, this message translates to:
  /// **'Someone is outside your scope.'**
  String get taskErrScope;

  /// No description provided for @taskErrNoLogin.
  ///
  /// In en, this message translates to:
  /// **'Someone has no app account.'**
  String get taskErrNoLogin;

  /// No description provided for @taskErrWeekdays.
  ///
  /// In en, this message translates to:
  /// **'Choose the days of the week.'**
  String get taskErrWeekdays;

  /// No description provided for @taskErrTooLong.
  ///
  /// In en, this message translates to:
  /// **'The text is too long.'**
  String get taskErrTooLong;

  /// No description provided for @taskErrDates.
  ///
  /// In en, this message translates to:
  /// **'Check the repeat dates.'**
  String get taskErrDates;

  /// No description provided for @taskErrWaiting.
  ///
  /// In en, this message translates to:
  /// **'This task waits for another one to finish first.'**
  String get taskErrWaiting;

  /// No description provided for @taskErrClosed.
  ///
  /// In en, this message translates to:
  /// **'This task is closed and can\'t be changed.'**
  String get taskErrClosed;

  /// No description provided for @taskErrProjectName.
  ///
  /// In en, this message translates to:
  /// **'Enter a project name that isn\'t used yet.'**
  String get taskErrProjectName;

  /// No description provided for @taskEvent_EDITED.
  ///
  /// In en, this message translates to:
  /// **'edited the task'**
  String get taskEvent_EDITED;

  /// No description provided for @taskCancel.
  ///
  /// In en, this message translates to:
  /// **'Cancel task'**
  String get taskCancel;

  /// No description provided for @taskCancelAsk.
  ///
  /// In en, this message translates to:
  /// **'The task will close and the employee will be told it was cancelled.'**
  String get taskCancelAsk;

  /// No description provided for @taskCancelReason.
  ///
  /// In en, this message translates to:
  /// **'Reason (optional)'**
  String get taskCancelReason;

  /// No description provided for @taskKeep.
  ///
  /// In en, this message translates to:
  /// **'Keep it'**
  String get taskKeep;

  /// No description provided for @taskWaitsFor.
  ///
  /// In en, this message translates to:
  /// **'Waiting for: {title}'**
  String taskWaitsFor(String title);

  /// No description provided for @teamTasksDone.
  ///
  /// In en, this message translates to:
  /// **'Done'**
  String get teamTasksDone;

  /// No description provided for @teamTasksProjects.
  ///
  /// In en, this message translates to:
  /// **'Projects'**
  String get teamTasksProjects;

  /// No description provided for @teamTasksRecurring.
  ///
  /// In en, this message translates to:
  /// **'Repeating tasks'**
  String get teamTasksRecurring;

  /// No description provided for @teamTasksEmptyReview.
  ///
  /// In en, this message translates to:
  /// **'No reports are waiting for you.'**
  String get teamTasksEmptyReview;

  /// No description provided for @teamTasksOf.
  ///
  /// In en, this message translates to:
  /// **'{name}\'s tasks'**
  String teamTasksOf(String name);

  /// No description provided for @projectNew.
  ///
  /// In en, this message translates to:
  /// **'New project'**
  String get projectNew;

  /// No description provided for @projectName.
  ///
  /// In en, this message translates to:
  /// **'Project name'**
  String get projectName;

  /// No description provided for @projectDue.
  ///
  /// In en, this message translates to:
  /// **'Due by {date}'**
  String projectDue(String date);

  /// No description provided for @projectNoDue.
  ///
  /// In en, this message translates to:
  /// **'No due date'**
  String get projectNoDue;

  /// No description provided for @projectProgress.
  ///
  /// In en, this message translates to:
  /// **'{done} of {total} done'**
  String projectProgress(int done, int total);

  /// No description provided for @projectOverdue.
  ///
  /// In en, this message translates to:
  /// **'{count} overdue'**
  String projectOverdue(int count);

  /// No description provided for @projectClosed.
  ///
  /// In en, this message translates to:
  /// **'Closed'**
  String get projectClosed;

  /// No description provided for @projectClose.
  ///
  /// In en, this message translates to:
  /// **'Close project'**
  String get projectClose;

  /// No description provided for @projectReopen.
  ///
  /// In en, this message translates to:
  /// **'Reopen'**
  String get projectReopen;

  /// No description provided for @projectsEmpty.
  ///
  /// In en, this message translates to:
  /// **'No projects. A project groups the tasks of one job, like opening a branch.'**
  String get projectsEmpty;

  /// No description provided for @recurringEmpty.
  ///
  /// In en, this message translates to:
  /// **'No repeating tasks. Choose Repeat when you give a task.'**
  String get recurringEmpty;

  /// No description provided for @recurringAt.
  ///
  /// In en, this message translates to:
  /// **'At {time}'**
  String recurringAt(String time);

  /// No description provided for @recurringPaused.
  ///
  /// In en, this message translates to:
  /// **'Paused'**
  String get recurringPaused;

  /// No description provided for @recurringPause.
  ///
  /// In en, this message translates to:
  /// **'Pause'**
  String get recurringPause;

  /// No description provided for @recurringResume.
  ///
  /// In en, this message translates to:
  /// **'Resume'**
  String get recurringResume;

  /// No description provided for @update_TASK_SUBMITTED.
  ///
  /// In en, this message translates to:
  /// **'A task report is waiting for you'**
  String get update_TASK_SUBMITTED;

  /// No description provided for @update_LEAVE_REQUESTED.
  ///
  /// In en, this message translates to:
  /// **'New leave request'**
  String get update_LEAVE_REQUESTED;

  /// No description provided for @update_MISSION_REQUESTED.
  ///
  /// In en, this message translates to:
  /// **'New mission request'**
  String get update_MISSION_REQUESTED;

  /// No description provided for @update_ADVANCE_REQUESTED.
  ///
  /// In en, this message translates to:
  /// **'New advance request'**
  String get update_ADVANCE_REQUESTED;

  /// No description provided for @update_OVERTIME_REQUESTED.
  ///
  /// In en, this message translates to:
  /// **'Overtime needs your approval'**
  String get update_OVERTIME_REQUESTED;

  /// No description provided for @update_SWAP_REQUESTED.
  ///
  /// In en, this message translates to:
  /// **'A shift swap needs your approval'**
  String get update_SWAP_REQUESTED;

  /// No description provided for @update_CLOCK_OUT_REQUESTED.
  ///
  /// In en, this message translates to:
  /// **'An employee forgot to clock out'**
  String get update_CLOCK_OUT_REQUESTED;

  /// No description provided for @update_DEVICE_REQUESTED.
  ///
  /// In en, this message translates to:
  /// **'An employee wants to use a new phone'**
  String get update_DEVICE_REQUESTED;

  /// No description provided for @update_DEVICE_MISUSE.
  ///
  /// In en, this message translates to:
  /// **'Clock-in tried from a colleague\'s phone'**
  String get update_DEVICE_MISUSE;

  /// No description provided for @update_PENALTY_REQUESTED.
  ///
  /// In en, this message translates to:
  /// **'A penalty needs your approval'**
  String get update_PENALTY_REQUESTED;

  /// No description provided for @update_INVESTIGATION_REFERRED.
  ///
  /// In en, this message translates to:
  /// **'An employee was referred for investigation'**
  String get update_INVESTIGATION_REFERRED;

  /// No description provided for @update_INVESTIGATION_ANSWERED.
  ///
  /// In en, this message translates to:
  /// **'An employee answered in an investigation'**
  String get update_INVESTIGATION_ANSWERED;

  /// No description provided for @teamTools.
  ///
  /// In en, this message translates to:
  /// **'Manager tools'**
  String get teamTools;

  /// No description provided for @teamTasksWaiting.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =0{No reports to review} =1{1 report to review} other{{count} reports to review}}'**
  String teamTasksWaiting(int count);

  /// Between the parts of one line, e.g. date and time.
  ///
  /// In en, this message translates to:
  /// **', '**
  String get comma;

  /// No description provided for @errNoAppAccess.
  ///
  /// In en, this message translates to:
  /// **'This login has no employee record and no team. Ask HR to link it to an employee.'**
  String get errNoAppAccess;

  /// No description provided for @noTeamYet.
  ///
  /// In en, this message translates to:
  /// **'Your account works, but no branch or management permission is set for you yet. Ask the owner or HR to set it. Until then, your tasks and account are under More.'**
  String get noTeamYet;

  /// No description provided for @payrollTitle.
  ///
  /// In en, this message translates to:
  /// **'Payroll'**
  String get payrollTitle;

  /// No description provided for @payrollEmpty.
  ///
  /// In en, this message translates to:
  /// **'No payroll run yet. Runs are created on the website.'**
  String get payrollEmpty;

  /// No description provided for @payrollNet.
  ///
  /// In en, this message translates to:
  /// **'Net pay'**
  String get payrollNet;

  /// No description provided for @payrollBase.
  ///
  /// In en, this message translates to:
  /// **'Base'**
  String get payrollBase;

  /// No description provided for @payrollAdditions.
  ///
  /// In en, this message translates to:
  /// **'Additions'**
  String get payrollAdditions;

  /// No description provided for @payrollDeductions.
  ///
  /// In en, this message translates to:
  /// **'Deductions'**
  String get payrollDeductions;

  /// No description provided for @payrollSearch.
  ///
  /// In en, this message translates to:
  /// **'Name or code'**
  String get payrollSearch;

  /// No description provided for @payrollReadOnly.
  ///
  /// In en, this message translates to:
  /// **'View only. Edit and approve on the website.'**
  String get payrollReadOnly;

  /// No description provided for @payrollStatusDraft.
  ///
  /// In en, this message translates to:
  /// **'Draft'**
  String get payrollStatusDraft;

  /// No description provided for @payrollStatusReview.
  ///
  /// In en, this message translates to:
  /// **'In review'**
  String get payrollStatusReview;

  /// No description provided for @payrollStatusApproved.
  ///
  /// In en, this message translates to:
  /// **'Approved'**
  String get payrollStatusApproved;

  /// No description provided for @payrollStatusLocked.
  ///
  /// In en, this message translates to:
  /// **'Closed'**
  String get payrollStatusLocked;

  /// No description provided for @payrollStatusCancelled.
  ///
  /// In en, this message translates to:
  /// **'Cancelled'**
  String get payrollStatusCancelled;

  /// No description provided for @payrollEmployees.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, one{{count} employee} other{{count} employees}}'**
  String payrollEmployees(int count);

  /// No description provided for @showMorePeople.
  ///
  /// In en, this message translates to:
  /// **'Show more ({count} left)'**
  String showMorePeople(int count);

  /// No description provided for @absenceWhat.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, one{What was this day?} other{What were these {count} days?}}'**
  String absenceWhat(int count);

  /// No description provided for @absenceDecide.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, one{Say what this day was} other{Say what these {count} days were}}'**
  String absenceDecide(int count);

  /// No description provided for @absenceRest.
  ///
  /// In en, this message translates to:
  /// **'Weekly rest'**
  String get absenceRest;

  /// No description provided for @absenceRestLeft.
  ///
  /// In en, this message translates to:
  /// **'Weekly rest ({left} left)'**
  String absenceRestLeft(int left);

  /// No description provided for @absenceRestHint.
  ///
  /// In en, this message translates to:
  /// **'Nothing is deducted.'**
  String get absenceRestHint;

  /// No description provided for @absenceNoRestLeft.
  ///
  /// In en, this message translates to:
  /// **'No rest days left this month.'**
  String get absenceNoRestLeft;

  /// No description provided for @absenceExcused.
  ///
  /// In en, this message translates to:
  /// **'Absent with permission'**
  String get absenceExcused;

  /// No description provided for @absenceExcusedHint.
  ///
  /// In en, this message translates to:
  /// **'The day is deducted, with no penalty.'**
  String get absenceExcusedHint;

  /// No description provided for @absenceUnexcused.
  ///
  /// In en, this message translates to:
  /// **'Absent without permission'**
  String get absenceUnexcused;

  /// No description provided for @absenceUnexcusedHint.
  ///
  /// In en, this message translates to:
  /// **'The day is deducted, plus the company’s penalty if it has one.'**
  String get absenceUnexcusedHint;

  /// No description provided for @absencePresent.
  ///
  /// In en, this message translates to:
  /// **'They were at work'**
  String get absencePresent;

  /// No description provided for @absencePresentHint.
  ///
  /// In en, this message translates to:
  /// **'For phone or internet trouble.'**
  String get absencePresentHint;

  /// No description provided for @absenceMission.
  ///
  /// In en, this message translates to:
  /// **'Mission'**
  String get absenceMission;

  /// No description provided for @absenceMissionHint.
  ///
  /// In en, this message translates to:
  /// **'They were working off-site.'**
  String get absenceMissionHint;

  /// No description provided for @absenceRestSummary.
  ///
  /// In en, this message translates to:
  /// **'Weekly rest: {used} of {limit} taken this month, {left} left.'**
  String absenceRestSummary(int used, int limit, int left);

  /// No description provided for @absenceFixedSummary.
  ///
  /// In en, this message translates to:
  /// **'Fixed rest days: {limit} this month, counted by themselves. {left} left to move.'**
  String absenceFixedSummary(int limit, int left);

  /// No description provided for @absenceRestGiven.
  ///
  /// In en, this message translates to:
  /// **'Days turned into rest'**
  String get absenceRestGiven;

  /// No description provided for @absenceUndo.
  ///
  /// In en, this message translates to:
  /// **'Back to absent'**
  String get absenceUndo;

  /// No description provided for @absenceCameAt.
  ///
  /// In en, this message translates to:
  /// **'Came at'**
  String get absenceCameAt;

  /// No description provided for @absenceLeftAt.
  ///
  /// In en, this message translates to:
  /// **'Left at'**
  String get absenceLeftAt;

  /// No description provided for @absenceReason.
  ///
  /// In en, this message translates to:
  /// **'Reason'**
  String get absenceReason;

  /// No description provided for @absenceMissionReason.
  ///
  /// In en, this message translates to:
  /// **'What and where the mission was'**
  String get absenceMissionReason;

  /// No description provided for @absenceReasonRequired.
  ///
  /// In en, this message translates to:
  /// **'Enter the reason.'**
  String get absenceReasonRequired;

  /// No description provided for @absenceSave.
  ///
  /// In en, this message translates to:
  /// **'Save'**
  String get absenceSave;

  /// No description provided for @absenceErrClosed.
  ///
  /// In en, this message translates to:
  /// **'This month’s payroll is approved, so it cannot change.'**
  String get absenceErrClosed;

  /// No description provided for @absenceErrNoRest.
  ///
  /// In en, this message translates to:
  /// **'No rest days are left; the others stay absent.'**
  String get absenceErrNoRest;

  /// No description provided for @absenceErrBalance.
  ///
  /// In en, this message translates to:
  /// **'Not enough leave balance.'**
  String get absenceErrBalance;

  /// No description provided for @absenceErrFuture.
  ///
  /// In en, this message translates to:
  /// **'The leaving time is in the future.'**
  String get absenceErrFuture;

  /// No description provided for @absenceErrTooLong.
  ///
  /// In en, this message translates to:
  /// **'Longer than the company’s longest shift.'**
  String get absenceErrTooLong;

  /// No description provided for @absenceErrHasPunches.
  ///
  /// In en, this message translates to:
  /// **'There is another clock-in at that time.'**
  String get absenceErrHasPunches;

  /// No description provided for @absenceErrChanged.
  ///
  /// In en, this message translates to:
  /// **'A day changed or cannot be converted.'**
  String get absenceErrChanged;

  /// No description provided for @leaveWorkedTitle.
  ///
  /// In en, this message translates to:
  /// **'Some of these days were worked'**
  String get leaveWorkedTitle;

  /// No description provided for @leaveWorkedDays.
  ///
  /// In en, this message translates to:
  /// **'They clocked in on days inside this leave: {days}.'**
  String leaveWorkedDays(String days);

  /// No description provided for @leaveWorkedBody.
  ///
  /// In en, this message translates to:
  /// **'If you approve, these days become leave instead of attendance and come off the balance.'**
  String get leaveWorkedBody;

  /// No description provided for @leaveWorkedMany.
  ///
  /// In en, this message translates to:
  /// **'In some of these leaves the employee clocked in. If you approve, those days become leave.'**
  String get leaveWorkedMany;

  /// No description provided for @leaveWorkedConfirm.
  ///
  /// In en, this message translates to:
  /// **'Approve anyway'**
  String get leaveWorkedConfirm;

  /// No description provided for @closingSetOut.
  ///
  /// In en, this message translates to:
  /// **'Tap to set when they left'**
  String get closingSetOut;

  /// No description provided for @absenceErrWaiting.
  ///
  /// In en, this message translates to:
  /// **'They already sent a clock-out request for this day. Review it in Requests.'**
  String get absenceErrWaiting;

  /// No description provided for @errWorkedDuringLeave.
  ///
  /// In en, this message translates to:
  /// **'They clocked in during this leave. Refresh and review it.'**
  String get errWorkedDuringLeave;

  /// No description provided for @reminderHalfHour.
  ///
  /// In en, this message translates to:
  /// **'30 minutes'**
  String get reminderHalfHour;

  /// No description provided for @reminderHour.
  ///
  /// In en, this message translates to:
  /// **'1 hour'**
  String get reminderHour;

  /// No description provided for @reminderHourAndHalf.
  ///
  /// In en, this message translates to:
  /// **'1 hour 30 minutes'**
  String get reminderHourAndHalf;

  /// No description provided for @reminderTwoHours.
  ///
  /// In en, this message translates to:
  /// **'2 hours'**
  String get reminderTwoHours;

  /// No description provided for @reminderOff.
  ///
  /// In en, this message translates to:
  /// **'Off'**
  String get reminderOff;

  /// No description provided for @reminderAtTime.
  ///
  /// In en, this message translates to:
  /// **'On time'**
  String get reminderAtTime;

  /// No description provided for @reminderShiftTitle.
  ///
  /// In en, this message translates to:
  /// **'{left} until you start work'**
  String reminderShiftTitle(String left);

  /// No description provided for @reminderShiftBody.
  ///
  /// In en, this message translates to:
  /// **'Your shift starts at {time}'**
  String reminderShiftBody(String time);

  /// No description provided for @reminderNow.
  ///
  /// In en, this message translates to:
  /// **'Now: {time}'**
  String reminderNow(String time);

  /// No description provided for @reminderLeft.
  ///
  /// In en, this message translates to:
  /// **'{left} to go, at {time}'**
  String reminderLeft(String left, String time);

  /// No description provided for @checklistsTitle.
  ///
  /// In en, this message translates to:
  /// **'Daily checklists'**
  String get checklistsTitle;

  /// No description provided for @checklistsOne.
  ///
  /// In en, this message translates to:
  /// **'Daily checklist'**
  String get checklistsOne;

  /// No description provided for @checklistsHint.
  ///
  /// In en, this message translates to:
  /// **'What each employee does every day'**
  String get checklistsHint;

  /// No description provided for @checklistNew.
  ///
  /// In en, this message translates to:
  /// **'New checklist'**
  String get checklistNew;

  /// No description provided for @checklistEdit.
  ///
  /// In en, this message translates to:
  /// **'Edit checklist'**
  String get checklistEdit;

  /// No description provided for @checklistName.
  ///
  /// In en, this message translates to:
  /// **'Checklist name'**
  String get checklistName;

  /// No description provided for @checklistNameHint.
  ///
  /// In en, this message translates to:
  /// **'e.g. Opening the branch'**
  String get checklistNameHint;

  /// No description provided for @checklistItems.
  ///
  /// In en, this message translates to:
  /// **'Items'**
  String get checklistItems;

  /// No description provided for @checklistItem.
  ///
  /// In en, this message translates to:
  /// **'Item {n}'**
  String checklistItem(int n);

  /// No description provided for @checklistAddItem.
  ///
  /// In en, this message translates to:
  /// **'Add an item'**
  String get checklistAddItem;

  /// No description provided for @checklistErrItems.
  ///
  /// In en, this message translates to:
  /// **'Add at least one item.'**
  String get checklistErrItems;

  /// No description provided for @checklistErrName.
  ///
  /// In en, this message translates to:
  /// **'Write the checklist name.'**
  String get checklistErrName;

  /// No description provided for @checklistDays.
  ///
  /// In en, this message translates to:
  /// **'Days'**
  String get checklistDays;

  /// No description provided for @checklistDaysHint.
  ///
  /// In en, this message translates to:
  /// **'The checklist is not shown on rest days or leave.'**
  String get checklistDaysHint;

  /// No description provided for @checklistDue.
  ///
  /// In en, this message translates to:
  /// **'Ends at {time}'**
  String checklistDue(String time);

  /// No description provided for @checklistEach.
  ///
  /// In en, this message translates to:
  /// **'Each employee gets their own copy that can be changed alone.'**
  String get checklistEach;

  /// No description provided for @checklistsEmpty.
  ///
  /// In en, this message translates to:
  /// **'No checklists yet. Create a list of what the employee does every day.'**
  String get checklistsEmpty;

  /// No description provided for @checklistNoToday.
  ///
  /// In en, this message translates to:
  /// **'No checklist today'**
  String get checklistNoToday;

  /// No description provided for @checklistDone.
  ///
  /// In en, this message translates to:
  /// **'Complete'**
  String get checklistDone;

  /// No description provided for @checklistAllDone.
  ///
  /// In en, this message translates to:
  /// **'Well done, everything is complete'**
  String get checklistAllDone;

  /// No description provided for @checklistStopped.
  ///
  /// In en, this message translates to:
  /// **'Stopped'**
  String get checklistStopped;

  /// No description provided for @checklistStop.
  ///
  /// In en, this message translates to:
  /// **'Stop checklist'**
  String get checklistStop;

  /// No description provided for @checklistStopAsk.
  ///
  /// In en, this message translates to:
  /// **'The employee will no longer see it. You can start it again later.'**
  String get checklistStopAsk;

  /// No description provided for @checklistResume.
  ///
  /// In en, this message translates to:
  /// **'Start again'**
  String get checklistResume;

  /// No description provided for @checklistToday.
  ///
  /// In en, this message translates to:
  /// **'Today'**
  String get checklistToday;

  /// No description provided for @checklistHistory.
  ///
  /// In en, this message translates to:
  /// **'Previous days'**
  String get checklistHistory;

  /// No description provided for @checklistNoHistory.
  ///
  /// In en, this message translates to:
  /// **'No previous days yet.'**
  String get checklistNoHistory;

  /// No description provided for @checklistMissed.
  ///
  /// In en, this message translates to:
  /// **'Not done: {items}'**
  String checklistMissed(String items);

  /// No description provided for @checklistSaved.
  ///
  /// In en, this message translates to:
  /// **'Checklist saved'**
  String get checklistSaved;

  /// No description provided for @checklistNeedsManager.
  ///
  /// In en, this message translates to:
  /// **'This stopped because the manager who made it is no longer in charge. Open edit and save it to continue under your name.'**
  String get checklistNeedsManager;

  /// No description provided for @errUseYourPhone.
  ///
  /// In en, this message translates to:
  /// **'Clock in from the TeamLano app on your registered phone.'**
  String get errUseYourPhone;

  /// No description provided for @notebookNoAlerts.
  ///
  /// In en, this message translates to:
  /// **'To get alerts on iPhone, add TeamLano to the Home Screen and open it from its icon. iOS 16.4 or later is needed.'**
  String get notebookNoAlerts;

  /// No description provided for @notebookPrivateWeb.
  ///
  /// In en, this message translates to:
  /// **'What you write stays on this phone only; your manager and company do not see it. Only the alert times are sent to TeamLano\'s server, so the alerts can reach you.'**
  String get notebookPrivateWeb;

  /// No description provided for @webPushAsk.
  ///
  /// In en, this message translates to:
  /// **'Turn on notifications to get requests, approvals and a reminder before work.'**
  String get webPushAsk;

  /// No description provided for @webPushTurnOn.
  ///
  /// In en, this message translates to:
  /// **'Turn on notifications'**
  String get webPushTurnOn;

  /// No description provided for @webPushLater.
  ///
  /// In en, this message translates to:
  /// **'Later'**
  String get webPushLater;

  /// No description provided for @webPushOn.
  ///
  /// In en, this message translates to:
  /// **'Notifications are on.'**
  String get webPushOn;

  /// No description provided for @webPushDenied.
  ///
  /// In en, this message translates to:
  /// **'Notifications are off for this app. To turn them on: phone Settings, Notifications, TeamLano.'**
  String get webPushDenied;

  /// No description provided for @webPushFailed.
  ///
  /// In en, this message translates to:
  /// **'Notifications could not be turned on. Check your internet connection and try again.'**
  String get webPushFailed;

  /// No description provided for @notebookTitle.
  ///
  /// In en, this message translates to:
  /// **'Notebook and reminders'**
  String get notebookTitle;

  /// No description provided for @notebookAdd.
  ///
  /// In en, this message translates to:
  /// **'Add'**
  String get notebookAdd;

  /// No description provided for @notebookShift.
  ///
  /// In en, this message translates to:
  /// **'Before a shift'**
  String get notebookShift;

  /// No description provided for @notebookShiftHint.
  ///
  /// In en, this message translates to:
  /// **'Alerts start this long before the shift, then repeat every half hour until you clock in.'**
  String get notebookShiftHint;

  /// No description provided for @notebookShiftOff.
  ///
  /// In en, this message translates to:
  /// **'No alerts before a shift.'**
  String get notebookShiftOff;

  /// No description provided for @notebookNoShifts.
  ///
  /// In en, this message translates to:
  /// **'You have no scheduled shifts now. You can set your own work times.'**
  String get notebookNoShifts;

  /// No description provided for @notebookWorkTimes.
  ///
  /// In en, this message translates to:
  /// **'Set my work times'**
  String get notebookWorkTimes;

  /// No description provided for @notebookWorkText.
  ///
  /// In en, this message translates to:
  /// **'Work'**
  String get notebookWorkText;

  /// No description provided for @notebookClockOut.
  ///
  /// In en, this message translates to:
  /// **'Remind me to clock out'**
  String get notebookClockOut;

  /// No description provided for @notebookSounds.
  ///
  /// In en, this message translates to:
  /// **'Notification sounds'**
  String get notebookSounds;

  /// No description provided for @notebookSoundsHint.
  ///
  /// In en, this message translates to:
  /// **'Each kind has its own sound. Change or silence it in the phone settings.'**
  String get notebookSoundsHint;

  /// No description provided for @notebookMine.
  ///
  /// In en, this message translates to:
  /// **'My notebook'**
  String get notebookMine;

  /// No description provided for @notebookEmpty.
  ///
  /// In en, this message translates to:
  /// **'Nothing here yet. Add a note, or a time with an alert.'**
  String get notebookEmpty;

  /// No description provided for @notebookPrivate.
  ///
  /// In en, this message translates to:
  /// **'Your notebook stays on this phone. Your manager and company cannot see it.'**
  String get notebookPrivate;

  /// No description provided for @notebookExact.
  ///
  /// In en, this message translates to:
  /// **'Allow alerts at the exact time. Without this they may be late.'**
  String get notebookExact;

  /// No description provided for @notebookItem.
  ///
  /// In en, this message translates to:
  /// **'Note'**
  String get notebookItem;

  /// No description provided for @notebookText.
  ///
  /// In en, this message translates to:
  /// **'Your note or appointment'**
  String get notebookText;

  /// No description provided for @notebookAlert.
  ///
  /// In en, this message translates to:
  /// **'Alert me'**
  String get notebookAlert;

  /// No description provided for @notebookOnce.
  ///
  /// In en, this message translates to:
  /// **'Once'**
  String get notebookOnce;

  /// No description provided for @notebookWeekly.
  ///
  /// In en, this message translates to:
  /// **'Weekly'**
  String get notebookWeekly;

  /// No description provided for @notebookEveryDay.
  ///
  /// In en, this message translates to:
  /// **'Every day'**
  String get notebookEveryDay;

  /// No description provided for @notebookLead.
  ///
  /// In en, this message translates to:
  /// **'Start alerting'**
  String get notebookLead;

  /// No description provided for @notebookLeadHint.
  ///
  /// In en, this message translates to:
  /// **'When you pick a time ahead, it repeats every half hour until then.'**
  String get notebookLeadHint;

  /// No description provided for @notebookDelete.
  ///
  /// In en, this message translates to:
  /// **'Delete'**
  String get notebookDelete;

  /// No description provided for @notebookDeleted.
  ///
  /// In en, this message translates to:
  /// **'Deleted'**
  String get notebookDeleted;

  /// No description provided for @notebookUndo.
  ///
  /// In en, this message translates to:
  /// **'Undo'**
  String get notebookUndo;

  /// No description provided for @notebookErrText.
  ///
  /// In en, this message translates to:
  /// **'Write the note first.'**
  String get notebookErrText;

  /// No description provided for @notebookErrDays.
  ///
  /// In en, this message translates to:
  /// **'Pick at least one day.'**
  String get notebookErrDays;

  /// No description provided for @notebookErrPast.
  ///
  /// In en, this message translates to:
  /// **'That time has passed. Pick a later one.'**
  String get notebookErrPast;

  /// No description provided for @clockOutReminderTitle.
  ///
  /// In en, this message translates to:
  /// **'Finished for today?'**
  String get clockOutReminderTitle;

  /// No description provided for @clockOutReminderBody.
  ///
  /// In en, this message translates to:
  /// **'Don\'t forget to clock out in the app.'**
  String get clockOutReminderBody;

  /// No description provided for @homeWorked.
  ///
  /// In en, this message translates to:
  /// **'Worked: {time}'**
  String homeWorked(String time);

  /// No description provided for @homeNoShift.
  ///
  /// In en, this message translates to:
  /// **'No shift today. Clock in as usual'**
  String get homeNoShift;

  /// No description provided for @outsideShift.
  ///
  /// In en, this message translates to:
  /// **'Outside shift time'**
  String get outsideShift;

  /// No description provided for @teamNoShiftCount.
  ///
  /// In en, this message translates to:
  /// **'{count} in with no shift'**
  String teamNoShiftCount(int count);

  /// No description provided for @teamOutsideShiftCount.
  ///
  /// In en, this message translates to:
  /// **'{count} in outside their shift'**
  String teamOutsideShiftCount(int count);
}

class _AppLocalizationsDelegate
    extends LocalizationsDelegate<AppLocalizations> {
  const _AppLocalizationsDelegate();

  @override
  Future<AppLocalizations> load(Locale locale) {
    return SynchronousFuture<AppLocalizations>(lookupAppLocalizations(locale));
  }

  @override
  bool isSupported(Locale locale) =>
      <String>['ar', 'en'].contains(locale.languageCode);

  @override
  bool shouldReload(_AppLocalizationsDelegate old) => false;
}

AppLocalizations lookupAppLocalizations(Locale locale) {
  // Lookup logic when only language code is specified.
  switch (locale.languageCode) {
    case 'ar':
      return AppLocalizationsAr();
    case 'en':
      return AppLocalizationsEn();
  }

  throw FlutterError(
    'AppLocalizations.delegate failed to load unsupported locale "$locale". This is likely '
    'an issue with the localizations generation tool. Please file an issue '
    'on GitHub with a reproducible sample app and the gen-l10n configuration '
    'that was used.',
  );
}
