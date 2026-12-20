import { describe, expect, it, vi } from "vitest";
import { isAllowedMapsUrl, resolveMapsLink } from "@/lib/geo/resolve-maps-link";

function redirect(location: string) {
  return new Response(null, { status: 302, headers: { location } });
}

describe("isAllowedMapsUrl", () => {
  it("accepts Google Maps share hosts only", () => {
    expect(isAllowedMapsUrl("https://maps.app.goo.gl/abc123")).not.toBeNull();
    expect(isAllowedMapsUrl("https://goo.gl/maps/abc")).not.toBeNull();
    expect(isAllowedMapsUrl("https://goo.gl/other")).toBeNull();
    expect(isAllowedMapsUrl("https://evil.example/maps")).toBeNull();
    expect(isAllowedMapsUrl("http://127.0.0.1/")).toBeNull();
    expect(isAllowedMapsUrl("https://maps.app.goo.gl:8443/x")).toBeNull();
    expect(isAllowedMapsUrl("https://user@maps.app.goo.gl/x")).toBeNull();
  });
});

describe("resolveMapsLink", () => {
  it("reads full links without any request", async () => {
    const fetchImpl = vi.fn();
    const result = await resolveMapsLink("https://www.google.com/maps/@30.0254,31.4913,17z", fetchImpl);
    expect(result).toEqual({ ok: true, latitude: 30.0254, longitude: 31.4913 });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("follows a short link redirect to the coordinates", async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(
      redirect("https://www.google.com/maps/place/Branch/@30.02,31.49,17z/data=!3d30.0254!4d31.4913"),
    );
    const result = await resolveMapsLink("https://maps.app.goo.gl/abc123", fetchImpl);
    expect(result).toEqual({ ok: true, latitude: 30.0254, longitude: 31.4913 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("refuses to follow a redirect to another host", async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(redirect("https://evil.example/@30.1,31.2"));
    const result = await resolveMapsLink("https://maps.app.goo.gl/abc123", fetchImpl);
    expect(result.ok).toBe(false);
  });

  it("reads coordinates from the page when the address has none", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(redirect("https://www.google.com/maps/place/Some+Cafe"))
      .mockResolvedValueOnce(new Response('<html>...center=30.0254%2C31.4913&zoom=17...</html>', { status: 200 }));
    const result = await resolveMapsLink("https://maps.app.goo.gl/abc123", fetchImpl);
    expect(result).toEqual({ ok: true, latitude: 30.0254, longitude: 31.4913 });
  });

  it("gives up after too many redirects", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(redirect("https://maps.app.goo.gl/loop"));
    const result = await resolveMapsLink("https://maps.app.goo.gl/abc123", fetchImpl);
    expect(result.ok).toBe(false);
    expect(fetchImpl.mock.calls.length).toBeLessThanOrEqual(6);
  });
});
