import nodemailer from "nodemailer";
import { formatDateRange, formatTimestamp } from "./dates";
import { getRuntimeConfig } from "./env";
import type { Booking, Trip } from "./schemas";
import { escapeHtml, formatInr } from "./utils";

export type EmailMode = "gmail" | "mock";

export type BookingEmailResult =
  | { ok: true; mode: EmailMode; messageId?: string }
  | { ok: false; mode: EmailMode; error: string };

export type BuiltBookingEmail = {
  subject: string;
  text: string;
  html: string;
};

function cleanLine(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

function htmlLines(value: string): string {
  return escapeHtml(value).replace(/\r?\n/g, "<br />");
}

/**
 * Builds the notification email sent to OWNER_EMAIL for a booking request.
 * Every dynamic value is HTML-escaped. The customer's address is used as
 * Reply-To by the sender, so the owner can reply directly.
 */
export function buildBookingEmail(booking: Booking, trip: Trip, ownerEmail: string): BuiltBookingEmail {
  const days = trip.days.length;
  const tripDates = formatDateRange(trip.input.startDate, trip.input.endDate);
  const subject = `New booking request ${booking.referenceId} — ${cleanLine(trip.title)} (${cleanLine(trip.input.destination)})`;
  const notesText = booking.notes.trim() ? booking.notes.trim() : "— (no notes)";
  const budgetLine = trip.budget.withinBudget
    ? `Within the traveller's budget (${formatInr(trip.budget.totalBudget)})`
    : `Over the traveller's budget (${formatInr(trip.budget.totalBudget)}) by ${formatInr(trip.budget.overBy)}`;
  const requestOnly =
    "This is a booking REQUEST only — it is NOT a confirmed booking. No payment has been collected or processed.";

  const text = [
    "NEW BOOKING REQUEST — Payanam",
    "================================",
    `Reference: ${booking.referenceId}`,
    `Received: ${formatTimestamp(booking.createdAt)}`,
    "",
    requestOnly,
    "Reply directly to this email to answer the traveller (Reply-To is set to their address).",
    "",
    "TRAVELLER",
    "---------",
    `Name: ${booking.name}`,
    `Email: ${booking.email}`,
    `Phone: ${booking.phone}`,
    `Travellers: ${booking.travellers}`,
    `Preferred dates: ${booking.preferredDates}`,
    "Notes:",
    notesText,
    "",
    "TRIP",
    "----",
    `Title: ${trip.title}`,
    `Destination: ${trip.input.destination}`,
    `Dates: ${tripDates} (${days} day${days === 1 ? "" : "s"})`,
    `Estimated total: ${formatInr(trip.budget.totalEstimatedCost)} for ${trip.input.travellers} traveller${
      trip.input.travellers === 1 ? "" : "s"
    }`,
    `Estimated per person: ${formatInr(trip.budget.perPersonCost)}`,
    `Budget note: ${budgetLine} — figures are planning estimates, not quotes.`,
    "",
    `Delivered to: ${ownerEmail}`,
  ].join("\n");

  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px 12px;background:#f7f3ea;font-family:Arial,Helvetica,sans-serif;color:#1d2a24;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e3dccd;border-radius:14px;overflow:hidden;">
      <tr>
        <td style="background:#1f4d3f;padding:20px 24px;color:#f7f3ea;">
          <p style="margin:0;font-size:12px;letter-spacing:0.16em;text-transform:uppercase;opacity:0.85;">Payanam · Unga payanam, engal plan</p>
          <h1 style="margin:6px 0 0;font-size:22px;line-height:1.25;">New booking request</h1>
        </td>
      </tr>
      <tr>
        <td style="padding:20px 24px 4px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f3ea;border:1px solid #e3dccd;border-radius:10px;">
            <tr>
              <td style="padding:14px 16px;">
                <p style="margin:0 0 4px;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#6b7269;">Reference ID</p>
                <p style="margin:0;font-family:Consolas,Menlo,monospace;font-size:22px;font-weight:700;color:#1f4d3f;">${escapeHtml(booking.referenceId)}</p>
                <p style="margin:6px 0 0;font-size:12px;color:#6b7269;">Received ${escapeHtml(formatTimestamp(booking.createdAt))}</p>
              </td>
            </tr>
          </table>
          <p style="margin:14px 0 0;padding:10px 12px;background:#fdf3e3;border:1px solid #e8c98f;border-radius:8px;font-size:13px;line-height:1.5;color:#6b4a12;">
            <strong>Request only — not a confirmed booking.</strong> No payment has been collected or processed.
            Reply to this email to answer the traveller directly (Reply-To is set to their address).
          </p>
        </td>
      </tr>
      <tr>
        <td style="padding:18px 24px 0;">
          <h2 style="margin:0 0 8px;font-size:15px;color:#1f4d3f;">Traveller</h2>
          <table role="presentation" width="100%" cellpadding="6" cellspacing="0" style="border-collapse:collapse;font-size:14px;line-height:1.5;">
            <tr><td style="width:150px;color:#6b7269;vertical-align:top;">Name</td><td style="font-weight:600;">${escapeHtml(booking.name)}</td></tr>
            <tr><td style="color:#6b7269;vertical-align:top;">Email</td><td><a href="mailto:${escapeHtml(booking.email)}" style="color:#1f4d3f;">${escapeHtml(booking.email)}</a></td></tr>
            <tr><td style="color:#6b7269;vertical-align:top;">Phone</td><td>${escapeHtml(booking.phone)}</td></tr>
            <tr><td style="color:#6b7269;vertical-align:top;">Travellers</td><td>${booking.travellers}</td></tr>
            <tr><td style="color:#6b7269;vertical-align:top;">Preferred dates</td><td>${escapeHtml(booking.preferredDates)}</td></tr>
            <tr><td style="color:#6b7269;vertical-align:top;">Notes</td><td>${htmlLines(notesText)}</td></tr>
          </table>
        </td>
      </tr>
      <tr>
        <td style="padding:18px 24px 24px;">
          <h2 style="margin:0 0 8px;font-size:15px;color:#1f4d3f;">Trip</h2>
          <table role="presentation" width="100%" cellpadding="6" cellspacing="0" style="border-collapse:collapse;font-size:14px;line-height:1.5;">
            <tr><td style="width:150px;color:#6b7269;vertical-align:top;">Title</td><td style="font-weight:600;">${escapeHtml(trip.title)}</td></tr>
            <tr><td style="color:#6b7269;vertical-align:top;">Destination</td><td>${escapeHtml(trip.input.destination)}</td></tr>
            <tr><td style="color:#6b7269;vertical-align:top;">Dates</td><td>${escapeHtml(tripDates)} · ${days} day${days === 1 ? "" : "s"}</td></tr>
            <tr><td style="color:#6b7269;vertical-align:top;">Estimated total</td><td>${escapeHtml(formatInr(trip.budget.totalEstimatedCost))} for ${trip.input.travellers} traveller${trip.input.travellers === 1 ? "" : "s"}</td></tr>
            <tr><td style="color:#6b7269;vertical-align:top;">Per person</td><td>${escapeHtml(formatInr(trip.budget.perPersonCost))}</td></tr>
            <tr><td style="color:#6b7269;vertical-align:top;">Budget</td><td>${escapeHtml(budgetLine)}</td></tr>
          </table>
          <p style="margin:14px 0 0;font-size:12px;line-height:1.5;color:#6b7269;">
            Figures are planning estimates generated by Payanam, not quotes. Delivered to ${escapeHtml(ownerEmail)}.
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, text, html };
}

