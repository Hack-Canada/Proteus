import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { userBalance, walletPasses } from "@/lib/db/schema";

type PassBody = { headerFields?: { label?: string; value?: string }[] };

async function call(path: string, init?: { method: string; body: string }) {
  const response = await fetch(`https://api.walletwallet.dev/api/passes/${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${process.env.WALLETWALLET_API_KEY}`,
      "Content-Type": "application/json",
    },
  });
  if (!response.ok) throw new Error(`WalletWallet HTTP ${response.status}`);
  return response.json();
}

async function readPoints(userId: string) {
  const [row] = await db
    .select({ points: userBalance.points })
    .from(userBalance)
    .where(eq(userBalance.userId, userId));
  return row?.points ?? 0;
}

/**
 * Updates POINTS on the front of an issued wallet pass. Call after the change commits.
 * The portal builds the pass and adds the field (lib/wallet/pass.ts); the label and
 * format here must match it. Passes without the field are left alone.
 */
export async function syncWalletPoints(userId: string) {
  try {
    const [pass] = await db
      .select()
      .from(walletPasses)
      .where(eq(walletPasses.userId, userId));
    if (pass?.status !== "issued" || !pass.serialNumber) return;
    if (!process.env.WALLETWALLET_API_KEY) {
      throw new Error("Missing WALLETWALLET_API_KEY");
    }

    const serial = encodeURIComponent(pass.serialNumber);
    let points: number;
    // Re-check after sending so overlapping updates can't leave an old balance.
    do {
      const { body } = (await call(`${serial}/body`)) as { body?: PassBody };
      if (!body?.headerFields?.some((field) => field.label === "POINTS")) return;
      points = await readPoints(userId);
      const value = String(points);
      await call(serial, {
        method: "PUT",
        body: JSON.stringify({
          ...body,
          headerFields: body.headerFields.map((field) =>
            field.label === "POINTS" ? { ...field, value } : field,
          ),
        }),
      });
    } while ((await readPoints(userId)) !== points);
  } catch (error) {
    console.error("Wallet points update failed:", error);
  }
}
