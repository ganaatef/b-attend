/** The emails we send. Arabic first, English under it; every value is escaped. */
import type { TransactionalEmail } from "./transactional";

const escape = (value: string) => value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

type Content = { to: string; subject: string; ar: string[]; en: string[]; button?: { ar: string; en: string; url: string } };

function email({ to, subject, ar, en, button }: Content): TransactionalEmail {
  const p = (line: string) => `<p style="margin:0 0 12px">${escape(line)}</p>`;
  const html = `<!doctype html><html lang="ar" dir="rtl"><body style="margin:0;padding:24px;background:#f3f4f3;font:16px/1.7 Tahoma,Arial,sans-serif;color:#17191a">
<div style="max-width:520px;margin:0 auto;padding:28px;background:#fff;border-radius:8px">
<p style="margin:0 0 20px;font-weight:bold;font-size:18px">TeamLano</p>${ar.map(p).join("")}
${button ? `<p style="margin:20px 0"><a href="${escape(button.url)}" style="display:inline-block;padding:12px 24px;background:#17191a;color:#fff;border-radius:6px;text-decoration:none;font-weight:bold">${escape(button.ar)} / ${escape(button.en)}</a></p><p style="margin:0 0 12px;font-size:13px;color:#5a6264;word-break:break-all" dir="ltr">${escape(button.url)}</p>` : ""}
<div dir="ltr" lang="en" style="margin-top:24px;padding-top:16px;border-top:1px solid #d9dcdb;font-size:14px;color:#5a6264">${en.map(p).join("")}</div>
</div></body></html>`;
  const link = button ? `\n${button.url}\n` : "";
  return { to, subject, text: `${ar.join("\n")}\n${link}\n---\n${en.join("\n")}\n`, html };
}

export function invitationEmail(input: { to: string; name: string; company: string; role: { ar: string; en: string }; url: string; hours: number }) {
  const days = Math.round(input.hours / 24);
  return email({
    to: input.to,
    subject: `دعوة للانضمام إلى ${input.company} على TeamLano`,
    ar: [`أهلاً ${input.name}،`, `${input.company} أضافتك على TeamLano بدور «${input.role.ar}». اضغط الزر لاختيار كلمة المرور.`, `الرابط صالح ${days} أيام. إذا لم تكن تتوقع هذه الدعوة، تجاهل الرسالة.`],
    en: [`${input.company} added you to TeamLano as ${input.role.en}. Use the button to set your password.`, `The link works for ${days} days. If you did not expect it, ignore this email.`],
    button: { ar: "قبول الدعوة", en: "Accept", url: input.url },
  });
}

export function passwordResetEmail(input: { to: string; url: string }) {
  return email({
    to: input.to,
    subject: "تغيير كلمة المرور في TeamLano",
    ar: ["وصلنا طلب لتغيير كلمة المرور الخاصة بك.", "اضغط الزر لاختيار كلمة مرور جديدة. تنتهي صلاحية الرابط بعد وقت قصير.", "إذا لم تطلب ذلك، تجاهل الرسالة ولن تتغيّر كلمة المرور."],
    en: ["We received a request to change your password. The link expires soon.", "If it wasn't you, ignore this email; your password stays the same."],
    button: { ar: "تغيير كلمة المرور", en: "Set a new password", url: input.url },
  });
}

export function trialReadyEmail(input: { to: string; name: string; company: string; url: string; trialDays: number; appUrl: string }) {
  return email({
    to: input.to,
    subject: `حساب ${input.company} جاهز على TeamLano`,
    ar: [`أهلاً ${input.name}،`, `تم تجهيز حساب ${input.company}. التجربة مجانية ${input.trialDays} يوم، دون بطاقة دفع.`, "اضغط الزر لتأكيد بريدك الإلكتروني واختيار كلمة المرور. الرابط صالح 7 أيام."],
    en: [`${input.company} is ready on TeamLano. The trial is free for ${input.trialDays} days, no card needed.`, "Use the button to confirm this address and set your password. The link works for 7 days."],
    button: { ar: "ابدأ التجربة", en: "Start the trial", url: input.url },
  });
}

/** Someone tried to sign up with an address that already has an account. */
export function alreadyRegisteredEmail(input: { to: string; appUrl: string }) {
  return email({
    to: input.to,
    subject: "لديك حساب بالفعل على TeamLano",
    ar: ["جرت محاولة إنشاء حساب جديد بهذا البريد الإلكتروني، ولديه حساب أو دعوة بالفعل.", "سجّل الدخول، أو اختر «نسيت كلمة المرور». إذا لم تكن أنت، تجاهل الرسالة."],
    en: ["Someone tried to create an account with this address, but it already has an account or an invitation.", "Sign in, or choose Forgot password. If it wasn't you, ignore this email."],
    button: { ar: "تسجيل الدخول", en: "Sign in", url: `${input.appUrl}/login` },
  });
}

export function testEmail(input: { to: string }) {
  return email({ to: input.to, subject: "تجربة إرسال من TeamLano", ar: ["وصول هذه الرسالة يعني أن إرسال البريد الإلكتروني يعمل."], en: ["If you can read this, email delivery works."] });
}
