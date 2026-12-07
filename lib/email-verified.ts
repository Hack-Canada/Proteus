import { isNotNull, isNull } from "drizzle-orm";
import { users } from "@/lib/db/schema";

export function emailVerifiedParam(
  value: string | string[] | undefined,
) {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw === "yes" || raw === "no" ? raw : undefined;
}

/** "yes" = verified, "no" = not verified. Anything else applies no filter. */
export function emailVerifiedWhere(value: string | undefined) {
  if (value === "yes") return isNotNull(users.emailVerified);
  if (value === "no") return isNull(users.emailVerified);
  return undefined;
}
