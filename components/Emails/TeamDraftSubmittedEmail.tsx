import React from "react";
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

type Props = { firstName: string };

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

const TeamDraftSubmittedEmail = ({ firstName }: Props) => (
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
    <Preview>Complete drafts on your team are submitted. You&apos;re all set.</Preview>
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
            We got you covered
          </h1>
          <Text style={paragraph}>Hey {firstName},</Text>
          <Text style={paragraph}>We got you covered.</Text>
          <Text style={paragraph}>
            One or more people on your team had a finished application that was
            still sitting as a draft. Easy mix-up, since everyone on a team has
            to hit submit. We moved the complete ones to submitted, so
            they&apos;re in with the rest of the team.
          </Text>
          <Text style={paragraph}>
            Only complete applications were updated. If someone was still
            missing answers, applications are already closed, so there
            isn&apos;t a way to send that one in.
          </Text>
          <Text style={paragraph}>
            Nothing else to do right now. You&apos;re all set.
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
            You&apos;re getting this because you&apos;re on a Hack Canada team
            where a complete draft was submitted for them. This address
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

export default TeamDraftSubmittedEmail;
