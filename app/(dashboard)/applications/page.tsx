import type { Metadata } from "next";

export const metadata: Metadata = { title: "Applications" };

import Container from "@/components/Container";
import DownloadOptions from "@/components/DownloadOptions";
import PageBanner from "@/components/PageBanner";
import {
  getApplicationsSearch,
  getNumApplicationsSearch,
} from "@/data/applications";
import PaginationControls from "@/components/PaginationControls";
import { RESULTS_PER_PAGE } from "@/lib/constants";
import ApplicationList from "@/components/ApplicationList";
import { priorMarkFor, priorYearByEmails } from "@/lib/prior-year";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/auth";
import { ApplicationSearch } from "@/components/search/ApplicationSearch";

interface ApplicationsPageProps {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

const ApplicationsPage = async (props: ApplicationsPageProps) => {
  const searchParams = await props.searchParams;
  const user = await getCurrentUser();

  if (!user || user.role !== "admin") {
    redirect("https://app.hackcanada.org");
  }

  // Convert string[] params to string
  const getParamAsString = (param: string | string[] | undefined): string => {
    if (Array.isArray(param)) return param[0];
    return param || "";
  };

  const page = searchParams["page"] ?? "1";
  const perPage = searchParams["perPage"] ?? RESULTS_PER_PAGE;
  const firstName = getParamAsString(searchParams["firstName"]);
  const lastName = getParamAsString(searchParams["lastName"]);
  const school = getParamAsString(searchParams["school"]);
  const levelOfStudy = getParamAsString(searchParams["levelOfStudy"]) || "all";
  const applicationType =
    getParamAsString(searchParams["applicationType"]) || "all";
  const status = getParamAsString(searchParams["status"]) || "all";
  const decisionEmail = getParamAsString(searchParams["decisionEmail"]) || "all";
  const travel = getParamAsString(searchParams["travel"]) || "all";
  const sort = getParamAsString(searchParams["sort"]);
  const sortOrder = searchParams["order"] === "desc" ? "desc" : "asc";

  const params = new URLSearchParams();
  params.append("firstName", firstName);
  params.append("lastName", lastName);
  params.append("school", school);
  params.append("levelOfStudy", levelOfStudy);
  params.append("applicationType", applicationType);
  params.append("status", status);
  params.append("decisionEmail", decisionEmail);
  params.append("travel", travel);
  if (sort) {
    params.append("sort", sort);
    params.append("order", sortOrder);
  }

  const start = (Number(page) - 1) * Number(perPage);

  const [totalResultApplications, applications] = await Promise.all([
    getNumApplicationsSearch(
      firstName,
      lastName,
      school,
      levelOfStudy,
      applicationType,
      status,
      decisionEmail,
      travel,
    ) ?? 0,
    getApplicationsSearch(
      firstName,
      lastName,
      school,
      levelOfStudy,
      applicationType,
      status,
      decisionEmail,
      travel,
      start,
      sort,
      sort ? sortOrder : undefined,
    ),
  ]);

  const prior = applications
    ? await priorYearByEmails(
        applications.map((app) => app.hackerApplication.email),
      )
    : null;
  const listed = applications?.map((app) => ({
    ...app,
    priorMark: priorMarkFor(prior, app.hackerApplication.email),
  }));

  return (
    <Container className="space-y-10">
      <PageBanner subheading="A list of all applications in the database. Manage application statuses here or click the external link icon to view full application details." />

      <div className="space-y-10">
        <section aria-label="Search and Download Controls">
          <div className="flex items-start justify-between gap-8 max-2xl:flex-col-reverse">
            <div className="w-full flex-1">
              <ApplicationSearch />
            </div>
            <div className="w-full max-w-xs shrink-0">
              <DownloadOptions entity="applications" className="w-full" />
            </div>
          </div>
        </section>

        <section aria-label="Applications List" className="space-y-6">
          {listed && (
            <>
              {listed.length ? (
                <p className="text-sm font-medium text-muted-foreground max-md:text-center">
                  Displaying applications {start + 1} -{" "}
                  {start + listed.length} from{" "}
                  <span className="text-foreground">
                    {totalResultApplications}
                  </span>{" "}
                  applications
                </p>
              ) : (
                <p className="text-sm font-medium text-muted-foreground max-md:text-center">
                  No applications match the search criteria.
                </p>
              )}

              <div className="overflow-hidden rounded-xl border bg-card shadow-sm transition-all duration-200 hover:shadow-md">
                <ApplicationList applications={listed} />
              </div>

              {listed.length > 0 && (
                <PaginationControls
                  totalNumOfUsers={totalResultApplications}
                  search={params.toString()}
                  table="applications"
                  className="mx-auto mt-8 max-w-lg rounded-xl border bg-card p-3 shadow-sm transition-all duration-200 hover:shadow-md"
                />
              )}
            </>
          )}
        </section>
      </div>
    </Container>
  );
};

export default ApplicationsPage;
