import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

/** Format: scrypt:<salt hex>:<64 byte derived key hex> */
export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}
export function verifyPassword(password: string, stored: string) {
  const parts = stored.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt" || !/^[0-9a-f]{32}$/.test(parts[1]) || !/^[0-9a-f]{128}$/.test(parts[2])) return false;
  const expected = Buffer.from(parts[2], "hex");
  const provided = scryptSync(password, parts[1], expected.length);
  return timingSafeEqual(expected, provided);
}
