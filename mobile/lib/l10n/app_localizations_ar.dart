// ignore: unused_import
import 'package:intl/intl.dart' as intl;
import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for Arabic (`ar`).
class AppLocalizationsAr extends AppLocalizations {
  AppLocalizationsAr([String locale = 'ar']) : super(locale);

  @override
  String get appTitle => 'TeamLano';

  @override
  String get legalPrivacy => 'سياسة الخصوصية';

  @override
  String get legalDataRequests => 'طلبات البيانات الشخصية';

  @override
  String get legalLinkFailed => 'تعذّر فتح الصفحة. حاول مرة أخرى.';

  @override
  String get switchLanguage => 'English';

  @override
  String get loginTitle => 'تسجيل الدخول';

  @override
  String get loginSubtitle =>
      'استخدم البريد الإلكتروني وكلمة المرور التي حصلت عليهما من شركتك.';

  @override
  String get email => 'البريد الإلكتروني';

  @override
  String get password => 'كلمة المرور';

  @override
  String get workspaceCode => 'كود الشركة';

  @override
  String get workspaceHint => 'اطلب كود الشركة من الموارد البشرية';

  @override
  String get haveWorkspaceCode => 'لدي كود الشركة';

  @override
  String get signIn => 'دخول';

  @override
  String get signOut => 'تسجيل الخروج';

  @override
  String get signOutConfirm => 'تسجيل الخروج من TeamLano؟';

  @override
  String get cancel => 'إلغاء';

  @override
  String get ok => 'حسنًا';

  @override
  String get retry => 'حاول مرة أخرى';

  @override
  String get fieldRequired => 'مطلوب';

  @override
  String get invalidEmail => 'اكتب بريدًا إلكترونيًا صحيحًا';

  @override
  String get errInvalidCredentials =>
      'البريد الإلكتروني أو كلمة المرور غير صحيحة.';

  @override
  String get errWorkspaceRequired =>
      'هذا البريد مسجل في أكثر من شركة. اكتب كود الشركة.';

  @override
  String get errSubscriptionInactive =>
      'اشتراك شركتك في TeamLano غير مفعّل. تواصل مع الموارد البشرية.';

  @override
  String get errSessionExpired => 'انتهت الجلسة. سجّل الدخول مرة أخرى.';

  @override
  String get errNetwork =>
      'لا يوجد اتصال بالخادم. تأكد من الإنترنت وحاول مرة أخرى.';

  @override
  String errUnknown(String code) {
    return 'حدث خطأ ($code). حاول مرة أخرى.';
  }

  @override
  String get navHome => 'الرئيسية';

  @override
  String get navHistory => 'السجل';

  @override
  String get navRequests => 'الطلبات';

  @override
  String hello(String name) {
    return 'أهلًا، $name';
  }

  @override
  String get todayShift => 'وردية اليوم';

  @override
  String get noShiftToday => 'لا توجد وردية اليوم';

  @override
  String shiftTime(String start, String end) {
    return '$start – $end';
  }

  @override
  String get upcomingShifts => 'الورديات القادمة';

  @override
  String get noUpcomingShifts => 'لا توجد ورديات قادمة';

  @override
  String get scheduleOff => 'يوم راحة';

  @override
  String get scheduleLeave => 'إجازة';

  @override
  String get statusClockedIn => 'أنت مسجّل حضور الآن';

  @override
  String get statusClockedOut => 'لم تسجّل حضورك بعد';

  @override
  String lastPunchAt(String time) {
    return 'آخر بصمة: $time';
  }

  @override
  String get clockIn => 'تسجيل الحضور';

  @override
  String get clockOut => 'تسجيل الانصراف';

  @override
  String get mobileClockDisabledBanner =>
      'شركتك أوقفت تسجيل الحضور من التطبيق.';

  @override
  String get stageLocating => 'جارٍ تحديد موقعك بدقة…';

  @override
  String get stageVerifying => 'جارٍ التحقق من الجهاز…';

  @override
  String get stageSending => 'جارٍ التسجيل…';

  @override
  String get locServiceOff =>
      'خدمة الموقع مغلقة. شغّل الموقع (GPS) وحاول مرة أخرى.';

  @override
  String get locPermissionDenied => 'يحتاج TeamLano إذن الموقع لتسجيل الحضور.';

  @override
  String get locPermissionDeniedForever =>
      'إذن الموقع مرفوض. اسمح به من إعدادات التطبيق.';

  @override
  String get locReducedAccuracy =>
      'الموقع الدقيق مغلق. اسمح لـ TeamLano بالموقع الدقيق من الإعدادات.';

  @override
  String get locTimeout =>
      'تعذّر تحديد موقعك. اقترب من نافذة أو اخرج إلى مكان مفتوح وحاول مرة أخرى.';

  @override
  String get openSettings => 'فتح الإعدادات';

  @override
  String get mockLocationTitle => 'تم اكتشاف موقع مزيّف';

  @override
  String get mockLocationBody =>
      'هاتفك يُبلغ عن موقع مزيّف. أغلق أي تطبيق لتزييف الموقع وخيار الموقع الوهمي في إعدادات المطوّر، ثم حاول مرة أخرى. لم يتم تسجيل البصمة.';

  @override
  String get resultAcceptedTitle => 'تم تسجيل البصمة';

  @override
  String get resultReviewTitle => 'أُرسلت البصمة لمديرك للمراجعة';

  @override
  String get resultRejectedTitle => 'تم رفض البصمة';

  @override
  String resultClockIn(String time) {
    return 'حضور الساعة $time';
  }

  @override
  String resultClockOut(String time) {
    return 'انصراف الساعة $time';
  }

  @override
  String resultDistance(int meters) {
    return 'المسافة من الفرع: $meters متر';
  }

  @override
  String get resultOutsideGeofence => 'أنت خارج نطاق الفرع.';

  @override
  String get resultReasons => 'الأسباب';

  @override
  String get reasonOutsideGeofence => 'الموقع خارج نطاق الفرع';

  @override
  String get reasonMockLocation => 'تم اكتشاف موقع مزيّف';

  @override
  String get reasonWeakGps => 'دقة الـ GPS ضعيفة';

  @override
  String get reasonDeviceIntegrityFailed => 'فشل التحقق من الجهاز';

  @override
  String get reasonDeviceIntegrityRequired =>
      'التحقق من الجهاز مطلوب ولم يكتمل';

  @override
  String get errAlreadyClockedIn => 'أنت مسجّل حضور بالفعل.';

  @override
  String get errClockInRequired => 'يجب تسجيل الحضور أولًا.';

  @override
  String get errNoSchedule => 'لا توجد لك وردية اليوم. اطلب من مديرك إضافتها.';

  @override
  String get errMobileClockDisabled => 'تسجيل الحضور من التطبيق موقوف لك.';

  @override
  String get errVerificationRequired =>
      'شركتك تشترط التحقق من الجهاز في كل بصمة.';

  @override
  String get errVerificationUnavailable =>
      'التحقق من الحضور غير متاح مؤقتًا. حاول لاحقًا أو تواصل مع الموارد البشرية.';

  @override
  String get errVerificationFailed =>
      'تعذّر إكمال التحقق من الجهاز. حاول مرة أخرى.';

  @override
  String get errChallengeExpired =>
      'استغرق التحقق وقتًا طويلًا. حاول مرة أخرى.';

  @override
  String get errIntegrityUnavailable =>
      'تعذّر التحقق من هذا الهاتف عبر Google Play. ثبّت التطبيق من Google Play وحدّث خدمات Google Play.';

  @override
  String get errInvalidRequest => 'أرسل التطبيق طلبًا غير صحيح. حدّث التطبيق.';

  @override
  String get historyTitle => 'آخر البصمات';

  @override
  String get noPunches => 'لا توجد بصمات بعد';

  @override
  String get punchClockIn => 'حضور';

  @override
  String get punchClockOut => 'انصراف';

  @override
  String get statusAccepted => 'مقبولة';

  @override
  String get statusNeedsApproval => 'قيد المراجعة';

  @override
  String get statusRejected => 'مرفوضة';

  @override
  String get balancesTitle => 'رصيد الإجازات';

  @override
  String balanceRemaining(String remaining, String total) {
    return 'متبقٍ $remaining من $total يوم';
  }

  @override
  String get myRequests => 'طلبات الإجازة';

  @override
  String get noRequests => 'لا توجد طلبات إجازة بعد';

  @override
  String get newLeaveRequest => 'طلب إجازة جديد';

  @override
  String get leaveType => 'نوع الإجازة';

  @override
  String get leaveDates => 'التواريخ';

  @override
  String get pickDates => 'اختر التواريخ';

  @override
  String get leaveReason => 'السبب (اختياري)';

  @override
  String get submit => 'إرسال';

