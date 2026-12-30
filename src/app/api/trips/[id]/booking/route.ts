import { getAuthUser } from "@/lib/auth-server";
import { firstZodMessage, getClientIp, jsonError, jsonOk, parseJsonBody, zodFieldErrors } from "@/lib/api";
import { sendBookingEmail } from "@/lib/mailer";
import { checkRateLimit } from "@/lib/rate-limit";
import { bookingRequestSchema, type Booking } from "@/lib/schemas";
import { createBooking, getTrip, markBookingEmail } from "@/lib/store";

// Resend HTTP calls are bounded by timeouts in the mailer; leave a little headroom.
export const maxDuration = 30;

type RouteContext = { params: Promise<{ id: string }> };

/**
 * Submits a booking REQUEST for one of the signed-in user's trips.
 *
 * Flow: validate -> rate limit -> save booking (status "new") -> email
 * OWNER_EMAIL with the customer's address as Reply-To -> update the delivery
 * fields. If the email fails, the booking is kept, marked status
 * "email_failed" and the error is logged; the response is still 201 so the
 * traveller keeps their reference ID.
 */
export async function POST(request: Request, { params }: RouteContext) {
  const user = await getAuthUser(request);
  if (!user) return jsonError("Please sign in to request a booking for this trip.", 401);
  const { id } = await params;

  const parsedBody = await parseJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = bookingRequestSchema.safeParse(parsedBody.data);
  if (!parsed.success) {
    return jsonError(firstZodMessage(parsed.error), 400, { fieldErrors: zodFieldErrors(parsed.error, true) });
  }

  const limit = await checkRateLimit("booking", user.uid, getClientIp(request));
  if (!limit.ok) {
    return jsonError(limit.message, 429, { retryAfterSeconds: limit.retryAfterSeconds }, { "Retry-After": String(limit.retryAfterSeconds) });
  }

  try {
    const trip = await getTrip(user.uid, id);
    if (!trip) return jsonError("Trip not found.", 404);

    // Saved first so the request survives even if the email step fails.
    const booking = await createBooking(user.uid, trip, parsed.data);

    let result: Awaited<ReturnType<typeof sendBookingEmail>>;
    try {
      result = await sendBookingEmail({ booking, trip });
    } catch (emailError) {
      const message = emailError instanceof Error ? emailError.message : String(emailError);
      result = { ok: false, mode: "gmail", error: message.slice(0, 300) };
    }

    if (result.ok) {
      const emailStatus = result.mode === "mock" ? "mock" : "sent";
      const updated = await markBookingEmail(booking.id, { status: "new", emailStatus, emailError: null });
      const finalBooking: Booking = updated ?? { ...booking, status: "new", emailStatus, emailError: null };
      return jsonOk({ booking: finalBooking, emailMode: result.mode, emailWarning: null }, 201);
    }

    console.error(
      `[api/trips/:id/booking] Email delivery failed for ${booking.referenceId} (booking kept, marked email_failed): ${result.error}`,
    );
    const updated = await markBookingEmail(booking.id, {
      status: "email_failed",
      emailStatus: "failed",
      emailError: result.error,
    });
    const finalBooking: Booking =
      updated ?? { ...booking, status: "email_failed", emailStatus: "failed", emailError: result.error };
    return jsonOk(
      {
        booking: finalBooking,
        emailMode: result.mode,
        emailWarning:
          "Your request was saved, but we could not email the travel desk automatically. Keep your reference ID and contact us directly to make sure it is seen.",
      },
      201,
    );
  } catch (error) {
    console.error("[api/trips/:id/booking] request failed:", error);
    return jsonError("Could not send your booking request right now. Please try again in a moment.", 500);
  }
}
