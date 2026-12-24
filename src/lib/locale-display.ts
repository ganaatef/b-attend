/**
 * Locale-aware display mappings for enum values, weekdays, shift names, etc.
 * Every raw DB value shown to users MUST go through this module.
 */

/* ── Weekday names ── */
export const weekdayLabelsAr: Record<string, string> = {
  MONDAY: "الإثنين",
  TUESDAY: "الثلاثاء",
  WEDNESDAY: "الأربعاء",
  THURSDAY: "الخميس",
  FRIDAY: "الجمعة",
  SATURDAY: "السبت",
  SUNDAY: "الأحد",
};

export const weekdayLabelsEn: Record<string, string> = {
  MONDAY: "Monday",
  TUESDAY: "Tuesday",
  WEDNESDAY: "Wednesday",
  THURSDAY: "Thursday",
  FRIDAY: "Friday",
  SATURDAY: "Saturday",
  SUNDAY: "Sunday",
};

/**
 * Display a comma-separated list of weekday codes (e.g. "FRIDAY,SATURDAY")
 * in the correct locale.
 */
export function displayWeekendDays(raw: string, locale?: string): string {
  if (!raw) return "—";
  const days = raw.split(",").map((d) => d.trim().toUpperCase());
  if (locale === "ar") {
    return days.map((d) => weekdayLabelsAr[d] ?? d).join("، ");
  }
  return days.map((d) => weekdayLabelsEn[d] ?? d).join(", ");
}

/* ── Shift / schedule name display ── */
export const shiftNameLabelsAr: Record<string, string> = {
  Morning: "وردية صباحية",
  Evening: "وردية مسائية",
  Night: "وردية ليلية",
  "Kitchen Double": "وردية مطبخ مزدوجة",
};

export const shiftNameLabelsEn: Record<string, string> = {
  Morning: "Morning Shift",
  Evening: "Evening Shift",
  Night: "Night Shift",
  "Kitchen Double": "Kitchen Double",
};

export function displayShiftName(name: string, locale?: string): string {
  if (locale === "ar") return shiftNameLabelsAr[name] ?? name;
  return shiftNameLabelsEn[name] ?? name;
}

/* ── Day part labels (for time-of-day context) ── */
export const dayPartLabelsAr: Record<string, string> = {
  Morning: "صباحًا",
  Evening: "مساءً",
  Night: "ليلًا",
};

export const dayPartLabelsEn: Record<string, string> = {
  Morning: "Morning",
  Evening: "Evening",
  Night: "Night",
};

export function displayDayPart(part: string, locale?: string): string {
  if (locale === "ar") return dayPartLabelsAr[part] ?? part;
  return dayPartLabelsEn[part] ?? part;
}

/* ── Status display (supplements status-labels.ts for extra statuses) ── */
export const approvalTypeLabelsAr: Record<string, string> = {
  MANUAL_CLOCK_IN: "تسجيل حضور يدوي",
  MANUAL_CLOCK_OUT: "تسجيل انصراف يدوي",
  OUTSIDE_GEOFENCE: "بصمة خارج النطاق",
  MISSING_CLOCK_OUT: "انصراف غير مسجل",
  ATTENDANCE_ADJUSTMENT: "تعديل حضور",
  LEAVE_REQUEST: "طلب إجازة",
  PERMISSION_REQUEST: "طلب إذن",
  LEAVE: "إجازة",
  OVERTIME: "عمل إضافي",
  SHIFT_CHANGE: "تغيير وردية",
  EXPENSE: "مصروفات",
  OTHER: "أخرى",
};

export const approvalTypeLabelsEn: Record<string, string> = {
  MANUAL_CLOCK_IN: "Manual clock-in",
  MANUAL_CLOCK_OUT: "Manual clock-out",
  OUTSIDE_GEOFENCE: "Outside geofence",
  MISSING_CLOCK_OUT: "Missing clock-out",
  ATTENDANCE_ADJUSTMENT: "Attendance adjustment",
  LEAVE_REQUEST: "Leave request",
  PERMISSION_REQUEST: "Permission request",
  LEAVE: "Leave",
  OVERTIME: "Overtime",
  SHIFT_CHANGE: "Shift Change",
  EXPENSE: "Expense",
  OTHER: "Other",
};

export function displayApprovalType(type: string, locale?: string): string {
  if (locale === "ar") return approvalTypeLabelsAr[type] ?? type.replace(/_/g, " ");
  return approvalTypeLabelsEn[type] ?? type.replace(/_/g, " ");
}

/* ── Training category labels ── */
export const trainingCategoryLabelsAr: Record<string, string> = {
  SAFETY: "السلامة",
  ONBOARDING: "التوعية",
  COMPLIANCE: "الالتزام",
  SKILLS: "المهارات",
  PRODUCT: "المنتج",
  CUSTOMER_SERVICE: "خدمة العملاء",
  OTHER: "أخرى",
};

export const trainingCategoryLabelsEn: Record<string, string> = {
  SAFETY: "Safety",
  ONBOARDING: "Onboarding",
  COMPLIANCE: "Compliance",
  SKILLS: "Skills",
  PRODUCT: "Product",
  CUSTOMER_SERVICE: "Customer Service",
  OTHER: "Other",
};

export function displayTrainingCategory(cat: string, locale?: string): string {
  if (locale === "ar") return trainingCategoryLabelsAr[cat] ?? cat.replace(/_/g, " ");
  return trainingCategoryLabelsEn[cat] ?? cat.replace(/_/g, " ");
}

/* ── Payment method labels ── */
export const paymentMethodLabelsAr: Record<string, string> = {
  BANK_TRANSFER: "تحويل بنكي",
  CASH: "نقدي",
  MOBILE_WALLET: "محفولة إلكترونية",
  CHEQUE: "شيك",
};

export const paymentMethodLabelsEn: Record<string, string> = {
  BANK_TRANSFER: "Bank Transfer",
  CASH: "Cash",
  MOBILE_WALLET: "Mobile Wallet",
  CHEQUE: "Cheque",
};

