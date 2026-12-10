import Link from "next/link";
import { formatDate } from "@/lib/utils";
import type { ApplicationActivityEvent } from "@/data/application-activity";

type Props = {
  events: ApplicationActivityEvent[];
};

const ApplicationActivity = ({ events }: Props) => {
  return (
    <div className="rounded-md border">
      <div className="border-b bg-muted/75 p-4">
        <h2 className="font-semibold">Activity</h2>
        <p className="text-sm text-muted-foreground">
          {events.length} event{events.length === 1 ? "" : "s"}
        </p>
      </div>
      <div className="max-h-96 divide-y overflow-y-auto">
        {events.length > 0 ? (
          events.map((event) => (
            <div key={event.id} className="space-y-1 p-4">
              <p className="text-sm font-medium">{event.summary}</p>
              <p className="text-xs text-muted-foreground">
                {event.actorId ? (
                  <Link
                    href={`/users/${event.actorId}`}
                    className="font-medium text-foreground underline-offset-4 hover:underline"
                  >
                    {event.actorName}
                  </Link>
                ) : (
                  event.actorName
                )}
                {" · "}
                {formatDate(event.at.toISOString())}
              </p>
            </div>
          ))
        ) : (
          <p className="p-4 text-sm text-muted-foreground">No activity yet</p>
        )}
      </div>
    </div>
  );
};

export default ApplicationActivity;
