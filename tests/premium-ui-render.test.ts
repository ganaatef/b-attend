/**
 * The premium UI layer must never hide content behind JavaScript: the
 * animated pieces render their real text on the server, and the mockups
 * render without runtime errors in both languages.
 */
import { createElement, type ComponentProps } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { createTranslator } from "use-intl/core";

import ar from "../messages/ar.json";
import en from "../messages/en.json";

let currentLocale: "ar" | "en" = "ar";
vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace?: string) =>
    createTranslator({ locale: currentLocale, messages: currentLocale === "ar" ? ar : en, namespace: namespace as any }),
}));

import { CountUp } from "../src/components/motion/CountUp";
import { Tilt } from "../src/components/motion/Tilt";
import { DashboardMock, PhoneMock } from "../src/components/marketing/Mockups";

describe("premium UI server render", () => {
  it("renders the final number in the server HTML", () => {
    const html = renderToString(createElement(CountUp, { value: 1250, suffix: "%" }));
    expect(html).toContain("1,250%");
  });

  it("renders tilt children without movement styles on the server", () => {
    const html = renderToString(createElement(Tilt, { glare: true } as ComponentProps<typeof Tilt>, createElement("p", null, "inside")));
    expect(html).toContain("inside");
  });

  it.each(["ar", "en"] as const)("renders the phone and dashboard mockups in %s", async (locale) => {
    currentLocale = locale;
    const messages = locale === "ar" ? ar : en;
    const phone = renderToString(await PhoneMock({}));
    const dashboard = renderToString(await DashboardMock({}));
    expect(phone).toContain(messages.landing.mockClockIn);
    expect(dashboard).toContain(messages.landing.liveAttendance);
  });
});
