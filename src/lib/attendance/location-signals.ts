import type { MockLocationRisk } from "@/lib/attendance/trust-engine";

/**
 * Location signals reported by the native B-Attend Staff app alongside a punch.
 *
 * `isMocked` comes from the Android location stack (Location.isMock /
 * isFromMockProvider via geolocator's Position.isMocked). It is a client-side
 * observation, so it is weighted asymmetrically:
 *
 * - `true` is always believed. A client has no reason to falsely accuse
 *   itself, so a self-reported mock location becomes HIGH risk, which the
 *   Attendance Trust Engine treats as a critical signal.
 * - `false` is only believed when the same request carries a provider-verified
 *   genuine app on a genuine device (e.g. Google Play Integrity
 *   `deviceTrusted === true`). A tampered client could otherwise simply send
 *   `false`.
 * - In every other case the value the verification provider returned (usually
 *   `null`, i.e. unknown) is kept unchanged.
 */
export interface MobileLocationSignals {
  isMocked: boolean;
}

export interface ResolveMockLocationRiskInput {
  /** What the verification provider reported, if anything. */
  providerMockLocationRisk: MockLocationRisk | null | undefined;
  /** Provider-verified device/app integrity; null when no provider verdict exists. */
  deviceTrusted: boolean | null | undefined;
  /** Client-reported signals; undefined when an older app omits them. */
  locationSignals: MobileLocationSignals | null | undefined;
}

export function resolveMockLocationRisk(input: ResolveMockLocationRiskInput): MockLocationRisk | null {
  const providerRisk = input.providerMockLocationRisk ?? null;
  const signals = input.locationSignals;

  if (signals?.isMocked === true) return "HIGH";

  if (signals?.isMocked === false && input.deviceTrusted === true) {
    // A server-verifiable provider signal, when present, is more authoritative
    // than the client's own observation.
    return providerRisk ?? "NONE";
  }

  return providerRisk;
}