export function displayPaymentMethod(method: string, locale?: string): string {
  if (locale === "ar") return paymentMethodLabelsAr[method] ?? method.replace(/_/g, " ");
  return paymentMethodLabelsEn[method] ?? method.replace(/_/g, " ");
}

/* ── Contract type labels ── */
export const contractTypeLabelsAr: Record<string, string> = {
  FULL_TIME: "دوام كامل",
  PART_TIME: "دوام جزئي",
  DAILY_WORKER: "عميل يومي",
  TEMPORARY: "مؤقت",
  CONTRACTOR: "مقاول",
  INTERN: "تدريب",
};

export const contractTypeLabelsEn: Record<string, string> = {
  FULL_TIME: "Full Time",
  PART_TIME: "Part Time",
  DAILY_WORKER: "Daily Worker",
  TEMPORARY: "Temporary",
  CONTRACTOR: "Contractor",
  INTERN: "Internship",
};

export function displayContractType(type: string, locale?: string): string {
  if (locale === "ar") return contractTypeLabelsAr[type] ?? type.replace(/_/g, " ");
  return contractTypeLabelsEn[type] ?? type.replace(/_/g, " ");
}

/* ── Employment type labels ── */
export function displayEmploymentType(type: string, locale?: string): string {
  return displayContractType(type, locale);
}

/* ── Document type labels ── */
export const documentTypeLabelsAr: Record<string, string> = {
  NATIONAL_ID: "صورة البطاقة الشخصية",
  BIRTH_CERTIFICATE: "شهادة الميلاد",
  EDUCATION_CERTIFICATE: "شهادة المؤهل الدراسي",
  MILITARY_STATUS: "موقف التجنيد",
  CRIMINAL_RECORD: "صحيفة الحالة الجنائية (فيش وتشبيه)",
  PERSONAL_PHOTOS: "صور شخصية",
  WORK_STUB: "كعب العمل",
  INSURANCE_PRINT: "برنت التأمينات",
  INSURANCE_FORM: "استمارة التأمينات",
  SKILL_CERTIFICATE: "شهادة قياس مستوى المهارة",
  HEALTH_CERTIFICATE: "الشهادة الصحية",
  MEDICAL_CERTIFICATE: "كشف طبي",
  CONTRACT: "عقد العمل",
  FOOD_SAFETY_CERTIFICATE: "شهادة سلامة غذاء",
  WORK_PERMIT: "تصريح عمل (للأجانب)",
  PASSPORT: "جواز السفر",
  OTHER: "مستند آخر",
};

export const documentTypeLabelsEn: Record<string, string> = {
  NATIONAL_ID: "National ID copy",
  BIRTH_CERTIFICATE: "Birth certificate",
  EDUCATION_CERTIFICATE: "Education certificate",
  MILITARY_STATUS: "Military service status",
  CRIMINAL_RECORD: "Criminal record certificate",
  PERSONAL_PHOTOS: "Personal photos",
  WORK_STUB: "Labour office work stub",
  INSURANCE_PRINT: "Social insurance statement",
  INSURANCE_FORM: "Social insurance form",
  SKILL_CERTIFICATE: "Skill level certificate",
  HEALTH_CERTIFICATE: "Health certificate",
  MEDICAL_CERTIFICATE: "Medical check",
  CONTRACT: "Employment contract",
  FOOD_SAFETY_CERTIFICATE: "Food safety certificate",
  WORK_PERMIT: "Work permit (non-Egyptians)",
  PASSPORT: "Passport",
  OTHER: "Another document",
};

export function displayDocumentType(type: string, locale?: string, customName?: string | null): string {
  if (customName) return customName;
  if (locale === "ar") return documentTypeLabelsAr[type] ?? type.replace(/_/g, " ");
  return documentTypeLabelsEn[type] ?? type.replace(/_/g, " ");
}

/* ── Warning type labels ── */
export const warningTypeLabelsAr: Record<string, string> = {
  ATTENDANCE: "الحضور",
  BEHAVIOR: "السلوك",
  POLICY: "السياسة",
  SAFETY: "الأمان",
  CASHIER: "الكاشير",
  CUSTOMER_COMplaint: "شكوى عميل",
  UNIFORM: "يونيفورم",
};

export const warningTypeLabelsEn: Record<string, string> = {
  ATTENDANCE: "Attendance",
  BEHAVIOR: "Behavior",
  POLICY: "Policy",
  SAFETY: "Safety",
  CASHIER: "Cashier",
  CUSTOMER_COMplaint: "Customer Complaint",
  UNIFORM: "Uniform",
};

export function displayWarningType(type: string, locale?: string): string {
  if (locale === "ar") return warningTypeLabelsAr[type] ?? type.replace(/_/g, " ");
  return warningTypeLabelsEn[type] ?? type.replace(/_/g, " ");
}

/* ── Business type labels ── */
export const businessTypeLabelsAr: Record<string, string> = {
  restaurant: "مطعم",
  cafe: "مقهى",
  retail: "تجزئة",
  gym: "صالة رياضية",
  clinic: "عيادة",
  warehouse: "مستودع",
  security: "أمن",
  cleaning: "نظافة",
  other: "أخرى",
};

export const businessTypeLabelsEn: Record<string, string> = {
  restaurant: "Restaurant",
  cafe: "Cafe",
  retail: "Retail",
  gym: "Gym",
  clinic: "Clinic",
  warehouse: "Warehouse",
  security: "Security",
  cleaning: "Cleaning",
  other: "Other",
};

export function displayBusinessType(type: string, locale?: string): string {
  if (locale === "ar") return businessTypeLabelsAr[type] ?? type.replace(/_/g, " ");
  return businessTypeLabelsEn[type] ?? type.replace(/_/g, " ");
}

