import { createElement as h } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({ previewAnnouncement: vi.fn(), sendAnnouncement: vi.fn() }));
vi.mock("@/app/announcement-actions", () => actions);
import { AnnouncementComposer } from "@/components/notifications/AnnouncementComposer";

describe("announcement greeting template", () => {
  it.each(["tenant", "platform"] as const)("renders an editable Arabic and English template without a send action: %s", (kind) => {
    const ar = renderToString(h(AnnouncementComposer, { kind, locale: "ar", options: [{ id: "one", name: "فرع تجريبي" }] }));
    const en = renderToString(h(AnnouncementComposer, { kind, locale: "en", options: [] }));
    expect(ar).toMatch(/<button type="button"[^>]*>قالب تهنئة بالسنة الجديدة<\/button>/);
    expect(en).toMatch(/<button type="button"[^>]*>New Year greeting template<\/button>/);
    expect(ar).toContain("لا يُرسل تلقائيًا");
    expect(en).toContain("Nothing is sent automatically");
    expect(ar).toContain("معاينة الجمهور");
    expect(en).toContain("Preview audience");
    expect(actions.previewAnnouncement).not.toHaveBeenCalled();
    expect(actions.sendAnnouncement).not.toHaveBeenCalled();
  });
});
