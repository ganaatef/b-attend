/**
 * wa.me links with a ready message. Opening one only fills WhatsApp on the
 * manager's own phone: nothing is sent until they press send.
 */

/** International digits for wa.me (Egyptian 01xxxxxxxxx → 201xxxxxxxxx). Null when unusable. */
export function whatsappNumber(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const arabicDigits = "٠١٢٣٤٥٦٧٨٩";
  let digits = raw.replace(/[٠-٩]/g, (d) => String(arabicDigits.indexOf(d))).replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  else if (digits.startsWith("00")) digits = digits.slice(2);
  else if (/^01\d{9}$/.test(digits)) digits = `2${digits}`;
  digits = digits.replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 15 ? digits : null;
}

export function whatsappLink(phone: string | null | undefined, text: string): string {
  const number = whatsappNumber(phone);
  const query = `text=${encodeURIComponent(text)}`;
  return number ? `https://wa.me/${number}?${query}` : `https://wa.me/?${query}`;
}

export function signInInstructions(params: { companyName: string; employeeName: string; phone: string; appUrl: string; arabic: boolean }) {
  const { companyName, employeeName, phone, appUrl, arabic } = params;
  return arabic
    ? `أهلاً ${employeeName} 👋\nتم إنشاء حسابك على B-Attend في ${companyName} لتسجيل الحضور والانصراف.\nادخل برقم هاتفك: ${phone}\nمن تطبيق الموظفين أو من هنا: ${appUrl}/login\nستصلك كلمة المرور المؤقتة مني بشكل منفصل، وتغيّرها عند أول دخول.`
    : `Hi ${employeeName} 👋\nYou now have a B-Attend account at ${companyName} for clocking in and out.\nSign in with your mobile number: ${phone}\nIn the staff app or here: ${appUrl}/login\nI'll give you the temporary password separately; you'll change it when you sign in.`;
}