/* ── Coach theme labels ── */
export const coachThemeLabelsAr: Record<string, string> = {
  ATTENDANCE: "الحضور",
  CUSTOMER_SERVICE: "خدمة العملاء",
  TEAMWORK: "العمل الجماعي",
  PRODUCTIVITY: "الإنتاجية",
  SAFETY: "الأمان",
  LEADERSHIP: "القيادة",
  MOTIVATION: "التحفيز",
  COMMUNICATION: "التواصل",
};

export const coachThemeLabelsEn: Record<string, string> = {
  ATTENDANCE: "Attendance",
  CUSTOMER_SERVICE: "Customer Service",
  TEAMWORK: "Teamwork",
  PRODUCTIVITY: "Productivity",
  SAFETY: "Safety",
  LEADERSHIP: "Leadership",
  MOTIVATION: "Motivation",
  COMMUNICATION: "Communication",
};

export function displayCoachTheme(theme: string, locale?: string): string {
  if (locale === "ar") return coachThemeLabelsAr[theme] ?? theme.replace(/_/g, " ");
  return coachThemeLabelsEn[theme] ?? theme.replace(/_/g, " ");
}

/* ── Coach audience labels ── */
export const coachAudienceLabelsAr: Record<string, string> = {
  ALL: "الكل",
  MANAGERS: "المديرون",
  EMPLOYEES: "الموظفون",
  NEW_HIRES: "الجدد",
  KITCHEN: "المطبخ",
  FRONT_OF_HOUSE: "الواجهة",
};

export const coachAudienceLabelsEn: Record<string, string> = {
  ALL: "All",
  MANAGERS: "Managers",
  EMPLOYEES: "Employees",
  NEW_HIRES: "New Hires",
  KITCHEN: "Kitchen",
  FRONT_OF_HOUSE: "Front of House",
};

export function displayCoachAudience(audience: string, locale?: string): string {
  if (locale === "ar") return coachAudienceLabelsAr[audience] ?? audience.replace(/_/g, " ");
  return coachAudienceLabelsEn[audience] ?? audience.replace(/_/g, " ");
}

/* ── Punch type labels ── */
export const punchTypeLabelsAr: Record<string, string> = {
  CLOCK_IN: "تسجيل حضور",
  CLOCK_OUT: "تسجيل انصراف",
};

export const punchTypeLabelsEn: Record<string, string> = {
  CLOCK_IN: "Clock In",
  CLOCK_OUT: "Clock Out",
};

export function displayPunchType(type: string, locale?: string): string {
  if (locale === "ar") return punchTypeLabelsAr[type] ?? type.replace(/_/g, " ");
  return punchTypeLabelsEn[type] ?? type.replace(/_/g, " ");
}

