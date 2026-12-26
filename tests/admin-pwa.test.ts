import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { proxy } from "@/proxy";

function read(path: string) {
  return readFileSync(new URL("../" + path, import.meta.url));
}

describe("independent, online-only platform admin PWA", () => {
  it("has a distinct installed identity and real PNG icons, with login in standalone scope", () => {
    const admin = JSON.parse(read("public/admin-pwa/manifest.webmanifest").toString());
    const staff = JSON.parse(read("public/app/manifest.json").toString());
    expect(admin.id).toBe("/admin");
    expect(admin.id).not.toBe(staff.id);
    expect(admin.start_url).toBe("/admin");
    // /login, /reset-password, etc. stay inside the standalone window.
    expect(admin.scope).toBe("/");
    expect(admin.display).toBe("standalone");
    for (const icon of admin.icons) {
      const file = read("public" + icon.src);
      expect(file.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
      const size = Number(icon.sizes.split("x")[0]);
      expect(file.readUInt32BE(16)).toBe(size);
      expect(file.readUInt32BE(20)).toBe(size);
      expect(file.equals(read("public/app/icons/icon-" + size + ".png"))).toBe(false);
    }
  });

  it("serves only public install assets while protecting admin dashboard", async () => {
    for (const path of ["/install-admin", "/admin-pwa/manifest.webmanifest", "/admin-pwa/sw.js", "/admin-pwa/icon-180.png", "/admin-pwa/icon-192.png", "/admin-pwa/icon-512.png"]) {
      const response = await proxy(new NextRequest("https://teamlano.example.com" + path));
      expect(response.status).toBe(200);
      expect(response.headers.get("x-middleware-next")).toBe("1");
    }
    for (const path of ["/admin", "/admin/tenants", "/admin-pwa/unknown"]) {
      const response = await proxy(new NextRequest("https://teamlano.example.com" + path));
      expect(response.status).toBe(307);
      expect(new URL(response.headers.get("location")!).pathname).toBe("/login");
    }
  });

  it("never reads or writes Cache Storage; server admin GET is network-only", () => {
    const listeners: Record<string, (event: any) => void> = {};
    const fetch = vi.fn(() => Promise.resolve({}));
    // No caches, indexedDB, or localStorage are provided. Any use throws.
    runInNewContext(read("public/admin-pwa/sw.js").toString(), {
      URL, fetch, self: {
        location: { origin: "https://teamlano.example.com" },
        addEventListener: (name: string, callback: (event: any) => void) => { listeners[name] = callback; },
      }
    });
    const respondWith = vi.fn();
    const dispatch = (path: string, method = "GET") => listeners.fetch({
      request: { url: new URL(path, "https://teamlano.example.com").href, method },
      respondWith,
    });
    dispatch("/admin/tenants");
    expect(fetch).toHaveBeenCalledWith(expect.objectContaining({ method: "GET" }), { cache: "no-store" });
    expect(respondWith).toHaveBeenCalledTimes(1);
    dispatch("/admin", "POST");
    dispatch("/app");
    dispatch("/api/mobile/me");
    dispatch("https://other.example.com/admin");
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(respondWith).toHaveBeenCalledTimes(1);
  });
});
