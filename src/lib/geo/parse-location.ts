/**
 * Turns what a branch owner can copy from Google Maps into coordinates:
 * a full Google Maps link, or plain "lat, lng" text.
 *
 * Short share links (maps.app.goo.gl, goo.gl/maps) hide the coordinates
 * behind a redirect, so they cannot be read here; the caller should ask
 * the owner to open the link and copy the full address, or use the
 * "current location" button while standing in the branch.
 */

export type ParsedLocation =
  | { ok: true; latitude: number; longitude: number }
  | { ok: false; reason: "empty" | "short_link" | "not_found" | "out_of_range" };

const NUM = String.raw`(-?\d{1,3}(?:\.\d+)?)`;

const PATTERNS: RegExp[] = [
  // Place pin inside a /place/ link: !3d<lat>!4d<lng> (most precise, check first)
  new RegExp(String.raw`!3d${NUM}!4d${NUM}`),
  // Query parameters: ?q=lat,lng  &query=  &ll=  &destination=  &center=
  new RegExp(String.raw`[?&](?:q|query|ll|destination|center|daddr)=(?:loc:)?${NUM}\s*(?:,|%2C)\s*${NUM}`, "i"),
  // Map viewport: /@lat,lng,17z
  new RegExp(String.raw`@${NUM},${NUM}`),
  // Plain text: "30.0254, 31.4913"
  new RegExp(String.raw`^\s*${NUM}\s*,\s*${NUM}\s*$`),
];

export function isValidLatLng(latitude: number, longitude: number): boolean {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180 &&
    !(latitude === 0 && longitude === 0)
  );
}

export function parseLocationInput(raw: string): ParsedLocation {
  const input = (raw ?? "").trim();
  if (!input) return { ok: false, reason: "empty" };

  if (/(^|\/\/|\.)(maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(input)) {
    return { ok: false, reason: "short_link" };
  }

  for (const pattern of PATTERNS) {
    const match = input.match(pattern);
    if (!match) continue;
    const latitude = Number(match[1]);
    const longitude = Number(match[2]);
    if (!isValidLatLng(latitude, longitude)) return { ok: false, reason: "out_of_range" };
    return { ok: true, latitude, longitude };
  }

  return { ok: false, reason: "not_found" };
}
