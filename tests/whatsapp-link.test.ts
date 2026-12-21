import { describe, expect, it } from "vitest";
import { signInInstructions, whatsappLink, whatsappNumber } from "@/lib/share/whatsapp";

describe("whatsapp links", () => {
  it("normalizes Egyptian and international numbers", () => {
    expect(whatsappNumber("01012345678")).toBe("201012345678");
    expect(whatsappNumber("+20 101 234 5678")).toBe("201012345678");
    expect(whatsappNumber("00201012345678")).toBe("201012345678");
    expect(whatsappNumber("٠١٠١٢٣٤٥٦٧٨")).toBe("201012345678");
    expect(whatsappNumber("123")).toBeNull();
    expect(whatsappNumber(null)).toBeNull();
  });
  it("builds a wa.me link with the encoded message", () => {
    expect(whatsappLink("01012345678", "أهلاً يا علي")).toBe(`https://wa.me/201012345678?text=${encodeURIComponent("أهلاً يا علي")}`);
    expect(whatsappLink(null, "hi")).toBe("https://wa.me/?text=hi");
  });
  it("never includes a password in the sign-in message", () => {
    const text = signInInstructions({ companyName: "Co", employeeName: "Ali", phone: "01012345678", appUrl: "https://x.test", arabic: true });
    expect(text).toContain("01012345678");
    expect(text).toContain("https://x.test/login");
    expect(text).toMatch(/بشكل منفصل/);
  });
});
