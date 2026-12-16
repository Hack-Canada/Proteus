import { loadEnvConfig } from "@next/env";

const { combinedEnv } = loadEnvConfig(
  process.cwd(),
  process.env.NODE_ENV !== "production",
);
Object.assign(process.env, combinedEnv);

const { normalizeRatings } = await import("@/lib/normalization/normalize");

normalizeRatings()
  .then((result) => {
    console.log(
      `Normalized ${result.applicationsUpdated} applications across ${result.reviewersProcessed} reviewers.`,
    );
    console.log(
      `Global average ${result.globalAvg}, spread ${result.globalStdDev}.`,
    );
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
