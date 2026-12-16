"use client";

import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ServerSortHead } from "@/components/ui/column-sort";
import { formatDate } from "@/lib/utils";
import type { RsvpSelect } from "@/lib/db/schema";

type RsvpRow = {
  rsvp: RsvpSelect;
  userName: string;
  userEmail: string;
  applicationStatus: string;
};

type Props = {
  rsvps: RsvpRow[];
};

const RsvpTable = ({ rsvps }: Props) => {
  if (rsvps.length === 0) {
    return (
      <div className="rounded-lg border p-8 text-center text-muted-foreground">
        No RSVPs found.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/50">
            <ServerSortHead column="name" label="Name" />
            <ServerSortHead column="email" label="Email" />
            <ServerSortHead column="tshirt" label="T-Shirt" />
            <ServerSortHead column="diet" label="Dietary Restrictions" />
            <ServerSortHead column="emergency" label="Emergency Contact" />
            <ServerSortHead column="phone" label="Emergency Phone" />
            <ServerSortHead column="media" label="Media Consent" />
            <ServerSortHead column="createdAt" label="RSVP Date" defaultColumn="createdAt" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rsvps.map(({ rsvp, userName, userEmail }) => (
            <TableRow key={rsvp.id}>
              <TableCell className="font-medium">{userName}</TableCell>
              <TableCell className="text-muted-foreground">
                {userEmail}
              </TableCell>
              <TableCell>
                <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-sm font-medium text-primary">
                  {rsvp.tshirtSize}
                </span>
              </TableCell>
              <TableCell>{rsvp.dietaryRestrictions || "None"}</TableCell>
              <TableCell>
                {rsvp.emergencyContactName} ({rsvp.relationshipToParticipant})
              </TableCell>
              <TableCell>{rsvp.emergencyContactPhoneNumber}</TableCell>
              <TableCell>{rsvp.mediaConsent ? "Yes" : "No"}</TableCell>
              <TableCell className="text-muted-foreground">
                {formatDate(rsvp.createdAt.toString())}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
};

export default RsvpTable;
