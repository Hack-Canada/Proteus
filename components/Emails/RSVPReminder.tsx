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

type Props = { name: string; deadline?: string };

const navy = "#043251";
const ink = "#102b3d";
const muted = "#6b7f8e";
const display = "Trebuchet MS, Arial, sans-serif";
const body = "'Helvetica Neue', Helvetica, Arial, sans-serif";

const paragraph = {
  color: ink,
  fontFamily: body,
  fontSize: "16px",
  lineHeight: "26px",
  margin: "0 0 16px",
};

// Phrase is "by December 19, 2026, 10 days from..." or the no-date fallback.
function splitDeadline(phrase: string) {
  const match = /^by (.+), (.+)$/.exec(phrase);
  if (!match) return null;
  return { date: match[1], note: match[2] };
}

const RSVPReminder = ({ name, deadline }: Props) => {
  const phrase = deadline ?? "within 10 days of the day you were accepted";
  const when = splitDeadline(phrase);

  return (
    <Html lang="en">
      <Head>
        <meta name="color-scheme" content="light" />
        <meta name="supported-color-schemes" content="light" />
        <style>{`@media (max-width: 600px) {
  .card { border-radius: 0 !important; }
  .pad { padding-left: 24px !important; padding-right: 24px !important; }
  .title { font-size: 36px !important; }
}`}</style>
      </Head>
      <Preview>
        {when
          ? `RSVP by ${when.date} to keep your Hack Canada spot`
          : `RSVP ${phrase} to keep your Hack Canada spot`}
      </Preview>
      <Body
        style={{
          backgroundColor: "#e6f1fc",
          margin: 0,
          padding: "32px 12px",
        }}
      >
        <Container
          className="card"
          style={{
            backgroundColor: "#ffffff",
            borderRadius: "24px",
            maxWidth: "560px",
            overflow: "hidden",
            width: "100%",
          }}
        >
          <Section className="pad" style={{ padding: "36px 44px 0" }}>
            <h1
              className="title"
              style={{
                color: navy,
                fontFamily: display,
                fontSize: "44px",
                fontWeight: 400,
                lineHeight: "46px",
                margin: "0 0 20px",
              }}
            >
              Your spot is still open
            </h1>
            <Text style={paragraph}>Hi {name},</Text>
            <Text style={paragraph}>
              {when
                ? "Your spot at Hack Canada is still yours. Confirm it by the date below so we can hold it. If we don't hear from you, we'll offer it to someone on the waitlist."
                : `Your spot at Hack Canada is still yours. RSVP ${phrase} so we can hold it. If we don't hear from you, we'll offer it to someone on the waitlist.`}
            </Text>
            {when && (
              <Section
                style={{
                  backgroundColor: "#eef6fe",
                  borderRadius: "16px",
                  margin: "8px 0 24px",
                  padding: "22px 20px",
                  textAlign: "center" as const,
                }}
              >
                <Text
                  style={{
                    color: navy,
                    fontFamily: display,
                    fontSize: "28px",
                    lineHeight: "32px",
                    margin: 0,
                  }}
                >
                  {when.date}
                </Text>
                <Text
                  style={{
                    color: ink,
                    fontFamily: body,
                    fontSize: "14px",
                    lineHeight: "20px",
                    margin: "8px 0 0",
                  }}
                >
                  {when.note}
                </Text>
              </Section>
            )}
            <Text style={paragraph}>
              Hack Canada is {eventDatesLabel} at the {eventVenue}.
            </Text>
            <Link
              href={`${portalUrl}/rsvp`}
              style={{
                backgroundColor: navy,
                borderRadius: "999px",
                color: "#ffffff",
                display: "inline-block",
                fontFamily: body,
                fontSize: "16px",
                fontWeight: 600,
                margin: "8px 0 0",
                padding: "15px 30px",
                textDecoration: "none",
              }}
            >
              RSVP now
            </Link>
            <Text style={{ ...paragraph, margin: "24px 0 0" }}>
              Can&apos;t come?{" "}
              <Link
                href={portalUrl}
                style={{ color: navy, textDecoration: "underline" }}
              >
                Release your spot
              </Link>{" "}
              from your dashboard so someone on the waitlist can take it.
            </Text>
            <Text style={{ ...paragraph, margin: "32px 0 0" }}>
              See you soon,
              <br />
              <span
                style={{ color: navy, fontFamily: display, fontSize: "22px" }}
              >
                The Hack Canada team
              </span>
            </Text>
          </Section>
          <Section className="pad" style={{ padding: "32px 44px" }}>
            <Text
              style={{
                borderTop: "1px solid #e4edf5",
                color: muted,
                fontFamily: body,
                fontSize: "12px",
                lineHeight: "20px",
                margin: 0,
                paddingTop: "20px",
              }}
            >
              You&apos;re getting this because you were accepted to Hack Canada{" "}
              {hackathonYear} and haven&apos;t RSVP&apos;d. This address
              doesn&apos;t receive replies, so write to{" "}
              <Link href="mailto:hi@hackcanada.org" style={{ color: muted }}>
                hi@hackcanada.org
              </Link>{" "}
              if you need us.
              <br />
              <Link href="https://hackcanada.org" style={{ color: muted }}>
                hackcanada.org
              </Link>
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
};

export default RSVPReminder;
