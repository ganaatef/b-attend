import type { Metadata } from "next";
import Link from "next/link";
import { getLocale } from "next-intl/server";
import { ShieldCheck, Users } from "lucide-react";
import { db } from "@/lib/db";
import { hashInvitationToken } from "@/lib/auth/invitation-token";
import { AcceptInviteClient } from "./AcceptInviteClient";
import { AuthShell } from "@/components/auth/AuthShell";
import { roleDisplayName } from "@/lib/auth/permission-labels";

export const metadata: Metadata = { title: "Accept invitation | TeamLano" };
export const dynamic = "force-dynamic";

export default async function AcceptInvitePage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const locale = await getLocale();
  const isArabic = locale === "ar";
  const { token } = await searchParams;

  const invitation = token
    ? await db.userInvitation.findUnique({
        where: { tokenHash: hashInvitationToken(token) },
        select: {
          name: true,
          email: true,
          status: true,
          expiresAt: true,
          revokedAt: true,
          tenant: { select: { name: true, nameAr: true, deletedAt: true } },
          roles: { include: { role: { select: { name: true, code: true, isSystem: true } } } },
        },
      })
    : null;

  const valid = Boolean(
    invitation &&
    invitation.status === "PENDING" &&
    !invitation.revokedAt &&
    invitation.expiresAt > new Date() &&
    !invitation.tenant.deletedAt,
  );

  return (
    <AuthShell
      as="main"
      dir={isArabic ? "rtl" : "ltr"}
      width="lg"
      icon={
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#1e88e5] to-[#0b2545] text-white shadow-xl shadow-sky-500/30 ring-1 ring-white/20">
          <ShieldCheck className="h-7 w-7" />
        </div>
      }
      subtitle={isArabic ? "دعوة آمنة للانضمام إلى مساحة العمل" : "Secure workspace invitation"}
      footer={
        <p className="text-xs text-slate-400">
          {isArabic ? "إذا لم تتوقع هذه الدعوة، تجاهل الرابط ولا تشاركه مع أي شخص" : "If you did not expect this invitation, ignore it and do not share this link."}
        </p>
      }
    >
      <section>
        {!valid || !invitation || !token ? (
          <div className="space-y-4 text-center">
            <h2 className="text-lg font-semibold text-foreground">
              {isArabic ? "رابط الدعوة غير صالح" : "Invitation unavailable"}
            </h2>
            <p className="text-sm leading-6 text-muted-foreground">
              {isArabic
                ? "الرابط قد يكون منتهي الصلاحية أو تم استخدامه أو إلغاؤه. اطلب من مسؤول شركتك إرسال دعوة جديدة."
                : "This link may have expired, already been used, or been revoked. Ask your company administrator to send a new invitation."}
            </p>
            <Link href="/login" className="font-semibold text-primary hover:underline">
              {isArabic ? "العودة لتسجيل الدخول" : "Back to sign in"}
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="rounded-xl bg-muted/50 p-4">
              <div className="flex items-start gap-3">
                <Users className="mt-0.5 h-5 w-5 text-primary" />
                <div className="min-w-0">
                  <p className="font-semibold text-foreground">
                    {isArabic ? (invitation.tenant.nameAr || invitation.tenant.name) : invitation.tenant.name}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">{invitation.name} · {invitation.email}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {isArabic ? "الدور: " : "Role: "}
                    {invitation.roles.map((item) => roleDisplayName(item.role, isArabic)).join(isArabic ? "، " : ", ")}
                  </p>
                </div>
              </div>
            </div>

            <div>
              <h2 className="text-lg font-semibold text-foreground">
                {isArabic ? "أنشئ كلمة المرور لتفعيل حسابك" : "Create your password to activate your account"}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {isArabic
                  ? "لن نرسل لك كلمة مرور مؤقتة. أنت فقط من يحدد كلمة المرور من خلال هذه الدعوة المشفرة."
                  : "We never send temporary passwords. Only you set your password through this secure invitation."}
              </p>
            </div>

            <AcceptInviteClient token={token} isArabic={isArabic} />
          </div>
        )}
      </section>
    </AuthShell>
  );
}
