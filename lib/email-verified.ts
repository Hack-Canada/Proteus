import { and, isNotNull, isNull, or, sql } from "drizzle-orm";
import { users } from "@/lib/db/schema";

const OAUTH_PROVIDERS = ["google", "github"] as const;

export function countsAsEmailVerified(
  emailVerified: Date | string | null | undefined,
  providers: string[] = [],
) {
  if (emailVerified) return true;
  return providers.some((provider) =>
    (OAUTH_PROVIDERS as readonly string[]).includes(provider),
  );
}

function selfCheck() {
  if (!countsAsEmailVerified(new Date(), [])) throw new Error("timestamp");
  if (!countsAsEmailVerified(null, ["google"])) throw new Error("google");
  if (!countsAsEmailVerified(null, ["github"])) throw new Error("github");
  if (countsAsEmailVerified(null, [])) throw new Error("missing");
  if (countsAsEmailVerified(null, ["credentials"])) throw new Error("password");
}
selfCheck();

const providerList = OAUTH_PROVIDERS.map((provider) => `'${provider}'`).join(", ");

function hasOauthAccount() {
  return sql`EXISTS (
    SELECT 1 FROM "account"
    WHERE "account"."userId" = ${users.id}
      AND "account".provider IN (${sql.raw(providerList)})
  )`;
}

export function emailVerifiedParam(
  value: string | string[] | undefined,
) {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw === "yes" || raw === "no" ? raw : undefined;
}

/** "yes" = verified, "no" = not verified. Anything else applies no filter.
 *  Google and GitHub sign-in counts as verified even when emailVerified is null.
 */
export function emailVerifiedWhere(value: string | undefined) {
  if (value === "yes") return or(isNotNull(users.emailVerified), hasOauthAccount())!;
  if (value === "no") {
    return and(
      isNull(users.emailVerified),
      sql`NOT EXISTS (
        SELECT 1 FROM "account"
        WHERE "account"."userId" = ${users.id}
          AND "account".provider IN (${sql.raw(providerList)})
      )`,
    )!;
  }
  return undefined;
}
