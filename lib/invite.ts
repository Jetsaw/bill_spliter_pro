import { randomBytes } from "crypto";

export function createInviteCode() {
  return randomBytes(6).toString("base64url").replace(/[-_]/g, "").slice(0, 9).toLowerCase();
}
