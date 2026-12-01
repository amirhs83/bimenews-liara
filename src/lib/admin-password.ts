import { createHash, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";

const DUMMY_HASH = "$2b$12$BQQNTN5pQvLq87RPLWkMI.AevlWanrxiKosppMObU.F0iAAaswex6";

/** Server-side password verification only; never updates or creates an account. */
export async function verifyAdminPassword(
  email: string,
  password: string,
  passwordHash: string | null,
  config: { email?: string; password?: string } = {
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD,
  }
): Promise<boolean> {
  // Keep the bcrypt work for every attempt, including unknown accounts.
  const storedPasswordOk = await bcrypt.compare(password, passwordHash ?? DUMMY_HASH);
  const managedAccount = config.email?.trim().toLowerCase();
  if (managedAccount && email.trim().toLowerCase() === managedAccount && config.password !== undefined) {
    // Empty configuration must fail closed. Never fall back to the old password.
    if (!config.password || !passwordHash) return false;
    // Equal-sized digests allow constant-time comparison regardless of password length.
    return timingSafeEqual(
      createHash("sha256").update(password).digest(),
      createHash("sha256").update(config.password).digest()
    );
  }
  return passwordHash !== null && storedPasswordOk;
}