/* ── Audit action labels ── */
export const auditActionLabelsAr: Record<string, string> = {
  ABSENCE_RULES_UPDATED: "تعديل قواعد الغياب والراحات",
  ATTENDANCE_IMPORTED: "استيراد حضور من ملف",
  LEAVE_BALANCES_IMPORTED: "استيراد أرصدة إجازات",
  ADVANCES_IMPORTED: "استيراد سلف سابقة",
  EMPLOYEE_MOBILE_PASSWORD_RESET: "إعادة تعيين كلمة مرور تطبيق الموظف",
  EMPLOYEE_TEMP_PASSWORD_CHANGED: "تغيير كلمة المرور المؤقتة من التطبيق",
  EMPLOYEE_PASSWORD_CHANGED_IN_APP: "تغيير كلمة المرور من التطبيق",
  CREATE: "إنشاء",
  UPDATE: "تحديث",
  DELETE: "حذف",
  LOGIN: "تسجيل دخول",
  LOGOUT: "تسجيل خروج",
  APPROVE: "موافقة",
  REJECT: "رفض",
  EXPORT: "تصدير",
  IMPORT: "استيراد",
  SEAT_CHANGE_REQUESTED: "طلب تغيير عدد الموظفين",
  SEATS_CHANGED: "تغيير عدد الموظفين المدفوعين",
  SEAT_DECREASE_SCHEDULED: "جدولة تقليل عدد الموظفين",
  SEAT_DECREASE_CANCELLED: "إلغاء تقليل عدد الموظفين",
  AI_SETTINGS_UPDATED: "تحديث إعدادات الذكاء الاصطناعي",
  AI_TENANT_TOGGLED: "تفعيل/إيقاف الذكاء الاصطناعي لشركة",
  APPROVAL_APPROVED: "اعتماد طلب",
  APPROVAL_REJECTED: "رفض طلب",
  APPROVAL_SUBMITTED: "تقديم طلب",
  ASSET_ASSIGNED: "تسليم عهدة",
  ASSET_CREATED: "إضافة أصل",
  ASSET_MARKED_DAMAGED: "تسجيل أصل كتالف",
  ASSET_MARKED_LOST: "تسجيل أصل كمفقود",
  ASSET_RETIRED: "إخراج أصل من الخدمة",
  ASSET_RETURNED: "استلام عهدة",
  ASSET_UPDATED: "تعديل أصل",
  ATTENDANCE_RECALCULATED: "إعادة حساب الحضور",
  ATTENDANCE_ABSENCE_SETTLED: "تسوية أيام غياب في إقفال الشهر",
  BIOMETRIC_CONSENT_ACCEPTED: "الموافقة على التحقق بالوجه",
  BIOMETRIC_ENROLLMENT_COMPLETED: "اكتمال تسجيل الوجه",
  BIOMETRIC_ENROLLMENT_REQUESTED: "طلب تسجيل الوجه",
  BIOMETRIC_ENROLLMENT_REVOKED: "إلغاء تسجيل الوجه",
  BIOMETRIC_OLD_FACE_DELETE_FAILED: "تعذر حذف بصمة الوجه القديمة",
  BRANCH_CREATED: "إنشاء فرع",
  BRANCH_EDITED: "تعديل فرع",
  CLOCK_IN: "تسجيل حضور",
  CLOCK_OUT: "تسجيل انصراف",
  COACH_TIP_CREATED: "إضافة نصيحة تدريب",
  CONTRACT_CREATED: "إنشاء عقد",
  CONTRACT_DELETED: "حذف عقد",
  CONTRACT_RENEWED: "تجديد عقد",
  CONTRACT_TERMINATED: "إنهاء عقد",
  CONTRACT_UPDATED: "تعديل عقد",
  CSV_EXPORTED: "تصدير ملف CSV",
  CUSTOM_ROLE_CREATED: "إنشاء دور مخصص",
  DEPARTMENT_CREATED: "إنشاء قسم",
  DEPARTMENT_DEACTIVATED: "إيقاف قسم",
  DEPARTMENT_DELETED: "حذف قسم",
  DEPARTMENT_UPDATED: "تعديل قسم",
  DOCUMENT_CREATED: "إضافة مستند",
  DOCUMENT_DELETED: "حذف مستند",
  DOCUMENT_EXPIRED: "انتهاء صلاحية مستند",
  DOCUMENT_MARKED_MISSING: "تسجيل مستند كناقص",
  DOCUMENT_UPDATED: "تعديل مستند",
  EMPLOYEE_CREATED: "إضافة موظف",
  EMPLOYEE_EDITED: "تعديل بيانات موظف",
  EMPLOYEE_LEFT: "تسجيل ترك موظف للعمل",
  HR_EXCEL_EXPORTED: "تصدير بيانات الموارد البشرية (Excel)",
  INVOICE_CREATED: "إنشاء فاتورة",
  INVOICE_VOIDED: "إلغاء فاتورة",
  JOB_TITLE_CREATED: "إنشاء مسمى وظيفي",
  JOB_TITLE_DEACTIVATED: "إيقاف مسمى وظيفي",
  JOB_TITLE_DELETED: "حذف مسمى وظيفي",
  JOB_TITLE_UPDATED: "تعديل مسمى وظيفي",
  KIOSK_DEVICE_REJECTED: "رفض جهاز حضور",
  KIOSK_DEVICE_REGISTERED: "تسجيل جهاز حضور",
  PAYROLL_EXPORTED: "تصدير ملف صرف الرواتب",
  KIOSK_DEVICE_ENABLED: "تشغيل جهاز حضور",
  KIOSK_DEVICE_DISABLED: "إيقاف جهاز حضور",
  KIOSK_DEVICE_ROTATED: "رابط تجهيز جديد لجهاز حضور",
  KIOSK_DEVICE_REVOKED: "حذف جهاز حضور",
  KIOSK_PIN_FAILED: "رقم سري خاطئ على جهاز الحضور",
  KIOSK_PIN_RATE_LIMITED: "إيقاف مؤقت لمحاولات الرقم السري",
  LEAD_ASSIGNED: "إسناد عميل محتمل",
  LEAD_CONVERTED: "تحويل عميل محتمل إلى شركة",
  LEAD_CREATED: "تسجيل عميل محتمل",
  LEAD_UPDATED: "تحديث عميل محتمل",
  LEAVE_REQUEST_APPROVED: "اعتماد طلب إجازة",
  LEAVE_REQUEST_CANCELLED: "إلغاء طلب إجازة",
  LEAVE_REQUEST_CREATED: "تقديم طلب إجازة",
  LEAVE_REQUEST_REJECTED: "رفض طلب إجازة",
  LEAVE_TYPE_CREATED: "إنشاء نوع إجازة",
  LEAVE_TYPE_DEACTIVATED: "إيقاف نوع إجازة",
  LEAVE_TYPE_DELETED: "حذف نوع إجازة",
  LEAVE_TYPE_UPDATED: "تعديل نوع إجازة",
  MOBILE_LOGIN: "تسجيل دخول من التطبيق",
  MOBILE_PHONE_LOGIN: "تسجيل دخول برقم الهاتف",
  EMPLOYEE_PHONE_ACCOUNT_CREATED: "إنشاء حساب موظف بالموبايل",
  EMPLOYEE_PHONE_LOGIN_CHANGED: "تحديث رقم دخول الموظف",
  EMPLOYEE_PHONE_LOGIN_REMOVED: "إلغاء دخول الموظف بالرقم",
  OFFBOARDING_STARTED: "بدء إنهاء خدمة",
  OFFBOARDING_TASK_CANCELLED: "إلغاء مهمة إنهاء خدمة",
  OFFBOARDING_TASK_COMPLETED: "إتمام مهمة إنهاء خدمة",
  OFFBOARDING_TASK_CREATED: "إضافة مهمة إنهاء خدمة",
  ONBOARDING_TASK_CANCELLED: "إلغاء مهمة تهيئة",
  ONBOARDING_TASK_COMPLETED: "إتمام مهمة تهيئة",
  ONBOARDING_TASK_CREATED: "إضافة مهمة تهيئة",
  ONBOARDING_TASK_UPDATED: "تعديل مهمة تهيئة",
  OWNERSHIP_TRANSFERRED: "نقل ملكية الشركة",
  OWNER_INVITATION_ACCEPTED: "قبول دعوة المالك",
  OWNER_INVITED: "دعوة مالك الشركة",
  PASSWORD_RESET: "إعادة تعيين كلمة المرور",
  PAYMENT_RECORDED: "تسجيل دفعة",
  PAYMENT_RECEIPT_SUBMITTED: "رفع إيصال تحويل",
  TASK_CREATED: "إسناد مهمة",
  TASK_RECURRENCE_CREATED: "إنشاء مهمة متكررة",
  TASK_RECURRENCE_PAUSED: "إيقاف مهمة متكررة",
  TASK_RECURRENCE_RESUMED: "تشغيل مهمة متكررة",
  CHECKLIST_CREATED: "إنشاء قائمة عمل يومية",
  CHECKLIST_EDITED: "تعديل قائمة عمل يومية",
  CHECKLIST_STOPPED: "إيقاف قائمة عمل يومية",
  CHECKLIST_RESUMED: "إعادة تشغيل قائمة عمل يومية",
  TASK_TEMPLATE_CREATED: "إنشاء قالب مهمة",
  TASK_TEMPLATE_DELETED: "حذف قالب مهمة",
  PENALTY_CASE_CREATED: "تسجيل مخالفة",
  DEVICE_REGISTERED: "تسجيل هاتف موظف",
  DEVICE_REQUESTED: "بصمة من هاتف جديد",
  DEVICE_MISUSE: "محاولة تسجيل من هاتف موظف آخر",
  DEVICE_APPROVED: "الموافقة على هاتف جديد",
  DEVICE_REJECTED: "رفض هاتف جديد",
  DEVICE_RESET: "إلغاء تسجيل هاتف موظف",
  DEVICE_LOCK_UPDATED: "تعديل ربط الهاتف بالموظف",
  EMPLOYEE_RETURNED: "رجوع موظف من الأرشيف",
  EMPLOYEE_SUSPENDED: "إيقاف موظف مؤقتًا",
  INVESTIGATION_OPENED: "إحالة للتحقيق",
  INVESTIGATION_ENTRY_ADDED: "إضافة للتحقيق",
  INVESTIGATION_ANSWERED: "رد موظف في تحقيق",
  INVESTIGATION_CLOSED: "قفل تحقيق",
  START_DATE_SET: "تحديد تاريخ التعيين",
  PAYROLL_CLOSE_DAY_UPDATED: "تعديل يوم إقفال الرواتب",
  LAST_WORKING_DAY_SET: "تحديد آخر يوم عمل",
  TASK_EDITED: "تعديل مهمة",
  TASK_PROJECT_CREATED: "إنشاء مشروع",
  TASK_PROJECT_CLOSED: "قفل مشروع",
  TASK_PROJECT_REOPENED: "إعادة فتح مشروع",
  PENALTY_STATEMENT_GIVEN: "أقوال الموظف في مخالفة",
  PENALTY_CASE_APPROVED: "اعتماد جزاء",
  PENALTY_CASE_REJECTED: "رفض جزاء",
  PENALTY_CASE_DEDUCTED: "خصم جزاء في مسير رواتب",
  PENALTY_POLICY_REPLACED: "تحديث لائحة الجزاءات",
  PENALTY_POLICY_ITEM_SAVED: "تعديل بند في لائحة الجزاءات",
  PENALTY_POLICY_ITEM_DELETED: "حذف بند من لائحة الجزاءات",
  PENALTY_POLICY_FILE_UPLOADED: "رفع لائحة الجزاءات المعتمدة",
  DOCUMENT_TYPE_ADDED: "إضافة مستند مطلوب",
  DOCUMENT_TYPE_REMOVED: "حذف مستند مطلوب",
  EMPLOYEE_TRANSFERRED: "نقل موظف (فرع/قسم/إدارة)",
  TASK_REPORT_EXPORTED: "تصدير تقرير المهام",
  DIVISION_CREATED: "إنشاء إدارة",
  DIVISION_UPDATED: "تعديل إدارة",
  DIVISION_DELETED: "حذف إدارة",
  DIVISION_MEMBERS_UPDATED: "تعديل موظفي إدارة",
  DIRECT_MANAGER_SET: "اختيار المدير المباشر",
  STRUCTURE_APPLIED: "إضافة هيكل جاهز",
  TASK_APPROVED: "اعتماد مهمة",
  TASK_CLOSED_NOT_DONE: "قفل مهمة لم تتم",
  TASK_CHANGES_REQUESTED: "طلب تعديل على مهمة",
  TASK_CANCELLED: "إلغاء مهمة",
  PAYMENT_RECEIPT_REJECTED: "رفض إيصال تحويل",
  PAYROLL_ADJUSTMENT_APPROVED: "اعتماد تسوية راتب",
  PAYROLL_ADJUSTMENT_CANCELLED: "إلغاء تسوية راتب",
  PAYROLL_ADJUSTMENT_CREATED: "إضافة تسوية راتب",
  PAYROLL_ADJUSTMENT_REJECTED: "رفض تسوية راتب",
  PAYROLL_EXCEL_EXPORTED: "تصدير الرواتب (Excel)",
  PAYROLL_PROFILE_CREATED: "إنشاء ملف راتب",
  PAYROLL_PROFILE_DEACTIVATED: "إيقاف ملف راتب",
  PAYROLL_PROFILE_UPDATED: "تعديل ملف راتب",
  PAYROLL_RUN_APPROVED: "اعتماد مسير رواتب",
  PAYROLL_RUN_CANCELLED: "إلغاء مسير رواتب",
  SALARY_ADVANCE_REQUESTED: "طلب سلفة",
  SALARY_ADVANCE_RECORDED: "تسجيل سلفة",
  SALARY_ADVANCE_APPROVED: "اعتماد سلفة",
  SALARY_ADVANCE_REJECTED: "رفض سلفة",
  SALARY_ADVANCE_CANCELLED: "إلغاء سلفة",
  PAYROLL_RUN_CREATED: "إنشاء مسير رواتب",
  PAYROLL_RUN_GENERATED: "احتساب مسير رواتب",
  PAYROLL_RUN_REOPENED: "رجوع مسير معتمد لمسودة",
  PAYROLL_RUN_LOCKED: "إقفال مسير رواتب",
  PAYROLL_RUN_MOVED_TO_REVIEW: "إرسال مسير رواتب للمراجعة",
  PAYROLL_RUN_RECALCULATED: "إعادة احتساب مسير رواتب",
  PLAN_CHANGED: "تغيير الباقة",
  PLAN_UPDATED: "تعديل باقة",
  ROLE_ASSIGNED: "إسناد دور",
  ROLE_PERMISSIONS_UPDATED: "تعديل صلاحيات دور",
  ROLE_REVOKED: "سحب دور",
  SCHEDULE_CREATED: "إضافة جدول",
  SCHEDULE_DELETED: "حذف جدول",
  SCHEDULE_EDITED: "تعديل جدول",
  SCHEDULE_GENERATED: "إنشاء جداول مجمعة",
  SETTINGS_UPDATED: "تحديث الإعدادات",
  SHIFT_POLICY_CREATED: "إنشاء سياسة وردية",
  SKILL_ADDED: "إضافة مهارة",
  SKILL_UPDATED: "تعديل مهارة",
  SUBSCRIPTION_ACTIVATED: "تفعيل الاشتراك",
  SUBSCRIPTION_SUSPENDED: "إيقاف الاشتراك",
  SUPPORT_REPLIED: "رد على تذكرة دعم",
  SUPPORT_STATUS_CHANGED: "تغيير حالة تذكرة دعم",
  SYSTEM_ROLES_SYNCED: "مزامنة الأدوار الأساسية",
  TENANT_CREATED_FROM_LEAD: "إنشاء شركة من عميل محتمل",
  TENANT_IMPERSONATED: "دخول الدعم بحساب الشركة",
  TENANT_REJECTED: "رفض شركة",
  TRAINING_ASSIGNED: "إسناد تدريب",
  TRAINING_CANCELLED: "إلغاء تدريب",
  TRAINING_COMPLETED: "إتمام تدريب",
  TRAINING_COURSE_CREATED: "إنشاء دورة تدريبية",
  TRAINING_IN_PROGRESS: "بدء تدريب",
  USER_ACCESS_DISABLED: "إيقاف دخول مستخدم",
  USER_INVITATION_ACCEPTED: "قبول دعوة مستخدم",
  USER_INVITATION_REVOKED: "إلغاء دعوة مستخدم",
  USER_INVITED: "دعوة مستخدم",
  USER_RESTORED: "إعادة تفعيل مستخدم",
  USER_UNLOCKED: "فك قفل دخول مستخدم",
  USER_SUSPENDED: "إيقاف مستخدم",
  WARNING_ACKNOWLEDGED: "إقرار الموظف بالإنذار",
  WARNING_CANCELLED: "إلغاء إنذار",
  WARNING_CREATED: "إصدار إنذار",
  WARNING_RESOLVED: "إغلاق إنذار",
  WARNING_UPDATED: "تعديل إنذار",
  EMPLOYEE_WORK_RULES_UPDATED: "تعديل قواعد عمل الموظف",
  OFFICIAL_HOLIDAY_ADDED: "إضافة إجازة رسمية لكل الشركات",
  OFFICIAL_HOLIDAY_UPDATED: "تعديل إجازة رسمية لكل الشركات",
  OFFICIAL_HOLIDAY_REMOVED: "إلغاء إجازة رسمية عند كل الشركات",
  PUBLIC_HOLIDAY_CREATED: "إضافة عطلة رسمية",
  PUBLIC_HOLIDAY_UPDATED: "تعديل عطلة رسمية",
  PUBLIC_HOLIDAY_DELETED: "حذف عطلة رسمية",
  PUBLIC_HOLIDAYS_PRESET_ADDED: "إضافة العطلات الرسمية الجاهزة",
  DEPARTMENT_REST_DAY_CLOCK_UPDATED: "تعديل الحضور في أيام الإجازة للقسم",
  MISSION_REQUESTED: "طلب مأمورية",
  MISSION_APPROVED: "اعتماد مأمورية",
  MISSION_REJECTED: "رفض مأمورية",
  MISSION_CANCELLED: "إلغاء مأمورية",
  ATTENDANCE_RECORDED_BY_MANAGER: "تسجيل حضور بواسطة المدير",
  WORK_PAY_RULES_UPDATED: "تعديل قواعد الوقت الإضافي وأجر العطلات",
  ATTENDANCE_RULE_CREATED: "إضافة بند في لائحة الجزاءات والحوافز",
  ATTENDANCE_RULE_ENABLED: "تفعيل بند في لائحة الجزاءات والحوافز",
  ATTENDANCE_RULE_DISABLED: "إيقاف بند في لائحة الجزاءات والحوافز",
  ATTENDANCE_RULE_DELETED: "حذف بند من لائحة الجزاءات والحوافز",
  ATTENDANCE_RULE_TEMPLATE_ADDED: "إضافة اللائحة المصرية المقترحة",
  SHIFT_SWAP_REQUESTED: "طلب تبديل وردية",
  SHIFT_SWAP_ACCEPTED: "زميل قبل تبديل وردية",
  SHIFT_SWAP_DECLINED: "زميل رفض تبديل وردية",
  SHIFT_SWAP_APPROVED: "اعتماد تبديل وردية",
  SHIFT_SWAP_REJECTED: "رفض تبديل وردية",
  SHIFT_SWAP_CANCELLED: "إلغاء طلب تبديل وردية",
  PUSH_DEVICE_REGISTERED: "تسجيل جهاز للإشعارات",
};

