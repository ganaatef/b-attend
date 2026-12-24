/**
 * The sales WhatsApp number shown on the public site: digits only, with the
 * country code (201xxxxxxxxx). Every WhatsApp button stays hidden while empty.
 */
export const WHATSAPP_NUMBER: string = "201099947724";

export function whatsappLink(message: string): string | null {
  return WHATSAPP_NUMBER ? `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}` : null;
}
