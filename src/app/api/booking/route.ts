import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { ensureDatabase, requireSql } from "@/lib/db";
import { bookingFormSchema } from "@/lib/schemas";
import { sendBookingEmail } from "@/lib/mailer";

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const parsed = bookingFormSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid booking data", details: parsed.error.flatten() }, { status: 400 });

    await ensureDatabase();
    const sql = requireSql();
    const [trip] = await sql`SELECT id, trip_data FROM trips WHERE id = ${parsed.data.tripId} AND user_id = ${userId}`;
    if (!trip) return NextResponse.json({ error: "Trip not found" }, { status: 404 });

    const destination = trip.trip_data.destination as string;
    const bookingId = crypto.randomUUID();
    await sql`INSERT INTO bookings (id, user_id, trip_id, destination, full_name, email, phone, travel_date, travelers, preferred_hotel, special_requests) VALUES (${bookingId}, ${userId}, ${parsed.data.tripId}, ${destination}, ${parsed.data.fullName}, ${parsed.data.email}, ${parsed.data.phone}, ${parsed.data.travelDate}, ${parsed.data.travelers}, ${parsed.data.preferredHotel}, ${parsed.data.specialRequests ?? null})`;

    try {
      await sendBookingEmail({ booking: parsed.data, destination, bookingId });
    } catch (error) {
      await sql`DELETE FROM bookings WHERE id = ${bookingId}`;
      throw error;
    }
    return NextResponse.json({ bookingId, success: true });
  } catch (error) {
    console.error("[booking]", error);
    return NextResponse.json({ error: "Booking request failed. Check server configuration and try again." }, { status: 500 });
  }
}
