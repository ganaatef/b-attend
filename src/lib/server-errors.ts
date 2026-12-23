/**
 * Tenant server actions return English error strings (also used in logs).
 * Arabic screens translate the common ones here and show a general Arabic
 * notice for the rest, so an Arabic UI never shows English server text.
 */
const SERVER_ERRORS_AR: Record<string, string> = {
  "An unexpected error occurred. Please try again.": "حدث خطأ غير متوقع. حاول مرة أخرى.",
  "Approved payroll runs cannot change. Reopen the run first.": "المسير معتمد وأرقامه ثابتة. رجّعه مسودة الأول لو محتاج تعدّله.",
  "Decide the pending adjustments before approving": "فيه تعديلات لسه مستنية قرار. وافق عليها أو ارفضها قبل اعتماد المسير.",
  "Set the missing clock-outs of daily and hourly staff before approving": "فيه موظفين باليومية أو بالساعة ناقصهم انصراف. حدّد مشيوا الساعة كام قبل اعتماد المسير.",
  "Attendance changed after the calculation. Recalculate before approving": "الحضور اتغيّر بعد آخر حساب. أعد حساب المسير قبل الاعتماد.",
  "The employee clocked in during this leave": "الموظف سجّل حضور في أيام من الإجازة دي. راجع الأيام وأكّد الأول.",
  "Request is no longer pending": "حد تاني خد قرار في الطلب ده خلاص.",
  "Permission denied": "ليس لديك صلاحية لتنفيذ هذا الإجراء.",
  "Employee not found": "الموظف غير موجود.",
  "Employee not found or inactive": "الموظف غير موجود أو غير نشط.",
  "Kiosk device is not authorized for this branch.": "الجهاز ده مش مسجّل للفرع ده أو متوقف. راجع صفحة «أجهزة الحضور».",
  "Invalid employee code or PIN.": "كود الموظف أو الرقم السري غلط.",
  "Already clocked in. Clock out first.": "إنت مسجّل حضور خلاص. سجّل انصراف الأول.",
  "Cannot clock out without clocking in first.": "مينفعش تسجّل انصراف قبل ما تسجّل حضور.",
  "Employee not found. Check code/PIN.": "الموظف مش موجود. راجع الكود والرقم السري.",
  "This device is registered to another employee": "الجهاز ده مسجّل لموظف تاني. سجّل من موبايلك إنت.",
  "This isn't your registered phone. Your manager has to approve it first": "ده مش موبايلك المسجّل. مديرك لازم يوافق عليه الأول.",
  "Clock in from your registered phone": "سجّل من موبايلك المسجّل على تطبيق B-Attend.",
  "You are suspended during the investigation, with full pay": "إنت موقوف مؤقتًا لحد ما التحقيق يخلص، وبأجر كامل.",
  "Employee is not active": "الموظف ده مش نشط.",
  "Employee has no assigned branch": "الموظف ده مش متسجّل على فرع.",
  "Branch not found": "الفرع غير موجود.",
  "Branch not found or does not belong to your company": "الفرع غير موجود أو لا يتبع شركتك.",
  "Department not found": "القسم غير موجود.",
  "Department not found or does not belong to your company": "القسم غير موجود أو لا يتبع شركتك.",
  "Department already exists": "هذا القسم موجود بالفعل.",
  "Shift policy not found": "سياسة الوردية غير موجودة.",
  "Shift policy not found or does not belong to your company": "سياسة الوردية غير موجودة أو لا تتبع شركتك.",
  "Schedule not found": "الجدول غير موجود.",
  "Schedule already exists for this employee on this date.": "يوجد جدول لهذا الموظف في هذا التاريخ بالفعل.",
  "Schedule overlaps with an existing shift for this employee": "الجدول يتداخل مع وردية أخرى لنفس الموظف.",
  "Cannot schedule for branches you don't manage": "لا يمكنك إضافة جداول لفروع لا تديرها.",
  "Cannot edit schedules for branches you don't manage": "لا يمكنك تعديل جداول فروع لا تديرها.",
  "Cannot delete schedule for branches you don't manage": "لا يمكنك حذف جداول فروع لا تديرها.",
  "Some employees do not belong to the selected branch": "بعض الموظفين المختارين لا يتبعون الفرع المحدد.",
  "Employee must belong to the selected branch": "يجب أن يتبع الموظف الفرع المحدد.",
  "Select at least one employee": "اختر موظفًا واحدًا على الأقل.",
  "End date must be after start date": "يجب أن يكون تاريخ النهاية بعد تاريخ البداية.",
  "Name is required": "الاسم مطلوب.",
  "Employee code is required": "كود الموظف مطلوب.",
  "Employee code already exists": "كود الموظف مستخدم بالفعل.",
  "You do not have permission to edit this branch.": "ليس لديك صلاحية تعديل هذا الفرع.",
  "End date must be on or after start date": "يجب أن يكون تاريخ النهاية في يوم البداية أو بعده.",
  "Leave type not found": "نوع الإجازة غير موجود.",
  "This leave overlaps another pending or approved leave": "هذه الإجازة تتداخل مع إجازة أخرى معلّقة أو معتمدة.",
  "Not enough leave balance": "رصيد الإجازات غير كافٍ.",
  "Every day of this leave is a public holiday": "كل أيام هذه الإجازة عطلات رسمية، فلا تحتاج إلى طلب إجازة.",
  "This leave type needs a supporting document (for sick leave, the medical certificate)": "نوع الإجازة ده محتاج مستند. للإجازة المرضية ارفع الشهادة المرضية.",
  "Please attach the document": "من فضلك ارفع المستند.",
  "The file is larger than 4 MB": "الملف أكبر من ٤ ميجا.",
  "Only photos (JPG, PNG, HEIC) or PDF files are accepted": "مقبول صور (JPG أو PNG أو HEIC) أو ملف PDF بس.",
  "This date is the employee's weekly day off": "هذا اليوم إجازة أسبوعية للموظف.",
  "Clocking in on a day off isn't allowed for your department": "تسجيل الحضور في يوم الإجازة مش مسموح لقسمك.",
  "Hire date is required": "اكتب تاريخ التعيين. المرتب بيتحسب من اليوم ده.",
  "Hire date is not a valid date": "تاريخ التعيين مش صح. اختاره من التقويم.",
  "Employee name is required": "اكتب اسم الموظف.",
  "Choose the branch": "اختر الفرع.",
  "Branch name is required": "اكتب اسم الفرع.",
  "Branch code is required": "اكتب كود للفرع، مثلاً NC أو 01.",
  "Branch code already exists": "كود الفرع ده مستخدم قبل كده (ممكن في فرع محذوف). اكتب كود تاني.",
  "Enter at least one department": "اكتب اسم قسم واحد على الأقل.",
  "Policy name is required": "اكتب اسم سياسة الوردية.",
  "Overtime must start before the longest shift ends": "الإضافي لازم يبدأ قبل نهاية أطول وردية مسموحة.",
  "Request is not pending": "الطلب لم يعد معلّقًا.",
  "Only pending requests can be cancelled": "يمكن إلغاء الطلبات المعلّقة فقط.",
  "No employee profile linked to your account": "لا يوجد ملف موظف مرتبط بحسابك.",
  "Salary advance not found": "السلفة غير موجودة.",
  "Salary advances are not included in your current plan": "السلف غير متاحة في باقتك الحالية.",
  "Choose the payroll month to deduct it in": "اختر شهر الرواتب الذي ستُخصم فيه.",
  "Only advances not yet deducted can be cancelled": "يمكن إلغاء السلف التي لم تُخصم بعد فقط.",
  "You cannot approve your own advance": "لا يمكنك اعتماد سلفتك بنفسك.",
  "Enter an advance amount above zero": "أدخل مبلغ سلفة أكبر من صفر.",
  "Enter a whole amount": "أدخل مبلغًا صحيحًا بدون كسور.",
  "The advance is more than the employee's monthly salary allows": "السلفة أكبر مما يسمح به الراتب الشهري للموظف.",
  "Employee is required": "اختر الموظف.",
};