  @override
  String daysCount(num count) {
    final intl.NumberFormat countNumberFormat = intl.NumberFormat.compact(
      locale: localeName,
    );
    final String countString = countNumberFormat.format(count);

    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$countString يوم',
      many: '$countString يومًا',
      few: '$countString أيام',
      two: 'يومان',
      one: 'يوم واحد',
    );
    return '$_temp0';
  }

  @override
  String get leavePending => 'قيد المراجعة';

  @override
  String get leaveApproved => 'مقبولة';

  @override
  String get leaveRejected => 'مرفوضة';

  @override
  String get leaveCancelled => 'ملغاة';

  @override
  String get requestSubmitted => 'تم إرسال طلب الإجازة';

  @override
  String get noLeaveTypes => 'شركتك لم تُضف أنواع الإجازات بعد.';

  @override
  String get errInsufficientBalance => 'رصيد إجازاتك لا يكفي لهذه الأيام.';

  @override
  String get errOverlappingLeave => 'لديك طلب إجازة بالفعل في هذه الأيام.';

  @override
  String get errLeaveUnavailable => 'طلبات الإجازة غير مفعّلة لشركتك.';

  @override
  String get errLeaveTypeNotFound => 'نوع الإجازة هذا لم يعد متاحًا.';

  @override
  String get errInvalidDateRange =>
      'راجع التواريخ: يجب أن يكون تاريخ النهاية في يوم البداية أو بعده.';

  @override
  String get navAdvances => 'السلف';

  @override
  String get currencyEgp => 'ج.م';

  @override
  String moneyAmount(String amount, String currency) {
    return '$amount $currency';
  }

  @override
  String get advancesAvailableTitle => 'يمكنك طلب حتى';

  @override
  String get advancesNoLimit => 'تراجع شركتك كل طلب على حدة.';

  @override
  String advancesOutstanding(String amount) {
    return 'سلف لم تُخصم من راتبك بعد: $amount';
  }

  @override
  String get advancesNoneAvailable =>
      'لا يمكنك طلب سلفة جديدة قبل خصم سلفك الحالية من الراتب.';

  @override
  String get myAdvances => 'طلبات السلف';

  @override
  String get noAdvances => 'لا توجد طلبات سلفة بعد';

  @override
  String get newAdvance => 'طلب سلفة';

  @override
  String get advanceAmount => 'المبلغ';

  @override
  String get advanceAmountHelper => 'بالجنيه المصري، بدون قروش';

  @override
  String advanceMaxHint(String amount) {
    return 'المتاح لك: $amount';
  }

  @override
  String get advanceReason => 'السبب (اختياري)';

  @override
  String advanceRequestedOn(String date) {
    return 'طُلبت $date';
  }

  @override
  String advanceDeductIn(String month) {
    return 'تُخصم من راتب $month';
  }

  @override
  String advanceDeductedIn(String month) {
    return 'خُصمت من راتب $month';
  }

  @override
  String advanceDecisionNote(String note) {
    return 'ملاحظة الموارد البشرية: $note';
  }

  @override
  String get advancePending => 'قيد المراجعة';

  @override
  String get advanceApproved => 'معتمدة';

  @override
  String get advanceRejected => 'مرفوضة';

  @override
  String get advanceCancelled => 'ملغاة';

  @override
  String get advanceDeducted => 'تم الخصم';

  @override
  String get advanceSubmitted => 'تم إرسال طلب السلفة';

  @override
  String get errAdvanceAmountInvalid => 'اكتب مبلغًا صحيحًا أكبر من صفر.';

  @override
  String get errAdvanceAmountTooLarge => 'المبلغ كبير جدًا.';

  @override
  String errAdvanceAboveLimit(String amount) {
    return 'أقصى مبلغ يمكنك طلبه الآن $amount.';
  }

  @override
  String get errAdvanceAboveSalary => 'المبلغ أكبر مما يسمح به راتبك الشهري.';

  @override
  String get errAdvancesUnavailable => 'السلف غير مفعّلة لشركتك.';

  @override
  String get errInvalidAdvance =>
      'راجع المبلغ: يجب أن يكون عددًا صحيحًا من الجنيهات أكبر من صفر.';

  @override
  String get errOnlyPublicHolidays =>
      'كل الأيام التي اخترتها عطلات رسمية، فلا تحتاج إجازة فيها.';

  @override
  String get navMissions => 'المأموريات';

  @override
  String get missionsIntro =>
      'المأمورية تسمح لك بتسجيل الحضور من خارج الفرع في الأيام التي يوافق عليها مديرك.';

  @override
  String get myMissions => 'طلبات المأمورية';

  @override
  String get noMissions => 'لا توجد طلبات مأمورية بعد';

  @override
  String get newMission => 'طلب مأمورية';

  @override
  String missionStartDate(String date) {
    return 'التاريخ: $date';
  }

  @override
  String missionEndDate(String date) {
    return 'حتى: $date';
  }

  @override
  String get missionAddEndDate => 'إضافة تاريخ نهاية (لأكثر من يوم)';

  @override
  String get missionRemoveEndDate => 'إزالة تاريخ النهاية';

  @override
  String get missionReason => 'السبب';

  @override
  String get missionReasonHint => 'مثلًا: زيارة عميل في المعادي';

  @override
  String get missionLocation => 'المكان (اختياري)';

  @override
  String missionDecisionNote(String note) {
    return 'ملاحظة المدير: $note';
  }

  @override
  String get missionPending => 'قيد المراجعة';

  @override
  String get missionApproved => 'معتمدة';

  @override
  String get missionRejected => 'مرفوضة';

  @override
  String get missionCancelled => 'ملغاة';

  @override
  String get missionCancel => 'إلغاء المأمورية';

  @override
  String get missionCancelConfirm => 'هل تريد إلغاء طلب المأمورية هذا؟';

  @override
  String get missionKeep => 'تراجع';

  @override
  String get missionCancelledNotice => 'تم إلغاء المأمورية';

  @override
  String get missionSubmitted => 'تم إرسال طلب المأمورية لمديرك';

  @override
  String get missionTodayTitle => 'لديك مأمورية معتمدة اليوم';

  @override
  String get missionTodayBody => 'يمكنك تسجيل الحضور اليوم من خارج الفرع.';

  @override
  String missionTodayPlace(String place) {
    return 'المكان: $place';
  }

  @override
  String get errMissionReasonShort => 'اكتب السبب في 3 أحرف على الأقل.';

  @override
  String get errMissionInvalidDate => 'التاريخ غير صحيح.';

  @override
  String get errMissionEndBeforeStart =>
      'تاريخ النهاية يجب أن يكون في يوم البداية أو بعده.';

  @override
  String get errMissionTooLong => 'لا يمكن أن تزيد المأمورية عن 31 يومًا.';

  @override
  String get errMissionTooOld => 'لا يمكن طلب مأمورية بدأت منذ أكثر من 7 أيام.';

  @override
  String get errMissionTooFarAhead =>
      'لا يمكن طلب مأمورية تبدأ بعد أكثر من 90 يومًا من اليوم.';

  @override
  String get errOverlappingMission => 'لديك مأمورية بالفعل في هذه الأيام.';

  @override
  String get errMissionNotFound => 'هذه المأمورية لم تعد موجودة.';

  @override
  String get errMissionNotCancellable => 'لم يعد ممكنًا إلغاء هذه المأمورية.';

  @override
  String get outsideWorkAreaTitle => 'أنت خارج نطاق العمل';

  @override
  String get outsideWorkAreaBody =>
      'لا توجد لك مأمورية معتمدة اليوم. إذا كنت تعمل خارج الفرع بتكليف، اطلب مأمورية ليوافق عليها مديرك.';

  @override
  String get resultOnMission => 'سُجّلت ضمن مأموريتك المعتمدة.';

  @override
  String get resultAtOtherBranch => 'سُجّلت في فرع غير فرعك.';

  @override
  String get dayTypeHoliday => 'اليوم عطلة رسمية.';

  @override
  String get dayTypeDayOff => 'اليوم يوم راحتك.';

  @override
  String get dayTypeHolidayWork =>
      'اليوم عطلة رسمية، والحضور فيها يُحسب عملًا في عطلة رسمية.';

  @override
  String get dayTypeDayOffWork =>
      'اليوم يوم راحتك، والحضور فيه يُحسب عملًا في يوم راحة.';

  @override
  String get errNoScheduleHoliday =>
      'اليوم عطلة رسمية، وتسجيل الحضور فيه غير متاح لك. إذا طُلب منك العمل، اطلب من مديرك إضافة وردية.';

  @override
  String get errNoScheduleDayOff =>
      'اليوم يوم راحتك، وتسجيل الحضور فيه غير متاح لك. إذا طُلب منك العمل، اطلب من مديرك إضافة وردية.';

  @override
  String get nowLabel => 'الآن';

  @override
  String get geofenceMapLabel => 'نطاق الفرع';

  @override
  String geofenceInside(String time) {
    return 'داخل نطاق الفرع عند بصمة $time';
  }

  @override
  String geofenceOutside(String time) {
    return 'خارج نطاق الفرع عند بصمة $time';
  }

  @override
  String get geofenceUnknown => 'يُتحقَّق من موقعك عند التسجيل';

  @override
  String get loginUsePhone => 'الدخول برقم الهاتف';

  @override
  String get loginUsePassword => 'استخدام البريد الإلكتروني وكلمة المرور';

  @override
  String get loginPhoneNumber => 'رقم الهاتف';

  @override
  String get loginSendCode => 'إرسال كود التحقق';

  @override
  String get loginCode => 'كود التحقق';

  @override
  String get loginCodeInstructions => 'اكتب الكود المرسل إلى رقم هاتفك.';

  @override
  String get loginVerifyCode => 'تأكيد الكود';

  @override
  String get loginResendCode => 'إرسال كود جديد';

  @override
  String loginResendAfter(int seconds) {
    return 'يمكنك إعادة الإرسال بعد $seconds ثانية';
  }

  @override
  String get loginChangeNumber => 'تغيير رقم الهاتف';

  @override
  String get loginChooseWorkspace => 'اختر جهة العمل';

  @override
  String get errPhoneUnavailable =>
      'الدخول برقم الهاتف غير متاح حاليًا. استخدم البريد الإلكتروني وكلمة المرور.';

  @override
  String get errPhoneInvalid =>
      'اكتب رقم هاتف صحيحًا. خارج مصر، اكتبه بكود الدولة، مثل ‎+966.';

  @override
  String get errPhoneWait => 'انتظر قليلًا قبل طلب كود جديد.';

  @override
  String get errPhoneCodeInvalid =>
      'اكتب كود التحقق الصحيح المكوّن من 6 أرقام.';

  @override
  String get errPhoneExpired =>
      'انتهت صلاحية الكود أو جلسة الدخول. اطلب كودًا جديدًا.';

  @override
  String get homeConfirmedPunch => 'آخر تسجيل مؤكد';

  @override
  String get homeNoConfirmedPunch => 'لا يوجد تسجيل حضور مؤكد';

  @override
  String get homeAttemptRejected => 'رُفضت آخر محاولة';

  @override
  String get homeAttemptReview => 'آخر محاولة قيد المراجعة';

  @override
  String get homeAttemptUnconfirmed => 'آخر محاولة غير مؤكدة';

  @override
  String get loginPilotUseEmail => 'الدخول بالبريد الإلكتروني وكلمة المرور';

  @override
  String get loginPilotUseMobile => 'الدخول برقم الهاتف وكلمة المرور';

  @override
  String get loginPilotFirstSignIn =>
      'هذا أول دخول لك. غيّر كلمة المرور المؤقتة قبل المتابعة.';

  @override
  String get loginPilotNewPassword => 'كلمة المرور الجديدة';

  @override
  String get loginPilotPasswordRequirements =>
      '6 خانات على الأقل، تتضمن حرفًا ورقمًا من 0 إلى 9.';

  @override
  String get loginPilotPasswordExpired =>
      'انتهت صلاحية كلمة المرور المؤقتة. اطلب كلمة جديدة من صاحب الشركة.';

  @override
  String get loginPilotMobileSubtitle =>
      'ادخل برقم الهاتف وكلمة المرور التي استلمتها من شركتك.';

  @override
  String get loginPilotInvalidCredentials =>
      'رقم الهاتف أو كلمة المرور غير صحيحة.';

  @override
  String get navAttendance => 'حضوري';

  @override
  String get navSchedule => 'جدولي';

  @override
  String get navProfile => 'حسابي';

  @override
  String get requestsLeave => 'الإجازات';

  @override
  String get monthSummaryTitle => 'ملخص الشهر';

  @override
  String get prevMonth => 'الشهر السابق';

  @override
  String get nextMonth => 'الشهر التالي';

  @override
  String get statDaysWorked => 'أيام الحضور';

  @override
  String get statLate => 'تأخير';

  @override
  String get statAbsent => 'غياب';

  @override
  String get statHours => 'ساعات العمل';

  @override
  String get statOvertime => 'إضافي';

  @override
  String get statEarlyLeave => 'انصراف مبكر';

  @override
  String get statLeaveDays => 'أيام إجازة';

  @override
  String get statMissingOut => 'بدون انصراف';

  @override
  String lateTimes(int count, int minutes) {
    return '$count مرة، $minutes دقيقة';
  }

  @override
  String hoursValue(String hours) {
    return '$hours س';
  }

  @override
  String minutesValue(int minutes) {
    return '$minutes د';
  }

  @override
  String get daysTitle => 'تفاصيل الأيام';

  @override
  String get noDaysThisMonth => 'لا يوجد حضور مسجّل في هذا الشهر.';

  @override
  String get pendingReview => 'قيد المراجعة';

  @override
  String get recentPunchesButton => 'آخر البصمات';

  @override
  String get dayOn_ON_TIME => 'في الموعد';

  @override
  String get dayOn_LATE => 'متأخر';

  @override
  String get dayOn_ABSENT => 'غياب';

  @override
  String get dayOn_EARLY_LEAVE => 'انصراف مبكر';

  @override
  String get dayOn_LATE_AND_EARLY_LEAVE => 'تأخير وانصراف مبكر';

  @override
  String get dayOn_OVERTIME => 'إضافي';

  @override
  String get dayOn_MISSING_CLOCK_OUT => 'بدون انصراف';

  @override
  String get dayOn_OUTSIDE_GEOFENCE => 'خارج النطاق';

  @override
  String get dayOn_NO_SCHEDULE => 'بدون وردية';

  @override
  String get dayOn_PENDING_APPROVAL => 'في انتظار الموافقة';

  @override
  String get dayOn_OFF => 'راحة';

  @override
  String get dayOn_LEAVE => 'إجازة';

  @override
  String get dayOn_REST_DAY_WORK => 'عمل في يوم راحة';

  @override
  String get dayOn_HOLIDAY => 'عطلة رسمية';

  @override
  String get dayOn_HOLIDAY_WORK => 'عمل في عطلة رسمية';

  @override
  String get scheduleTitle => 'جدول الورديات';

  @override
  String get noShiftsThisMonth => 'لا توجد ورديات مسجّلة في هذا الشهر.';

  @override
  String get today => 'اليوم';

  @override
  String get shiftOff => 'راحة';

  @override
  String get shiftLeave => 'إجازة';

  @override
  String get profileTitle => 'حسابي';

  @override
  String get profileCode => 'كود الموظف';

  @override
  String get profileJob => 'الوظيفة';

  @override
  String get profileDepartment => 'القسم';

  @override
  String get profileBranch => 'الفرع';

  @override
  String get profileManager => 'المدير المباشر';

  @override
  String get profileCompany => 'الشركة';

  @override
  String get profileStartDate => 'تاريخ التعيين';

  @override
  String get profilePhone => 'رقم الهاتف';

  @override
  String get profileEmail => 'البريد الإلكتروني';

  @override
  String get profileWorkInfo => 'بيانات العمل';

  @override
  String get profileContact => 'بيانات التواصل';

  @override
  String get profileSettings => 'الإعدادات';

  @override
  String get profileDataHint =>
      'إذا وجدت بيانًا غير صحيح، تواصل مع الموارد البشرية.';

  @override
  String get changePassword => 'تغيير كلمة المرور';

  @override
  String get currentPassword => 'كلمة المرور الحالية';

  @override
  String get newPasswordLabel => 'كلمة المرور الجديدة';

  @override
  String get confirmNewPassword => 'تأكيد كلمة المرور الجديدة';

  @override
  String get passwordsDoNotMatch => 'كلمتا المرور غير متطابقتين.';

  @override
  String passwordRuleHint(int min) {
    return '$min أحرف على الأقل، تتضمن حرفًا ورقمًا.';
  }

  @override
  String get passwordChanged => 'تم تغيير كلمة المرور.';

  @override
  String get save => 'حفظ';

  @override
  String get language => 'اللغة';

  @override
  String get errInvalidCurrentPassword => 'كلمة المرور الحالية غير صحيحة.';

  @override
  String get errAccountLocked =>
      'عدد المحاولات الخاطئة كبير. حاول مرة أخرى بعد ربع ساعة.';

  @override
  String get faceCheckRequiredTitle => 'شركتك تشترط التحقق بالوجه';

  @override
  String get faceCheckRequiredBody =>
      'فعّلت شركتك التحقق بالوجه عند التسجيل، وهذه النسخة من التطبيق لا تدعمه بعد، لذلك قد يتوقف تسجيل حضورك. تواصل مع الموارد البشرية.';

  @override
  String get myRecords => 'ملفاتي';

  @override
  String get warningsTitle => 'الإنذارات';

  @override
  String get trainingTitle => 'التدريب';

  @override
  String get assetsTitle => 'العهد';

  @override
  String get payslipsTitle => 'قسيمة الراتب';

  @override
  String get updatesTitle => 'التنبيهات';

  @override
  String get noWarnings => 'لا توجد إنذارات. سجلك ممتاز.';

  @override
  String get noTraining => 'لا توجد برامج تدريب مسجّلة لك.';

  @override
  String get noAssets => 'لا توجد عهد مسجّلة عليك.';

  @override
  String get noPayslips => 'لا توجد قسائم راتب معتمدة بعد.';

  @override
  String get noUpdates => 'لا جديد في آخر 30 يومًا.';

  @override
  String get featureNotInPlan => 'هذه الخدمة غير متاحة في باقة شركتك.';

  @override
  String get payslipsDisabled => 'لم تفعّل شركتك عرض الراتب في التطبيق.';

  @override
  String get acknowledge => 'اطّلعت عليه';

  @override
  String get acknowledged => 'تم الاطلاع';

  @override
  String get actionTaken => 'الإجراء';

  @override
  String get warningOpen => 'مفتوح';

  @override
  String get warningResolved => 'منتهي';

  @override
  String get severity_LOW => 'بسيط';

  @override
  String get severity_MEDIUM => 'متوسط';

  @override
  String get severity_HIGH => 'شديد';

  @override
  String get severity_CRITICAL => 'خطير';

  @override
  String get warnType_ATTENDANCE => 'الحضور';

  @override
  String get warnType_BEHAVIOR => 'السلوك';

  @override
  String get warnType_POLICY => 'اللوائح';

  @override
  String get warnType_SAFETY => 'السلامة';

  @override
  String get warnType_CASHIER => 'الكاشير';

  @override
  String get warnType_CUSTOMER_COMPLAINT => 'شكوى عميل';

  @override
  String get warnType_OTHER => 'أخرى';

  @override
  String get training_ASSIGNED => 'مطلوب';

  @override
  String get training_IN_PROGRESS => 'جارٍ';

  @override
  String get training_COMPLETED => 'مكتمل';

  @override
  String get training_OVERDUE => 'متأخر';

  @override
  String dueOn(String date) {
    return 'آخر موعد $date';
  }

  @override
  String completedOn(String date) {
    return 'اكتمل $date';
  }

  @override
  String scoreValue(int score) {
    return 'الدرجة $score';
  }

  @override
  String get asset_ASSIGNED => 'في عهدتك';

  @override
  String get asset_RETURNED => 'أُعيدت';

  @override
  String get asset_LOST => 'مفقودة';

  @override
  String get asset_DAMAGED => 'تالفة';

  @override
  String receivedOn(String date) {
    return 'استُلمت $date';
  }

  @override
  String returnedOn(String date) {
    return 'أُعيدت $date';
  }

  @override
  String get netSalary => 'صافي الراتب';

  @override
  String get baseSalary => 'الراتب الأساسي';

  @override
  String get overtimePay => 'الوقت الإضافي';

  @override
  String get otherAdditions => 'إضافات أخرى';

  @override
  String get absenceDeduction => 'خصم الغياب';

  @override
  String get lateDeduction => 'خصم التأخير';

  @override
  String get insurance => 'التأمينات';

  @override
  String get incomeTax => 'ضريبة الدخل';

  @override
  String get martyrsFund => 'صندوق الشهداء';

  @override
  String get totalDeductions => 'إجمالي الخصومات';

  @override
  String payslipDays(int present, int absent, int leave) {
    return '$present يوم حضور، $absent غياب، $leave إجازة';
  }

  @override
  String get update_LEAVE_APPROVED => 'تمت الموافقة على إجازتك';

  @override
  String get update_LEAVE_REJECTED => 'لم تتم الموافقة على إجازتك';

  @override
  String get update_MISSION_APPROVED => 'تمت الموافقة على المأمورية';

  @override
  String get update_MISSION_REJECTED => 'لم تتم الموافقة على المأمورية';

  @override
  String get update_ADVANCE_APPROVED => 'تمت الموافقة على السلفة';

  @override
  String get update_ADVANCE_REJECTED => 'لم تتم الموافقة على السلفة';

  @override
  String get update_WARNING => 'إنذار جديد';

  @override
  String get update_TRAINING => 'تدريب جديد مطلوب منك';

  @override
  String get update_ASSET => 'استلمت عهدة جديدة';

  @override
  String get update_OTHER => 'تحديث على طلبك';

  @override
  String get update_OVERTIME_APPROVED => 'تم اعتماد الوقت الإضافي';

  @override
  String get update_OVERTIME_REJECTED => 'لم يُعتمد الوقت الإضافي';

  @override
  String get navMyRequests => 'طلباتي';

  @override
  String get navMore => 'المزيد';

  @override
  String get monthTitle => 'ملخص الشهر الحالي';

  @override
  String get monthAttendance => 'حضور';

  @override
  String get monthAbsence => 'غياب';

  @override
  String get monthPenalties => 'جزاءات';

  @override
  String get monthEstimatedDeductions => 'خصومات تقديرية';

  @override
  String get monthPotentialDeductions => 'حالات خصم محتملة';

  @override
  String get monthDeductionEstimateHint =>
      'الغياب والجزاءات أدناه مؤشرات للحساب، وليست خصومات مالية معتمدة. المرجع النهائي هو قسيمة المرتب المعتمدة.';

  @override
  String get monthDeductions => 'خصومات';

  @override
  String get monthOvertime => 'وقت إضافي';

  @override
  String get monthRestDays => 'أيام راحة';

  @override
  String get monthExtraDays => 'عمل في أيام راحة';

  @override
  String get monthPermissions => 'أذونات';

  @override
  String monthDays(int count) {
    return '$count يوم';
  }

  @override
  String monthTimes(int count) {
    return '$count مرة';
  }

  @override
  String monthHours(String hours) {
    return '$hours ساعة';
  }

  @override
  String monthExpectedPay(String amount) {
    return 'الراتب المتوقع حتى اليوم: $amount';
  }

  @override
  String monthIncentives(String amount) {
    return 'حوافز: $amount';
  }

  @override
  String monthPendingOvertime(int minutes) {
    return '$minutes دقيقة في انتظار الموافقة';
  }

  @override
  String monthApprovedOvertime(int minutes) {
    return '$minutes دقيقة معتمدة';
  }

  @override
  String monthLateDays(int count) {
    return 'أيام التأخير: $count';
  }

  @override
  String get monthNothing => 'لا توجد بيانات مسجّلة هذا الشهر.';

  @override
  String get monthMoneyHidden => 'تعرض شركتك المبالغ في قسيمة الراتب فقط.';

  @override
  String get penaltyWarning => 'إنذار (دون خصم)';

  @override
  String penaltyTime(int n) {
    return 'المرة رقم $n هذا الشهر';
  }

  @override
  String penaltyLateMinutes(int minutes) {
    return 'تأخير $minutes دقيقة';
  }

  @override
  String get trigger_LATE => 'تأخير';

  @override
  String get trigger_EARLY_LEAVE => 'انصراف مبكر';

  @override
  String get trigger_ABSENT => 'غياب';

  @override
  String get trigger_MISSING_CLOCK_OUT => 'عدم تسجيل الانصراف';

  @override
  String get trigger_WARNING => 'إنذار من الموارد البشرية';

  @override
  String get overtimeTab => 'وقت إضافي';

  @override
  String get overtimeOff => 'طلبات الوقت الإضافي غير مفعّلة في شركتك.';

  @override
  String get overtimeAuto =>
      'تُنشأ طلبات الوقت الإضافي تلقائيًا بعد تسجيل الانصراف، ويمكنك متابعتها هنا.';

  @override
  String get overtimeCanAsk => 'أيام يمكنك تقديم طلب عنها';

  @override
  String get overtimeNoDays => 'لا يوجد وقت إضافي يمكن طلبه في آخر 14 يومًا.';

  @override
  String get overtimeAsk => 'تقديم طلب';

  @override
  String get overtimeReason => 'ما العمل الذي أنجزته في الوقت الإضافي؟';

  @override
  String get overtimeSent => 'تم إرسال الطلب إلى مديرك.';

  @override
  String overtimeMinutes(int minutes) {
    return '$minutes دقيقة';
  }

  @override
  String get overtimeMyRequests => 'طلبات الوقت الإضافي';

  @override
  String get overtimeWaitingManager => 'في انتظار موافقة المدير';

  @override
  String get overtimeWaitingHr => 'وافق المدير، في انتظار الموارد البشرية';

  @override
  String overtimeApprovedMinutes(int minutes) {
    return 'المعتمد: $minutes دقيقة';
  }

  @override
  String get overtimeRejected => 'لم يُعتمد';

  @override
  String get swapsTab => 'تبديل الورديات';

  @override
  String get swapsIncoming => 'طلبات واردة إليك';

  @override
  String get swapsOutgoing => 'طلبات أرسلتها';

  @override
  String get swapsNone =>
      'لا توجد طلبات تبديل. افتح وردية قادمة من الجدول واطلب تبديلها مع زميل.';

  @override
  String swapCover(String name) {
    return 'سيعمل $name بدلًا منك';
  }

  @override
  String swapCoverIncoming(String name) {
    return 'يطلب $name أن تعمل بدلًا منه';
  }

  @override
  String swapExchange(String name) {
    return 'تبديل مع $name';
  }

  @override
  String get swapAccept => 'موافقة';

  @override
  String get swapDecline => 'اعتذار';

  @override
  String get swapCancel => 'إلغاء الطلب';

  @override
  String get swapStatus_PENDING_PEER => 'في انتظار رد الزميل';

  @override
  String get swapStatus_PENDING_MANAGER => 'في انتظار موافقة المدير';

  @override
  String get swapStatus_APPROVED => 'تمت الموافقة';

  @override
  String get swapStatus_REJECTED => 'لم يوافق المدير';

  @override
  String get swapStatus_DECLINED => 'اعتذر الزميل';

  @override
  String get swapStatus_CANCELLED => 'ملغى';

  @override
  String get swapStatus_EXPIRED => 'انتهى';

  @override
  String get swapAskTitle => 'تبديل هذه الوردية';

  @override
  String get swapAskButton => 'طلب تبديل مع زميل';

  @override
  String get swapFree => 'متاح في هذا اليوم ويمكنه العمل بدلًا منك';

  @override
  String get swapBusy => 'لديه ورديات: اختر واحدة للتبديل';

  @override
  String get swapNoColleagues => 'لا يوجد زملاء آخرون في فرعك.';

  @override
  String get swapReason => 'السبب (اختياري)';

  @override
  String get swapSent => 'تم إرسال الطلب، وسيرد زميلك من التطبيق.';

  @override
  String get moreAttendance => 'حضوري';

  @override
  String get moreAccount => 'حسابي';

  @override
  String get moreUpdates => 'التحديثات';

  @override
  String get send => 'إرسال';

  @override
  String get errOvertimeNoDay => 'لا يوجد وقت إضافي مسجّل في هذا اليوم.';

  @override
  String get errOvertimeBelowMinimum =>
      'الوقت الإضافي أقل من الحد الأدنى المعتمد في الشركة.';

  @override
  String get errOvertimeDuplicate => 'سبق أن قدّمت طلبًا عن هذا اليوم.';

  @override
  String get errOvertimeReview => 'توجد بصمة في هذه الوردية قيد المراجعة.';

  @override
  String get errOvertimeOff => 'طلبات الوقت الإضافي غير مفعّلة.';

  @override
  String get errSwapStarted => 'بدأت هذه الوردية بالفعل.';

  @override
  String get errSwapBusy => 'الزميل لديه عمل في هذا اليوم.';

  @override
  String get errSwapYouBusy => 'لديك عمل في هذا اليوم.';

  @override
  String get errSwapAlreadyAsked => 'يوجد طلب تبديل مفتوح لهذه الوردية.';

  @override
  String get errSwapOtherBranch => 'يجب أن يكون الزميل في الفرع نفسه.';

  @override
  String get errSwapNotPending => 'تم الرد على هذا الطلب من قبل.';

  @override
  String get salaryTitle => 'الراتب';

  @override
  String salaryThisMonth(String month) {
    return '$month (حتى اليوم)';
  }

  @override
  String get salaryNet => 'صافي الراتب النهائي';

  @override
  String get salaryNetEstimate => 'الصافي المتوقع حتى اليوم';

  @override
  String get salaryDetails => 'تفاصيل الراتب';

  @override
  String get salaryBasic => 'الراتب الأساسي';

  @override
  String get salaryAdditions => 'إجمالي الإضافات';

  @override
  String get salaryDeductions => 'إجمالي الخصومات';

  @override
  String get salaryOvertime => 'الوقت الإضافي والعمل في أيام الراحة';

  @override
  String get salaryBonuses => 'مكافآت وبدلات';

  @override
  String get salaryIncentives => 'حوافز اللائحة';

  @override
  String get salaryAbsence => 'الغياب';

  @override
  String get salaryLate => 'التأخير';

  @override
  String get salaryPenalties => 'جزاءات اللائحة';

  @override
  String get salaryOtherDeductions => 'سلف وخصومات أخرى';

  @override
  String get salaryInsurance => 'التأمينات الاجتماعية';

  @override
  String get salaryTax => 'ضريبة كسب العمل';

  @override
  String get salaryMartyrs => 'صندوق الشهداء';

  @override
  String get salaryHidden => 'لم تفعّل شركتك عرض الراتب في التطبيق.';

  @override
  String get salaryEstimateNote =>
      'تقدير مبني على الحضور حتى اليوم. المبلغ النهائي في قسيمة الراتب المعتمدة.';

  @override
  String get teamInbox => 'طلبات الفريق';

  @override
  String teamInboxCount(int count) {
    return 'طلبات الفريق ($count)';
  }

  @override
  String get teamEmployees => 'الموظفون';

  @override
  String get teamNoRequests => 'لا توجد طلبات في انتظارك.';

  @override
  String get kind_OVERTIME => 'وقت إضافي';

  @override
  String get kind_LEAVE => 'إجازة';

  @override
  String get kind_ADVANCE => 'سلفة';

  @override
  String get kind_SWAP => 'تبديل وردية';

  @override
  String get teamStepHr => 'وافق المدير: الموافقة النهائية للموارد البشرية';

  @override
  String get teamApprove => 'موافقة';

  @override
  String get teamReject => 'رفض';

  @override
  String get teamRejectReason => 'سبب الرفض';

  @override
  String get teamDone => 'تم تسجيل القرار.';

  @override
  String get teamMinutesToApprove => 'الدقائق المعتمدة';

  @override
  String teamLeaveDays(int days) {
    String _temp0 = intl.Intl.pluralLogic(
      days,
      locale: localeName,
      other: '$days يومًا',
      few: '$days أيام',
      two: 'يومان',
      one: 'يوم واحد',
    );
    return '$_temp0';
  }

  @override
  String teamSwapWith(String name) {
    return 'مع $name';
  }

  @override
  String get teamSearch => 'بحث بالاسم أو الكود';

  @override
  String get fileData => 'بيانات الموظف';

  @override
  String get fileRoles => 'الأدوار والصلاحيات';

  @override
  String get fileDocuments => 'ملفات الشركة';

  @override
  String get fileAdvances => 'سلف';

  @override
  String get fileBasic => 'البيانات الأساسية';

  @override
  String get filePersonal => 'البيانات الشخصية';

  @override
  String get fileContact => 'بيانات الاتصال';

  @override
  String get fileEmployment => 'بيانات التعيين';

  @override
  String get fileNoData => 'لا توجد بيانات';

  @override
  String get filePersonalHidden =>
      'يتطلب عرض البيانات الشخصية صلاحية «بيانات الموظف الحساسة».';

  @override
  String get fileAdvancesHidden => 'يتطلب عرض السلف صلاحية الرواتب.';

  @override
  String get fileUnderReview => 'قيد المراجعة';

  @override
  String get fileApproved => 'تمت الموافقة';

  @override
  String get fileRejected => 'تم الرفض';

  @override
  String get fieldName => 'الاسم';

  @override
  String get fieldCode => 'الكود';

  @override
  String get fieldJob => 'المسمى الوظيفي';

  @override
  String get fieldBranch => 'الفرع';

  @override
  String get fieldDepartment => 'القسم';

  @override
  String get fieldNationalId => 'الرقم القومي';

  @override
  String get fieldBirth => 'تاريخ الميلاد';

  @override
  String get fieldAge => 'العمر';

  @override
  String get fieldGender => 'النوع';

  @override
  String get fieldPhone => 'رقم الهاتف';

  @override
  String get fieldEmail => 'البريد الإلكتروني';

  @override
  String get fieldStart => 'تاريخ التعيين';

  @override
  String get fieldProbation => 'نهاية الاختبار';

  @override
  String get fieldContract => 'العقد';

  @override
  String get fieldManager => 'المدير المباشر';

  @override
  String get copied => 'تم النسخ';

  @override
  String docExpires(String date) {
    return 'ينتهي في $date';
  }

  @override
  String get zoneInsideNow => 'أنت داخل نطاق الفرع';

  @override
  String get zoneChecking => 'جارٍ تحديد موقعك…';

  @override
  String get zoneOutsideTitle => 'أنت خارج نطاق الفرع';

  @override
  String zoneOutsideBody(String name) {
    return 'يظهر زر التسجيل عند وجودك داخل نطاق $name.';
  }

  @override
  String zoneDistance(int meters, int radius) {
    return 'المسافة الحالية: $meters متر تقريبًا (المسموح $radius متر)';
  }

  @override
  String get zoneRecheck => 'تحديث الموقع';

  @override
  String get zoneUnknown => 'تعذّر تحديد موقعك، لذلك لا يظهر زر التسجيل.';

  @override
  String get docRequiredTitle => 'الشهادة المرضية (مطلوبة)';

  @override
  String get docOptionalTitle => 'مستند (اختياري)';

  @override
  String get docRequiredHint => 'التقط صورة واضحة للشهادة، أو أرفق ملف PDF.';

  @override
  String get docTakePhoto => 'التقاط صورة';

  @override
  String get docFromGallery => 'من الصور';

  @override
  String get docPdf => 'ملف PDF';

  @override
  String get docRemove => 'إزالة';

  @override
  String get docAttached => 'مرفق مستند';

  @override
  String get docView => 'عرض المستند';

  @override
  String get docMissing => 'دون مستند';

  @override
  String get docMustAttach => 'يجب إرفاق المستند قبل الإرسال.';

  @override
  String get docTooLarge => 'حجم الملف أكبر من 4 ميجابايت.';

  @override
  String get errDocumentRequired =>
      'هذا النوع من الإجازات يتطلب مستندًا. أرفق الشهادة المرضية.';

  @override
  String get errFileType => 'المسموح صور أو ملف PDF فقط.';

  @override
  String get docPdfOpenOnWeb => 'هذا ملف PDF، ويمكنك فتحه من الموقع.';

  @override
  String get docType_NATIONAL_ID => 'البطاقة الشخصية';

  @override
  String get docType_PASSPORT => 'جواز السفر';

  @override
  String get docType_WORK_PERMIT => 'تصريح العمل';

  @override
  String get docType_HEALTH_CERTIFICATE => 'الشهادة الصحية';

  @override
  String get docType_FOOD_SAFETY_CERTIFICATE => 'شهادة سلامة الغذاء';

  @override
  String get docType_CONTRACT => 'العقد';

  @override
  String get docType_INSURANCE_FORM => 'استمارة التأمينات';

  @override
  String get docType_MEDICAL_CERTIFICATE => 'شهادة طبية';

  @override
  String get docType_OTHER => 'مستند آخر';

  @override
  String get docStatus_VALID => 'مقبول';

  @override
  String get docStatus_EXPIRED => 'منتهي';

  @override
  String get docStatus_MISSING => 'ناقص';

  @override
  String get docStatus_PENDING_REVIEW => 'قيد المراجعة';

  @override
  String get docStatus_REJECTED => 'مرفوض';

  @override
  String get myDocumentsTitle => 'مستنداتي';

  @override
  String get myDocumentsEmpty =>
      'لا توجد مستندات بعد. أضف شهادتك الصحية أو بطاقتك.';

  @override
  String get myDocumentsAdd => 'إضافة مستند';

  @override
  String get myDocumentsUpload => 'رفع الملف';

  @override
  String get myDocumentsReupload => 'إعادة الرفع';

  @override
  String get docTypeLabel => 'نوع المستند';

  @override
  String get docNumberLabel => 'رقم المستند (اختياري)';

  @override
  String get docExpiryLabel => 'تاريخ الانتهاء (اختياري)';

  @override
  String get docPickExpiry => 'اختر تاريخ الانتهاء';

  @override
  String get docUploaded => 'تم الرفع، وستراجعه الموارد البشرية.';

  @override
  String get docChooseFile => 'اختر الملف أولًا.';

  @override
  String get docFileTitle => 'صورة المستند';

  @override
  String get paidByCompany => 'مبالغ تحملتها الشركة عنك (تأمينات وضرائب)';

  @override
  String get forgotOutTitle => 'لم تسجّل الانصراف؟';

  @override
  String forgotOutBody(Object date, Object time) {
    return 'سجّلت حضورك يوم $date الساعة $time دون تسجيل انصراف. اختر وقت انصرافك الفعلي، وسيراجعه المدير.';
  }

  @override
  String get forgotOutTimeLabel => 'وقت الانصراف الفعلي';

  @override
  String get forgotOutReasonLabel => 'ملاحظة (اختياري)';

  @override
  String get forgotOutDefaultReason => 'لم أسجّل الانصراف من التطبيق';

  @override
  String get forgotOutSend => 'إرسال إلى المدير';

  @override
  String get forgotOutNote => 'تُحتسب الساعات بعد موافقة المدير.';

  @override
  String get forgotOutPickTime => 'اختر الوقت أولًا.';

  @override
  String forgotOutBanner(Object date) {
    return 'يوم $date: سُجّل الحضور دون انصراف.';
  }

  @override
  String forgotOutPending(Object date) {
    return 'طلب تسجيل انصراف يوم $date في انتظار موافقة المدير.';
  }

  @override
  String get forgotOutButton => 'تحديد وقت الانصراف';

  @override
  String get forgotOutSent => 'تم الإرسال إلى المدير.';

  @override
  String get forgotOutFromGate => 'لم تسجّل الانصراف قبل المغادرة؟';

  @override
  String get errNoOpenClockIn => 'لا يوجد حضور مفتوح في هذا اليوم.';

  @override
  String get errTimeBeforeClockIn => 'هذا الوقت قبل تسجيل الحضور.';

  @override
  String get errTimeInFuture => 'هذا الوقت لم يأتِ بعد.';

  @override
  String get errTooLong =>
      'المدة أطول من 16 ساعة. راجع الوقت أو تواصل مع مديرك.';

  @override
  String get errAlreadyRequested => 'يوجد طلب عن هذا اليوم في انتظار المدير.';

  @override
  String get kind_CLOCK_FIX => 'تعديل بصمة';

  @override
  String teamFixIn(Object time) {
    return 'الحضور المطلوب: $time';
  }

  @override
  String teamFixOut(Object time) {
    return 'الانصراف المطلوب: $time';
  }

  @override
  String get closingTitle => 'إقفال الشهر';

  @override
  String get closingEmpty => 'لا توجد ملاحظات على هذا الشهر.';

  @override
  String get closingAllBranches => 'كل الفروع';

  @override
  String get closingSearch => 'بحث بالاسم أو الكود';

  @override
  String closingCount(Object count) {
    return 'موظفون يحتاجون مراجعة: $count';
  }

  @override
  String closingAbsent(Object count) {
    return 'أيام غياب: $count';
  }

  @override
  String closingMissingOut(Object count) {
    return 'انصراف غير مسجّل: $count';
  }

  @override
  String closingPending(Object count) {
    return 'طلبات قيد المراجعة: $count';
  }

  @override
  String closingTabAbsent(Object count) {
    return 'أيام الغياب ($count)';
  }

  @override
  String closingTabRequests(Object count) {
    return 'طلبات قيد المراجعة ($count)';
  }

  @override
  String get closingSelectAll => 'تحديد الكل';

  @override
  String get closingToLeave => 'تحويل إلى إجازة';

  @override
  String get closingToDayOff => 'تحويل إلى يوم راحة';

  @override
  String closingSettled(Object ok) {
    return 'تم تسجيل $ok يوم';
  }

  @override
  String closingSomeFailed(Object failed) {
    return 'لم يُسجّل $failed يوم (الرصيد لا يكفي أو تغيّرت بيانات اليوم)';
  }

  @override
  String get closingNoAbsences => 'لا توجد أيام غياب.';

  @override
  String get closingNoRequests => 'لا توجد طلبات.';

  @override
  String get closingMissingOutTitle => 'أيام دون تسجيل انصراف';

  @override
  String get closingMissingOutWaiting =>
      'في انتظار أن يحدد الموظف وقت الانصراف من التطبيق';

  @override
  String get closingMissingOutHasRequest => 'يوجد طلب قيد المراجعة';

  @override
  String get closingAbsentNote => 'يُخصم الغياب الذي لم تتم تسويته من الراتب.';

  @override
  String closingClockedIn(Object time) {
    return 'حضور $time';
  }

  @override
  String get teamInboxNav => 'إقفال الشهر';

  @override
  String get payslipPdf => 'قسيمة الراتب PDF';

  @override
  String get offlineSavedTitle => 'تم الحفظ دون اتصال';

  @override
  String offlineSavedBody(String time) {
    return 'لا يوجد اتصال بالإنترنت. حُفظت البصمة على هاتفك الساعة $time، وستُرسل تلقائيًا عند عودة الاتصال ليراجعها المدير.';
  }

  @override
  String get offlineBannerTitle => 'لا يوجد اتصال بالإنترنت';

  @override
  String get offlineBannerBody =>
      'تُعرض آخر بيانات محفوظة. يمكنك التسجيل، وستُرسل البصمة عند عودة الاتصال.';

  @override
  String offlineQueued(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count بصمات في انتظار الإرسال',
      two: 'بصمتان في انتظار الإرسال',
      one: 'بصمة واحدة في انتظار الإرسال',
    );
    return '$_temp0';
  }

  @override
  String offlineSynced(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'تم إرسال $count بصمات محفوظة',
      one: 'تم إرسال البصمة المحفوظة',
    );
    return '$_temp0';
  }

  @override
  String offlineRejected(String time, String reason) {
    return 'لم تُقبل بصمة الساعة $time: $reason';
  }

  @override
  String get errorOfflineTooOld =>
      'مضى على البصمة أكثر من 24 ساعة. اطلب من مديرك تعديل الحضور.';

  @override
  String get errorOfflineOutOfOrder =>
      'سُجّلت بصمة أحدث منها. اطلب تعديل الحضور عند الحاجة.';

  @override
  String get errorOfflineTimeInvalid =>
      'وقت الهاتف غير مضبوط. فعّل ضبط الوقت تلقائيًا وحاول مرة أخرى.';

  @override
  String get myTasksTitle => 'مهامي';

  @override
  String get myTasksEmpty => 'لا توجد مهام مفتوحة حاليًا.';

  @override
  String get myTasksClosed => 'مهام مكتملة أو ملغاة مؤخرًا';

  @override
  String get taskDetailTitle => 'المهمة';

  @override
  String get taskStatus_ASSIGNED => 'جديدة';

  @override
  String get taskStatus_IN_PROGRESS => 'قيد التنفيذ';

  @override
  String get taskStatus_SUBMITTED => 'في انتظار المراجعة';

  @override
  String get taskStatus_CHANGES_REQUESTED => 'مطلوب تعديل';

  @override
  String get taskStatus_COMPLETED => 'مكتملة';

  @override
  String get taskStatus_CANCELLED => 'ملغاة';

  @override
  String get taskPriority_LOW => 'منخفضة';

  @override
  String get taskPriority_MEDIUM => 'عادية';

  @override
  String get taskPriority_HIGH => 'عالية';

  @override
  String get taskPriority_URGENT => 'عاجلة';

  @override
  String get taskEvent_CREATED => 'أسند المهمة';

  @override
  String get taskEvent_STARTED => 'بدأ العمل';

  @override
  String get taskEvent_SUBMITTED => 'أرسلها للمراجعة';

  @override
  String get taskEvent_APPROVED => 'اعتمد إنجازها';

  @override
  String get taskEvent_CHANGES_REQUESTED => 'طلب تعديل';

  @override
  String get taskEvent_CANCELLED => 'ألغى المهمة';

  @override
  String get taskEvent_COMMENTED => 'علّق';

  @override
  String get taskEvent_REMINDED => 'تذكير بالموعد';

  @override
  String get taskOverdue => 'متأخرة';

  @override
  String get taskNoDue => 'دون موعد محدد';

  @override
  String taskDueOn(String when) {
    return 'مطلوبة قبل $when';
  }

  @override
  String taskAssignedBy(String name) {
    return 'أسندها: $name';
  }

  @override
  String get taskStart => 'بدء العمل';

  @override
  String get taskCompletionNote => 'ما الذي تم إنجازه؟';

  @override
  String get taskCompletionHint => 'اكتب ملخصًا قصيرًا لما أنجزته';

  @override
  String get taskProof => 'صورة أو ملف يوضح الإنجاز (اختياري)';

  @override
  String get taskSubmit => 'إرسال للمراجعة';

  @override
  String get taskWaitingReview => 'تم إرسالها للمراجعة، في انتظار رد المدير.';

  @override
  String get taskComment => 'تعليق';

  @override
  String get taskPostComment => 'إضافة تعليق';

  @override
  String get taskHistory => 'السجل';

  @override
  String get taskYou => 'أنت';

  @override
  String get taskSystem => 'النظام';

  @override
  String get taskErrCommentRequired => 'اكتب ما تم إنجازه.';

  @override
  String get taskErrChanged => 'تغيّرت بيانات المهمة. حدّث الصفحة.';

  @override
  String get taskErrNotFound => 'هذه المهمة غير موجودة.';

  @override
  String get update_TASK_ASSIGNED => 'لديك مهمة جديدة';

  @override
  String get update_TASK_DUE_SOON => 'اقترب موعد مهمة';

  @override
  String get update_TASK_APPROVED => 'تم اعتماد مهمتك';

  @override
  String get update_TASK_CHANGES_REQUESTED => 'مطلوب تعديل على مهمة';

  @override
  String get update_TASK_CANCELLED => 'أُلغيت مهمة';

  @override
  String get taskStatus_NOT_COMPLETED => 'لم تكتمل';

  @override
  String get taskEvent_CHECKLIST => 'أكمل خطوة';

  @override
  String get taskErrChecklist =>
      'توجد خطوات لم تكتمل. أكملها أو اختر «لم تكتمل».';

  @override
  String get taskErrPhoto => 'هذه المهمة تتطلب صورة للإنجاز.';

  @override
  String get taskErrTooManyFiles => 'الحد الأقصى 5 ملفات.';

  @override
  String get taskReportTitle => 'تقرير الإنجاز';

  @override
  String get taskOutcomeDone => 'اكتملت';

  @override
  String get taskOutcomeNotDone => 'لم تكتمل';

  @override
  String taskOpenStepsHint(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count خطوات متبقية',
      one: 'خطوة واحدة متبقية',
    );
    return '$_temp0 قبل اختيار «اكتملت».';
  }

  @override
  String taskChecklistProgress(int done, int total) {
    return 'الخطوات: $done من $total';
  }

  @override
  String get taskRemoveFile => 'إزالة الملف';

  @override
  String get taskProofRequired => 'صورة للإنجاز (مطلوبة عند الاكتمال)';

  @override
  String get update_TASK_CLOSED_NOT_DONE => 'أُغلقت مهمة دون اكتمال';

  @override
  String get monthExtraExplain =>
      'أيام عملت فيها خلال راحتك الأسبوعية أو في عطلة رسمية، وتُحتسب وفق سياسة الشركة.';

  @override
  String get monthExtraRestDay => 'يوم راحتك';

  @override
  String get monthExtraHoliday => 'عطلة رسمية';

  @override
  String get monthExtraOpen => 'لم يُسجّل الانصراف بعد';

  @override
  String get teamTasksTitle => 'مهام الفريق';

  @override
  String teamTasksCount(int count) {
    return 'مهام الفريق ($count للمراجعة)';
  }

  @override
  String get teamTasksReview => 'للمراجعة';

  @override
  String get teamTasksOpen => 'مفتوحة';

  @override
  String get teamTasksOverdue => 'متأخرة';

  @override
  String get teamTasksEmpty => 'لا توجد مهام.';

  @override
  String get teamTaskComment => 'تعليقك (مطلوب عند طلب تعديل)';

  @override
  String get teamTaskCommentNeeded => 'اكتب المطلوب تعديله.';

  @override
  String get teamTaskApprove => 'اعتماد الإنجاز';

  @override
  String get teamTaskCloseNotDone => 'إغلاق دون اكتمال';

  @override
  String get teamTaskRequestChanges => 'طلب تعديل';

  @override
  String get teamTaskNotDoneHint =>
      'أفاد الموظف بأنها لم تكتمل. يمكنك إغلاقها أو طلب استكمالها.';

  @override
  String forgotOutPreview(String when, String duration) {
    return 'سيُسجّل الانصراف: $when (بعد الحضور بـ $duration)';
  }

  @override
  String get navTeam => 'فريقي';

  @override
  String get teamNow => 'في العمل الآن';

  @override
  String get updateOpen => 'فتح';

  @override
  String get teamDirect => 'فريقي المباشر';

  @override
  String get teamEveryone => 'جميع الفرق';

  @override
  String teamOf(String name) {
    return 'فريق $name';
  }

  @override
  String teamPresentOf(int present, int total) {
    return 'الحاضرون $present من $total';
  }

  @override
  String get teamBack => 'المستوى الأعلى';

  @override
  String get teamAll => 'الكل';

  @override
  String get teamTodayPeople => 'الفريق اليوم';

  @override
  String teamOfTotal(int count) {
    return 'من $count';
  }

  @override
  String teamLateCount(int count) {
    return 'متأخرون: $count';
  }

  @override
  String teamWaiting(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count طلبًا في انتظارك',
      few: '$count طلبات في انتظارك',
      two: 'طلبان في انتظارك',
      one: 'طلب واحد في انتظارك',
      zero: 'لا توجد طلبات في انتظارك',
    );
    return '$_temp0';
  }

  @override
  String teamAbsentRun(String name, int days) {
    return '$name: غياب $days أيام متتالية. يُفضّل التواصل للاطمئنان.';
  }

  @override
  String get teamStateIn => 'حاضر';

  @override
  String get teamStateLate => 'متأخر';

  @override
  String get teamStateOut => 'أنهى عمله';

  @override
  String get teamStateNotYet => 'لم يسجّل بعد';

  @override
  String get teamStateNoShow => 'لم يحضر';

  @override
  String get teamStateLeave => 'إجازة';

  @override
  String get teamStateOff => 'راحة';

  @override
  String get teamStateAway => 'إجازة أو راحة';

  @override
  String teamInAt(String time) {
    return 'حضر $time';
  }

  @override
  String teamOutAt(String time) {
    return 'انصرف $time';
  }

  @override
  String teamLateBy(int minutes) {
    return 'تأخر $minutes د';
  }

  @override
  String teamShiftAt(String time) {
    return 'الوردية $time';
  }

  @override
  String get teamRecordIn => 'تسجيل حضور';

  @override
  String get teamRecordOut => 'تسجيل انصراف';

  @override
  String get teamOpenFile => 'ملف الموظف';

  @override
  String teamPunchFor(String name) {
    return 'تسجيل بصمة: $name';
  }

  @override
  String get teamPunchNow => 'الآن';

  @override
  String teamPunchAt(String time) {
    return 'الساعة $time';
  }

  @override
  String get teamPunchReason => 'السبب (مطلوب عند تسجيل وقت سابق)';

  @override
  String get teamPunchReasonNeeded => 'اكتب السبب.';

  @override
  String get teamPunchSave => 'تسجيل';

  @override
  String get teamErrAlreadyIn => 'الحضور مسجّل بالفعل. سجّل الانصراف أولًا.';

  @override
  String get teamErrNotIn => 'لا يوجد حضور مسجّل لتسجيل الانصراف.';

  @override
  String get teamErrLater => 'توجد بصمة مسجّلة بعد هذا الوقت.';

  @override
  String get teamErrFuture => 'هذا الوقت لم يأتِ بعد.';

  @override
  String get teamErrTooOld => 'يمكن التسجيل خلال آخر 12 ساعة فقط.';

  @override
  String get teamErrDayOff => 'هذا يوم الراحة الأسبوعية للموظف.';

  @override
  String get teamErrOverlap => 'تتعارض مع وردية أخرى للموظف.';

  @override
  String get teamErrOnLeave => 'الموظف في إجازة في هذا اليوم.';

  @override
  String get teamErrWorked => 'سُجّل حضور الموظف في هذا اليوم بالفعل.';

  @override
  String get teamErrPast => 'لا يمكن تعديل يوم سابق.';

  @override
  String get teamErrNoBranch => 'الموظف غير مرتبط بفرع.';

  @override
  String get teamErrOwn => 'لا يمكنك تنفيذ ذلك لنفسك.';

  @override
  String get teamErrScope => 'خارج نطاق صلاحياتك.';

  @override
  String get teamWeekTitle => 'جدول الفريق';

  @override
  String get teamWeekCopy => 'نسخ جدول الأسبوع السابق';

  @override
  String get teamWeekCopyBody =>
      'تُنسخ ورديات الأسبوع السابق إلى الأيام الفارغة فقط، ولن تتغيّر الورديات الحالية.';

  @override
  String get teamWeekCopyYes => 'نسخ';

  @override
  String teamWeekCopied(int created, int skipped) {
    return 'أُضيفت $created وردية، ولم تتغيّر $skipped';
  }

  @override
  String get teamWeekPrevious => 'الأسبوع السابق';

  @override
  String get teamWeekNext => 'الأسبوع التالي';

  @override
  String teamWeekPlanned(int planned, int total) {
    return '$planned من $total لديهم وردية';
  }

  @override
  String get teamWeekHoliday => 'عطلة رسمية';

  @override
  String get teamWeekPast => 'يوم سابق، للعرض فقط';

  @override
  String get teamWeekNone => 'دون وردية';

  @override
  String get teamWeekDayOff => 'راحة أسبوعية';

  @override
  String get teamWeekClear => 'إزالة الوردية';

  @override
  String get teamPenaltiesTitle => 'الجزاءات';

  @override
  String get penaltyNew => 'تسجيل مخالفة';

  @override
  String get penaltyNone => 'لا توجد مخالفات مسجّلة.';

  @override
  String penaltyNth(int n) {
    return 'المرة رقم $n';
  }

  @override
  String get penaltyWarningOnly => 'إنذار كتابي';

  @override
  String get penaltyApproved => 'معتمد';

  @override
  String get penaltyDropped => 'ملغى';

  @override
  String get penaltyPending => 'في انتظار القرار';

  @override
  String get penaltyStatementLabel => 'أقوال الموظف';

  @override
  String get penaltyEmployee => 'الموظف';

  @override
  String get penaltyViolation => 'المخالفة';

  @override
  String penaltyOn(String date) {
    return 'يوم $date';
  }

  @override
  String get penaltyDetails => 'وصف الواقعة';

  @override
  String penaltyPreview(int n, String penalty) {
    return 'المرة رقم $n خلال سنة. الجزاء وفق اللائحة: $penalty';
  }

  @override
  String get penaltyHow =>
      'يصل إشعار إلى الموظف لكتابة أقواله، والقرار النهائي للموارد البشرية.';

  @override
  String get penaltySend => 'إرسال للموارد البشرية';

  @override
  String get penaltySent => 'تم التسجيل والإرسال.';

  @override
  String get penaltyNoPolicy =>
      'لم تُضف شركتك لائحة الجزاءات بعد. تضيفها الموارد البشرية من الموقع.';

  @override
  String get penaltyErrDate => 'يجب أن يكون التاريخ خلال آخر 30 يومًا.';

  @override
  String get penaltyErrTitle => 'اختر الموظف والمخالفة.';

  @override
  String get penaltyYourSide => 'اكتب أقوالك';

  @override
  String get penaltyYourSideEdit => 'تعديل أقوالك';

  @override
  String get penaltyYourSideHint => 'اكتب ما حدث من وجهة نظرك';

  @override
  String get penaltyYourSideSent => 'تم استلام أقوالك.';

  @override
  String get rulesTitle => 'لائحة الشركة والعطلات الرسمية';

  @override
  String get rulesMyCases => 'المخالفات المسجّلة';

  @override
  String get rulesPolicy => 'لائحة الجزاءات';

  @override
  String get rulesSignedFile => 'اللائحة المعتمدة';

  @override
  String get rulesNoPolicy => 'لم تنشر شركتك لائحة بعد.';

  @override
  String get rulesHolidays => 'العطلات الرسمية';

  @override
  String get rulesEstimated => 'تقريبي';

  @override
  String get moreWork => 'العمل';

  @override
  String get moreCompany => 'الشركة';

  @override
  String get moreSettings => 'الإعدادات';

  @override
  String get inboxPick => 'تحديد';

  @override
  String get inboxPickAll => 'تحديد الكل';

  @override
  String inboxPicked(int count) {
    return 'المحدد: $count';
  }

  @override
  String get inboxWaiting => 'في الانتظار';

  @override
  String get inboxHistory => 'القرارات السابقة';

  @override
  String get inboxNoHistory => 'لا توجد قرارات في آخر شهرين.';

  @override
  String inboxApproveMany(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'الموافقة على $count طلبًا؟',
      few: 'الموافقة على $count طلبات؟',
      two: 'الموافقة على طلبين؟',
      one: 'الموافقة على طلب واحد؟',
    );
    return '$_temp0';
  }

  @override
  String get inboxApproveManyBody => 'سيُعتمد الوقت الإضافي كاملًا كما سُجّل.';

  @override
  String inboxSomeFailed(int ok, int failed) {
    return 'تم تسجيل $ok، وتعذّر تسجيل $failed.';
  }

  @override
  String inboxBy(String name) {
    return 'قرار $name';
  }

  @override
  String get inboxApproved => 'موافقة';

  @override
  String get inboxRejected => 'رفض';

  @override
  String get inboxIn => 'حضور';

  @override
  String get inboxOut => 'انصراف';

  @override
  String get inboxStepOne => 'الخطوة 1 من 2: تليها موافقة الموارد البشرية';

  @override
  String inboxStepTwo(String name) {
    return 'وافق $name. هذه هي الموافقة النهائية';
  }

  @override
  String get kind_MISSION => 'مأمورية';

  @override
  String hoursAndMinutes(int hours, int minutes) {
    return '$hours س $minutes د';
  }

  @override
  String get docPdfFailed => 'تعذّر فتح الملف. حاول مرة أخرى.';

  @override
  String get docChooseType => 'اختر نوع المستند.';

  @override
  String get docType_BIRTH_CERTIFICATE => 'شهادة الميلاد';

  @override
  String get docType_EDUCATION_CERTIFICATE => 'شهادة المؤهل الدراسي';

  @override
  String get docType_MILITARY_STATUS => 'موقف التجنيد';

  @override
  String get docType_CRIMINAL_RECORD => 'صحيفة الحالة الجنائية (فيش وتشبيه)';

  @override
  String get docType_PERSONAL_PHOTOS => 'صور شخصية';

  @override
  String get docType_WORK_STUB => 'كعب العمل';

  @override
  String get docType_INSURANCE_PRINT => 'بيان التأمينات (برنت)';

  @override
  String get docType_SKILL_CERTIFICATE => 'شهادة قياس مستوى المهارة';

  @override
  String get teamWorking => 'في العمل';

  @override
  String hoursOnly(int hours) {
    String _temp0 = intl.Intl.pluralLogic(
      hours,
      locale: localeName,
      other: '$hours ساعة',
      few: '$hours ساعات',
      two: 'ساعتان',
      one: 'ساعة',
    );
    return '$_temp0';
  }

  @override
  String get stepWarning => 'إنذار';

  @override
  String get stepQuarter => 'ربع يوم';

  @override
  String get stepHalf => 'نصف يوم';

  @override
  String stepDays(int days) {
    String _temp0 = intl.Intl.pluralLogic(
      days,
      locale: localeName,
      other: '$days يومًا',
      few: '$days أيام',
      two: 'يومان',
      one: 'يوم',
    );
    return '$_temp0';
  }

  @override
  String penaltyDeduct(String amount) {
    return 'خصم $amount';
  }

  @override
  String get errDeviceOfColleague =>
      'هذا الهاتف مسجّل باسم موظف آخر. سجّل حضورك من هاتفك.';

  @override
  String get errDeviceChanged =>
      'هذا ليس هاتفك المسجّل. أرسلنا طلبًا إلى مديرك، وبعد موافقته يمكنك التسجيل منه.';

  @override
  String get errDeviceUnknown =>
      'تعذّر التعرف على الهاتف. حدّث التطبيق وحاول مرة أخرى.';

  @override
  String get errSuspended => 'أنت موقوف مؤقتًا بأجر كامل حتى انتهاء التحقيق.';

  @override
  String get errTaskWaiting =>
      'لا يمكن بدء هذه المهمة قبل اكتمال المهمة السابقة لها.';

  @override
  String get kind_DEVICE => 'هاتف جديد';

  @override
  String get teamStateSuspended => 'موقوف';

  @override
  String get deviceReset => 'إلغاء تسجيل الهاتف';

  @override
  String get deviceResetDone => 'تم الإلغاء. سيُسجّل أول هاتف يستخدمه الموظف.';

  @override
  String get investigationsTitle => 'التحقيقات';

  @override
  String get investigationsNone => 'لا توجد تحقيقات.';

  @override
  String get investigationRefer => 'إحالة للتحقيق';

  @override
  String get investigationOpen => 'مفتوح';

  @override
  String get investigationClosed => 'مغلق';

  @override
  String get investigationPenalty => 'جزاء';

  @override
  String get investigationCourt => 'المحكمة العمالية';

  @override
  String get investigationNoAction => 'حُفظ دون إجراء';

  @override
  String get investigationErrTitle => 'اختر الموظف واكتب موضوع التحقيق.';

  @override
  String get investigationSent =>
      'تم الإرسال إلى الموارد البشرية، ووصل إشعار إلى الموظف.';

  @override
  String get investigationSubject => 'موضوع التحقيق';

  @override
  String get investigationSubjectHint => 'مثال: عجز في عهدة الخزنة';

  @override
  String get investigationHow =>
      'تستكمل الموارد البشرية التحقيق وتتخذ القرار، وتُحفظ جميع المستندات في ملف الموظف.';

  @override
  String get investigationSend => 'إحالة';

  @override
  String get investigationAnswer => 'اكتب ردك';

  @override
  String get investigationAnswerSend => 'إرسال الرد';

  @override
  String get overtimeLogTitle => 'سجل الوقت الإضافي';

  @override
  String get overtimeLogPaid => 'إجمالي الوقت الإضافي المسجّل للفريق.';

  @override
  String get overtimeLogUnpaid =>
      'للمتابعة فقط. لا تصرف الشركة أجرًا عن الوقت الإضافي، ولا تظهر هذه الأرقام للموظف.';

  @override
  String get overtimeLogNone => 'لا يوجد وقت إضافي في هذا الشهر.';

  @override
  String get update_INVESTIGATION_OPENED => 'تمت إحالتك للتحقيق';

  @override
  String get update_INVESTIGATION_QUESTION =>
      'سؤال جديد في التحقيق. يمكنك الرد من «لائحة الشركة»';

  @override
  String get update_INVESTIGATION_CLOSED => 'أُغلق التحقيق';

  @override
  String get update_EMPLOYEE_SUSPENDED => 'إيقاف مؤقت بأجر كامل';

  @override
  String get update_PENALTY_STATEMENT_ASKED =>
      'سُجّلت عليك مخالفة. اكتب أقوالك';

  @override
  String get update_DEVICE_APPROVED => 'تمت الموافقة على هاتفك الجديد';

  @override
  String get update_DEVICE_REJECTED => 'لم تتم الموافقة على هاتفك الجديد';

  @override
  String get update_TASK_COMMENTED => 'تعليق جديد على مهمة';

  @override
  String get update_TASK_EDITED => 'تم تعديل مهمة';

  @override
  String deviceInstead(String next, String current) {
    return '$next بدلًا من $current';
  }

  @override
  String deviceResetAsk(String name) {
    return 'سيُسجّل أول هاتف يستخدمه $name بعد ذلك باسمه.';
  }

  @override
  String investigationNumber(int n) {
    return 'تحقيق رقم $n';
  }

  @override
  String investigationOn(String date) {
    return 'يوم الواقعة: $date';
  }

  @override
  String investigationSuspended(String date) {
    return 'موقوف بأجر كامل حتى $date';
  }

  @override
  String periodRange(String from, String to) {
    return 'من $from إلى $to';
  }

  @override
  String get seeAll => 'الكل';

  @override
  String homeTasks(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count مهمة مطلوبة منك',
      few: '$count مهام مطلوبة منك',
      two: 'مهمتان مطلوبتان منك',
      one: 'مهمة مطلوبة منك',
    );
    return '$_temp0';
  }

  @override
  String homePunchIn(String time) {
    return 'حضور $time';
  }

  @override
  String homePunchOut(String time) {
    return 'انصراف $time';
  }

  @override
  String get taskNew => 'مهمة جديدة';

  @override
  String get taskGive => 'إسناد مهمة';

  @override
  String get taskEdit => 'تعديل المهمة';

  @override
  String get taskFromTemplate => 'البدء من قالب جاهز';

  @override
  String get taskTitleField => 'المطلوب إنجازه';

  @override
  String get taskTitleHint => 'مثال: جرد الثلاجة الرئيسية';

  @override
  String get taskWho => 'إسناد إلى';

  @override
  String get taskWhoPick => 'اختيار الموظفين';

  @override
  String taskWhoCount(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count موظفًا',
      few: '$count موظفين',
      two: 'موظفان',
      one: 'موظف واحد',
    );
    return '$_temp0';
  }

  @override
  String get taskWhoEach =>
      'يحصل كل موظف على نسخته من المهمة وينجزها بشكل مستقل.';

  @override
  String get taskWhoSearch => 'بحث بالاسم أو الكود';

  @override
  String get taskWhoAll => 'تحديد الكل';

  @override
  String get taskWhoNone => 'إلغاء التحديد';

  @override
  String get taskWhoNoLogin => 'ليس لديه حساب على التطبيق بعد';

  @override
  String get taskWhoNoLoginHint =>
      'لن تصل المهمة إلى من ليس لديه حساب. أرسل إليه دعوة من ملف الموظف على الموقع.';

  @override
  String taskWhoDone(int count) {
    return 'تم ($count)';
  }

  @override
  String get taskWhoEmpty => 'لا يوجد موظفون ضمن نطاقك.';

  @override
  String get taskDue => 'موعد التسليم';

  @override
  String get taskDueToday => 'اليوم';

  @override
  String get taskDueTomorrow => 'غدًا';

  @override
  String get taskDueOther => 'يوم آخر';

  @override
  String taskDueTime(String time) {
    return 'الساعة $time';
  }

  @override
  String get taskPriority => 'الأولوية';

  @override
  String get taskDetails => 'التفاصيل';

  @override
  String get taskSteps => 'خطوات العمل';

  @override
  String taskStepField(int n) {
    return 'خطوة $n';
  }

  @override
  String get taskStepAdd => 'إضافة خطوة';

  @override
  String get taskNeedsPhoto => 'صورة الإنجاز مطلوبة';

  @override
  String get taskNeedsPhotoHint => 'لا يمكن للموظف اختيار «اكتملت» دون صورة.';

  @override
  String get taskAttach => 'صورة أو ملف مع المهمة';

  @override
  String get taskProject => 'المشروع';

  @override
  String get taskProjectNone => 'دون مشروع';

  @override
  String get taskAfter => 'تبدأ بعد مهمة أخرى';

  @override
  String get taskAfterNone => 'تبدأ مباشرة';

  @override
  String get taskMore => 'التكرار والقالب والمشروع';

  @override
  String get taskRepeat => 'التكرار';

  @override
  String get taskRepeatNone => 'مرة واحدة';

  @override
  String get taskRepeatDaily => 'يوميًا';

  @override
  String get taskRepeatWeekly => 'أسبوعيًا';

  @override
  String get taskRepeatMonthly => 'شهريًا';

  @override
  String taskRepeatMonthDay(int day) {
    return 'يوم $day من كل شهر';
  }

  @override
  String taskRepeatUntil(String date) {
    return 'حتى $date';
  }

  @override
  String get taskRepeatForever => 'دون تاريخ نهاية';

  @override
  String get taskRepeatNoFiles =>
      'المهمة المتكررة لا تدعم الملفات أو المشاريع.';

  @override
  String get taskSaveTemplate => 'حفظ كقالب (اسم القالب)';

  @override
  String get taskTemplateNotSaved =>
      'تم إسناد المهمة، ولم يُحفظ القالب لأن الاسم مستخدم.';

  @override
  String taskSend(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'إسناد إلى $count موظفًا',
      few: 'إسناد إلى $count موظفين',
      two: 'إسناد إلى موظفين اثنين',
      one: 'إسناد المهمة',
      zero: 'إسناد المهمة',
    );
    return '$_temp0';
  }

  @override
  String get taskSent => 'تم إسناد المهمة.';

  @override
  String get taskSaved => 'تم حفظ التعديل.';

  @override
  String get taskErrTitle => 'اكتب المطلوب إنجازه.';

  @override
  String get taskErrWho => 'اختر موظفًا واحدًا على الأقل.';

  @override
  String get taskErrPast => 'هذا الموعد مضى. اختر موعدًا قادمًا.';

  @override
  String get taskErrScope => 'يوجد موظف خارج نطاق صلاحياتك.';

  @override
  String get taskErrNoLogin => 'يوجد موظف ليس لديه حساب على التطبيق.';

  @override
  String get taskErrWeekdays => 'اختر أيام الأسبوع.';

  @override
  String get taskErrTooLong => 'النص أطول من المسموح.';

  @override
  String get taskErrDates => 'راجع تواريخ التكرار.';

  @override
  String get taskErrWaiting => 'يجب اكتمال المهمة السابقة أولًا.';

  @override
  String get taskErrClosed => 'أُغلقت المهمة ولا يمكن تعديلها.';

  @override
  String get taskErrProjectName => 'اكتب اسمًا للمشروع غير مستخدم من قبل.';

  @override
  String get taskEvent_EDITED => 'عدّل المهمة';

  @override
  String get taskCancel => 'إلغاء المهمة';

  @override
  String get taskCancelAsk => 'ستُغلق المهمة، ويصل إشعار بالإلغاء إلى الموظف.';

  @override
  String get taskCancelReason => 'السبب (اختياري)';

  @override
  String get taskKeep => 'تراجع';

  @override
  String taskWaitsFor(String title) {
    return 'في انتظار: $title';
  }

  @override
  String get teamTasksDone => 'مكتملة';

  @override
  String get teamTasksProjects => 'المشاريع';

  @override
  String get teamTasksRecurring => 'المهام المتكررة';

  @override
  String get teamTasksEmptyReview => 'لا توجد تقارير في انتظار مراجعتك.';

  @override
  String teamTasksOf(String name) {
    return 'مهام $name';
  }

  @override
  String get projectNew => 'مشروع جديد';

  @override
  String get projectName => 'اسم المشروع';

  @override
  String projectDue(String date) {
    return 'مطلوب قبل $date';
  }

  @override
  String get projectNoDue => 'دون موعد محدد';

  @override
  String projectProgress(int done, int total) {
    return 'اكتمل $done من $total';
  }

  @override
  String projectOverdue(int count) {
    return 'متأخرة: $count';
  }

  @override
  String get projectClosed => 'مغلق';

  @override
  String get projectClose => 'إغلاق المشروع';

  @override
  String get projectReopen => 'إعادة فتح المشروع';

  @override
  String get projectsEmpty =>
      'لا توجد مشاريع. يجمع المشروع مهام عمل واحد، مثل افتتاح فرع.';

  @override
  String get recurringEmpty =>
      'لا توجد مهام متكررة. اختر «التكرار» عند إسناد مهمة.';

  @override
  String recurringAt(String time) {
    return 'الساعة $time';
  }

  @override
  String get recurringPaused => 'متوقفة';

  @override
  String get recurringPause => 'إيقاف مؤقت';

  @override
  String get recurringResume => 'استئناف';

  @override
  String get update_TASK_SUBMITTED => 'تقرير مهمة في انتظار مراجعتك';

  @override
  String get update_LEAVE_REQUESTED => 'طلب إجازة جديد';

  @override
  String get update_MISSION_REQUESTED => 'طلب مأمورية جديد';

  @override
  String get update_ADVANCE_REQUESTED => 'طلب سلفة جديد';

  @override
  String get update_OVERTIME_REQUESTED => 'طلب وقت إضافي في انتظار موافقتك';

  @override
  String get update_SWAP_REQUESTED => 'طلب تبديل وردية في انتظار موافقتك';

  @override
  String get update_CLOCK_OUT_REQUESTED => 'طلب تسجيل انصراف في انتظار موافقتك';

  @override
  String get update_DEVICE_REQUESTED => 'طلب التسجيل من هاتف جديد';

  @override
  String get update_DEVICE_MISUSE => 'محاولة تسجيل من هاتف موظف آخر';

  @override
  String get update_PENALTY_REQUESTED => 'جزاء في انتظار موافقتك';

  @override
  String get update_INVESTIGATION_REFERRED => 'أُحيل موظف للتحقيق';

  @override
  String get update_INVESTIGATION_ANSWERED => 'رد جديد من موظف في التحقيق';

  @override
  String get teamTools => 'أدوات الإدارة';

  @override
  String teamTasksWaiting(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count تقريرًا في انتظار مراجعتك',
      few: '$count تقارير في انتظار مراجعتك',
      two: 'تقريران في انتظار مراجعتك',
      one: 'تقرير واحد في انتظار مراجعتك',
      zero: 'لا توجد تقارير في انتظار مراجعتك',
    );
    return '$_temp0';
  }

  @override
  String get comma => '، ';

  @override
  String get errNoAppAccess =>
      'هذا الحساب غير مرتبط بموظف ولا يدير فريقًا. اطلب من الموارد البشرية ربطه بملف موظف.';

  @override
  String get noTeamYet =>
      'حسابك مفعّل، ولم يُحدد لك فرع أو صلاحية إدارة بعد. اطلب ذلك من صاحب الشركة أو الموارد البشرية. حتى ذلك الحين، تجد مهامك وحسابك في «المزيد».';

  @override
  String get payrollTitle => 'الرواتب';

  @override
  String get payrollEmpty => 'لا يوجد كشف رواتب بعد. يُنشأ من الموقع.';

  @override
  String get payrollNet => 'الصافي';

  @override
  String get payrollBase => 'الأساسي';

  @override
  String get payrollAdditions => 'الإضافات';

  @override
  String get payrollDeductions => 'الخصومات';

  @override
  String get payrollSearch => 'الاسم أو الكود';

  @override
  String get payrollReadOnly => 'للاطلاع فقط. التعديل والاعتماد من الموقع.';

  @override
  String get payrollStatusDraft => 'مسودة';

  @override
  String get payrollStatusReview => 'قيد المراجعة';

  @override
  String get payrollStatusApproved => 'معتمد';

  @override
  String get payrollStatusLocked => 'مقفل';

  @override
  String get payrollStatusCancelled => 'ملغى';

  @override
  String payrollEmployees(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count موظفًا',
      few: '$count موظفين',
      two: 'موظفان',
      one: 'موظف واحد',
    );
    return '$_temp0';
  }

  @override
  String showMorePeople(int count) {
    return 'عرض المزيد (المتبقي $count)';
  }

  @override
  String absenceWhat(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'تصنيف $count يوم غياب',
      few: 'تصنيف $count أيام غياب',
      two: 'تصنيف يومي الغياب',
      one: 'تصنيف يوم الغياب',
    );
    return '$_temp0';
  }

  @override
  String absenceDecide(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'تصنيف $count يومًا',
      few: 'تصنيف $count أيام',
      two: 'تصنيف يومين',
      one: 'تصنيف يوم واحد',
    );
    return '$_temp0';
  }

  @override
  String get absenceRest => 'راحة أسبوعية';

  @override
  String absenceRestLeft(int left) {
    return 'راحة أسبوعية، المتبقي $left';
  }

  @override
  String get absenceRestHint => 'لا يُخصم اليوم.';

  @override
  String get absenceNoRestLeft => 'استُنفدت أيام الراحة الأسبوعية لهذا الشهر.';

  @override
  String get absenceExcused => 'غياب بإذن';

  @override
  String get absenceExcusedHint => 'يُخصم اليوم دون جزاء.';

  @override
  String get absenceUnexcused => 'غياب دون إذن';

  @override
  String get absenceUnexcusedHint =>
      'يُخصم اليوم، ويُطبّق جزاء اللائحة إن وُجد.';

  @override
  String get absencePresent => 'كان حاضرًا';

  @override
  String get absencePresentHint =>
      'عند وجود عطل في الهاتف أو الاتصال بالإنترنت.';

  @override
  String get absenceMission => 'مأمورية';

  @override
  String get absenceMissionHint => 'كان في عمل خارج الفرع.';

  @override
  String absenceRestSummary(int used, int limit, int left) {
    return 'الراحة الأسبوعية: استُخدم $used من $limit هذا الشهر، والمتبقي $left.';
  }

  @override
  String absenceFixedSummary(int limit, int left) {
    return 'أيام الراحة الأسبوعية ثابتة: $limit هذا الشهر، وتُحتسب تلقائيًا. يمكن تحويل $left أخرى.';
  }

  @override
  String get absenceRestGiven => 'أيام حُوّلت إلى راحة أسبوعية';

  @override
  String get absenceUndo => 'إعادتها إلى غياب';

  @override
  String get absenceCameAt => 'وقت الحضور';

  @override
  String get absenceLeftAt => 'وقت الانصراف';

  @override
  String get absenceReason => 'السبب';

  @override
  String get absenceMissionReason => 'مكان المأمورية وغرضها';

  @override
  String get absenceReasonRequired => 'اكتب السبب.';

  @override
  String get absenceSave => 'حفظ';

  @override
  String get absenceErrClosed => 'اعتُمدت رواتب هذا الشهر، ولا يمكن التعديل.';

  @override
  String get absenceErrNoRest =>
      'استُنفدت أيام الراحة الأسبوعية لهذا الشهر، وبقيت الأيام الأخرى غيابًا.';

  @override
  String get absenceErrBalance => 'رصيد الإجازات لا يكفي.';

  @override
  String get absenceErrFuture => 'وقت الانصراف لم يأتِ بعد.';

  @override
  String get absenceErrTooLong => 'المدة أطول من أقصى وردية في الشركة.';

  @override
  String get absenceErrHasPunches => 'يوجد تسجيل حضور آخر في الوقت نفسه.';

  @override
  String get absenceErrChanged => 'تغيّرت بيانات أحد الأيام أو لا يمكن تحويله.';

  @override
  String get leaveWorkedTitle => 'توجد أيام حضور ضمن الإجازة';

  @override
  String leaveWorkedDays(String days) {
    return 'سُجّل حضور في أيام من الإجازة: $days.';
  }

  @override
  String get leaveWorkedBody =>
      'عند الموافقة، تُحتسب هذه الأيام إجازة بدلًا من حضور وتُخصم من الرصيد.';

  @override
  String get leaveWorkedMany =>
      'تتضمن بعض الإجازات أيامًا سُجّل فيها حضور. عند الموافقة، تُحتسب هذه الأيام إجازة.';

  @override
  String get leaveWorkedConfirm => 'تأكيد الموافقة';

  @override
  String get closingSetOut => 'اضغط لتحديد وقت الانصراف';

  @override
  String get absenceErrWaiting =>
      'أرسل الموظف طلب انصراف عن هذا اليوم. راجعه من الطلبات.';

  @override
  String get errWorkedDuringLeave =>
      'سجّل الموظف حضورًا في أيام من الإجازة. حدّث الطلبات وراجعها.';

  @override
  String get reminderHalfHour => 'نصف ساعة';

  @override
  String get reminderHour => 'ساعة';

  @override
  String get reminderHourAndHalf => 'ساعة ونصف';

  @override
  String get reminderTwoHours => 'ساعتان';

  @override
  String get reminderOff => 'إيقاف';

  @override
  String get reminderAtTime => 'في الموعد';

  @override
  String reminderShiftTitle(String left) {
    return 'يتبقى $left على بداية عملك';
  }

  @override
  String reminderShiftBody(String time) {
    return 'الوردية تبدأ $time';
  }

  @override
  String reminderNow(String time) {
    return 'حان الموعد: $time';
  }

  @override
  String reminderLeft(String left, String time) {
    return 'يتبقى $left، الموعد $time';
  }

  @override
  String get checklistsTitle => 'قوائم العمل اليومية';

  @override
  String get checklistsOne => 'قائمة العمل اليومية';

  @override
  String get checklistsHint => 'بنود ثابتة ينجزها كل موظف يوميًا';

  @override
  String get checklistNew => 'قائمة جديدة';

  @override
  String get checklistEdit => 'تعديل القائمة';

  @override
  String get checklistName => 'اسم القائمة';

  @override
  String get checklistNameHint => 'مثال: افتتاح الفرع';

  @override
  String get checklistItems => 'البنود';

  @override
  String checklistItem(int n) {
    return 'البند $n';
  }

  @override
  String get checklistAddItem => 'إضافة بند';

  @override
  String get checklistErrItems => 'أضف بندًا واحدًا على الأقل.';

  @override
  String get checklistErrName => 'اكتب اسم القائمة.';

  @override
  String get checklistDays => 'أيام القائمة';

  @override
  String get checklistDaysHint => 'لا تظهر القائمة في أيام الراحة أو الإجازة.';

  @override
  String checklistDue(String time) {
    return 'تنتهي الساعة $time';
  }

  @override
  String get checklistEach =>
      'سيحصل كل موظف على نسخة مستقلة يمكن تعديلها وحدها.';

  @override
  String get checklistsEmpty =>
      'لا توجد قوائم بعد. أنشئ قائمة بالبنود التي ينجزها الموظف كل يوم.';

  @override
  String get checklistNoToday => 'لا توجد قائمة اليوم';

  @override
  String get checklistDone => 'مكتملة';

  @override
  String get checklistAllDone => 'أحسنت، أنجزت كل البنود';

  @override
  String get checklistStopped => 'متوقفة';

  @override
  String get checklistStop => 'إيقاف القائمة';

  @override
  String get checklistStopAsk =>
      'لن تظهر القائمة للموظف بعد الآن. يمكنك إعادة تشغيلها لاحقًا.';

  @override
  String get checklistResume => 'إعادة تشغيل القائمة';

  @override
  String get checklistToday => 'اليوم';

  @override
  String get checklistHistory => 'الأيام السابقة';

  @override
  String get checklistNoHistory => 'لا توجد أيام سابقة بعد.';

  @override
  String checklistMissed(String items) {
    return 'لم يُنجز: $items';
  }

  @override
  String get checklistSaved => 'تم حفظ القائمة';

  @override
  String get checklistNeedsManager =>
      'توقفت القائمة لأن المدير الذي أنشأها لم يعد مسؤولًا. افتح التعديل واحفظها لتستمر باسمك.';

  @override
  String get errUseYourPhone =>
      'سجّل حضورك من تطبيق TeamLano على هاتفك المسجّل.';

  @override
  String get notebookNoAlerts =>
      'لتصلك التنبيهات على آيفون، أضف TeamLano إلى الشاشة الرئيسية وافتحه من أيقونته. يلزم نظام iOS 16.4 أو أحدث.';

  @override
  String get notebookPrivateWeb =>
      'نص المفكرة محفوظ على هذا الهاتف فقط، ولا يظهر لمديرك أو لشركتك. مواعيد التنبيه وحدها تُرسل إلى خادم TeamLano ليصلك التنبيه.';

  @override
  String get webPushAsk =>
      'فعّل الإشعارات لتصلك الطلبات والموافقات والتنبيه قبل موعد عملك.';

  @override
  String get webPushTurnOn => 'تفعيل الإشعارات';

  @override
  String get webPushLater => 'لاحقًا';

  @override
  String get webPushOn => 'تم تفعيل الإشعارات.';

  @override
  String get webPushDenied =>
      'الإشعارات متوقفة لهذا التطبيق. لتفعيلها: إعدادات الهاتف، ثم الإشعارات، ثم TeamLano.';

  @override
  String get webPushFailed =>
      'تعذّر تفعيل الإشعارات. تأكد من الاتصال بالإنترنت ثم حاول مرة أخرى.';

  @override
  String get notebookTitle => 'المفكرة والتنبيهات';

  @override
  String get notebookAdd => 'إضافة';

  @override
  String get notebookShift => 'التنبيه قبل الوردية';

  @override
  String get notebookShiftHint =>
      'يبدأ التنبيه قبل الموعد بالمدة المختارة، ثم يتكرر كل نصف ساعة حتى تسجّل حضورك.';

  @override
  String get notebookShiftOff => 'لن يصلك تنبيه قبل الوردية.';

  @override
  String get notebookNoShifts =>
      'ليس لديك جدول ورديات حاليًا. يمكنك تحديد مواعيد عملك بنفسك.';

  @override
  String get notebookWorkTimes => 'تحديد مواعيد عملي';

  @override
  String get notebookWorkText => 'موعد العمل';

  @override
  String get notebookClockOut => 'التذكير بتسجيل الانصراف';

  @override
  String get notebookSounds => 'أصوات الإشعارات';

  @override
  String get notebookSoundsHint =>
      'لكل نوع صوت خاص، ويمكنك تغييره أو إيقافه من إعدادات الهاتف.';

  @override
  String get notebookMine => 'مفكرتي';

  @override
  String get notebookEmpty =>
      'لا توجد ملاحظات بعد. أضف ملاحظة، أو موعدًا مع تنبيه.';

  @override
  String get notebookPrivate =>
      'المفكرة محفوظة على هذا الهاتف فقط، ولا تظهر لمديرك أو لشركتك.';

  @override
  String get notebookExact =>
      'اسمح بالتنبيه في الموعد المحدد. دون هذا الإذن قد يتأخر التنبيه.';

  @override
  String get notebookItem => 'ملاحظة';

  @override
  String get notebookText => 'اكتب الملاحظة أو الموعد';

  @override
  String get notebookAlert => 'تنبيه';

  @override
  String get notebookOnce => 'مرة واحدة';

  @override
  String get notebookWeekly => 'أسبوعيًا';

  @override
  String get notebookEveryDay => 'يوميًا';

  @override
  String get notebookLead => 'بداية التنبيه';

  @override
  String get notebookLeadHint =>
      'عند اختيار مدة قبل الموعد، يتكرر التنبيه كل نصف ساعة حتى الموعد.';

  @override
  String get notebookDelete => 'حذف';

  @override
  String get notebookDeleted => 'تم الحذف';

  @override
  String get notebookUndo => 'تراجع';

  @override
  String get notebookErrText => 'اكتب الملاحظة أولًا.';

  @override
  String get notebookErrDays => 'اختر يومًا واحدًا على الأقل.';

  @override
  String get notebookErrPast => 'هذا الموعد مضى. اختر موعدًا قادمًا.';

  @override
  String get clockOutReminderTitle => 'هل انتهى عملك اليوم؟';

  @override
  String get clockOutReminderBody => 'لا تنسَ تسجيل الانصراف من التطبيق.';

  @override
  String homeWorked(String time) {
    return 'مدة العمل: $time';
  }

  @override
  String get homeNoShift => 'لا توجد وردية اليوم، ويمكنك تسجيل الحضور';

  @override
  String get outsideShift => 'خارج موعد الوردية';

  @override
  String teamNoShiftCount(int count) {
    return 'حضور دون وردية: $count';
  }

  @override
  String teamOutsideShiftCount(int count) {
    return 'حضور خارج موعد الوردية: $count';
  }
}
