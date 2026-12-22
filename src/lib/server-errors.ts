/**
 * Tenant server actions return English error strings (also used in logs).
 * Arabic screens translate the common ones here and show a general Arabic
 * notice for the rest, so an Arabic UI never shows English server text.
 */
const SERVER_ERRORS_AR: Record<string, string> = {
  "An unexpected error occurred. Please try again.": "حدث خطأ غير متوقع. حاول مرة أخرى.",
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
  "Daily working hours must be between 30 minutes and 16 hours": "ساعات العمل اليومية لازم تكون بين نص ساعة و١٦ ساعة.",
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
  if (error.startsWith("Plan limit reached")) return "وصلت إلى الحد الأقصى المسموح به في باقتك.";
  return GENERIC_AR;
}