const GENERIC_AR = "تعذر حفظ البيانات. راجع الحقول وحاول مرة أخرى.";
const HAS_ARABIC = /[\u0600-\u06FF]/;

export function localizeServerError(error: string | null | undefined, locale: string | null | undefined): string {
  if (!error) return "";
  if (!locale?.toLowerCase().startsWith("ar") || HAS_ARABIC.test(error)) return error;
  if (SERVER_ERRORS_AR[error]) return SERVER_ERRORS_AR[error];
  const hours = /^Daily working hours must be between 30 minutes and (\d+) hours$/.exec(error);
  if (hours) return `ساعات العمل اليومية لازم تكون بين نص ساعة و${hours[1]} ساعة. الحد ده بيتغيّر من إعدادات الشركة.`;
  const missing = /^(\d+) employee\(s\) have no payroll profile/.exec(error);
  if (missing) return `${missing[1]} موظف ملهمش ملف رواتب. اعمل ملفاتهم الأول وبعدها ولّد المسير.`;
  const exists = /^A payroll run for (\d+)\/(\d+) already exists/.exec(error);
  if (exists) return `فيه مسير لشهر ${exists[1]}/${exists[2]} موجود بالفعل. الغيه الأول لو عايز تعمل واحد جديد.`;
  if (error.startsWith("Seat limit reached")) return "وصلت لعدد الموظفين المدفوع. صاحب الشركة يقدر يزوّد العدد من صفحة الاشتراك.";
  if (error.startsWith("Plan limit reached")) return "وصلت إلى الحد الأقصى المسموح به في باقتك.";
  return GENERIC_AR;
}
