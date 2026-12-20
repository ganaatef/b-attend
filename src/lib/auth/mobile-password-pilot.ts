export function isMobilePasswordPilotEnabled() {
  return process.env.MOBILE_PHONE_PASSWORD_PILOT === "true";
}

// bcrypt consumes at most 72 bytes. Reject longer new credentials rather than
// silently allowing two different inputs to represent the same password.
export function isValidMobilePilotPassword(value: string) {
  return value.length >= 12 && /[0-9]/.test(value) && Buffer.byteLength(value, "utf8") <= 72;
}
