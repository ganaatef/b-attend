import { describe, expect, it } from "vitest";
import { createElement, type ComponentProps } from "react";
import { renderToString } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import fs from "node:fs";
import path from "node:path";
import { SubscriptionBanner } from "@/components/banners/SubscriptionBanner";
import en from "../messages/en.json";
import ar from "../messages/ar.json";

function render(locale: "en" | "ar", status: string, trialEndsAt?: string | null) {
  const messages = locale === "en" ? en : ar;
  // The provider's props type requires children; they are passed as the
  // third createElement argument instead (react/no-children-prop).
  const providerProps = { locale, messages, timeZone: "Africa/Cairo" } as unknown as ComponentProps<typeof NextIntlClientProvider>;
  return renderToString(
    createElement(NextIntlClientProvider, providerProps, createElement(SubscriptionBanner, { status, trialEndsAt })),
  );
}

describe("SubscriptionBanner", () => {
  // Regression: the banner used the server-only getTranslations while being
  // rendered inside the client AppShell, so every page crashed for any tenant
  // whose subscription was not ACTIVE (trial, pending, past due, suspended).
  it("renders for a trial tenant without throwing", () => {
    const trialEndsAt = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString();
    expect(() => render("en", "TRIALING", trialEndsAt)).not.toThrow();
    expect(render("en", "TRIALING", trialEndsAt)).toContain("10");
    expect(() => render("ar", "TRIALING", trialEndsAt)).not.toThrow();
  });

  it("renders the other non-active states in both languages", () => {
    for (const status of ["PENDING_ACTIVATION", "PENDING_PAYMENT", "PAST_DUE", "GRACE_PERIOD", "SUSPENDED", "CANCELLED", "EXPIRED"]) {
      for (const locale of ["en", "ar"] as const) {
        const html = render(locale, status);
        expect(html.length, `${status} ${locale}`).toBeGreaterThan(0);
      }
    }
  });

  it("shows a message for a trial without an end date and for an expired subscription", () => {
    for (const locale of ["en", "ar"] as const) {
      expect(render(locale, "TRIALING", null)).not.toBe("");
      expect(render(locale, "EXPIRED")).not.toBe("");
    }
  });

  it("renders nothing for an active subscription", () => {
    expect(render("en", "ACTIVE")).toBe("");
  });
});

describe("client components", () => {
  it("never import server-only next-intl APIs", () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(tsx|ts)$/.test(entry.name)) {
          const src = fs.readFileSync(full, "utf8");
          if (/^\s*["']use client["']/m.test(src) && /from\s+["']next-intl\/server["']/.test(src)) offenders.push(full);
        }
      }
    };
    walk(path.join(__dirname, "..", "src"));
    expect(offenders).toEqual([]);
  });
});
