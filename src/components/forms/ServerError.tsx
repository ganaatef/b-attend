"use client";

import { useLocale } from "next-intl";
import { localizeServerError } from "@/lib/server-errors";

/** A server action's error message in the reader's language. */
export function ServerError({ message }: { message: string | null | undefined }) {
  const locale = useLocale();
  return <>{localizeServerError(message, locale)}</>;
}
