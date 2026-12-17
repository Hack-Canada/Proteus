"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

type GrantResult = {
  accepted: { email: string; name: string; emailed: boolean }[];
  alreadyAccepted: string[];
  noAccount: string[];
  invalid: string[];
  emailNote: string | null;
};

function EmailList({ title, emails }: { title: string; emails: string[] }) {
  if (emails.length === 0) return null;
  return (
    <div className="space-y-1">
      <p className="text-sm font-medium">
        {title} ({emails.length})
      </p>
      <ul className="max-h-28 overflow-y-auto text-sm text-muted-foreground">
        {emails.map((email) => (
          <li key={email}>{email}</li>
        ))}
      </ul>
    </div>
  );
}

export function GrantAcceptanceButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [emails, setEmails] = useState("");
  const [reason, setReason] = useState<"referral" | "ctf">("referral");
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<GrantResult | null>(null);

  function close(next: boolean) {
    setOpen(next);
    if (!next) setResult(null);
  }

  async function submit() {
    setPending(true);
    try {
      const response = await fetch("/api/acceptance-grants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emails, reason }),
      });
      const body = (await response.json()) as {
        success: boolean;
        message: string;
        data?: GrantResult;
      };
      if (!body.success) {
        toast.error(body.message);
        if (body.data) setResult(body.data);
        return;
      }
      setResult(body.data ?? null);
      toast.success(body.message);
      router.refresh();
    } catch {
      toast.error("Failed to grant acceptance.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <div className="rounded-xl border bg-card p-6 shadow-sm">
        <h3 className="text-lg font-semibold text-foreground">Grant acceptance</h3>
        <p className="mt-2 text-sm text-muted-foreground">
          Accept referrals and CTF finishers by email, including people who have
          not applied.
        </p>
        <Button type="button" className="mt-4 w-full" onClick={() => setOpen(true)}>
          Grant acceptance
        </Button>
      </div>
      <Dialog open={open} onOpenChange={close}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Grant acceptance</DialogTitle>
            <DialogDescription>
              Referrals and CTF finishers are accepted even without an application.
              Anyone who already has an account is accepted now, including people
              who were rejected, waitlisted, or cancelled. Emails with no account
              are accepted when they sign up.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="grant-reason">Reason</Label>
              <Select
                value={reason}
                onValueChange={(value) => setReason(value === "ctf" ? "ctf" : "referral")}
              >
                <SelectTrigger id="grant-reason">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="referral">Referral</SelectItem>
                  <SelectItem value="ctf">CTF</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="grant-emails">Emails</Label>
              <Textarea
                id="grant-emails"
                value={emails}
                onChange={(event) => setEmails(event.target.value)}
                placeholder={"one@email.com\nanother@email.com"}
                rows={8}
              />
            </div>
            {result && (
              <div className="space-y-3 rounded-md border p-3">
                <EmailList
                  title="Accepted now"
                  emails={result.accepted.map((row) => row.email)}
                />
                <EmailList title="Already accepted" emails={result.alreadyAccepted} />
                <EmailList title="No account yet" emails={result.noAccount} />
                <EmailList title="Skipped" emails={result.invalid} />
                {result.emailNote && (
                  <p className="text-sm text-muted-foreground">{result.emailNote}</p>
                )}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => close(false)}>
              Close
            </Button>
            <Button type="button" onClick={submit} disabled={pending || emails.trim() === ""}>
              {pending && <Loader2 className="animate-spin" />}
              Grant
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
