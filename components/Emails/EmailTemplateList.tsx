"use client";

import { useCallback, useEffect, useState, useTransition, type ReactNode } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { Check, Eye, Loader2, Mail, Pencil, Send, Settings, X } from "lucide-react";
import { applyEmailTokens } from "@/lib/emails/template-tokens";
import { EmailTokenLegend } from "@/components/Emails/EmailTokenLegend";
import { EMAIL_TEMPLATES } from "@/lib/validations/campaign";

const TEMPLATES = EMAIL_TEMPLATES.filter((template) => template.id !== "custom");

type PendingChange = {
  id: string;
  subject: string;
  html: string;
  proposedById: string;
  proposedByName: string;
  createdAt: string;
};

type TemplateRow = {
  id: string;
  subject: string;
  live: boolean;
  pending: PendingChange | null;
};

type EmailTemplateListProps = {
  adminUserId: string;
};

const EmailTemplateList = ({ adminUserId }: EmailTemplateListProps) => {
  const [rows, setRows] = useState<TemplateRow[]>([]);
  const [previewName, setPreviewName] = useState("Alex Johnson");
  const [previewUserId, setPreviewUserId] = useState(adminUserId);
  const [testEmail, setTestEmail] = useState("");
  const [sendingTemplate, setSendingTemplate] = useState<string | null>(null);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [previewTemplate, setPreviewTemplate] = useState<string | null>(null);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftSubject, setDraftSubject] = useState("");
  const [draftHtml, setDraftHtml] = useState("");
  const [draftLoading, setDraftLoading] = useState(false);
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [reviewView, setReviewView] = useState<"preview" | "html" | "code">("preview");
  const [reviewBefore, setReviewBefore] = useState<{ subject: string; html: string } | null>(null);
  const [reviewBeforeLoading, setReviewBeforeLoading] = useState(false);
  const [isPending, startTransition] = useTransition();

  const loadRows = useCallback(async () => {
    const res = await fetch("/api/email-templates");
    const data = await res.json();
    if (data.success) setRows(data.data);
  }, []);

  useEffect(() => {
    loadRows().catch(() => toast.error("Failed to load template status"));
  }, [loadRows]);

  useEffect(() => {
    if (!reviewId) {
      setReviewBefore(null);
      setReviewView("preview");
      return;
    }
    let cancelled = false;
    setReviewBeforeLoading(true);
    fetch(`/api/email-templates/${reviewId}`)
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        if (!data.success) {
          setReviewBefore(null);
          toast.error(data.message || "Could not load the current template");
          return;
        }
        setReviewBefore({ subject: data.data.subject, html: data.data.html });
      })
      .catch(() => {
        if (!cancelled) toast.error("Could not load the current template");
      })
      .finally(() => {
        if (!cancelled) setReviewBeforeLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reviewId]);

  const rowFor = (id: string) => rows.find((row) => row.id === id);
  const metaFor = (id: string) => TEMPLATES.find((template) => template.id === id);

  const handlePreview = async (templateId: string) => {
    setIsPreviewLoading(true);
    setPreviewTemplate(templateId);

    try {
      const params = new URLSearchParams({
        template: templateId,
        name: previewName,
        userId: previewUserId,
      });
      const res = await fetch(`/api/preview-email?${params}`);
      const data = await res.json();
      if (!res.ok || !data.success || !data.data) {
        toast.error(data.message || "Failed to load preview");
        setPreviewTemplate(null);
        return;
      }
      setPreviewHtml(data.data);
    } catch {
      toast.error("Failed to load preview");
      setPreviewTemplate(null);
    } finally {
      setIsPreviewLoading(false);
    }
  };

  const openEditor = async (templateId: string) => {
    setEditingId(templateId);
    setDraftLoading(true);
    setDraftSubject("");
    setDraftHtml("");
    try {
      const res = await fetch(`/api/email-templates/${templateId}`);
      const data = await res.json();
      if (!data.success) {
        toast.error(data.message || "Failed to load template");
        setEditingId(null);
        return;
      }
      setDraftSubject(data.data.subject);
      setDraftHtml(data.data.html);
    } catch {
      toast.error("Failed to load template");
      setEditingId(null);
    } finally {
      setDraftLoading(false);
    }
  };

  const submitDraft = () => {
    if (!editingId) return;
    startTransition(async () => {
      const res = await fetch("/api/email-templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateId: editingId,
          subject: draftSubject,
          html: draftHtml,
        }),
      });
      const data = await res.json();
      if (!data.success) {
        toast.error(data.message || "Could not save");
        return;
      }
      toast.success(data.message);
      setEditingId(null);
      await loadRows();
    });
  };

  const review = (templateId: string, action: "approve" | "reject" | "withdraw") => {
    startTransition(async () => {
      const res = await fetch(`/api/email-templates/${templateId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!data.success) {
        toast.error(data.message || "Could not update the template");
        return;
      }
      toast.success(data.message);
      setReviewId(null);
      await loadRows();
    });
  };

  const handleSendTest = (templateId: string) => {
    if (!testEmail) {
      toast.error("Please enter a recipient email address.");
      return;
    }

    setSendingTemplate(templateId);
    startTransition(async () => {
      try {
        const res = await fetch("/api/send-test-email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            template: templateId,
            recipientEmail: testEmail,
            name: previewName,
            userId: previewUserId,
          }),
        });
        const data = await res.json();
        if (data.success) toast.success(data.message);
        else toast.error(data.message);
      } catch {
        toast.error("Failed to send test email.");
      } finally {
        setSendingTemplate(null);
      }
    });
  };

  const currentPreview = metaFor(previewTemplate ?? "");
  const previewSubject = previewTemplate ? rowFor(previewTemplate)?.subject : undefined;
  const editingMeta = editingId ? metaFor(editingId) : undefined;
  const reviewRow = reviewId ? rowFor(reviewId) : undefined;
  const reviewPending = reviewRow?.pending;
  const filledDraft = applyEmailTokens(draftHtml, previewName, previewUserId);
  const filledDraftSubject = applyEmailTokens(draftSubject, previewName, previewUserId);
  const filledReview = reviewPending
    ? applyEmailTokens(reviewPending.html, previewName, previewUserId)
    : "";
  const filledReviewSubject = reviewPending
    ? applyEmailTokens(reviewPending.subject, previewName, previewUserId)
    : "";
  const filledBefore = reviewBefore
    ? applyEmailTokens(reviewBefore.html, previewName, previewUserId)
    : "";
  const filledPreviewSubject = applyEmailTokens(
    previewSubject || currentPreview?.subject || "",
    previewName,
    previewUserId,
  );

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Settings className="size-5" />
            Preview Settings
          </CardTitle>
          <CardDescription>
            These values fill the tokens below. The user ID is also used for QR codes.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <EmailTokenLegend />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="preview-name">Recipient Name</Label>
            <Input
              id="preview-name"
              type="text"
              placeholder="Alex Johnson"
              value={previewName}
              onChange={(e) => setPreviewName(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="preview-user-id">User ID (for QR codes)</Label>
            <Input
              id="preview-user-id"
              type="text"
              placeholder="user-id"
              value={previewUserId}
              onChange={(e) => setPreviewUserId(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="test-email">Send To Email</Label>
            <Input
              id="test-email"
              type="email"
              placeholder="test@example.com"
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
            />
          </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Mail className="size-5" />
            Email Templates
          </CardTitle>
          <CardDescription>
            Edits are saved in the database and stay pending until a different
            admin approves them. Preview shows the version that sends today.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {TEMPLATES.map((template) => {
              const row = rowFor(template.id);
              const pending = row?.pending;
              const mine = pending?.proposedById === adminUserId;
              return (
                <Card key={template.id} className="flex flex-col">
                  <CardHeader className="flex-1 pb-2">
                    <CardTitle className="text-base">{template.name}</CardTitle>
                    <CardDescription className="text-sm">
                      {template.description}
                    </CardDescription>
                    <p className="mt-2 truncate text-xs text-muted-foreground">
                      <span className="font-medium">Subject:</span>{" "}
                      {row?.subject || template.subject}
                    </p>
                    {row?.live && (
                      <p className="text-xs text-muted-foreground">Saved override is live.</p>
                    )}
                    {pending && (
                      <p className="text-xs text-amber-700 dark:text-amber-300">
                        {mine
                          ? "Waiting for another admin."
                          : `${pending.proposedByName} submitted a change.`}
                      </p>
                    )}
                  </CardHeader>
                  <CardContent className="flex flex-wrap gap-2 pt-0">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handlePreview(template.id)}
                    >
                      <Eye className="mr-2 size-4" />
                      Preview
                    </Button>
                    {(!pending || mine) && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openEditor(template.id)}
                      >
                        <Pencil className="mr-2 size-4" />
                        Edit
                      </Button>
                    )}
                    {pending && !mine && (
                      <Button size="sm" onClick={() => setReviewId(template.id)}>
                        Review
                      </Button>
                    )}
                    {pending && mine && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isPending}
                        onClick={() => review(template.id, "withdraw")}
                      >
                        Withdraw
                      </Button>
                    )}
                    <Button
                      variant="default"
                      size="sm"
                      disabled={isPending || !testEmail}
                      onClick={() => handleSendTest(template.id)}
                    >
                      {sendingTemplate === template.id && isPending ? (
                        <Loader2 className="mr-2 size-4 animate-spin" />
                      ) : (
                        <Send className="mr-2 size-4" />
                      )}
                      Send
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Dialog
        open={!!previewTemplate}
        onOpenChange={(open) => {
          if (!open) setPreviewTemplate(null);
        }}
      >
        <DialogContent className="flex h-[90vh] max-w-5xl flex-col">
          <DialogHeader>
            <DialogTitle>{currentPreview?.name || "Email Preview"}</DialogTitle>
            <p className="text-sm text-muted-foreground">
              <span className="font-medium">Subject:</span> {filledPreviewSubject}
            </p>
          </DialogHeader>
          <div className="relative flex-1 overflow-hidden rounded-md border bg-white">
            {isPreviewLoading ? (
              <div className="flex h-full items-center justify-center">
                <Loader2 className="size-8 animate-spin text-muted-foreground" />
              </div>
            ) : previewHtml ? (
              <iframe
                srcDoc={previewHtml}
                title="Email Preview"
                className="h-full w-full"
                sandbox=""
              />
            ) : null}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!editingId}
        onOpenChange={(open) => {
          if (!open) setEditingId(null);
        }}
      >
        <DialogContent className="flex h-[90vh] max-w-5xl flex-col">
          <DialogHeader>
            <DialogTitle>Edit {editingMeta?.name}</DialogTitle>
            <p className="text-sm text-muted-foreground">
              Saving asks a second admin to approve.
            </p>
            <EmailTokenLegend />
          </DialogHeader>
          {draftLoading ? (
            <div className="flex flex-1 items-center justify-center">
              <Loader2 className="size-8 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <Label htmlFor="draft-subject">Subject</Label>
                <Input
                  id="draft-subject"
                  value={draftSubject}
                  onChange={(event) => setDraftSubject(event.target.value)}
                />
                {filledDraftSubject !== draftSubject ? (
                  <p className="text-xs text-muted-foreground">Sends as {filledDraftSubject}</p>
                ) : null}
              </div>
              <Textarea
                value={draftHtml}
                onChange={(event) => setDraftHtml(event.target.value)}
                className="min-h-36 font-mono text-xs"
                spellCheck={false}
                aria-label="Email HTML"
              />
              <div className="relative min-h-0 flex-1 overflow-hidden rounded-md border bg-white">
                <iframe
                  srcDoc={filledDraft}
                  title="Draft preview"
                  className="h-full w-full"
                  sandbox=""
                />
              </div>
              <Button onClick={submitDraft} disabled={isPending || !draftSubject || !draftHtml}>
                {isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                Submit for approval
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!reviewPending}
        onOpenChange={(open) => {
          if (!open) setReviewId(null);
        }}
      >
        <DialogContent className="flex h-[90vh] max-w-7xl flex-col">
          <DialogHeader>
            <DialogTitle>Review {reviewId ? metaFor(reviewId)?.name : "template"}</DialogTitle>
            <p className="text-sm text-muted-foreground">
              <span className="font-medium">Subject:</span> {reviewPending?.subject}
              {filledReviewSubject && filledReviewSubject !== reviewPending?.subject
                ? ` · sends as ${filledReviewSubject}`
                : ""}
            </p>
            <EmailTokenLegend />
            <p className="text-sm text-muted-foreground">
              Submitted by {reviewPending?.proposedByName}. You cannot approve your own change.
            </p>
          </DialogHeader>
          <div className="flex gap-2" role="group" aria-label="How to review this change">
            {(
              [
                ["preview", "Preview"],
                ["html", "HTML"],
                ["code", "Code"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={reviewView === id}
                onClick={() => setReviewView(id)}
                className={`rounded-full px-3 py-1 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  reviewView === id ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {reviewView === "preview" ? (
            <div className="relative min-h-0 flex-1 overflow-hidden rounded-md border bg-white">
              <iframe
                srcDoc={filledReview}
                title="Pending template preview"
                className="h-full w-full"
                sandbox=""
              />
            </div>
          ) : reviewBeforeLoading ? (
            <div className="flex flex-1 items-center justify-center">
              <Loader2 className="size-8 animate-spin text-muted-foreground" />
            </div>
          ) : !reviewBefore || !reviewPending ? (
            <p className="text-sm">The current template could not be loaded.</p>
          ) : (
            <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-2">
              <ReviewPane title="Sends today" subject={reviewBefore.subject}>
                {reviewView === "html" ? (
                  <iframe
                    srcDoc={filledBefore}
                    title="Current template"
                    className="h-full w-full bg-white"
                    sandbox=""
                  />
                ) : (
                  <SourceBlock html={reviewBefore.html} />
                )}
              </ReviewPane>
              <ReviewPane title="Proposed" subject={reviewPending.subject}>
                {reviewView === "html" ? (
                  <iframe
                    srcDoc={filledReview}
                    title="Proposed template"
                    className="h-full w-full bg-white"
                    sandbox=""
                  />
                ) : (
                  <SourceBlock html={reviewPending.html} />
                )}
              </ReviewPane>
            </div>
          )}
          <div className="flex gap-2">
            <Button disabled={isPending || !reviewId} onClick={() => reviewId && review(reviewId, "approve")}>
              <Check className="mr-2 size-4" />
              Approve
            </Button>
            <Button
              variant="outline"
              disabled={isPending || !reviewId}
              onClick={() => reviewId && review(reviewId, "reject")}
            >
              <X className="mr-2 size-4" />
              Reject
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default EmailTemplateList;

function ReviewPane({
  title,
  subject,
  children,
}: {
  title: string;
  subject: string;
  children: ReactNode;
}) {
  return (
    <div className="flex h-full min-h-[20rem] min-w-0 flex-col gap-2">
      <div>
        <p className="text-sm font-medium">{title}</p>
        <p className="truncate text-xs text-muted-foreground">Subject: {subject}</p>
      </div>
      <div className="min-h-0 flex-1 overflow-hidden rounded-md border">{children}</div>
    </div>
  );
}

function SourceBlock({ html }: { html: string }) {
  return (
    <pre className="h-full overflow-auto whitespace-pre-wrap break-words bg-card p-3 font-mono text-xs text-foreground">
      {html}
    </pre>
  );
}
