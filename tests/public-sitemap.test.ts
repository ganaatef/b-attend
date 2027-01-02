import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";

const origin = "https://teamlano.com";
const expectedPaths = ["/", "/features", "/pricing", "/contact", "/request-demo"];

describe("public marketing sitemap", () => {
  it("lists only the five public marketing pages on the canonical domain", () => {
    const xml = fs.readFileSync("public/sitemap.xml", "utf8");
    const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(urls).toEqual(expectedPaths.map((path) => origin + path));
    expect(fs.readFileSync("public/robots.txt", "utf8")).toMatch(/^Sitemap: https:\/\/teamlano\.com\/sitemap\.xml$/m);
  });

  it("allows anonymous crawlers to request sitemap.xml without a login redirect", async () => {
    const response = await proxy(new NextRequest(origin + "/sitemap.xml", {
      headers: { "x-forwarded-for": "192.0.2.60" },
    }));
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(response.headers.get("location")).toBeNull();
  });

  it("does not allow lookalike sitemap paths, tenant dashboards, or admin routes", async () => {
    for (const path of ["/sitemap.xml/private", "/dashboard", "/admin"]) {
      const response = await proxy(new NextRequest(origin + path, {
        headers: { "x-forwarded-for": "192.0.2.61" },
      }));
      expect(response.status).toBe(307);
      expect(new URL(response.headers.get("location")!).pathname).toBe("/login");
    }
  });
});
