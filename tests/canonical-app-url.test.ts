import { afterEach, describe, expect, it, vi } from "vitest";
import { canonicalAppUrl } from "@/lib/app-url";
import { buildInvitationUrl } from "@/lib/auth/invitation-token";

afterEach(() => vi.unstubAllEnvs());

describe("canonical public links", () => {
  it("prefers the production public URL, preserving old APP_URL for preview", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://teamlano.com/");
    vi.stubEnv("APP_URL", "https://b-attend.vercel.app");
    expect(canonicalAppUrl()).toBe("https://teamlano.com");
    expect(buildInvitationUrl("token/test")).toBe("https://teamlano.com/accept-invite?token=token%2Ftest");
  });
  it("falls back to APP_URL when NEXT_PUBLIC_APP_URL is absent", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "");
    vi.stubEnv("APP_URL", "https://preview.example.com/");
    expect(canonicalAppUrl()).toBe("https://preview.example.com");
  });
  it("uses explicit mobile request origin or local development fallback if neither is set", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "");
    vi.stubEnv("APP_URL", "");
    expect(canonicalAppUrl("https://origin.example.com/")).toBe("https://origin.example.com");
    expect(canonicalAppUrl()).toBe("http://localhost:3000");
  });
});