/**
 * Sends the booking-request notification to OWNER_EMAIL.
 *
 * - Mock mode (Resend env vars missing, or MOCK_MODE=true): nothing is sent;
 *   the email is logged on the server with a clear MOCK EMAIL label.
 * - Live mode: Resend HTTP API (https://api.resend.com/emails) with the
 *   customer's address as Reply-To so the owner can reply directly.
 *
 * Never throws: the caller keeps the booking and marks it `email_failed`
 * when `ok` is false. Set MOCK_EMAIL_FAIL=true (mock mode only) to exercise
 * that failure path during testing.
 */
export async function sendBookingEmail({
  booking,
  trip,
  sendMailImpl,
}: {
  booking: Booking;
  trip: Trip;
  /** Optional injectable sender for unit tests. */
  sendMailImpl?: (mail: {
    from: string;
    to: string;
    replyTo: string;
    subject: string;
    text: string;
    html: string;
  }) => Promise<{ messageId?: string }>;
}): Promise<BookingEmailResult> {
  const config = getRuntimeConfig();
  const ownerEmail = config.ownerEmail;

  if (config.emailMode === "mock" || !ownerEmail || !config.gmailUser || !config.gmailAppPassword) {
    const simulateFailure = (process.env.MOCK_EMAIL_FAIL ?? "").trim().toLowerCase() === "true";
    if (simulateFailure) {
      const error = "Simulated email failure (MOCK_EMAIL_FAIL=true)";
      console.warn(`[mailer] MOCK EMAIL FAILURE for ${booking.referenceId}: ${error}. Booking kept; status will be email_failed.`);
      return { ok: false, mode: "mock", error };
    }

    const email = buildBookingEmail(booking, trip, ownerEmail ?? "owner (GMAIL_USER not set)");
    console.info(
      [
        `[mailer] MOCK EMAIL — nothing was sent (Gmail is not configured). Reference ${booking.referenceId}.`,
        `  To: ${ownerEmail ?? "(GMAIL_USER not set)"}`,
        `  From: ${config.gmailUser ?? "(GMAIL_USER not set)"}`,
        `  Reply-To: ${booking.name} <${booking.email}>`,
        `  Subject: ${email.subject}`,
        "  --- text body ---",
        ...email.text.split("\n").map((line) => `  ${line}`),
        "  -----------------",
      ].join("\n"),
    );
    return { ok: true, mode: "mock" };
  }

  const email = buildBookingEmail(booking, trip, ownerEmail);
  const mailPayload = {
    from: `Payanam <${config.gmailUser}>`,
    to: ownerEmail,
    replyTo: booking.email,
    subject: email.subject,
    text: email.text,
    html: email.html,
  };

  try {
    if (sendMailImpl) {
      const info = await sendMailImpl(mailPayload);
      return { ok: true, mode: "gmail", messageId: info.messageId };
    }

    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: config.gmailUser,
        pass: config.gmailAppPassword,
      },
    });

    const info = await transporter.sendMail(mailPayload);
    return { ok: true, mode: "gmail", messageId: info.messageId };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, mode: "gmail", error: `Gmail delivery failed: ${message.slice(0, 260)}` };
  }
}
