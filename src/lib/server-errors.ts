/**
 * Tenant server actions return English error strings (also used in logs).
 * Arabic screens translate the common ones here and show a general Arabic
 * notice for the rest, so an Arabic UI never shows English server text.
 */
const SERVER_ERRORS_AR: Record<string, string> = {
  "An unexpected error occurred. Please try again.": "حدث خطأ غير متوقع. حاول مرة أخرى.",
  "Payroll is being reviewed or attendance is being saved. Refresh and try again.": "تجري الآن مراجعة الرواتب أو حفظ الحضور. حدّث الصفحة وحاول مرة أخرى.",
  "Overtime request has no work date. Reject and ask the employee to submit the actual date.": "طلب العمل الإضافي بلا تاريخ عمل. ارفض الطلب واطلب من الموظف تقديم التاريخ الفعلي.",
  "Approved payroll runs cannot change. Reopen the run first.": "المسير معتمد وأرقامه ثابتة. أعده إلى مسودة أولًا لتعديله.",
  "Decide the pending adjustments before approving": "توجد تعديلات في انتظار القرار. وافق عليها أو ارفضها قبل اعتماد المسير.",
  "Set the missing clock-outs of daily and hourly staff before approving": "يوجد موظفون بأجر يومي أو بالساعة دون تسجيل انصراف. حدّد وقت انصرافهم قبل اعتماد المسير.",
  "Attendance changed after the calculation. Recalculate before approving": "تغيّر الحضور بعد آخر حساب. أعد حساب المسير قبل الاعتماد.",
  "The employee clocked in during this leave": "سجّل الموظف حضورًا في أيام من هذه الإجازة. راجع الأيام وأكّد أولًا.",
  "Payroll for these dates is approved or locked. Ask payroll to review it before changing attendance": "مسير الرواتب لهذه التواريخ معتمد أو مقفل. اطلب من مسؤول الرواتب مراجعته قبل تعديل الحضور.",
  "You cannot decide your own leave request": "لا يمكنك اتخاذ قرار في طلب إجازتك. اطلب من مدير آخر مراجعته.",
  "Use My Leave to choose the leave type and dates": "استخدم صفحة إجازاتي لاختيار نوع الإجازة والتواريخ.",
  "Use a manual clock-in or clock-out request for a missing punch": "استخدم طلب حضور أو انصراف يدوي للبصمة الناقصة.",
  "Enter the actual punch time": "اختر وقت البصمة الفعلي أولًا.",
  "Request is no longer pending": "سبق اتخاذ قرار في هذا الطلب.",
  "Payroll profile not found": "ملف الراتب غير موجود.",
  "Profile already deactivated": "ملف الراتب متوقف بالفعل.",
  "Permission denied": "ليس لديك صلاحية لتنفيذ هذا الإجراء.",
  "Employee not found": "الموظف غير موجود.",
  "Employee not found or inactive": "الموظف غير موجود أو غير نشط.",
  "Kiosk device is not authorized for this branch.": "هذا الجهاز غير مسجّل لهذا الفرع أو متوقف. راجع صفحة «أجهزة الحضور».",
  "Invalid employee code or PIN.": "كود الموظف أو الرقم السري غير صحيح.",
  "Already clocked in. Clock out first.": "حضورك مسجّل بالفعل. سجّل الانصراف أولًا.",
  "Cannot clock out without clocking in first.": "يجب تسجيل الحضور قبل الانصراف.",
  "Employee not found. Check code/PIN.": "الموظف غير موجود. راجع الكود والرقم السري.",
  "This device is registered to another employee": "هذا الجهاز مسجّل باسم موظف آخر. سجّل من هاتفك.",
  "This isn't your registered phone. Your manager has to approve it first": "هذا ليس هاتفك المسجّل. يلزم أن يوافق عليه مديرك أولًا.",
  "Clock in from your registered phone": "سجّل من هاتفك المسجّل على تطبيق TeamLano.",
  "You are suspended during the investigation, with full pay": "أنت موقوف مؤقتًا بأجر كامل حتى انتهاء التحقيق.",
  "Employee is not active": "هذا الموظف غير نشط.",
  "Employee has no assigned branch": "هذا الموظف غير مرتبط بفرع.",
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
  "This leave type needs a supporting document (for sick leave, the medical certificate)": "هذا النوع من الإجازات يتطلب مستندًا. للإجازة المرضية، ارفع الشهادة المرضية.",
  "Please attach the document": "أرفق المستند.",
  "The file is larger than 4 MB": "حجم الملف أكبر من ٤ ميجابايت.",
  "Only photos (JPG, PNG, HEIC) or PDF files are accepted": "المسموح صور (JPG أو PNG أو HEIC) أو ملف PDF فقط.",
  "This date is the employee's weekly day off": "هذا اليوم إجازة أسبوعية للموظف.",
  "Clocking in on a day off isn't allowed for your department": "تسجيل الحضور في يوم الراحة غير متاح لقسمك.",
  "Hire date is required": "اكتب تاريخ التعيين. يُحتسب الراتب من هذا اليوم.",
  "Hire date is not a valid date": "تاريخ التعيين غير صحيح. اختره من التقويم.",
  "Employee name is required": "اكتب اسم الموظف.",
  "Choose the branch": "اختر الفرع.",
  "Branch name is required": "اكتب اسم الفرع.",
  "Branch code is required": "اكتب كود للفرع، مثلاً NC أو 01.",
  "Branch code already exists": "كود الفرع مستخدم من قبل (ربما في فرع محذوف). اكتب كودًا آخر.",
  "Enter at least one department": "اكتب اسم قسم واحد على الأقل.",
  "Policy name is required": "اكتب اسم سياسة الوردية.",
  "Overtime must start before the longest shift ends": "يجب أن يبدأ الوقت الإضافي قبل نهاية أطول وردية مسموحة.",
  "Request is not pending": "الطلب لم يعد معلّقًا.",
  "Only pending requests can be cancelled": "يمكن إلغاء الطلبات المعلّقة فقط.",
  "No employee profile linked to your account": "لا يوجد ملف موظف مرتبط بحسابك.",
  "Salary advance not found": "السلفة غير موجودة.",
  "Salary advances are not included in your current plan": "السلف غير متاحة في باقتك الحالية.",
  "The selected advance deduction month is approved or locked. Choose an open month or reopen the approved run.": "شهر خصم السلفة معتمد أو مقفل. اختر شهرًا مفتوحًا أو أعد فتح المسير المعتمد.",
  "An advance due in this month is already deducted in a later unlocked payroll run. Cancel that later run and recalculate this month first.": "سلفة مستحقة في هذا الشهر خُصمت بالفعل في مسير لاحق غير مقفل. ألغِ المسير اللاحق وأعد حساب هذا الشهر أولًا.",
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
  if (hours) return `يجب أن تكون ساعات العمل اليومية بين نصف ساعة و${hours[1]} ساعة. يمكن تغيير هذا الحد من إعدادات الشركة.`;
  const missing = /^(\d+) employee\(s\) have no payroll profile/.exec(error);
  if (missing) return `${missing[1]} موظف دون ملف رواتب. أنشئ ملفاتهم أولًا ثم أنشئ المسير.`;
  const exists = /^A payroll run for (\d+)\/(\d+) already exists/.exec(error);
  if (exists) return `يوجد مسير لشهر ${exists[1]}/${exists[2]} بالفعل. ألغه أولًا لإنشاء مسير جديد.`;
  if (error.startsWith("Seat limit reached")) return "وصلت إلى عدد الموظفين المدفوع. يمكن لصاحب الشركة زيادة العدد من صفحة الاشتراك.";
  if (error.startsWith("Plan limit reached")) return "وصلت إلى الحد الأقصى المسموح به في باقتك.";
  return GENERIC_AR;
}
