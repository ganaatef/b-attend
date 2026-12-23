// ignore: unused_import
import 'package:intl/intl.dart' as intl;
import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for Arabic (`ar`).
class AppLocalizationsAr extends AppLocalizations {
  AppLocalizationsAr([String locale = 'ar']) : super(locale);

  @override
  String get appTitle => 'B-Attend للموظفين';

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
  String get signOutConfirm => 'تسجيل الخروج من B-Attend؟';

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
      'اشتراك شركتك في B-Attend غير مفعّل. تواصل مع الموارد البشرية.';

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
  String get stageSending => 'بنسجّل…';

  @override
  String get locServiceOff =>
      'خدمة الموقع مغلقة. شغّل الموقع (GPS) وحاول مرة أخرى.';

  @override
  String get locPermissionDenied => 'يحتاج B-Attend إذن الموقع لتسجيل الحضور.';

  @override
  String get locPermissionDeniedForever =>
      'إذن الموقع مرفوض. اسمح به من إعدادات التطبيق.';

  @override
  String get locReducedAccuracy =>
      'الموقع الدقيق مغلق. اسمح لـ B-Attend بالموقع الدقيق من الإعدادات.';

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
      'لا توجد لك مأمورية معتمدة اليوم. لو كنت تعمل خارج الفرع بتكليف، اطلب مأمورية ليوافق عليها مديرك.';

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
      'اليوم عطلة رسمية، وتسجيل الحضور فيه غير متاح لك. لو مطلوب منك العمل، اطلب من مديرك إضافة وردية.';

  @override
  String get errNoScheduleDayOff =>
      'اليوم يوم راحتك، وتسجيل الحضور فيه غير متاح لك. لو مطلوب منك العمل، اطلب من مديرك إضافة وردية.';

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
  String get loginUsePhone => 'الدخول برقم الموبايل';

  @override
  String get loginUsePassword => 'استخدم الإيميل وكلمة السر بدلًا من كده';

  @override
  String get loginPhoneNumber => 'رقم الموبايل';

  @override
  String get loginSendCode => 'إرسال كود التحقق';

  @override
  String get loginCode => 'كود التحقق';

  @override
  String get loginCodeInstructions => 'اكتب الكود اللي اتبعت على رقم موبايلك.';

  @override
  String get loginVerifyCode => 'تأكيد الكود';

  @override
  String get loginResendCode => 'إرسال كود جديد';

  @override
  String loginResendAfter(int seconds) {
    return 'إرسال تاني بعد $seconds ثانية';
  }

  @override
  String get loginChangeNumber => 'تغيير رقم الموبايل';

  @override
  String get loginChooseWorkspace => 'اختار جهة العمل';

  @override
  String get errPhoneUnavailable =>
      'الدخول بالموبايل مش متاح دلوقتي. استخدم الإيميل وكلمة السر.';

  @override
  String get errPhoneInvalid =>
      'اكتب رقم موبايل صحيح. برّه مصر اكتبه بكود الدولة، زي ‎+966.';

  @override
  String get errPhoneWait => 'استنى شوية قبل ما تطلب كود جديد.';

  @override
  String get errPhoneCodeInvalid =>
      'اكتب كود التحقق الصحيح المكوّن من 6 أرقام.';

  @override
  String get errPhoneExpired => 'الكود أو جلسة الدخول انتهت. اطلب كود جديد.';

  @override
  String get homeConfirmedPunch => 'آخر تسجيل مؤكد';

  @override
  String get homeNoConfirmedPunch => 'مفيش تسجيل حضور مؤكد ظاهر';

  @override
  String get homeAttemptRejected => 'آخر محاولة اترفضت';

  @override
  String get homeAttemptReview => 'آخر محاولة تحت المراجعة';

  @override
  String get homeAttemptUnconfirmed => 'آخر محاولة مش مؤكدة';

  @override
  String get loginPilotUseEmail => 'الدخول بالإيميل والباسورد';

  @override
  String get loginPilotUseMobile => 'الدخول بالموبايل والباسورد';

  @override
  String get loginPilotFirstSignIn =>
      'ده أول دخول. غيّر الباسورد المؤقت قبل ما تكمّل.';

  @override
  String get loginPilotNewPassword => 'الباسورد الجديد';

  @override
  String get loginPilotPasswordRequirements =>
      'اختار 6 خانات على الأقل، فيها حرف ورقم من 0 لـ9.';

  @override
  String get loginPilotPasswordExpired =>
      'الباسورد المؤقت انتهت صلاحيته. اطلب واحد جديد من صاحب الشركة.';

  @override
  String get loginPilotMobileSubtitle =>
      'ادخل برقم الموبايل والباسورد اللي استلمته من شركتك.';

  @override
  String get loginPilotInvalidCredentials =>
      'رقم الموبايل أو كلمة المرور مش صحيحة.';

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
  String get prevMonth => 'الشهر اللي فات';

  @override
  String get nextMonth => 'الشهر اللي بعده';

  @override
  String get statDaysWorked => 'أيام الحضور';

  @override
  String get statLate => 'تأخير';

  @override
  String get statAbsent => 'غياب';

  @override
  String get statHours => 'ساعات الشغل';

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
  String get daysTitle => 'يوم بيوم';

  @override
  String get noDaysThisMonth => 'لسه مفيش حضور متسجل في الشهر ده.';

  @override
  String get pendingReview => 'تحت المراجعة';

  @override
  String get recentPunchesButton => 'آخر البصمات';

  @override
  String get dayOn_ON_TIME => 'في الميعاد';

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
  String get dayOn_REST_DAY_WORK => 'شغل يوم الراحة';

  @override
  String get dayOn_HOLIDAY => 'عطلة رسمية';

  @override
  String get dayOn_HOLIDAY_WORK => 'شغل يوم العطلة';

  @override
  String get scheduleTitle => 'جدول الورديات';

  @override
  String get noShiftsThisMonth => 'مفيش ورديات متسجلة في الشهر ده.';

  @override
  String get today => 'النهارده';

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
  String get profilePhone => 'الموبايل';

  @override
  String get profileEmail => 'البريد الإلكتروني';

  @override
  String get profileWorkInfo => 'بيانات الشغل';

  @override
  String get profileContact => 'بيانات التواصل';

  @override
  String get profileSettings => 'الإعدادات';

  @override
  String get profileDataHint => 'لو فيه بيان غلط كلّم الموارد البشرية.';

  @override
  String get changePassword => 'تغيير كلمة المرور';

  @override
  String get currentPassword => 'كلمة المرور الحالية';

  @override
  String get newPasswordLabel => 'كلمة المرور الجديدة';

  @override
  String get confirmNewPassword => 'تأكيد كلمة المرور الجديدة';

  @override
  String get passwordsDoNotMatch => 'كلمتين المرور مش متطابقين.';

  @override
  String passwordRuleHint(int min) {
    return '$min حروف على الأقل وفيها حرف ورقم.';
  }

  @override
  String get passwordChanged => 'تم تغيير كلمة المرور.';

  @override
  String get save => 'حفظ';

  @override
  String get language => 'اللغة';

  @override
  String get errInvalidCurrentPassword => 'كلمة المرور الحالية غلط.';

  @override
  String get errAccountLocked => 'محاولات غلط كتير. جرّب تاني بعد ربع ساعة.';

  @override
  String get faceCheckRequiredTitle => 'شركتك طالبة التحقق بالوجه';

  @override
  String get faceCheckRequiredBody =>
      'شركتك مفعّلة التحقق بالوجه وقت البصمة، والنسخة دي من التطبيق لسه ما بتدعموش، فالبصمة ممكن تتقفل. كلّم الموارد البشرية.';

  @override
  String get myRecords => 'ملفاتي';

  @override
  String get warningsTitle => 'الإنذارات';

  @override
  String get trainingTitle => 'التدريب';

  @override
  String get assetsTitle => 'العهد';

  @override
  String get payslipsTitle => 'قسيمة المرتب';

