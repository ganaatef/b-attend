import { describe, expect, it } from "vitest";
import { isValidLatLng, parseLocationInput } from "@/lib/geo/parse-location";

describe("parseLocationInput", () => {
  it("reads plain 'lat, lng' text", () => {
    expect(parseLocationInput("30.0254, 31.4913")).toEqual({ ok: true, latitude: 30.0254, longitude: 31.4913 });
    expect(parseLocationInput(" 30.0254,31.4913 ")).toEqual({ ok: true, latitude: 30.0254, longitude: 31.4913 });
  });

  it("prefers the place pin over the map viewport in a /place/ link", () => {
    const url =
      "https://www.google.com/maps/place/Some+Restaurant/@30.0300,31.4800,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d30.0254!4d31.4913!16s";
    expect(parseLocationInput(url)).toEqual({ ok: true, latitude: 30.0254, longitude: 31.4913 });
  });

  it("reads the map viewport when there is no place pin", () => {
    expect(parseLocationInput("https://www.google.com/maps/@30.0444,31.2357,15z")).toEqual({
      ok: true,
      latitude: 30.0444,
      longitude: 31.2357,
    });
  });

  it("reads q=, query=, ll= and encoded commas", () => {
    expect(parseLocationInput("https://maps.google.com/?q=30.0444,31.2357")).toMatchObject({ ok: true, latitude: 30.0444 });
    expect(parseLocationInput("https://www.google.com/maps/search/?api=1&query=30.0444%2C31.2357")).toMatchObject({
      ok: true,
      longitude: 31.2357,
    });
    expect(parseLocationInput("https://maps.google.com/maps?ll=-33.8688,151.2093&z=14")).toMatchObject({
      ok: true,
      latitude: -33.8688,
      longitude: 151.2093,
    });
  });

  it("asks for the full link when given a short share link", () => {
    expect(parseLocationInput("https://maps.app.goo.gl/AbCdEf123")).toEqual({ ok: false, reason: "short_link" });
    expect(parseLocationInput("https://goo.gl/maps/xyz")).toEqual({ ok: false, reason: "short_link" });
  });

  it("rejects empty, unrelated and out-of-range input", () => {
    expect(parseLocationInput("")).toEqual({ ok: false, reason: "empty" });
    expect(parseLocationInput("New Cairo, 5th Settlement")).toEqual({ ok: false, reason: "not_found" });
    expect(parseLocationInput("95.1, 31.2")).toEqual({ ok: false, reason: "out_of_range" });
    expect(parseLocationInput("0, 0")).toEqual({ ok: false, reason: "out_of_range" });
  });
});

describe("isValidLatLng", () => {
  it("accepts real coordinates and rejects impossible ones", () => {
    expect(isValidLatLng(30.0254, 31.4913)).toBe(true);
    expect(isValidLatLng(91, 0)).toBe(false);
    expect(isValidLatLng(10, 181)).toBe(false);
    expect(isValidLatLng(Number.NaN, 31)).toBe(false);
  });
});
