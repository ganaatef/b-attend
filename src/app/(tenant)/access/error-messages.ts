/**
 * The access-control server actions return English error strings (they are
 * also written to logs). Screens translate them here so an Arabic UI never
 * shows an English error.
 */
const ACCESS_ERRORS_AR: Record<string, string> = {
  "A role must have at least one permission.": "يجب أن يحتوي الدور على صلاحية واحدة على الأقل.",
  "A scope is required for this role assignment.": "حدد نطاق الصلاحية لهذا الدور.",
  "A user with this email already exists in this company.": "يوجد مستخدم بهذا البريد الإلكتروني في الشركة بالفعل.",
  "Action failed": "تعذر تنفيذ الإجراء.",
  "Branch not found.": "الفرع غير موجود.",
  "Built-in roles are code-controlled and cannot be edited.": "لا يمكن تعديل الأدوار الأساسية.",
  "Could not create the invitation.": "تعذر إنشاء الدعوة.",
  "Could not create the role.": "تعذر إنشاء الدور.",
  "Could not transfer ownership. No ownership change was completed.": "تعذر نقل الملكية، ولم يتم أي تغيير.",
  "Current password is incorrect.": "كلمة المرور الحالية غير صحيحة.",
  "Department not found.": "القسم غير موجود.",
  "Employee not found.": "الموظف غير موجود.",
  "Invitation not found or already closed.": "الدعوة غير موجودة أو تم إغلاقها بالفعل.",
  "Only the current primary owner can transfer ownership.": "نقل الملكية متاح للمالك الأساسي الحالي فقط.",
  "Ownership state is inconsistent. Contact platform support before transferring ownership.": "بيانات الملكية غير متسقة. تواصل مع الدعم الفني قبل نقل الملكية.",
  "Primary owner access cannot be revoked here.": "لا يمكن سحب صلاحيات المالك الأساسي من هنا.",
  "Primary owner access is protected.": "صلاحيات المالك الأساسي محمية.",
  "Role assignment not found.": "تعيين الدور غير موجود.",
  "Role code already exists.": "رمز الدور مستخدم بالفعل.",
  "Role code is invalid.": "رمز الدور غير صالح.",
  "Role not found.": "الدور غير موجود.",
  "Select another active user as the new owner.": "اختر مستخدمًا نشطًا آخر ليكون المالك الجديد.",
  "Select at least one permission.": "اختر صلاحية واحدة على الأقل.",
  "The primary owner cannot be suspended. Transfer ownership first.": "لا يمكن إيقاف المالك الأساسي. انقل الملكية أولًا.",
  "The selected new owner is not an active user in this company.": "المالك الجديد المختار ليس مستخدمًا نشطًا في هذه الشركة.",
  "This employee already has an app account.": "هذا الموظف لديه حساب دخول بالفعل.",
  "This role code is reserved by the system.": "رمز الدور محجوز للنظام.",
  "Too many ownership-transfer attempts. Try again later.": "محاولات كثيرة لنقل الملكية. حاول مرة أخرى لاحقًا.",
  "Use the ownership-transfer flow to change the primary owner.": "استخدم نقل الملكية لتغيير المالك الأساسي.",
  "User not found.": "المستخدم غير موجود.",
  "You cannot grant permissions outside your own access.": "لا يمكنك منح صلاحيات لا تملكها أو توسيع نطاق وصولك.",
  "User or role not found.": "المستخدم أو الدور غير موجود.",
  "You cannot suspend your own account.": "لا يمكنك إيقاف حسابك.",
};

export function localizeAccessError(error: string | undefined, isArabic: boolean): string {
  if (!error) return isArabic ? ACCESS_ERRORS_AR["Action failed"] : "Action failed";
  if (!isArabic) return error;
  return ACCESS_ERRORS_AR[error] ?? "تعذر تنفيذ الإجراء. تأكد من البيانات وحاول مرة أخرى.";
}