  @override
  String get updatesTitle => 'التنبيهات';

  @override
  String get noWarnings => 'مفيش إنذارات. استمر كده!';

  @override
  String get noTraining => 'مفيش تدريبات متسجلة ليك.';

  @override
  String get noAssets => 'مفيش عهد متسجلة عليك.';

  @override
  String get noPayslips => 'لسه مفيش قسايم مرتب معتمدة.';

  @override
  String get noUpdates => 'مفيش جديد في آخر 30 يوم.';

  @override
  String get featureNotInPlan => 'الخدمة دي مش ضمن باقة شركتك.';

  @override
  String get payslipsDisabled => 'شركتك ما فعّلتش عرض المرتب في التطبيق.';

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
  String get training_IN_PROGRESS => 'جاري';

  @override
  String get training_COMPLETED => 'مكتمل';

  @override
  String get training_OVERDUE => 'متأخر';

  @override
  String dueOn(String date) {
    return 'آخر ميعاد $date';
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
  String get asset_ASSIGNED => 'معاك';

  @override
  String get asset_RETURNED => 'اترجعت';

  @override
  String get asset_LOST => 'مفقودة';

  @override
  String get asset_DAMAGED => 'تالفة';

  @override
  String receivedOn(String date) {
    return 'استلمتها $date';
  }

  @override
  String returnedOn(String date) {
    return 'رجّعتها $date';
  }

  @override
  String get netSalary => 'صافي المرتب';

  @override
  String get baseSalary => 'المرتب الأساسي';

  @override
  String get overtimePay => 'الإضافي';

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
  String get update_LEAVE_APPROVED => 'إجازتك اتقبلت';

  @override
  String get update_LEAVE_REJECTED => 'إجازتك اترفضت';

  @override
  String get update_MISSION_APPROVED => 'المأمورية اتقبلت';

  @override
  String get update_MISSION_REJECTED => 'المأمورية اترفضت';

  @override
  String get update_ADVANCE_APPROVED => 'السلفة اتقبلت';

  @override
  String get update_ADVANCE_REJECTED => 'السلفة اترفضت';

  @override
  String get update_WARNING => 'إنذار جديد';

  @override
  String get update_TRAINING => 'تدريب جديد مطلوب منك';

  @override
  String get update_ASSET => 'استلمت عهدة جديدة';

  @override
  String get update_OTHER => 'طلبك اتحدّث';

  @override
  String get update_OVERTIME_APPROVED => 'الإضافي اتقبل';

  @override
  String get update_OVERTIME_REJECTED => 'الإضافي اترفض';

  @override
  String get navMyRequests => 'طلباتي';

  @override
  String get navMore => 'المزيد';

  @override
  String get monthTitle => 'تابع شهرك';

  @override
  String get monthAttendance => 'حضور';

  @override
  String get monthAbsence => 'غياب';

  @override
  String get monthPenalties => 'جزاءات';

  @override
  String get monthDeductions => 'خصومات';

  @override
  String get monthOvertime => 'وقت إضافي';

  @override
  String get monthRestDays => 'يوم راحة';

  @override
  String get monthExtraDays => 'شغل يوم راحة';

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
    return 'المرتب المتوقع لحد النهارده: $amount';
  }

  @override
  String monthIncentives(String amount) {
    return 'حوافز: $amount';
  }

  @override
  String monthPendingOvertime(int minutes) {
    return '$minutes دقيقة مستنية موافقة';
  }

  @override
  String monthApprovedOvertime(int minutes) {
    return '$minutes دقيقة اتعتمدت';
  }

  @override
  String monthLateDays(int count) {
    return 'متأخر $count يوم';
  }

  @override
  String get monthNothing => 'مفيش حاجة متسجّلة الشهر ده.';

  @override
  String get monthMoneyHidden => 'شركتك بتظهر المبالغ في قسيمة المرتب بس.';

  @override
  String get penaltyWarning => 'إنذار (من غير خصم)';

