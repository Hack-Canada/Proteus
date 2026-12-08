import {
  Body,
  Container,
  Head,
  Html,
  Link,
  Preview,
  Section,
  Text,
} from "@react-email/components";
import {
  eventDatesLabel,
  eventVenue,
  hackathonYear,
  portalUrl,
} from "@/config/site";

const navy = "#043251";
const ink = "#102b3d";
const muted = "#6b7f8e";

const paragraph = {
  color: ink,
  fontSize: "16px",
  lineHeight: "26px",
  margin: "0 0 16px",
};

function Frame({
  preview,
  title,
  name,
  body,
  actionLabel,
  footnote,
}: {
  preview: string;
  title: string;
  name: string;
  body: string;
  actionLabel: string;
  footnote: string;
}) {
  return (
    <Html lang="en">
      <Head />
      <Preview>{preview}</Preview>
      <Body
        style={{
          backgroundColor: "#e6f1fc",
          fontFamily: "Helvetica, Arial, sans-serif",
          margin: 0,
          padding: "32px 12px",
        }}
      >
        <Container
          style={{
            backgroundColor: "#ffffff",
            borderRadius: "24px",
            maxWidth: "560px",
            padding: "36px 44px",
          }}
        >
          <Text
            style={{
              color: navy,
              fontSize: "32px",
              fontWeight: 400,
              lineHeight: "36px",
              margin: "0 0 20px",
            }}
          >
            {title}
          </Text>
          <Text style={paragraph}>Hi {name},</Text>
          <Text style={paragraph}>{body}</Text>
          <Link
            href={portalUrl}
            style={{
              backgroundColor: navy,
              borderRadius: "999px",
              color: "#ffffff",
              display: "inline-block",
              fontSize: "16px",
              fontWeight: 600,
              padding: "15px 30px",
              textDecoration: "none",
            }}
          >
            {actionLabel}
          </Link>
          <Text style={{ ...paragraph, margin: "32px 0 0" }}>
            See you soon,
            <br />
            The Hack Canada team
          </Text>
          <Section>
            <Text
              style={{
                borderTop: "1px solid #e4edf5",
                color: muted,
                fontSize: "12px",
                lineHeight: "20px",
                margin: "32px 0 0",
                paddingTop: "20px",
              }}
            >
              {footnote} This address doesn&apos;t receive replies, so write to
              hi@hackcanada.org if you need us.
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

export function RsvpConfirmEmail({ name }: { name: string }) {
  return (
    <Frame
      preview={`You're confirmed for Hack Canada ${hackathonYear}`}
      title="You're confirmed"
      name={name}
      body={`Your spot at Hack Canada ${hackathonYear} is locked in. We'll see you ${eventDatesLabel} at the ${eventVenue}. Check-in details and what to bring will come in a later email. Nothing else to do right now.`}
      actionLabel="Open your dashboard"
      footnote="You're getting this because you RSVP'd to Hack Canada."
    />
  );
}

export function RsvpCancelEmail({ name }: { name: string }) {
  return (
    <Frame
      preview={`Your Hack Canada ${hackathonYear} RSVP is cancelled`}
      title="RSVP cancelled"
      name={name}
      body={`Your RSVP for Hack Canada ${hackathonYear} is cancelled, and your spot has been released. Changed your mind? Restore your RSVP from your dashboard, then confirm again to get your spot back.`}
      actionLabel="Open your dashboard"
      footnote="You're getting this because you cancelled your Hack Canada RSVP."
    />
  );
}
