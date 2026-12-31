"use client";

import { useState, useTransition } from "react";
import { previewAnnouncement, sendAnnouncement } from "@/app/announcement-actions";
import type { AnnouncementKind } from "@/lib/notifications/announcements";

const copy = {
  ar: {
    tenant: "إعلان للموظفين", platform: "إعلان للشركات المشتركة",
    allTenant: "كل الموظفين النشطين المرتبطين بحساب", allPlatform: "كل الشركات باشتراك مدفوع وساري",
    target: "الجمهور", title: "العنوان", body: "نص الإعلان", review: "معاينة الجمهور",
    reviewText: "راجع عنوان الإعلان والنص والجمهور بالأسفل. يظهر الإعلان عند إرساله في صندوق الإشعارات داخل النظام.",
    recipients: "عدد الحسابات المستلمة", confirmation: "أؤكد الإرسال للجمهور الموضّح",
    greeting: "قالب تهنئة بالسنة الجديدة", greetingTitle: "كل عام وأنتم بخير!",
    greetingTenant: "نتمنى لكم عامًا جديدًا مليئًا بالصحة والنجاح. شكرًا لكم على جهودكم، ونتمنى أن يكون عامًا مميزًا للجميع.",
    greetingPlatform: "نتمنى لكم ولفرقكم عامًا جديدًا مليئًا بالصحة والنجاح. كل عام وأنتم بخير.",
    greetingHint: "قالب قابل للتعديل. لا يُرسل تلقائيًا، ويظل الإرسال بعد مراجعة الجمهور والتأكيد.",
    send: "إرسال الإعلان", edit: "رجوع للتعديل", success: "تمت إضافة الإعلان لصندوق الإشعارات لعدد الحسابات التالي:",
    forbidden: "حسابك غير مخوّل لإرسال الإعلان.",
    invalid: "راجع العنوان والنص والجمهور المحدد.",
    empty: "الجمهور غير متاح، أو لا يوجد مستلمون مؤهلون، أو اختر جمهورًا أصغر.",
    changed: "تغيّر الجمهور أو الإعلان. أنشئ معاينة جديدة قبل الإرسال.",
    failed: "لم يتأكد الإجراء. حاول مرة أخرى بالمعاينة نفسها؛ إعادة المحاولة لا تكرر الإرسال.",
  },
  en: {
    tenant: "Employee announcement", platform: "Subscriber announcement",
    allTenant: "All active employees with accounts", allPlatform: "All active paid companies",
    target: "Audience", title: "Title", body: "Announcement text", review: "Preview audience",
    reviewText: "Review the audience, title and text below. Sending adds this announcement to the in-app inbox.",
    recipients: "Recipient accounts", confirmation: "I confirm sending to the audience shown",
    greeting: "New Year greeting template", greetingTitle: "Happy New Year!",
    greetingTenant: "Wishing you a new year filled with health and success. Thank you for your hard work, and here's to a wonderful year for everyone.",
    greetingPlatform: "Wishing you and your teams a new year filled with health and success. Happy New Year!",
    greetingHint: "Editable template. Nothing is sent automatically; review the audience and confirm before sending.",
    send: "Send announcement", edit: "Back to edit", success: "Announcement added to the inbox for this many accounts:",
    forbidden: "Your account cannot send this announcement.",
    invalid: "Check the title, text and selected audience.",
    empty: "The audience is unavailable, has no eligible recipients, or needs to be smaller.",
    changed: "The audience or announcement changed. Preview again before sending.",
    failed: "The action was not confirmed. Retry this same preview; retrying will not duplicate delivery.",
  },
} as const;

type Preview = Extract<Awaited<ReturnType<typeof previewAnnouncement>>, { ok: true }>;
type Payload = { target: string; title: string; body: string };
type Option = { id: string; name: string };

export function AnnouncementComposer({ kind, locale, options }: { kind: AnnouncementKind; locale: "ar" | "en"; options: Option[] }) {
  const t = copy[locale];
  const allLabel = kind === "tenant" ? t.allTenant : t.allPlatform;
  const [data, setData] = useState<Payload>({ target: "all", title: "", body: "" });
  const [preview, setPreview] = useState<Preview | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();
  const change = (key: keyof Payload, value: string) => setData((current) => ({ ...current, [key]: value }));

  return (
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <h2 className="font-semibold">{t[kind]}</h2>
      {!preview ? (
        <form className="grid gap-3" onSubmit={(event) => {
          event.preventDefault();
          setMessage("");
          start(async () => {
            const result = await previewAnnouncement(kind, data);
            if (result.ok) { setPreview(result); setConfirmed(false); }
            else setMessage(t[result.code]);
          });
        }}>
          <label className="grid gap-1 text-sm">{t.target}
            <select className="rounded-md border bg-background p-2" disabled={pending} value={data.target} onChange={(event) => change("target", event.target.value)}>
              <option value="all">{allLabel}</option>
              {options.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
            </select>
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="rounded-md border px-3 py-2 text-sm disabled:opacity-60"
              disabled={pending || Boolean(data.title.trim() || data.body.trim())}
              onClick={() => setData((current) => current.title.trim() || current.body.trim()
                ? current
                : { ...current, title: t.greetingTitle, body: kind === "tenant" ? t.greetingTenant : t.greetingPlatform })}
            >{t.greeting}</button>
            <p className="text-xs text-muted-foreground">{t.greetingHint}</p>
          </div>
          <label className="grid gap-1 text-sm">{t.title}
            <input className="rounded-md border bg-background p-2" dir="auto" required maxLength={100} disabled={pending} value={data.title} onChange={(event) => change("title", event.target.value)} />
          </label>
          <label className="grid gap-1 text-sm">{t.body}
            <textarea className="rounded-md border bg-background p-2" dir="auto" required rows={4} maxLength={1500} disabled={pending} value={data.body} onChange={(event) => change("body", event.target.value)} />
          </label>
          <button className="w-fit rounded-md bg-primary px-3 py-2 text-primary-foreground disabled:opacity-60" disabled={pending}>{t.review}</button>
        </form>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">{t.reviewText}</p>
          <p className="text-sm">{t.target}: {options.find((option) => option.id === data.target)?.name ?? allLabel}</p>
          <p className="text-sm">{t.recipients}: <strong>{preview.count.toLocaleString(locale)}</strong></p>
          <div className="space-y-1 rounded-md border p-3" dir="auto">
            <p className="break-words font-semibold">{data.title}</p><p className="whitespace-pre-wrap break-words text-sm">{data.body}</p>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={pending} checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />{t.confirmation}</label>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="rounded-md bg-primary px-3 py-2 text-primary-foreground disabled:opacity-60" disabled={pending || !confirmed} onClick={() => {
              setMessage("");
              start(async () => {
                const result = await sendAnnouncement(kind, data, { id: preview.id, fingerprint: preview.fingerprint, expiresAt: preview.expiresAt, signature: preview.signature, confirmed });
                if (result.ok) {
                  setPreview(null); setConfirmed(false); setData({ target: "all", title: "", body: "" });
                  setMessage(`${t.success} ${result.count.toLocaleString(locale)}`);
                } else {
                  setMessage(t[result.code]);
                  if (result.code === "changed" || result.code === "empty") setPreview(null);
                }
              });
            }}>{t.send}</button>
            <button type="button" className="rounded-md border px-3 py-2" disabled={pending} onClick={() => { setPreview(null); setConfirmed(false); setMessage(""); }}>{t.edit}</button>
          </div>
        </div>
      )}
      {message && <p className="text-sm" role="status">{message}</p>}
    </section>
  );
}
