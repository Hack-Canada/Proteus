import type { Metadata } from "next";

export const metadata: Metadata = { title: "Logs" };

import { getCurrentUser } from "@/auth";
import { getLogs, getDistinctEntityTypes, getLogFlags } from "@/data/logs-page";
import Container from "@/components/Container";
import PageBanner from "@/components/PageBanner";
import { LogsExplorer, type LogRow } from "@/components/logs/LogsExplorer";
import { isAdmin } from "@/lib/utils";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";

interface LogsPageProps {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

const LogsPage = async (props: LogsPageProps) => {
  const user = await getCurrentUser();

  if (!user?.id || !isAdmin(user.role)) {
    redirect("/");
  }

  const searchParams = await props.searchParams;
  const one = (key: string) => {
    const value = searchParams[key];
    return Array.isArray(value) ? value[0] : value;
  };

  const { logs, totalLogs, start } = await getLogs({
    page: one("page"),
    perPage: one("perPage"),
    search: one("search"),
    action: one("action"),
    entityType: one("entityType"),
    fromDate: one("fromDate"),
    toDate: one("toDate"),
    flag: one("flag"),
  });

  const [entityTypes, flags] = await Promise.all([
    getDistinctEntityTypes(),
    getLogFlags(),
  ]);

  const uniqueUserIds = Array.from(new Set(logs.map((log) => log.userId)));
  const users =
    uniqueUserIds.length > 0
      ? await db.query.users.findMany({
          where: (table, { inArray }) => inArray(table.id, uniqueUserIds),
          columns: { id: true, name: true, email: true },
        })
      : [];

  const userMap = new Map(users.map((row) => [row.id, row]));
  const rows: LogRow[] = logs.map((log) => ({
    id: log.id,
    createdAt: log.createdAt.toISOString(),
    action: log.action,
    entityType: log.entityType,
    entityId: log.entityId,
    previousValue: log.previousValue,
    newValue: log.newValue,
    metadata: log.metadata,
    userId: log.userId,
    user: userMap.get(log.userId) ?? null,
  }));

  return (
    <Container className="space-y-8">
      <PageBanner
        heading="Audit logs"
        subheading="Who changed a record, and what it was before and after."
      />
      <LogsExplorer
        logs={rows}
        entityTypes={entityTypes}
        flags={flags}
        totalLogs={totalLogs}
        start={start}
      />
    </Container>
  );
};

export default LogsPage;