export const auditActionLabelsEn: Record<string, string> = {
  EMPLOYEE_MOBILE_PASSWORD_RESET: "Staff app password reset",
  EMPLOYEE_TEMP_PASSWORD_CHANGED: "Temporary password changed in app",
  EMPLOYEE_PASSWORD_CHANGED_IN_APP: "Password changed in app",
  CREATE: "Create",
  UPDATE: "Update",
  DELETE: "Delete",
  LOGIN: "Login",
  LOGOUT: "Logout",
  APPROVE: "Approve",
  REJECT: "Reject",
  EXPORT: "Export",
  IMPORT: "Import",
  SEAT_CHANGE_REQUESTED: "Seat change requested",
  SEATS_CHANGED: "Paid seats changed",
  SEAT_DECREASE_SCHEDULED: "Seat decrease scheduled",
  SEAT_DECREASE_CANCELLED: "Seat decrease cancelled",
  EMPLOYEE_WORK_RULES_UPDATED: "Employee work rules updated",
  OFFICIAL_HOLIDAY_ADDED: "Official holiday added for all companies",
  OFFICIAL_HOLIDAY_UPDATED: "Official holiday changed for all companies",
  OFFICIAL_HOLIDAY_REMOVED: "Official holiday cancelled for all companies",
  PUBLIC_HOLIDAY_CREATED: "Public holiday added",
  PUBLIC_HOLIDAY_UPDATED: "Public holiday updated",
  PUBLIC_HOLIDAY_DELETED: "Public holiday deleted",
  PUBLIC_HOLIDAYS_PRESET_ADDED: "Official holidays preset added",
  DEPARTMENT_REST_DAY_CLOCK_UPDATED: "Department day-off clock-in updated",
  MISSION_REQUESTED: "Mission requested",
  MISSION_APPROVED: "Mission approved",
  MISSION_REJECTED: "Mission rejected",
  MISSION_CANCELLED: "Mission cancelled",
  ATTENDANCE_RECORDED_BY_MANAGER: "Attendance recorded by manager",
  WORK_PAY_RULES_UPDATED: "Overtime and holiday pay rules updated",
  ATTENDANCE_RULE_CREATED: "Penalty / incentive rule added",
  ATTENDANCE_RULE_ENABLED: "Penalty / incentive rule turned on",
  ATTENDANCE_RULE_DISABLED: "Penalty / incentive rule turned off",
  ATTENDANCE_RULE_DELETED: "Penalty / incentive rule deleted",
  ATTENDANCE_RULE_TEMPLATE_ADDED: "Suggested Egyptian rules added",
  SHIFT_SWAP_REQUESTED: "Shift swap requested",
  SHIFT_SWAP_ACCEPTED: "Colleague accepted a shift swap",
  SHIFT_SWAP_DECLINED: "Colleague declined a shift swap",
  SHIFT_SWAP_APPROVED: "Shift swap approved",
  SHIFT_SWAP_REJECTED: "Shift swap rejected",
  SHIFT_SWAP_CANCELLED: "Shift swap cancelled",
  PUSH_DEVICE_REGISTERED: "Device registered for notifications",
};

