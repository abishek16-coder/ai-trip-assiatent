import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { buildBookingEmail, sendBookingEmail } from "../../src/lib/mailer";
import { clearAppEnv, sampleTripAndBooking, setEnv } from "./helpers";

function silenceLogs(): () => void {
  const originalInfo = console.info;
  const originalWarn = console.warn;
  const originalError = console.error;
  console.info = () => undefined;
  console.warn = () => undefined;
  console.error = () => undefined;
  return () => {
    console.info = originalInfo;
    console.warn = originalWarn;
    console.error = originalError;
  };
}

describe("booking notification emails", () => {
  let restoreLogs: (() => void) | null = null;

  beforeEach(() => {
    clearAppEnv();
    restoreLogs = silenceLogs();
  });

  afterEach(() => {
    restoreLogs?.();
    restoreLogs = null;
    clearAppEnv();
  });

  it("builds an escaped, request-only email with the reference ID, trip summary and reply hint", async () => {
    const { trip, booking } = await sampleTripAndBooking();
    const email = buildBookingEmail(booking, trip, "owner@example.com");
    assert.match(email.subject, /New booking request RW-TESTREF1/);
    assert.match(email.subject, /Munnar/);
    assert.match(email.text, /booking REQUEST only/);
    assert.match(email.text, /NOT a confirmed booking/);
    assert.match(email.text, /Asha <Tester>/);
    assert.match(email.text, /Munnar/);
    assert.ok(email.html.includes("Asha &lt;Tester&gt;"));
    assert.ok(email.html.includes("&lt;please&gt;"));
    assert.ok(!email.html.includes("<Tester>"));
    assert.ok(!email.html.includes("<please>"));
    assert.match(email.html, /RW-TESTREF1/);
  });

  it("zero keys / mock mode: logs instead of sending and reports mode=mock", async () => {
    const { trip, booking } = await sampleTripAndBooking();
    const result = await sendBookingEmail({
      booking,
      trip,
      sendMailImpl: async () => {
        throw new Error("should not send in mock mode");
      },
    });
    assert.deepEqual(result, { ok: true, mode: "mock" });
  });

  it("MOCK_EMAIL_FAIL=true in mock mode simulates a delivery failure", async () => {
    setEnv({ MOCK_EMAIL_FAIL: "true" });
    const { trip, booking } = await sampleTripAndBooking();
    const result = await sendBookingEmail({ booking, trip });
    assert.equal(result.ok, false);
    assert.equal(result.mode, "mock");
    if (!result.ok) assert.match(result.error, /Simulated email failure/);
  });

  it("live mode sends via Gmail with replyTo and owner recipient", async () => {
    setEnv({
      GMAIL_USER: "bookings@gmail.com",
      GMAIL_APP_PASSWORD: "abcdefghijklmnop",
      OWNER_EMAIL: "owner@example.com",
    });
    const { trip, booking } = await sampleTripAndBooking();
    const sent: Array<Record<string, unknown>> = [];
    const result = await sendBookingEmail({
      booking,
      trip,
      sendMailImpl: async (mail) => {
        sent.push(mail);
        return { messageId: "msg_123" };
      },
    });
    assert.deepEqual(result, { ok: true, mode: "gmail", messageId: "msg_123" });
    assert.equal(sent.length, 1);
    assert.equal(sent[0]?.from, "Payanam <bookings@gmail.com>");
    assert.equal(sent[0]?.to, "owner@example.com");
    assert.equal(sent[0]?.replyTo, "asha@example.com");
  });

  it("live mode surfaces Gmail errors as ok=false without throwing", async () => {
    setEnv({
      GMAIL_USER: "bookings@gmail.com",
      GMAIL_APP_PASSWORD: "abcdefghijklmnop",
    });
    const { trip, booking } = await sampleTripAndBooking();
    const result = await sendBookingEmail({
      booking,
      trip,
      sendMailImpl: async () => {
        throw new Error("Invalid login: 535-5.7.8 Username and Password not accepted");
      },
    });
    assert.equal(result.ok, false);
    assert.equal(result.mode, "gmail");
    if (!result.ok) assert.match(result.error, /Invalid login/);
  });

  it("partial Gmail configuration (missing GMAIL_APP_PASSWORD) stays in mock mode", async () => {
    setEnv({ GMAIL_USER: "bookings@gmail.com" });
    const { trip, booking } = await sampleTripAndBooking();
    const result = await sendBookingEmail({ booking, trip });
    assert.deepEqual(result, { ok: true, mode: "mock" });
  });
});