  @override
  String penaltyTime(int n) {
    return 'المرة رقم $n الشهر ده';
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
  String get trigger_MISSING_CLOCK_OUT => 'نسيان بصمة الانصراف';

  @override
  String get trigger_WARNING => 'إنذار من الموارد البشرية';

  @override
  String get overtimeTab => 'إضافي';

  @override
  String get overtimeOff => 'شركتك مش شغّالة بطلبات الإضافي.';

  @override
  String get overtimeAuto =>
      'طلبات الإضافي بتتفتح لوحدها بعد بصمة الانصراف. تقدر تتابعها هنا.';

  @override
  String get overtimeCanAsk => 'أيام تقدر تطلب عليها';

  @override
  String get overtimeNoDays => 'مفيش إضافي تطلبه في آخر 14 يوم.';

  @override
  String get overtimeAsk => 'اطلب';

  @override
  String get overtimeReason => 'كنت بتعمل إيه في الوقت الإضافي؟';

  @override
  String get overtimeSent => 'الطلب اتبعت لمديرك.';

  @override
  String overtimeMinutes(int minutes) {
    return '$minutes دقيقة';
  }

  @override
  String get overtimeMyRequests => 'طلبات الإضافي بتاعتي';

  @override
  String get overtimeWaitingManager => 'مستني مديرك';

  @override
  String get overtimeWaitingHr => 'المدير وافق، ومستني HR';

  @override
  String overtimeApprovedMinutes(int minutes) {
    return 'اتعتمد: $minutes دقيقة';
  }

  @override
  String get overtimeRejected => 'اترفض';

  @override
  String get swapsTab => 'تبديل';

  @override
  String get swapsIncoming => 'مطلوبة منك';

  @override
  String get swapsOutgoing => 'إنت طلبتها';

  @override
  String get swapsNone =>
      'مفيش تبديلات. افتح وردية جاية من الجدول واطلب من زميل.';

  @override
  String swapCover(String name) {
    return '$name هياخد ورديتك';
  }

  @override
  String swapCoverIncoming(String name) {
    return '$name طالب منك تاخد ورديته';
  }

  @override
  String swapExchange(String name) {
    return 'تبديل مع $name';
  }

  @override
  String get swapAccept => 'موافق';

  @override
  String get swapDecline => 'مش موافق';

  @override
  String get swapCancel => 'إلغاء الطلب';

  @override
  String get swapStatus_PENDING_PEER => 'مستني الزميل';

  @override
  String get swapStatus_PENDING_MANAGER => 'مستني المدير';

  @override
  String get swapStatus_APPROVED => 'اتوافق عليه';

  @override
  String get swapStatus_REJECTED => 'المدير رفض';

  @override
  String get swapStatus_DECLINED => 'الزميل رفض';

  @override
  String get swapStatus_CANCELLED => 'اتلغى';

  @override
  String get swapStatus_EXPIRED => 'انتهى';

  @override
  String get swapAskTitle => 'تبديل الوردية دي';

  @override
  String get swapAskButton => 'بدّل مع زميل';

  @override
  String get swapFree => 'فاضي اليوم ده: ممكن ياخد ورديتك';

  @override
  String get swapBusy => 'عنده ورديات: اختار واحدة للتبديل';

  @override
  String get swapNoColleagues => 'مفيش زملاء في فرعك.';

  @override
  String get swapReason => 'السبب (اختياري)';

  @override
  String get swapSent => 'اتبعت. زميلك هيرد من التطبيق.';

  @override
  String get moreAttendance => 'حضوري';

  @override
  String get moreAccount => 'حسابي';

  @override
  String get moreUpdates => 'التحديثات';

  @override
  String get send => 'إرسال';

  @override
  String get errOvertimeNoDay => 'مفيش إضافي متسجّل في اليوم ده.';

  @override
  String get errOvertimeBelowMinimum =>
      'الإضافي أقل من الحد الأدنى بتاع الشركة.';

  @override
  String get errOvertimeDuplicate => 'إنت طلبت اليوم ده قبل كده.';

  @override
  String get errOvertimeReview => 'فيه بصمة في الوردية دي لسه بتتراجع.';

  @override
  String get errOvertimeOff => 'طلبات الإضافي مقفولة.';

  @override
  String get errSwapStarted => 'الوردية دي بدأت بالفعل.';

  @override
  String get errSwapBusy => 'الزميل ده شغّال اليوم ده بالفعل.';

  @override
  String get errSwapYouBusy => 'إنت شغّال في اليوم ده بالفعل.';

  @override
  String get errSwapAlreadyAsked => 'الوردية دي عليها طلب تبديل مفتوح.';

  @override
  String get errSwapOtherBranch => 'لازم الزميل يكون في نفس الفرع.';

  @override
  String get errSwapNotPending => 'التبديل ده اتردّ عليه قبل كده.';

  @override
  String get salaryTitle => 'المرتب';

  @override
  String salaryThisMonth(String month) {
    return '$month (لحد النهارده)';
  }

  @override
  String get salaryNet => 'الراتب الصافي النهائي';

  @override
  String get salaryNetEstimate => 'الصافي المتوقع لحد النهارده';

  @override
  String get salaryDetails => 'تفاصيل الراتب';

  @override
  String get salaryBasic => 'الراتب الأساسي';

  @override
  String get salaryAdditions => 'إجمالي الإضافات';

  @override
  String get salaryDeductions => 'إجمالي الخصومات';

  @override
  String get salaryOvertime => 'الإضافي وشغل أيام الراحة';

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
  String get salaryOtherDeductions => 'سلف وخصومات تانية';

  @override
  String get salaryInsurance => 'التأمينات الاجتماعية';

  @override
  String get salaryTax => 'ضريبة كسب العمل';

  @override
  String get salaryMartyrs => 'صندوق الشهداء';

  @override
  String get salaryHidden => 'شركتك لسه ما فعّلتش عرض المرتب في التطبيق.';

  @override
  String get salaryEstimateNote =>
      'تقدير من الحضور لحد النهارده. المبلغ النهائي في قسيمة المرتب المعتمدة.';

  @override
  String get teamInbox => 'طلبات فريقي';

  @override
  String teamInboxCount(int count) {
    return 'طلبات فريقي ($count)';
  }

  @override
  String get teamEmployees => 'الموظفين';

  @override
  String get teamNoRequests => 'مفيش حاجة مستنياك.';

  @override
  String get kind_OVERTIME => 'وقت إضافي';

  @override
  String get kind_LEAVE => 'إجازة';

  @override
  String get kind_ADVANCE => 'سلفة';

  @override
  String get kind_SWAP => 'تبديل وردية';

  @override
  String get teamStepHr => 'المدير وافق: موافقة HR النهائية';

  @override
  String get teamApprove => 'موافقة';

  @override
  String get teamReject => 'رفض';

  @override
  String get teamRejectReason => 'سبب الرفض';

  @override
  String get teamDone => 'القرار اتسجّل.';

  @override
  String get teamMinutesToApprove => 'الدقايق اللي هتتعتمد';

  @override
  String teamLeaveDays(int days) {
    String _temp0 = intl.Intl.pluralLogic(
      days,
      locale: localeName,
      other: '$days يوم',
      few: '$days أيام',
      two: 'يومين',
      one: 'يوم واحد',
    );
    return '$_temp0';
  }

  @override
  String teamSwapWith(String name) {
    return 'مع $name';
  }

  @override
  String get teamSearch => 'دوّر بالاسم أو الكود';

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
  String get fileNoData => 'لا يوجد بيانات';

  @override
  String get filePersonalHidden =>
      'البيانات الشخصية محتاجة صلاحية \"بيانات الموظف الحساسة\".';

  @override
  String get fileAdvancesHidden => 'السلف محتاجة صلاحية المرتبات.';

  @override
  String get fileUnderReview => 'تحت المراجعة';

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
  String get fieldPhone => 'رقم الموبايل';

  @override
  String get fieldEmail => 'الإيميل';

  @override
  String get fieldStart => 'تاريخ التعيين';

  @override
  String get fieldProbation => 'نهاية الاختبار';

  @override
  String get fieldContract => 'العقد';

  @override
  String get fieldManager => 'المدير المباشر';

  @override
  String get copied => 'اتنسخ';

  @override
  String docExpires(String date) {
    return 'بينتهي $date';
  }

  @override
  String get zoneInsideNow => 'إنت جوه نطاق الفرع';

  @override
  String get zoneChecking => 'بنحدد مكانك…';

  @override
  String get zoneOutsideTitle => 'إنت برّه نطاق الفرع';

  @override
  String zoneOutsideBody(String name) {
    return 'زرار تسجيل الحضور بيظهر لما تكون جوه $name.';
  }

  @override
  String zoneDistance(int meters, int radius) {
    return 'على بعد حوالي $meters متر (المسموح $radius متر)';
  }

  @override
  String get zoneRecheck => 'حدّث موقعي';

  @override
  String get zoneUnknown => 'ما قدرناش نحدد موقعك، فزرار تسجيل الحضور مش ظاهر.';

  @override
  String get docRequiredTitle => 'الشهادة المرضية (مطلوبة)';

  @override
  String get docOptionalTitle => 'مستند (اختياري)';

  @override
  String get docRequiredHint => 'صوّر الشهادة صورة واضحة، أو ارفع ملف PDF.';

  @override
  String get docTakePhoto => 'صوّر';

  @override
  String get docFromGallery => 'من الصور';

  @override
  String get docPdf => 'ملف PDF';

  @override
  String get docRemove => 'شيل';

  @override
  String get docAttached => 'مرفق مستند';

  @override
  String get docView => 'عرض المستند';

  @override
  String get docMissing => 'بدون مستند';

  @override
  String get docMustAttach => 'لازم ترفع المستند قبل الإرسال.';

  @override
  String get docTooLarge => 'الملف أكبر من 4 ميجا.';

  @override
  String get errDocumentRequired =>
      'نوع الإجازة ده محتاج مستند. ارفع الشهادة المرضية.';

  @override
  String get errFileType => 'مقبول صور أو ملف PDF بس.';

  @override
  String get docPdfOpenOnWeb => 'ده ملف PDF، افتحه من الموقع.';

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
      'مفيش مستندات لسه. ارفع شهادتك الصحية أو بطاقتك.';

  @override
  String get myDocumentsAdd => 'ارفع مستند';

  @override
  String get myDocumentsUpload => 'ارفع الملف';

  @override
  String get myDocumentsReupload => 'ارفع تاني';

  @override
  String get docTypeLabel => 'نوع المستند';

  @override
  String get docNumberLabel => 'رقم المستند (اختياري)';

  @override
  String get docExpiryLabel => 'تاريخ الانتهاء (اختياري)';

  @override
  String get docPickExpiry => 'اختار تاريخ الانتهاء';

  @override
  String get docUploaded => 'اترفع. هيتراجع من الموارد البشرية.';

  @override
  String get docChooseFile => 'اختار الملف الأول.';

  @override
  String get docFileTitle => 'صورة المستند';

  @override
  String get paidByCompany => 'الشركة دفعتها عنك (تأمينات/ضرايب)';

  @override
  String get forgotOutTitle => 'نسيت تسجّل انصراف؟';

  @override
  String forgotOutBody(Object date, Object time) {
    return 'سجّلت حضور يوم $date الساعة $time ومفيش انصراف. اختار الساعة اللي مشيت فيها فعلاً، والمدير هيراجعها.';
  }

  @override
  String get forgotOutTimeLabel => 'الساعة اللي مشيت فيها';

  @override
  String get forgotOutReasonLabel => 'ملاحظة (اختياري)';

  @override
  String get forgotOutDefaultReason => 'نسيت أسجّل انصراف من التطبيق';

  @override
  String get forgotOutSend => 'ابعت للمدير';

  @override
  String get forgotOutNote => 'الساعات بتتحسب بعد موافقة المدير بس.';

  @override
  String get forgotOutPickTime => 'اختار الساعة الأول.';

  @override
  String forgotOutBanner(Object date) {
    return 'يوم $date: سجّلت حضور ومفيش انصراف.';
  }

  @override
  String forgotOutPending(Object date) {
    return 'طلب تسجيل انصراف يوم $date مستني موافقة المدير.';
  }

  @override
  String get forgotOutButton => 'اكتب ساعة الانصراف';

  @override
  String get forgotOutSent => 'اتبعت للمدير.';

  @override
  String get forgotOutFromGate => 'نسيت تسجّل انصراف قبل ما تمشي؟';

  @override
  String get errNoOpenClockIn => 'مفيش حضور مفتوح في اليوم ده.';

  @override
  String get errTimeBeforeClockIn => 'الساعة دي قبل ما تسجّل حضور.';

  @override
  String get errTimeInFuture => 'الساعة دي لسه ماجتش.';

  @override
  String get errTooLong =>
      'الوردية كده أطول من 16 ساعة. راجع الساعة أو كلّم مديرك.';

  @override
  String get errAlreadyRequested => 'فيه طلب لليوم ده مستني المدير.';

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
  String get closingTitle => 'التقفيل';

  @override
  String get closingEmpty => 'مفيش مشاكل في الشهر ده. كله تمام.';

  @override
  String get closingAllBranches => 'كل الفروع';

  @override
  String get closingSearch => 'دوّر بالاسم أو الكود';

  @override
  String closingCount(Object count) {
    return '$count موظف عندهم حاجات';
  }

  @override
  String closingAbsent(Object count) {
    return '$count أيام غياب';
  }

  @override
  String closingMissingOut(Object count) {
    return '$count انصراف ناقص';
  }

  @override
  String closingPending(Object count) {
    return '$count طلبات تحت المراجعة';
  }

  @override
  String closingTabAbsent(Object count) {
    return 'أيام الغياب ($count)';
  }

  @override
  String closingTabRequests(Object count) {
    return 'طلبات تحت المراجعة ($count)';
  }

  @override
  String get closingSelectAll => 'تحديد الكل';

  @override
  String get closingToLeave => 'حوّلها إجازة';

  @override
  String get closingToDayOff => 'خليها يوم راحة';

  @override
  String closingSettled(Object ok) {
    return 'اتسجّل $ok يوم';
  }

  @override
  String closingSomeFailed(Object failed) {
    return '$failed يوم ما اتسجّلش (رصيد الإجازة مش كفاية أو اليوم اتغيّر)';
  }

  @override
  String get closingNoAbsences => 'مفيش أيام غياب.';

  @override
  String get closingNoRequests => 'مفيش طلبات.';

  @override
  String get closingMissingOutTitle => 'أيام من غير انصراف';

  @override
  String get closingMissingOutWaiting =>
      'مستني الموظف يكتب ساعة الانصراف من التطبيق';

  @override
  String get closingMissingOutHasRequest => 'فيه طلب تحت المراجعة';

  @override
  String get closingAbsentNote => 'الغياب اللي ما يتسوّاش بيتخصم في المرتب.';

  @override
  String closingClockedIn(Object time) {
    return 'حضور $time';
  }

  @override
  String get teamInboxNav => 'التقفيل';

  @override
  String get payslipPdf => 'كشف المرتب PDF';

  @override
  String get offlineSavedTitle => 'اتسجلت أوفلاين';

  @override
  String offlineSavedBody(String time) {
    return 'مفيش نت دلوقتي. البصمة اتحفظت على الموبايل الساعة $time وهتتبعت لوحدها أول ما النت يرجع، والمدير هيراجعها.';
  }

  @override
  String get offlineBannerTitle => 'مفيش نت';

  @override
  String get offlineBannerBody =>
      'بتشوف آخر بيانات محفوظة. تقدر تبصم عادي وهتتبعت لما النت يرجع.';

  @override
  String offlineQueued(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count بصمات مستنية تتبعت',
      two: 'بصمتين مستنيين يتبعتوا',
      one: 'بصمة واحدة مستنية تتبعت',
    );
    return '$_temp0';
  }