/** "BRANCH_CREATED" -> "Branch created", for actions without an explicit label. */
function humanizeAction(action: string): string {
  const words = action.toLowerCase().split("_").filter(Boolean).join(" ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function displayAuditAction(action: string, locale?: string): string {
  if (locale === "ar") return auditActionLabelsAr[action] ?? humanizeAction(action);
  return auditActionLabelsEn[action] ?? humanizeAction(action);
}

/* ── Lead source labels ── */
export const leadSourceLabelsAr: Record<string, string> = {
  WEBSITE: "الموقع",
  SIGNUP: "طلب اشتراك",
  REQUEST_DEMO: "طلب عرض تجريبي",
  PRICING: "صفحة الأسعار",
  FEATURES: "صفحة المميزات",
  DEMO_REQUEST: "طلب عرض تجريبي",
  CONTACT: "التواصل",
  REFERRAL: "إحالة",
  OTHER: "أخرى",
};

export const leadSourceLabelsEn: Record<string, string> = {
  WEBSITE: "Website",
  SIGNUP: "Signup request",
  REQUEST_DEMO: "Demo request",
  PRICING: "Pricing page",
  FEATURES: "Features page",
  DEMO_REQUEST: "Demo Request",
  CONTACT: "Contact",
  REFERRAL: "Referral",
  OTHER: "Other",
};

export function displayLeadSource(source: string, locale?: string): string {
  if (locale === "ar") return leadSourceLabelsAr[source] ?? source.replace(/_/g, " ");
  return leadSourceLabelsEn[source] ?? source.replace(/_/g, " ");
}

/* ── Support ticket status (extra) ── */
export const ticketStatusLabelsAr: Record<string, string> = {
  OPEN: "مفتوحة",
  IN_PROGRESS: "قيد المعالجة",
  WAITING_CUSTOMER: "بانتظار العميل",
  RESOLVED: "تم الحل",
  CLOSED: "مغلقة",
};

export const ticketStatusLabelsEn: Record<string, string> = {
  OPEN: "Open",
  IN_PROGRESS: "In Progress",
  WAITING_CUSTOMER: "Waiting for Customer",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
};

export function displayTicketStatus(status: string, locale?: string): string {
  if (locale === "ar") return ticketStatusLabelsAr[status] ?? status.replace(/_/g, " ");
  return ticketStatusLabelsEn[status] ?? status.replace(/_/g, " ");
}

/* ── Author role labels ── */
export const authorRoleLabelsAr: Record<string, string> = {
  CUSTOMER: "العميل",
  SUPPORT: "الدعم الفني",
  SYSTEM: "النظام",
};

export const authorRoleLabelsEn: Record<string, string> = {
  CUSTOMER: "Customer",
  SUPPORT: "Support",
  SYSTEM: "System",
};

export function displayAuthorRole(role: string, locale?: string): string {
  if (locale === "ar") return authorRoleLabelsAr[role] ?? role.replace(/_/g, " ");
  return authorRoleLabelsEn[role] ?? role.replace(/_/g, " ");
}

/* ── Invoice status labels ── */
export const invoiceStatusLabelsAr: Record<string, string> = {
  DRAFT: "مسودة",
  PENDING: "قيد الانتظار",
  PAID: "مدفوعة",
  UNPAID: "غير مدفوعة",
  PARTIALLY_PAID: "مدفوعة جزئيًا",
  PAST_DUE: "متأخرة السداد",
  OVERDUE: "متأخرة",
  VOID: "ملغاة",
};

export const invoiceStatusLabelsEn: Record<string, string> = {
  DRAFT: "Draft",
  PENDING: "Pending",
  PAID: "Paid",
  UNPAID: "Unpaid",
  PARTIALLY_PAID: "Partially Paid",
  PAST_DUE: "Past Due",
  OVERDUE: "Overdue",
  VOID: "Void",
};

export function displayInvoiceStatus(status: string, locale?: string): string {
  if (locale === "ar") return invoiceStatusLabelsAr[status] ?? status.replace(/_/g, " ");
  return invoiceStatusLabelsEn[status] ?? status.replace(/_/g, " ");
}

/* ── Payment provider labels ── */
export const paymentProviderLabelsAr: Record<string, string> = {
  STRIPE: "Stripe",
  PAYPAL: "PayPal",
  MANUAL: "يدوي",
};

export const paymentProviderLabelsEn: Record<string, string> = {
  STRIPE: "Stripe",
  PAYPAL: "PayPal",
  MANUAL: "Manual",
};

export function displayPaymentProvider(provider: string, locale?: string): string {
  if (locale === "ar") return paymentProviderLabelsAr[provider] ?? provider.replace(/_/g, " ");
  return paymentProviderLabelsEn[provider] ?? provider.replace(/_/g, " ");
}

/* ── AI feature labels ── */
export const aiFeatureLabelsAr: Record<string, string> = {
  DAILY_BRIEFING: "التقرير اليومي",
  COACH_TIPS: "نصائح التدريب",
  TEAM_SUMMARY: "ملخص الفريق",
  EMPLOYEE_SUMMARY: "ملخص الموظف",
  SCHEDULE_SUGGESTION: "اقتراح الجدول",
};

export const aiFeatureLabelsEn: Record<string, string> = {
  DAILY_BRIEFING: "Daily Briefing",
  COACH_TIPS: "Coach Tips",
  TEAM_SUMMARY: "Team Summary",
  EMPLOYEE_SUMMARY: "Employee Summary",
  SCHEDULE_SUGGESTION: "Schedule Suggestion",
};

export function displayAiFeature(feature: string, locale?: string): string {
  if (locale === "ar") return aiFeatureLabelsAr[feature] ?? feature.replace(/_/g, " ");
  return aiFeatureLabelsEn[feature] ?? feature.replace(/_/g, " ");
}

/* ── Briefing theme labels ── */
export const briefingThemeLabelsAr: Record<string, string> = {
  ATTENDANCE: "الحضور",
  PERFORMANCE: "الأداء",
  TEAM: "الفريق",
  SAFETY: "الأمان",
  CUSTOM: "مخصص",
};

export const briefingThemeLabelsEn: Record<string, string> = {
  ATTENDANCE: "Attendance",
  PERFORMANCE: "Performance",
  TEAM: "Team",
  SAFETY: "Safety",
  CUSTOM: "Custom",
};

export function displayBriefingTheme(theme: string, locale?: string): string {
  if (locale === "ar") return briefingThemeLabelsAr[theme] ?? theme.replace(/_/g, " ");
  return briefingThemeLabelsEn[theme] ?? theme.replace(/_/g, " ");
}

/* ── Coach score level labels ── */
export const scoreLevelLabelsAr: Record<string, string> = {
  EXCELLENT: "ممتاز",
  GOOD: "جيد",
  AVERAGE: "متوسط",
  NEEDS_IMPROVEMENT: "يحتاج تحسين",
};

export const scoreLevelLabelsEn: Record<string, string> = {
  EXCELLENT: "Excellent",
  GOOD: "Good",
  AVERAGE: "Average",
  NEEDS_IMPROVEMENT: "Needs Improvement",
};

export function displayScoreLevel(level: string, locale?: string): string {
  if (locale === "ar") return scoreLevelLabelsAr[level] ?? level.replace(/_/g, " ");
  return scoreLevelLabelsEn[level] ?? level.replace(/_/g, " ");
}

/* ── Offboarding step status labels ── */
export const offboardingStepLabelsAr: Record<string, string> = {
  PENDING: "قيد الانتظار",
  IN_PROGRESS: "قيد التنفيذ",
  COMPLETED: "مكتمل",
  SKIPPED: "تم التخطي",
};

export const offboardingStepLabelsEn: Record<string, string> = {
  PENDING: "Pending",
  IN_PROGRESS: "In Progress",
  COMPLETED: "Completed",
  SKIPPED: "Skipped",
};

export function displayOffboardingStep(step: string, locale?: string): string {
  if (locale === "ar") return offboardingStepLabelsAr[step] ?? step.replace(/_/g, " ");
  return offboardingStepLabelsEn[step] ?? step.replace(/_/g, " ");
}

/* ── Support level labels ── */
export const supportLevelLabelsAr: Record<string, string> = {
  basic: "أساسي",
  standard: "قياسي",
  premium: "متميز",
  enterprise: "مؤسسات",
};

export const supportLevelLabelsEn: Record<string, string> = {
  basic: "Basic",
  standard: "Standard",
  premium: "Premium",
  enterprise: "Enterprise",
};

export function displaySupportLevel(level: string, locale?: string): string {
  if (locale === "ar") return supportLevelLabelsAr[level] ?? level.replace(/_/g, " ");
  return supportLevelLabelsEn[level] ?? level.replace(/_/g, " ");
}

/* ── Sensitive field masking ── */
export function maskNationalId(value: string | null | undefined): string {
  if (!value) return "—";
  if (value.length <= 4) return "****";
  return "*".repeat(value.length - 4) + value.slice(-4);
}

export function maskBankAccount(value: string | null | undefined): string {
  if (!value) return "—";
  if (value.length <= 4) return "****";
  return "*".repeat(value.length - 4) + value.slice(-4);
}

export function maskPhone(value: string | null | undefined): string {
  if (!value) return "—";
  if (value.length <= 6) return "***";
  return value.slice(0, 3) + "***" + value.slice(-3);
}

/** BCP-47 tag for dates and times shown in the app's language (Arabic: Egypt, English: day-first). */
export function dateLocale(locale: string | null | undefined): string {
  return locale === "ar" ? "ar-EG" : "en-GB";
}
