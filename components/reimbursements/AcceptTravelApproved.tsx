"use client";

import { useActionState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

import {
  acceptTravelApprovedApplications,
  type AcceptTravelState,
} from "@/app/(dashboard)/reimbursements/actions";
import { Button } from "@/components/ui/button";

export default function AcceptTravelApproved({ count }: { count: number }) {
  const router = useRouter();
  const refreshed = useRef<AcceptTravelState>(null);
  const [state, action, pending] = useActionState<AcceptTravelState, FormData>(
    acceptTravelApprovedApplications,
    null,
  );

  useEffect(() => {
    if (!state?.ok || refreshed.current === state) return;
    refreshed.current = state;
    router.refresh();
  }, [state, router]);

  if (count === 0 && !state?.ok) return null;

  const noun = count === 1 ? "application" : "applications";

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/5 px-4 py-3">
      <div className="min-w-0 text-sm">
        {count > 0 && (
          <p>
            {count} approved for travel {count === 1 ? "does" : "do"} not have an accepted
            application yet.
          </p>
        )}
        {state?.ok && (
          <p>
            Accepted {state.accepted} {state.accepted === 1 ? "application" : "applications"}.
            No emails were sent.
          </p>
        )}
        {state && !state.ok && <p className="text-destructive">{state.error}</p>}
      </div>
      {count > 0 && (
        <form
          action={action}
          onSubmit={(event) => {
            const ok = window.confirm(
              `Accept ${count} ${noun}? This only marks them accepted. No emails are sent. Anyone already accepted is skipped.`,
            );
            if (!ok) event.preventDefault();
          }}
        >
          <Button type="submit" disabled={pending}>
            {pending ? "Accepting…" : `Accept ${count}`}
          </Button>
        </form>
      )}
    </div>
  );
}
