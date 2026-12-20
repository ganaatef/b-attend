export function isMobilePasswordPilotEnabled() {
  return process.env.MOBILE_PHONE_PASSWORD_PILOT === "true";
}

// bcrypt consumes at most 72 bytes. Reject longer new credentials rather than
// silently allowing two different inputs to represent the same password.
export function isValidMobilePilotPassword(value: string) {
  return value.length >= 6 && /\p{L}/u.test(value) && /[0-9]/.test(value) && Buffer.byteLength(value, "utf8") <= 72;
}

export function isValidMobilePilotTemporaryCode(value: string) {
  return /^[0-9]{6}$/.test(value) && !/^(.)\1{5}$/.test(value) &&
    !["123456", "654321", "012345", "000001", "112233", "121212"].includes(value);
}
