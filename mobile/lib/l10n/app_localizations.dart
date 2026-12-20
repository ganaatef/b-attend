import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:material_ui/material_ui.dart' show GlobalMaterialLocalizations;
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
  /// GlobalMaterialLocalizations.delegates.
  ///
  /// Additional delegates can be added by appending to this list in
  /// MaterialApp. This list does not have to be used at all if a custom list
  /// of delegates is preferred or required.
  static const List<LocalizationsDelegate<dynamic>> localizationsDelegates =
      <LocalizationsDelegate<dynamic>>[
        delegate,
        ...GlobalMaterialLocalizations.delegates,
      ];

  /// A list of this localizations delegate's supported locales.
  static const List<Locale> supportedLocales = <Locale>[
    Locale('ar'),
    Locale('en'),
  ];

  /// No description provided for @appTitle.
  ///
  /// In en, this message translates to:
  /// **'B-Attend Staff'**
  String get appTitle;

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
  /// **'Sign out of B-Attend Staff?'**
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
  /// **'Your company\'s B-Attend subscription is not active. Please contact HR.'**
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
  /// **'Recording your attendance…'**
  String get stageSending;

  /// No description provided for @locServiceOff.
  ///
  /// In en, this message translates to:
  /// **'Location is turned off. Turn on location (GPS) and try again.'**
  String get locServiceOff;

  /// No description provided for @locPermissionDenied.
  ///
  /// In en, this message translates to:
  /// **'B-Attend needs location permission to record attendance.'**
  String get locPermissionDenied;

  /// No description provided for @locPermissionDeniedForever.
  ///
  /// In en, this message translates to:
  /// **'Location permission is blocked. Allow it from the app settings.'**
  String get locPermissionDeniedForever;

  /// No description provided for @locReducedAccuracy.
  ///
  /// In en, this message translates to:
  /// **'Precise location is off. Allow precise location for B-Attend in settings.'**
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
