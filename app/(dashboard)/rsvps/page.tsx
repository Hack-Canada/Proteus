import type { Metadata } from "next";

export const metadata: Metadata = { title: "RSVPs" };

import { getCurrentUser } from "@/auth";
import Container from "@/components/Container";
import PageBanner from "@/components/PageBanner";
import PaginationControls from "@/components/PaginationControls";
import CountCard from "@/components/CountCard";
import { getRsvps, getNumRsvps, getRsvpStats, getRsvpPipeline } from "@/data/rsvps";
import { RSVP_SOON_DAYS } from "@/lib/rsvp-window";
import { emailVerifiedParam } from "@/lib/email-verified";
import { isAdmin } from "@/lib/utils";
import { redirect } from "next/navigation";
import { RESULTS_PER_PAGE } from "@/lib/constants";
import RsvpTable from "@/components/rsvp/RsvpTable";
import RsvpFilters from "@/components/rsvp/RsvpFilters";
import RsvpDownload from "@/components/rsvp/RsvpDownload";
import DietaryInsights from "@/components/rsvp/DietaryInsights";

interface RsvpPageProps {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

const pipelineCard = "py-6 md:py-8 xl:py-8";

export default async function RsvpPage(props: RsvpPageProps) {
  const user = await getCurrentUser();

  if (!user?.id || !isAdmin(user.role)) {
    redirect("/");
  }

  const searchParams = await props.searchParams;
  const page = Number(searchParams["page"] ?? "1");
  const offset = (page - 1) * RESULTS_PER_PAGE;
  const name = searchParams["name"] as string | undefined;
  const diet = searchParams["diet"] as string | undefined;
  const tshirt = searchParams["tshirt"] as string | undefined;

  const emailVerified = emailVerifiedParam(searchParams["verified"]);
  const sort = typeof searchParams["sort"] === "string" ? searchParams["sort"] : undefined;
  const order = searchParams["order"] === "asc" ? "asc" : searchParams["order"] === "desc" ? "desc" : undefined;

  const filters = {
    name: name || undefined,
    dietaryRestrictions: diet || undefined,
    tshirtSize: tshirt || undefined,
    emailVerified,
  };

  const [rsvps, totalRsvps, stats, pipeline] = await Promise.all([
    getRsvps(offset, filters, sort, order),
    getNumRsvps(filters),
    getRsvpStats(),
    getRsvpPipeline(),
  ]);

  const params = new URLSearchParams();
  if (name) params.set("name", name);
  if (diet) params.set("diet", diet);
  if (tshirt) params.set("tshirt", tshirt);
  if (emailVerified) params.set("verified", emailVerified);
  if (sort) params.set("sort", sort);
  if (order) params.set("order", order);

  return (
    <Container className="space-y-6 md:space-y-10">
      <PageBanner
        heading="RSVP Management"
        subheading="View and manage hackathon RSVPs, dietary restrictions, and t-shirt sizes."
      />

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-5">
        <CountCard className={pipelineCard} label="Accepted" count={pipeline.accepted} />
        <CountCard className={pipelineCard} label="Emails sent" count={pipeline.emailsSent} />
        <CountCard className={pipelineCard} label="Email not sent" count={pipeline.emailNotSent} />
        <CountCard className={pipelineCard} label="RSVP'd" count={pipeline.rsvped} />
        <CountCard className={pipelineCard} label="No response" count={pipeline.noResponse} />
        <CountCard className={pipelineCard} label="Still open" count={pipeline.stillOpen} />
        <CountCard
          className={pipelineCard}
          label={`Expiring within ${RSVP_SOON_DAYS} days`}
          count={pipeline.expiringSoon}
        />
        <CountCard className={pipelineCard} label="RSVP expired" count={pipeline.expired} />
        <CountCard className={pipelineCard} label="Cancelled" count={pipeline.cancelled} />
        <CountCard className={pipelineCard} label="Reminders sent" count={pipeline.remindersSent} />
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-5">
        <CountCard label="Total RSVPs" count={stats.total} />
        {stats.tshirtSizes.map((s) => (
          <CountCard key={s.size} label={`Size ${s.size}`} count={s.count} />
        ))}
      </div>

      <DietaryInsights
        dietaryCounts={stats.dietaryCounts}
        total={stats.total}
      />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <RsvpFilters />
        <RsvpDownload filters={filters} />
      </div>

      <RsvpTable rsvps={rsvps} />

      {rsvps.length > 0 && (
        <PaginationControls
          totalNumOfUsers={totalRsvps}
          search={params.toString()}
          table="/rsvps"
          className="mx-auto mt-8 max-w-lg rounded-xl border bg-card p-3 shadow-sm transition-all duration-200 hover:shadow-md"
        />
      )}
    </Container>
  );
}
