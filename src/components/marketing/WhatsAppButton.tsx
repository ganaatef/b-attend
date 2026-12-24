import { getTranslations } from "next-intl/server";
import { MessageCircle } from "lucide-react";
import { whatsappLink } from "@/lib/contact";
import { cn } from "@/lib/utils";

/** Opens a WhatsApp chat with a ready first message. Nothing until the number is set in lib/contact.ts. */
export async function WhatsAppButton({ className }: { className?: string }) {
  const t = await getTranslations("public");
  const href = whatsappLink(t("whatsappMessage"));
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn("ba-on-dark inline-flex items-center justify-center gap-2 rounded-xl bg-[#0f7a43] px-6 py-3.5 text-sm font-bold text-white transition-colors hover:bg-[#0c6637]", className)}
    >
      <MessageCircle className="h-4 w-4" />
      {t("whatsapp")}
    </a>
  );
}