  @override
  String offlineSynced(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'اتبعتت $count بصمات اتسجلت أوفلاين',
      one: 'اتبعتت البصمة اللي اتسجلت أوفلاين',
    );
    return '$_temp0';
  }

  @override
  String offlineRejected(String time, String reason) {
    return 'بصمة الساعة $time اترفضت: $reason';
  }

  @override
  String get errorOfflineTooOld =>
      'البصمة اتأخرت أكتر من 24 ساعة. اطلب تعديل حضور من المدير.';

  @override
  String get errorOfflineOutOfOrder =>
      'اتسجلت بصمة بعدها خلاص. اطلب تعديل حضور لو محتاج.';

  @override
  String get errorOfflineTimeInvalid =>
      'ساعة الموبايل مش مظبوطة. ظبط الوقت التلقائي وحاول تاني.';

  @override
  String get myTasksTitle => 'مهامي';

  @override
  String get myTasksEmpty => 'مفيش مهام مفتوحة دلوقتي.';

  @override
  String get myTasksClosed => 'خلصت أو اتلغت مؤخراً';

  @override
  String get taskDetailTitle => 'المهمة';

  @override
  String get taskStatus_ASSIGNED => 'جديدة';

  @override
  String get taskStatus_IN_PROGRESS => 'شغّال عليها';

  @override
  String get taskStatus_SUBMITTED => 'مستنية مراجعة';

  @override
  String get taskStatus_CHANGES_REQUESTED => 'مطلوب تعديل';

  @override
  String get taskStatus_COMPLETED => 'خلصت';

  @override
  String get taskStatus_CANCELLED => 'اتلغت';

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
  String get taskEvent_STARTED => 'بدأ الشغل';

  @override
  String get taskEvent_SUBMITTED => 'بعتها للمراجعة';

  @override
  String get taskEvent_APPROVED => 'اعتمدها كخلصانة';

  @override
  String get taskEvent_CHANGES_REQUESTED => 'طلب تعديل';

  @override
  String get taskEvent_CANCELLED => 'لغى المهمة';

  @override
  String get taskEvent_COMMENTED => 'علّق';

  @override
  String get taskEvent_REMINDED => 'تذكير بالموعد';

  @override
  String get taskOverdue => 'متأخرة';

  @override
  String get taskNoDue => 'من غير موعد';

  @override
  String taskDueOn(String when) {
    return 'مطلوبة قبل $when';
  }

  @override
  String taskAssignedBy(String name) {
    return 'أسندها: $name';
  }

  @override
  String get taskStart => 'ابدأ';

  @override
  String get taskCompletionNote => 'إيه اللي اتعمل؟';

  @override
  String get taskCompletionHint => 'اكتب باختصار اللي خلّصته';

  @override
  String get taskProof => 'صورة أو ملف يثبت الشغل (اختياري)';

  @override
  String get taskSubmit => 'ابعت للمراجعة';

  @override
  String get taskWaitingReview => 'بعتّها للمراجعة، مستنيين رد المدير.';

  @override
  String get taskComment => 'تعليق';

  @override
  String get taskPostComment => 'إضافة تعليق';

  @override
  String get taskHistory => 'السجل';

  @override
  String get taskYou => 'إنت';

  @override
  String get taskSystem => 'النظام';

  @override
  String get taskErrCommentRequired => 'اكتب إيه اللي اتعمل.';

  @override
  String get taskErrChanged => 'المهمة اتغيّرت. حدّث الصفحة.';

  @override
  String get taskErrNotFound => 'المهمة مش موجودة.';

  @override
  String get update_TASK_ASSIGNED => 'مهمة جديدة ليك';

  @override
  String get update_TASK_DUE_SOON => 'موعد مهمة قرب';

  @override
  String get update_TASK_APPROVED => 'مهمتك اتعمدت';

  @override
  String get update_TASK_CHANGES_REQUESTED => 'مطلوب تعديل على مهمة';

  @override
  String get update_TASK_CANCELLED => 'مهمة اتلغت';

  @override
  String get taskStatus_NOT_COMPLETED => 'ما تمتش';

  @override
  String get taskEvent_CHECKLIST => 'علّم على خطوة';

  @override
  String get taskErrChecklist =>
      'لسه فيه خطوات ما خلصتش. خلّصها أو اختار «ما تمتش».';

  @override
  String get taskErrPhoto => 'المهمة دي محتاجة صورة للإنجاز.';

  @override
  String get taskErrTooManyFiles => 'الحد 5 ملفات.';

  @override
  String get taskReportTitle => 'تقرير الإنجاز';

  @override
  String get taskOutcomeDone => 'تمت';

  @override
  String get taskOutcomeNotDone => 'ما تمتش';

  @override
  String taskOpenStepsHint(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'باقي $count خطوات',
      one: 'باقي خطوة واحدة',
    );
    return '$_temp0 لازم تتعلّم عشان تقول «تمت».';
  }

  @override
  String taskChecklistProgress(int done, int total) {
    return 'الخطوات: $done من $total';
  }

  @override
  String get taskRemoveFile => 'شيل الملف';

  @override
  String get taskProofRequired => 'صورة للإنجاز (مطلوبة لو تمت)';

  @override
  String get update_TASK_CLOSED_NOT_DONE => 'مهمة اتقفلت: ما تمتش';

  @override
  String get monthExtraExplain =>
      'أيام اشتغلت فيها في يوم راحتك الأسبوعي أو في إجازة رسمية. بتتحسب حسب سياسة الشركة.';

  @override
  String get monthExtraRestDay => 'يوم راحتك';

  @override
  String get monthExtraHoliday => 'إجازة رسمية';

  @override
  String get monthExtraOpen => 'الانصراف لسه ما اتسجلش';

  @override
  String get teamTasksTitle => 'مهام الفريق';

  @override
  String teamTasksCount(int count) {
    return 'مهام الفريق ($count مستنية مراجعة)';
  }

  @override
  String get teamTasksReview => 'للمراجعة';

  @override
  String get teamTasksOpen => 'مفتوحة';

  @override
  String get teamTasksOverdue => 'متأخرة';

  @override
  String get teamTasksEmpty => 'مفيش مهام هنا.';

  @override
  String get teamTaskComment => 'تعليقك (مطلوب لو هتطلب تعديل)';

  @override
  String get teamTaskCommentNeeded => 'اكتب المطلوب تعديله.';

  @override
  String get teamTaskApprove => 'اعتماد: خلصت';

  @override
  String get teamTaskCloseNotDone => 'قفلها: ما تمتش';

  @override
  String get teamTaskRequestChanges => 'اطلب تعديل';

  @override
  String get teamTaskNotDoneHint =>
      'الموظف قال إنها ما تمتش. تقدر تقفلها كده أو تطلب تكملتها.';

  @override
  String forgotOutPreview(String when, String duration) {
    return 'الانصراف هيتسجل: $when (بعد الحضور بـ $duration)';
  }

  @override
  String get navTeam => 'فريقي';

  @override
  String get teamNow => 'في الشغل دلوقتي';

  @override
  String get updateOpen => 'افتح';

  @override
  String get teamDirect => 'تحتي مباشرة';

  @override
  String get teamEveryone => 'كل اللي تحتي';

  @override
  String teamOf(String name) {
    return 'فريق $name';
  }

  @override
  String teamPresentOf(int present, int total) {
    return 'موجود $present من $total في فريقه';
  }

  @override
  String get teamBack => 'رجوع لفوق';

  @override
  String get teamAll => 'الكل';

  @override
  String get teamTodayPeople => 'الفريق النهارده';

  @override
  String teamOfTotal(int count) {
    return 'من $count';
  }

  @override
  String teamLateCount(int count) {
    return '$count متأخر';
  }

  @override
  String teamWaiting(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count طلب مستنيك',
      few: '$count طلبات مستنياك',
      two: 'طلبين مستنيينك',
      one: 'طلب واحد مستنيك',
      zero: 'مفيش طلبات مستنياك',
    );
    return '$_temp0';
  }

  @override
  String teamAbsentRun(String name, int days) {
    return '$name غايب $days أيام ورا بعض. كلّمه واطمن.';
  }

  @override
  String get teamStateIn => 'حاضر';

  @override
  String get teamStateLate => 'متأخر';

  @override
  String get teamStateOut => 'خلّص';

  @override
  String get teamStateNotYet => 'لسه ما سجّلش';

  @override
  String get teamStateNoShow => 'ما جاش';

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
    return 'مشي $time';
  }

  @override
  String teamLateBy(int minutes) {
    return 'اتأخر $minutes د';
  }

  @override
  String teamShiftAt(String time) {
    return 'ورديته $time';
  }

  @override
  String get teamRecordIn => 'سجّل له حضور';

  @override
  String get teamRecordOut => 'سجّل له انصراف';

  @override
  String get teamOpenFile => 'افتح ملفه';

  @override
  String teamPunchFor(String name) {
    return 'بصمة $name';
  }

  @override
  String get teamPunchNow => 'دلوقتي';

  @override
  String teamPunchAt(String time) {
    return 'الساعة $time';
  }

  @override
  String get teamPunchReason => 'السبب (مطلوب لو الوقت فات)';

  @override
  String get teamPunchReasonNeeded => 'اكتب السبب.';

  @override
  String get teamPunchSave => 'تسجيل';

  @override
  String get teamErrAlreadyIn => 'مسجل حضور خلاص. سجّل له انصراف الأول.';

  @override
  String get teamErrNotIn => 'مش مسجل حضور عشان يتسجل له انصراف.';

  @override
  String get teamErrLater => 'فيه بصمة متسجلة بعد الوقت ده.';

  @override
  String get teamErrFuture => 'الوقت ده لسه ما جاش.';

  @override
  String get teamErrTooOld => 'أقصى حاجة 12 ساعة فاتت.';

  @override
  String get teamErrDayOff => 'ده يوم راحته الأسبوعي.';

  @override
  String get teamErrOverlap => 'بتتعارض مع وردية تانية ليه.';

  @override
  String get teamErrOnLeave => 'في إجازة اليوم ده.';

  @override
  String get teamErrWorked => 'سجّل حضور اليوم ده خلاص.';

  @override
  String get teamErrPast => 'مينفعش تعدّل يوم فات.';

  @override
  String get teamErrNoBranch => 'الموظف مش مربوط بفرع.';

  @override
  String get teamErrOwn => 'مينفعش لنفسك.';

  @override
  String get teamErrScope => 'برّه صلاحيتك.';

  @override
  String get teamWeekTitle => 'جدول الفريق';

  @override
  String get teamWeekCopy => 'كرّر الأسبوع اللي فات';

  @override
  String get teamWeekCopyBody =>
      'هننسخ ورديات الأسبوع اللي قبله على الأيام الفاضية بس. اللي متخطط مش هيتغير.';

  @override
  String get teamWeekCopyYes => 'كرّر';

  @override
  String teamWeekCopied(int created, int skipped) {
    return 'اتضاف $created، واتساب $skipped';
  }

  @override
  String get teamWeekPrevious => 'الأسبوع اللي فات';

  @override
  String get teamWeekNext => 'الأسبوع الجاي';

  @override
  String teamWeekPlanned(int planned, int total) {
    return '$planned من $total ليهم وردية';
  }

  @override
  String get teamWeekHoliday => 'إجازة رسمية';

  @override
  String get teamWeekPast => 'يوم فات، للعرض بس';

  @override
  String get teamWeekNone => 'من غير وردية';

  @override
  String get teamWeekDayOff => 'راحة أسبوعية';

  @override
  String get teamWeekClear => 'شيل الوردية';

  @override
  String get teamPenaltiesTitle => 'الجزاءات';

  @override
  String get penaltyNew => 'تسجيل مخالفة';

  @override
  String get penaltyNone => 'مفيش مخالفات متسجلة.';

  @override
  String penaltyNth(int n) {
    return 'المرة رقم $n';
  }

  @override
  String get penaltyWarningOnly => 'إنذار كتابي';

  @override
  String get penaltyApproved => 'اتعتمد';

  @override
  String get penaltyDropped => 'اتلغى';

  @override
  String get penaltyPending => 'مستني القرار';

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
  String get penaltyDetails => 'احكي اللي حصل';

  @override
  String penaltyPreview(int n, String penalty) {
    return 'المرة رقم $n خلال سنة. الجزاء حسب اللائحة: $penalty';
  }

  @override
  String get penaltyHow =>
      'الموظف هيوصله إشعار يكتب أقواله، والقرار النهائي عند الموارد البشرية.';

  @override
  String get penaltySend => 'إرسال للموارد البشرية';

  @override
  String get penaltySent => 'اتسجلت واتبعتت.';

  @override
  String get penaltyNoPolicy =>
      'شركتك لسه ما جهّزتش لائحة الجزاءات. الموارد البشرية بتضيفها من الموقع.';

  @override
  String get penaltyErrDate => 'التاريخ لازم يكون خلال آخر 30 يوم.';

  @override
  String get penaltyErrTitle => 'اختار الموظف والمخالفة.';

  @override
  String get penaltyYourSide => 'اكتب أقوالك';

  @override
  String get penaltyYourSideEdit => 'عدّل أقوالك';

  @override
  String get penaltyYourSideHint => 'احكي اللي حصل من وجهة نظرك';

  @override
  String get penaltyYourSideSent => 'وصلت أقوالك.';

  @override
  String get rulesTitle => 'لائحة الشركة والإجازات الرسمية';

  @override
  String get rulesMyCases => 'مخالفات متسجلة عليك';

  @override
  String get rulesPolicy => 'لائحة الجزاءات';

  @override
  String get rulesSignedFile => 'اللائحة المعتمدة';

  @override
  String get rulesNoPolicy => 'شركتك لسه ما نشرتش لائحة.';

  @override
  String get rulesHolidays => 'الإجازات الرسمية';

  @override
  String get rulesEstimated => 'تقريبي';

  @override
  String get moreWork => 'شغلي';

  @override
  String get moreCompany => 'شركتي';

  @override
  String get moreSettings => 'الإعدادات';

  @override
  String get inboxPick => 'اختيار';

  @override
  String get inboxPickAll => 'اختار الكل';

  @override
  String inboxPicked(int count) {
    return '$count مختار';
  }

  @override
  String get inboxWaiting => 'مستنية';

  @override
  String get inboxHistory => 'اللي اتقرر';

  @override
  String get inboxNoHistory => 'مفيش قرارات في آخر شهرين.';

  @override
  String inboxApproveMany(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'توافق على $count طلب؟',
      few: 'توافق على $count طلبات؟',
      two: 'توافق على طلبين؟',
      one: 'توافق على طلب واحد؟',
    );
    return '$_temp0';
  }

  @override
  String get inboxApproveManyBody =>
      'الوقت الإضافي هيتوافق عليه كامل زي ما اتسجل.';

  @override
  String inboxSomeFailed(int ok, int failed) {
    return 'اتسجل $ok، و$failed ما اتسجلش.';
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
  String get inboxStepOne => 'خطوة 1 من 2: بعدك الموارد البشرية';

  @override
  String inboxStepTwo(String name) {
    return 'وافق $name. دي الموافقة النهائية';
  }

  @override
  String get kind_MISSION => 'مأمورية';

  @override
  String hoursAndMinutes(int hours, int minutes) {
    return '$hours س $minutes د';
  }

  @override
  String get docPdfFailed => 'مقدرناش نفتح الملف. جرب تاني.';

  @override
  String get docChooseType => 'اختار نوع المستند.';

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
  String get docType_INSURANCE_PRINT => 'برنت التأمينات';

  @override
  String get docType_SKILL_CERTIFICATE => 'شهادة قياس مستوى المهارة';

  @override
  String get teamWorking => 'في الشغل';

  @override
  String hoursOnly(int hours) {
    String _temp0 = intl.Intl.pluralLogic(
      hours,
      locale: localeName,
      other: '$hours ساعة',
      few: '$hours ساعات',
      two: 'ساعتين',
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
      other: '$days يوم',
      few: '$days أيام',
      two: 'يومين',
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
      'الموبايل ده مسجّل لموظف تاني، فمش هينفع تبصم منه. ابصم من موبايلك.';

  @override
  String get errDeviceChanged =>
      'ده مش موبايلك المسجّل. بعتنا لمديرك طلب يوافق عليه، وبعدها ابصم تاني.';

  @override
  String get errDeviceUnknown =>
      'مقدرناش نتعرف على الموبايل. حدّث التطبيق وجرّب تاني.';

  @override
  String get errSuspended =>
      'إنت موقوف مؤقتًا لحد ما التحقيق يخلص، وبأجر كامل.';

  @override
  String get errTaskWaiting => 'المهمة دي مستنية مهمة قبلها تخلص.';

  @override
  String get kind_DEVICE => 'موبايل جديد';

  @override
  String get teamStateSuspended => 'موقوف';

  @override
  String get deviceReset => 'شيل موبايله المسجّل';

  @override
  String get deviceResetDone => 'اتشال. أول موبايل يبصم منه هيتسجل.';

  @override
  String get investigationsTitle => 'التحقيقات';

  @override
  String get investigationsNone => 'مفيش تحقيقات.';

  @override
  String get investigationRefer => 'إحالة للتحقيق';

  @override
  String get investigationOpen => 'مفتوح';

  @override
  String get investigationClosed => 'اتقفل';

  @override
  String get investigationPenalty => 'جزاء';

  @override
  String get investigationCourt => 'المحكمة العمالية';

  @override
  String get investigationNoAction => 'اتحفظ';

  @override
  String get investigationErrTitle => 'اختار الموظف واكتب موضوع التحقيق.';

  @override
  String get investigationSent => 'اتبعت لـ HR، والموظف وصله إشعار.';

  @override
  String get investigationSubject => 'موضوع التحقيق';

  @override
  String get investigationSubjectHint => 'مثال: عجز في عهدة الخزنة';

  @override
  String get investigationHow =>
      'HR هو اللي بيكمّل التحقيق وياخد القرار. كل حاجة بتفضل في ملف الموظف.';

  @override
  String get investigationSend => 'إحالة';

  @override
  String get investigationAnswer => 'اكتب ردك';

  @override
  String get investigationAnswerSend => 'إرسال الرد';

  @override
  String get overtimeLogTitle => 'سجل الإضافي';

  @override
  String get overtimeLogPaid => 'إجمالي الوقت الإضافي المسجّل للفريق.';

  @override
  String get overtimeLogUnpaid =>
      'للمتابعة بس. الشركة مش بتصرف وقت إضافي، والموظف مش بيشوف الأرقام دي.';

  @override
  String get overtimeLogNone => 'مفيش وقت إضافي في الشهر ده.';

  @override
  String get update_INVESTIGATION_OPENED => 'اتحولت للتحقيق';

  @override
  String get update_INVESTIGATION_QUESTION =>
      'سؤال جديد في التحقيق. رد من «لائحة الشركة»';

  @override
  String get update_INVESTIGATION_CLOSED => 'التحقيق اتقفل';

  @override
  String get update_EMPLOYEE_SUSPENDED => 'إيقاف مؤقت بأجر كامل';

  @override
  String get update_PENALTY_STATEMENT_ASKED =>
      'اتسجلت عليك مخالفة. اكتب أقوالك';

  @override
  String get update_DEVICE_APPROVED => 'موبايلك الجديد اتوافق عليه';

  @override
  String get update_DEVICE_REJECTED => 'موبايلك الجديد اترفض';

  @override
  String get update_TASK_COMMENTED => 'تعليق جديد على مهمة';

  @override
  String get update_TASK_EDITED => 'مهمة اتعدلت';

  @override
  String deviceInstead(String next, String current) {
    return '$next بدل $current';
  }

  @override
  String deviceResetAsk(String name) {
    return 'أول موبايل يبصم منه $name بعد كده هيتسجل باسمه.';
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
    return 'موقوف بأجر كامل لحد $date';
  }

  @override
  String periodRange(String from, String to) {
    return 'من $from لحد $to';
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
      two: 'مهمتين مطلوبين منك',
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
  String get taskGive => 'إدّي مهمة';

  @override
  String get taskEdit => 'تعديل المهمة';

  @override
  String get taskFromTemplate => 'ابدأ من قالب جاهز';

  @override
  String get taskTitleField => 'المطلوب إيه؟';

  @override
  String get taskTitleHint => 'مثلاً: جرد التلاجة الرئيسية';

  @override
  String get taskWho => 'لمين؟';

  @override
  String get taskWhoPick => 'اختار الموظفين';

  @override
  String taskWhoCount(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count موظف',
      few: '$count موظفين',
      two: 'موظفين',
      one: 'موظف واحد',
    );
    return '$_temp0';
  }

  @override
  String get taskWhoEach => 'كل واحد هياخد نسخته من المهمة ويقفلها لوحده.';

  @override
  String get taskWhoSearch => 'دوّر بالاسم أو الكود';

  @override
  String get taskWhoAll => 'اختار الكل';

  @override
  String get taskWhoNone => 'شيل الاختيار';

  @override
  String get taskWhoNoLogin => 'ملوش حساب على التطبيق لسه';

  @override
  String get taskWhoNoLoginHint =>
      'اللي ملوش حساب مش هتوصله المهمة. ابعت له دعوة الأول من ملف الموظف على الموقع.';

  @override
  String taskWhoDone(int count) {
    return 'تمام ($count)';
  }

  @override
  String get taskWhoEmpty => 'مفيش موظفين في نطاقك.';

  @override
  String get taskDue => 'مطلوبة إمتى؟';

  @override
  String get taskDueToday => 'النهارده';

  @override
  String get taskDueTomorrow => 'بكرة';

  @override
  String get taskDueOther => 'يوم تاني';

  @override
  String taskDueTime(String time) {
    return 'الساعة $time';
  }

  @override
  String get taskPriority => 'الأولوية';

  @override
  String get taskDetails => 'التفاصيل';

  @override
  String get taskSteps => 'خطوات الشغل';

  @override
  String taskStepField(int n) {
    return 'خطوة $n';
  }

  @override
  String get taskStepAdd => 'ضيف خطوة';

  @override
  String get taskNeedsPhoto => 'لازم صورة للإنجاز';

  @override
  String get taskNeedsPhotoHint => 'الموظف مش هيقدر يقول «تمت» من غير صورة.';

  @override
  String get taskAttach => 'صورة أو ملف مع المهمة';

  @override
  String get taskProject => 'المشروع';

  @override
  String get taskProjectNone => 'من غير مشروع';

  @override
  String get taskAfter => 'تبدأ بعد مهمة تانية';

  @override
  String get taskAfterNone => 'تبدأ على طول';

  @override
  String get taskMore => 'تكرار وقالب ومشروع';

  @override
  String get taskRepeat => 'التكرار';

  @override
  String get taskRepeatNone => 'مرة واحدة';

  @override
  String get taskRepeatDaily => 'كل يوم';

  @override
  String get taskRepeatWeekly => 'كل أسبوع';

  @override
  String get taskRepeatMonthly => 'كل شهر';

  @override
  String taskRepeatMonthDay(int day) {
    return 'يوم $day من كل شهر';
  }

  @override
  String taskRepeatUntil(String date) {
    return 'لحد $date';
  }

  @override
  String get taskRepeatForever => 'من غير نهاية';

  @override
  String get taskRepeatNoFiles =>
      'المهمة المتكررة بتتعمل من غير ملفات ولا مشروع.';

  @override
  String get taskSaveTemplate => 'احفظها كقالب (اسم القالب)';

  @override
  String get taskTemplateNotSaved =>
      'المهمة اتبعتت، بس القالب ما اتحفظش: الاسم ده مستخدم.';

  @override
  String taskSend(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'إدّيها لـ $count موظف',
      few: 'إدّيها لـ $count موظفين',
      two: 'إدّيها لموظفين',
      one: 'إدّي المهمة',
      zero: 'إدّي المهمة',
    );
    return '$_temp0';
  }

  @override
  String get taskSent => 'المهمة اتبعتت.';

  @override
  String get taskSaved => 'التعديل اتحفظ.';

  @override
  String get taskErrTitle => 'اكتب المطلوب.';

  @override
  String get taskErrWho => 'اختار موظف واحد على الأقل.';

  @override
  String get taskErrPast => 'الموعد ده عدّى. اختار وقت جاي.';

  @override
  String get taskErrScope => 'فيه موظف برّه نطاقك.';

  @override
  String get taskErrNoLogin => 'فيه موظف ملوش حساب على التطبيق.';

  @override
  String get taskErrWeekdays => 'اختار أيام الأسبوع.';

  @override
  String get taskErrTooLong => 'النص أطول من المسموح.';

  @override
  String get taskErrDates => 'راجع تواريخ التكرار.';

  @override
  String get taskErrWaiting => 'المهمة دي مستنية مهمة تانية تخلص الأول.';

  @override
  String get taskErrClosed => 'المهمة اتقفلت ومش هينفع تتعدّل.';

  @override
  String get taskErrProjectName => 'اكتب اسم للمشروع مش مستخدم قبل كده.';

  @override
  String get taskEvent_EDITED => 'عدّل المهمة';

  @override
  String get taskCancel => 'إلغاء المهمة';

  @override
  String get taskCancelAsk => 'المهمة هتتقفل والموظف هيوصله إنها اتلغت.';

  @override
  String get taskCancelReason => 'السبب (اختياري)';

  @override
  String get taskKeep => 'سيبها';

  @override
  String taskWaitsFor(String title) {
    return 'مستنية: $title';
  }

  @override
  String get teamTasksDone => 'خلصت';

  @override
  String get teamTasksProjects => 'المشاريع';

  @override
  String get teamTasksRecurring => 'المهام المتكررة';

  @override
  String get teamTasksEmptyReview => 'مفيش تقارير مستنية رأيك.';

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
  String get projectNoDue => 'من غير موعد';

  @override
  String projectProgress(int done, int total) {
    return '$done من $total خلصت';
  }

  @override
  String projectOverdue(int count) {
    return '$count متأخرة';
  }

  @override
  String get projectClosed => 'مقفول';

  @override
  String get projectClose => 'اقفل المشروع';

  @override
  String get projectReopen => 'افتحه تاني';

  @override
  String get projectsEmpty =>
      'مفيش مشاريع. المشروع بيجمع مهام شغلانة واحدة، زي افتتاح فرع.';

  @override
  String get recurringEmpty =>
      'مفيش مهام متكررة. اختار «التكرار» وإنت بتدّي مهمة.';

  @override
  String recurringAt(String time) {
    return 'الساعة $time';
  }

  @override
  String get recurringPaused => 'متوقفة';

  @override
  String get recurringPause => 'وقّفها';

  @override
  String get recurringResume => 'شغّلها';

  @override
  String get update_TASK_SUBMITTED => 'تقرير مهمة مستني مراجعتك';

  @override
  String get update_LEAVE_REQUESTED => 'طلب إجازة جديد';

  @override
  String get update_MISSION_REQUESTED => 'طلب مأمورية جديد';

  @override
  String get update_ADVANCE_REQUESTED => 'طلب سلفة جديد';

  @override
  String get update_OVERTIME_REQUESTED => 'وقت إضافي محتاج موافقتك';

  @override
  String get update_SWAP_REQUESTED => 'طلب تبديل وردية محتاج موافقتك';

  @override
  String get update_CLOCK_OUT_REQUESTED => 'موظف نسي يسجّل انصرافه';

  @override
  String get update_DEVICE_REQUESTED => 'موظف عايز يسجّل من تليفون جديد';

  @override
  String get update_DEVICE_MISUSE => 'محاولة تسجيل من تليفون زميل';

  @override
  String get update_PENALTY_REQUESTED => 'جزاء محتاج موافقتك';

  @override
  String get update_INVESTIGATION_REFERRED => 'موظف اتحوّل للتحقيق';

  @override
  String get update_INVESTIGATION_ANSWERED => 'موظف ردّ في التحقيق';

  @override
  String get teamTools => 'أدوات المدير';

  @override
  String teamTasksWaiting(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count تقرير مستني مراجعتك',
      few: '$count تقارير مستنية مراجعتك',
      two: 'تقريرين مستنيين مراجعتك',
      one: 'تقرير واحد مستني مراجعتك',
      zero: 'مفيش تقارير مستنية مراجعتك',
    );
    return '$_temp0';
  }

  @override
  String get comma => '، ';

  @override
  String get errNoAppAccess =>
      'الحساب ده مش مربوط بموظف ومش بيدير فريق. اطلب من الموارد البشرية تربطه بملف موظف.';

  @override
  String get noTeamYet =>
      'حسابك شغال، بس لسه مفيش فرع أو صلاحية إدارة متحددة لك. اطلب من صاحب الشركة أو الموارد البشرية يحددوها. لحد وقتها تلاقي تاسكاتك وحسابك في «المزيد».';

  @override
  String get payrollTitle => 'المرتبات';

  @override
  String get payrollEmpty => 'لسه مفيش مسير مرتبات. بيتعمل من الموقع.';

  @override
  String get payrollNet => 'الصافي';

  @override
  String get payrollBase => 'الأساسي';

  @override
  String get payrollAdditions => 'الإضافات';

  @override
  String get payrollDeductions => 'الخصومات';

  @override
  String get payrollSearch => 'اسم أو كود';

  @override
  String get payrollReadOnly => 'للاطلاع بس. التعديل والاعتماد من الموقع.';

  @override
  String get payrollStatusDraft => 'مسودة';

  @override
  String get payrollStatusReview => 'تحت المراجعة';

  @override
  String get payrollStatusApproved => 'معتمد';

  @override
  String get payrollStatusLocked => 'مقفول';

  @override
  String get payrollStatusCancelled => 'ملغي';

  @override
  String payrollEmployees(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count موظف',
      few: '$count موظفين',
      two: 'موظفين',
      one: 'موظف واحد',
    );
    return '$_temp0';
  }

  @override
  String showMorePeople(int count) {
    return 'اعرض كمان (باقي $count)';
  }

  @override
  String absenceWhat(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'الـ$count يوم دول كانوا إيه؟',
      few: 'الـ$count أيام دول كانوا إيه؟',
      two: 'اليومين دول كانوا إيه؟',
      one: 'اليوم ده كان إيه؟',
    );
    return '$_temp0';
  }

  @override
  String absenceDecide(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'حدّد الـ$count يوم كانوا إيه',
      few: 'حدّد الـ$count أيام كانوا إيه',
      two: 'حدّد اليومين كانوا إيه',
      one: 'حدّد اليوم ده كان إيه',
    );
    return '$_temp0';
  }

  @override
  String get absenceRest => 'إجازة أسبوعية (راحة)';

  @override
  String absenceRestLeft(int left) {
    return 'إجازة أسبوعية (راحة)، باقي $left';
  }

  @override
  String get absenceRestHint => 'مش هيتخصم.';

  @override
  String get absenceNoRestLeft => 'الإجازات الأسبوعية للشهر ده خلصت.';

  @override
  String get absenceExcused => 'غياب بإذن';

  @override
  String get absenceExcusedHint => 'اليوم بيتخصم، من غير جزاء.';

  @override
  String get absenceUnexcused => 'غياب بدون إذن';

  @override
  String get absenceUnexcusedHint =>
      'اليوم بيتخصم، ومعاه جزاء اللائحة لو موجود.';

  @override
  String get absencePresent => 'كان حاضر';

  @override
  String get absencePresentHint => 'لو التليفون أو النت كان فيه مشكلة.';

  @override
  String get absenceMission => 'مأمورية';

  @override
  String get absenceMissionHint => 'كان في شغل برا المكان.';

  @override
  String absenceRestSummary(int used, int limit, int left) {
    return 'إجازته الأسبوعية: أخد $used من $limit الشهر ده، وباقي $left.';
  }

  @override
  String absenceFixedSummary(int limit, int left) {
    return 'إجازته الأسبوعية أيام ثابتة: $limit الشهر ده، محسوبين لوحدهم. باقي $left تقدر تحوّلهم.';
  }

  @override
  String get absenceRestGiven => 'أيام اتحوّلت إجازة أسبوعية';

  @override
  String get absenceUndo => 'رجّعها غياب';

  @override
  String get absenceCameAt => 'حضر الساعة';

  @override
  String get absenceLeftAt => 'مشي الساعة';

  @override
  String get absenceReason => 'السبب';

  @override
  String get absenceMissionReason => 'المأمورية كانت إيه وفين';

  @override
  String get absenceReasonRequired => 'اكتب السبب.';

  @override
  String get absenceSave => 'احفظ';

  @override
  String get absenceErrClosed => 'مرتبات الشهر ده اتعتمدت، فمينفعش يتغيّر.';

  @override
  String get absenceErrNoRest =>
      'الإجازات الأسبوعية للشهر ده خلصت، والباقي فضل غياب.';

  @override
  String get absenceErrBalance => 'رصيد الإجازات مش كفاية.';

  @override
  String get absenceErrFuture => 'ميعاد الانصراف لسه ما جاش.';

  @override
  String get absenceErrTooLong => 'المدة أطول من أطول وردية في الشركة.';

  @override
  String get absenceErrHasPunches => 'فيه تسجيل حضور تاني في نفس الوقت.';

  @override
  String get absenceErrChanged => 'فيه يوم اتغيّر أو ما ينفعش يتحوّل.';

  @override
  String get leaveWorkedTitle => 'فيه أيام حضور جوه الإجازة';

  @override
  String leaveWorkedDays(String days) {
    return 'سجّل حضور في أيام من الإجازة: $days.';
  }

  @override
  String get leaveWorkedBody =>
      'لو وافقت، الأيام دي هتبقى إجازة بدل حضور وهتتخصم من الرصيد.';

  @override
  String get leaveWorkedMany =>
      'فيه إجازات منهم الموظف سجّل حضور في أيامها. لو وافقت، الأيام دي هتبقى إجازة.';

  @override
  String get leaveWorkedConfirm => 'وافق برضه';

  @override
  String get closingSetOut => 'اضغط وحدّد مشي الساعة كام';

  @override
  String get absenceErrWaiting =>
      'الموظف بعت طلب انصراف لليوم ده. راجعه من الطلبات.';

  @override
  String get errWorkedDuringLeave =>
      'الموظف سجّل حضور في أيام من الإجازة. حدّث الطلبات وراجعها.';

  @override
  String get homeNoShift => 'من غير وردية النهارده. سجّل حضورك عادي';

  @override
  String get outsideShift => 'برّه ميعاد الوردية';

  @override
  String teamNoShiftCount(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count حضروا من غير وردية',
      two: 'اتنين حضروا من غير وردية',
      one: 'واحد حضر من غير وردية',
    );
    return '$_temp0';
  }

  @override
  String teamOutsideShiftCount(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count حضروا برّه ميعادهم',
      two: 'اتنين حضروا برّه ميعادهم',
      one: 'واحد حضر برّه ميعاده',
    );
    return '$_temp0';
  }
}
