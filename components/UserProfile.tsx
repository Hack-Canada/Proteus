import { ExternalLink } from "lucide-react";
import Link from "next/link";

import { portalUrl } from "@/config/site";
import { getUserProfile } from "@/data/user";
import { formatDate } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import InfoRow from "./InfoRow";

const Chips = ({ items }: { items: string[] }) => (
  <span className="flex flex-wrap gap-1.5">
    {items.map((item) => (
      <span
        key={item}
        className="rounded-full bg-muted px-2.5 py-0.5 text-sm font-medium"
      >
        {item}
      </span>
    ))}
  </span>
);

const UserProfile = async ({ userId }: { userId: string }) => {
  const profile = await getUserProfile(userId);
  const hobbies =
    profile?.hobbies
      ?.split(",")
      .map((hobby) => hobby.trim())
      .filter(Boolean) ?? [];

  return (
    <Card className="w-full">
      <CardHeader className="flex flex-row items-center justify-between gap-4">
        <CardTitle className="text-xl font-semibold tracking-tight">
          Public Profile
        </CardTitle>
        {profile && (
          <Link
            href={`${portalUrl}/profile/${userId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 text-sm text-primary underline-offset-4 hover:underline"
          >
            Open on portal
            <ExternalLink className="size-4" aria-hidden />
          </Link>
        )}
      </CardHeader>
      <CardContent>
        {!profile ? (
          <p className="text-muted-foreground">
            This user hasn&apos;t created a profile yet.
          </p>
        ) : (
          <div className="grid w-full gap-y-3">
            <InfoRow
              label="Bio"
              value={profile.bio?.trim() || "None"}
              longAnswer
            />
            <InfoRow
              label="Skills"
              value={
                profile.skills?.length ? <Chips items={profile.skills} /> : "None"
              }
            />
            <InfoRow
              label="Interests"
              value={hobbies.length ? <Chips items={hobbies} /> : "None"}
            />
            <InfoRow
              label="Ask me about"
              value={profile.askMeAbout?.trim() || "None"}
            />
            <InfoRow
              label="Links"
              value={
                profile.links.length ? (
                  <span className="flex flex-col gap-1">
                    {profile.links.map((link) => (
                      <a
                        key={link.platform + link.url}
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="break-all text-primary underline-offset-4 hover:underline"
                      >
                        {link.platform}: {link.url}
                      </a>
                    ))}
                  </span>
                ) : (
                  "None"
                )
              }
            />
            <InfoRow
              label="Last updated"
              value={formatDate(profile.updatedAt.toString())}
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default UserProfile;
