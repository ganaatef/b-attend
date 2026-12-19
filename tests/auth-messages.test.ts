import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  AUTH_ERROR_MESSAGES_EN,
  AUTH_NOTICE_MESSAGES_EN,
  authFailure,
  issueCode,
} from "@/lib/auth/auth-errors";
import { PASSWORD_MIN_LENGTH, checkPasswordPolicy, newPasswordSchema } from "@/lib/auth/password-policy";

const en = JSON.parse(readFileSync(resolve("messages/en.json"), "utf8"));
const ar = JSON.parse(readFileSync(resolve("messages/ar.json"), "utf8"));

describe("shared password rule", () => {
  it("requires 10 characters with a letter and a digit", () => {
    expect(PASSWORD_MIN_LENGTH).toBe(10);
    expect(checkPasswordPolicy("abc12345")).toBe("PASSWORD_TOO_SHORT"); // 8: the old sign-up/reset minimum
    expect(checkPasswordPolicy("abcdefghij")).toBe("PASSWORD_NEEDS_DIGIT");
    expect(checkPasswordPolicy("1234567890")).toBe("PASSWORD_NEEDS_LETTER");
    expect(checkPasswordPolicy("abcdefghi1")).toBeNull(); // 10: accepted (invitations used to need 12)
    expect(checkPasswordPolicy("x".repeat(128) + "1")).toBe("PASSWORD_TOO_LONG");
  });

  it("accepts Arabic letters and Arabic-Indic digits", () => {
    expect(checkPasswordPolicy("كلمةمرورقوية٣")).toBeNull();
    expect(checkPasswordPolicy("كلمةمرورقوية1")).toBeNull();
  });

  it("reports the rule broken as the zod issue message", () => {
    const result = newPasswordSchema.safeParse("short1");
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0]?.message).toBe("PASSWORD_TOO_SHORT");
    expect(newPasswordSchema.safeParse("long-enough-1").success).toBe(true);
  });

  it("shows the same rule text in both languages", () => {
    expect(en.auth.passwordRule).toMatch(/10/);
    expect(ar.auth.passwordRule).toMatch(/10/);
  });
});

describe("auth error codes", () => {
  it("has an English and an Arabic translation for every code", () => {
    for (const code of Object.keys(AUTH_ERROR_MESSAGES_EN)) {
      expect(en.auth.errors[code], `en auth.errors.${code}`).toBeTruthy();
      expect(ar.auth.errors[code], `ar auth.errors.${code}`).toBeTruthy();
      expect(ar.auth.errors[code]).not.toBe(en.auth.errors[code]);
    }
    for (const code of Object.keys(AUTH_NOTICE_MESSAGES_EN)) {
      expect(en.auth.notices[code]).toBeTruthy();
      expect(ar.auth.notices[code]).toBeTruthy();
    }
  });

  it("maps zod messages to codes with a fallback", () => {
    expect(issueCode("INVALID_EMAIL")).toBe("INVALID_EMAIL");
    expect(issueCode("Some English text")).toBe("INVALID_INPUT");
    expect(issueCode(undefined, "INVITE_INVALID")).toBe("INVITE_INVALID");
    expect(authFailure("INVALID_CREDENTIALS")).toEqual({
      ok: false,
      errorCode: "INVALID_CREDENTIALS",
      error: AUTH_ERROR_MESSAGES_EN.INVALID_CREDENTIALS,
    });
  });
});
