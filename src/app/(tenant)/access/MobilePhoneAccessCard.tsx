"use client";

import { useId, useState, useTransition } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MessageCircle } from "lucide-react";
import { signInInstructions, whatsappLink } from "@/lib/share/whatsapp";
import { createEmployeePhoneAccount, resetEmployeeMobilePilotPassword, updateEmployeeMobileLogin } from "./mobile-phone-actions";

type EmployeeLogin = { id: string; name: string; code: string; phone: string | null; enabledUser: boolean; needsAccount?: boolean; canReset?: boolean };
type Props = { isArabic: boolean; serviceEnabled: boolean; passwordPilot: boolean; staff: EmployeeLogin[]; companyName: string; appUrl: string };

export function MobilePhoneAccessCard({ isArabic: ar, serviceEnabled, passwordPilot, staff, companyName, appUrl }: Props) {
  /** The employee and number just saved, for the WhatsApp sign-in message. */
  const [shareFor, setShareFor] = useState<{ name: string; phone: string } | null>(null);
  const [userId, setUserId] = useState("");
  const [phone, setPhone] = useState("");
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const id = useId();
  const selected = staff.find(u => u.id === userId);
  const submit = (next: string | null) => {
    if (!selected || pending) return;
    setMessage("");
    startTransition(async () => {
      try {
        const result = selected.needsAccount && next !== null
          ? await createEmployeePhoneAccount(selected.id, next, passwordPilot ? temporaryPassword : undefined)
          : await updateEmployeeMobileLogin(selected.id, next);
        if (result.ok) {
          setShareFor(next === null ? null : { name: selected.name, phone: next.trim() });
          if (next === null || selected.needsAccount) setPhone("");
          if (selected.needsAccount) { setUserId(""); setTemporaryPassword(""); }
          setMessage(next === null ? (ar ? "اتلغى الدخول بالرقم." : "Phone sign-in removed.") : (ar ? "رقم الدخول اتحفظ." : "Sign-in number saved."));
        } else if (result.error === "duplicate") {
          setMessage(ar ? "الرقم مربوط بموظف تاني في الشركة." : "This number is linked to another employee in your company.");
        } else if (result.error === "invalid") {
          setMessage(ar ? "راجع رقم الموبايل، وتأكد إن الباسورد المؤقت ٦ أرقام غير متوقعة." : "Check the number and use a non-obvious 6-digit temporary code.");
        } else if (result.error === "changed") {
          setMessage(ar ? "راجع حالة الحساب والدعوات المعلّقة، وبعدين جرّب تاني." : "Check the account and any pending invitation, then try again.");
        } else {
          setMessage(ar ? "التعديل ما اتحفظش. حدّث الصفحة وجرّب تاني." : "Change not saved. Refresh and try again.");
        }
      } catch {
        setMessage(ar ? "التعديل ما اتحفظش. جرّب تاني." : "Change not saved. Try again.");
      }
    });
  };

  const reset = () => {
    if (!selected || pending || !selected.canReset) return;
    setMessage("");
    startTransition(async () => {
      try {
        const result = await resetEmployeeMobilePilotPassword(selected.id, temporaryPassword);
        if (result.ok) setTemporaryPassword("");
        setMessage(result.ok
          ? (ar ? "الباسورد المؤقت الجديد اتحفظ. الموظف لازم يغيّره في الدخول الجاي." : "Temporary password reset. The employee must change it at next sign-in.")
          : (ar ? "التغيير ما اتحفظش. اختار باسورد جديد وبعدين جرّب تاني." : "Not reset. Choose a different password and try again."));
      } catch {
        setMessage(ar ? "التغيير ما اتحفظش." : "Password not reset.");
      }
    });
  };

  return <Card>
    <CardHeader>
      <CardTitle className="text-base">{ar ? "دخول الموظف برقم الموبايل" : "Employee sign-in by phone"}</CardTitle>
      <p className="text-sm text-muted-foreground">{ar ? "اربط رقم الموظف الشخصي بحسابه النشط. تقدر تعمل حساب بالموبايل لموظف معندوش حساب. رقم الدخول مش بيتاخد تلقائيًا من بيانات التواصل. تغيير الرقم أو إلغاؤه بينهي جلسات الدخول بالرقم القديم." : "Link the employee’s own number to their active account. You can also create a phone-only login for unlinked staff. Contact numbers are not reused automatically. Changing or removing the number ends sessions signed in with the old number."}</p>
    </CardHeader>
    <CardContent className="space-y-3">
      {!serviceEnabled && <p className="text-sm text-muted-foreground">{ar ? "خدمة الرسائل لسه مش متفعّلة. الموظف يقدر يدخل بالإيميل وكلمة المرور." : "SMS is not set up. Employees can still use email and password."}</p>}
      {!staff.length ? <p className="text-sm text-muted-foreground">{ar ? "ضيف سجل موظف نشط الأول." : "Add an active employee record first."}</p> : <>
        <label htmlFor={id + "-staff"} className="block text-sm font-medium">{ar ? "الموظف" : "Employee"}</label>
        <select id={id + "-staff"} className="min-h-10 max-w-full rounded-md border bg-background px-2 text-sm" value={userId} disabled={pending} onChange={e => {
          const target = staff.find(u => u.id === e.target.value);
          setUserId(e.target.value); setPhone(target?.phone ?? ""); setTemporaryPassword(""); setMessage(""); setShareFor(null);
        }}>
          <option value="">{ar ? "اختار الموظف" : "Choose employee"}</option>
          {staff.map(u => <option value={u.id} key={u.id}>{u.name} · {u.code}{u.needsAccount ? (ar ? " · حساب جديد" : " · New account") : ""}</option>)}
        </select>
        {selected && <>
          <label htmlFor={id + "-phone"} className="block text-sm font-medium">{ar ? "رقم الموبايل لتسجيل الدخول" : "Sign-in mobile number"}</label>
          <Input id={id + "-phone"} className="max-w-sm" dir="ltr" type="tel" placeholder="01XXXXXXXXX" value={phone} maxLength={40} disabled={!serviceEnabled || pending || !selected.enabledUser} onChange={e => setPhone(e.target.value)} />
          {!selected.enabledUser && <p className="text-xs text-muted-foreground">{ar ? "لازم الموظف يكمّل تفعيل حسابه الأول." : "The employee must activate their account first."}</p>}
          {passwordPilot && (selected.needsAccount || (selected.canReset && selected.phone)) && <>
            <label htmlFor={id + "-password"} className="block text-sm font-medium">{ar ? "باسورد مؤقت للموظف" : "Temporary employee password"}</label>
            <Input id={id + "-password"} className="max-w-sm" dir="ltr" type="password" autoComplete="off" inputMode="numeric" value={temporaryPassword} maxLength={6} disabled={pending} onChange={e => setTemporaryPassword(e.target.value)} />
            <p className="text-xs text-muted-foreground">{ar ? "٦ أرقام مختلفة عن الأكواد الشائعة، صالح لمدة ساعة. سلّمه للموظف بشكل خاص." : "Choose a non-obvious 6-digit code. It expires in an hour. Give it privately to the employee."}</p>
          </>}
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={!serviceEnabled || !selected.enabledUser || pending || !phone.trim() || (passwordPilot && selected.needsAccount && temporaryPassword.length !== 6)} onClick={() => submit(phone)}>{selected.needsAccount ? (ar ? "إنشاء حساب بالموبايل" : "Create phone account") : (ar ? "حفظ رقم الدخول" : "Save sign-in number")}</Button>
            {passwordPilot && selected.canReset && selected.phone && <Button type="button" variant="outline" disabled={pending || temporaryPassword.length !== 6} onClick={reset}>{ar ? "تعيين باسورد مؤقت جديد" : "Reset temporary password"}</Button>}
            {selected.phone && <Button type="button" variant="outline" disabled={pending} onClick={() => submit(null)}>{ar ? "إلغاء الدخول بالرقم" : "Remove phone sign-in"}</Button>}
          </div>
        </>}
      </>}
      {message && <p role="status" className="text-sm">{message}</p>}
      {shareFor && <a
        href={whatsappLink(shareFor.phone, signInInstructions({ companyName, employeeName: shareFor.name.split(" ")[0], phone: shareFor.phone, appUrl, arabic: ar }))}
        target="_blank" rel="noopener noreferrer"
        className="inline-flex items-center gap-2 rounded-md bg-[#25D366] px-3 py-2 text-sm font-semibold text-white hover:bg-[#1ebe5a]"
      >
        <MessageCircle className="h-4 w-4" /> {ar ? `ابعت طريقة الدخول لـ${shareFor.name} على واتساب` : `Send sign-in steps to ${shareFor.name} on WhatsApp`}
      </a>}
    </CardContent>
  </Card>;
}
