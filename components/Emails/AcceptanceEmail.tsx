import { Body, Container, Head, Html, Preview } from "@react-email/components";
import { eventDatesLabel, hackathonYear } from "@/config/site";

type Props = { name: string };

const label = { fontSize: "12px", color: "#1F2937" };
const divider = {
  border: "none",
  borderTop: "1px solid #E5E7EB",
  margin: "32px 0",
};
const subheading = { color: "#1F2937", fontSize: "20px", margin: "0 0 16px" };
const paragraph = { margin: "0 0 16px" };

const AcceptanceEmail = ({ name }: Props) => (
  <Html>
    <Head />
    <Preview>
      [ACTION REQUIRED] Congratulations, you have been accepted to Hack Canada
    </Preview>
    <Body
      style={{
        backgroundColor: "#F3F4F6",
        margin: 0,
        padding: 0,
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
      }}
    >
      <Container
        style={{ maxWidth: "600px", margin: "0 auto", padding: "20px 0" }}
      >
        <table
          width="100%"
          border={0}
          cellPadding={0}
          cellSpacing={0}
          role="presentation"
          style={{
            background: "#FFFFFF",
            borderRadius: "12px",
            boxShadow: "0 4px 6px rgba(0,0,0,0.1)",
          }}
        >
          <tbody>
            <tr>
              <td
                style={{
                  padding: "40px 32px",
                  fontSize: "16px",
                  lineHeight: "26px",
                  color: "#4B5563",
                }}
              >
                <h1
                  style={{
                    color: "#000000",
                    fontSize: "28px",
                    margin: "0 0 16px",
                    padding: "24px 0",
                    textAlign: "center",
                  }}
                >
                  🎉 Congratulations, {name}! 🎉
                </h1>
                <p style={paragraph}>
                  Congratulations!!!!! You’ve been accepted to Hack Canada! This
                  year’s application process was very competitive, and your
                  application truly stood out. We’re really looking forward to
                  seeing what you build with us!
                </p>
                <p style={paragraph}>
                  To make sure you&apos;re gonna be on our list of super cool
                  people, we need you to{" "}
                  <strong>RSVP within 7 days of receiving this email.</strong>{" "}
                  We also have some additional questions to make sure
                  everything is perfect for you.
                </p>
                <p style={{ textAlign: "center", margin: "24px 0" }}>
                  <a
                    href="https://app.hackcanada.org/rsvp"
                    target="_blank"
                    style={{
                      display: "inline-block",
                      background: "#000000",
                      color: "#FFFFFF",
                      fontWeight: 600,
                      textDecoration: "none",
                      padding: "12px 32px",
                      borderRadius: "8px",
                    }}
                  >
                    RSVP Now
                  </a>
                </p>
                <p
                  style={{
                    margin: "0 0 16px",
                    fontSize: "18px",
                    color: "#1F2937",
                    fontWeight: 600,
                  }}
                >
                  Event Details
                </p>
                <p style={paragraph}>
                  <strong style={label}>📍 WHERE</strong>
                  <br />
                  Myhal Centre for Engineering Innovation &amp; Entrepreneurship
                  at the University of Toronto
                </p>
                <p style={{ margin: 0 }}>
                  <strong style={label}>📅 WHEN</strong>
                  <br />
                  {eventDatesLabel}
                </p>

                <hr style={divider} />

                <h2 style={subheading}>Stay tuned for more details!</h2>
                <p style={paragraph}>
                  At this moment we are still hammering out some of the
                  logistics, but event schedule, discord server, team formation
                  information, and other exciting updates will be shared with
                  you closer to the hackathon date!
                </p>
                <p style={paragraph}>
                  If you have any questions or need anything, feel free to reach
                  out to us at{" "}
                  <a href="mailto:hi@hackcanada.org" style={{ color: "#1F2937" }}>
                    hi@hackcanada.org
                  </a>
                  . Our inbox has been very busy lately, so replies may take a
                  bit longer than usual. Sorry about that! We&apos;re catching
                  up, and responses should be quicker from here on.
                </p>
                <p style={{ margin: "16px 0 0" }}>
                  We can&apos;t wait to see you!
                </p>
                <p style={{ margin: "28px 0 4px" }}>Cheers,</p>
                <p style={{ margin: 0, color: "#000000", fontWeight: 600 }}>
                  The Hack Canada Team
                </p>

                <hr style={divider} />

                <p
                  style={{
                    margin: 0,
                    fontSize: "12px",
                    lineHeight: "18px",
                    color: "#9CA3AF",
                    textAlign: "center",
                  }}
                >
                  © {hackathonYear} Hack Canada. All rights reserved.
                </p>
              </td>
            </tr>
          </tbody>
        </table>
      </Container>
    </Body>
  </Html>
);

export default AcceptanceEmail;
