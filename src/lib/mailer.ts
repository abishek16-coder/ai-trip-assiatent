import nodemailer from "nodemailer";
import type { BookingFormData } from "./schemas";

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.GMAIL_USER,
    pass: process.env.GMAIL_APP_PASSWORD,
  },
});

interface SendBookingEmailOptions {
  booking: BookingFormData;
  destination: string;
  bookingId: string;
}

export async function sendBookingEmail({
  booking,
  destination,
  bookingId,
}: SendBookingEmailOptions) {
  const ownerHtml = `
    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #1a1a2e;">New Booking Request</h2>
      <p><strong>Booking ID:</strong> ${bookingId}</p>
      <hr/>
      <h3>Trip Details</h3>
      <p><strong>Destination:</strong> ${destination}</p>
      <p><strong>Trip ID:</strong> ${booking.tripId}</p>
      <h3>Traveler Details</h3>
      <p><strong>Name:</strong> ${booking.fullName}</p>
      <p><strong>Email:</strong> ${booking.email}</p>
      <p><strong>Phone:</strong> ${booking.phone}</p>
      <p><strong>Travel Date:</strong> ${booking.travelDate}</p>
      <p><strong>Number of Travelers:</strong> ${booking.travelers}</p>
      <p><strong>Preferred Hotel:</strong> ${booking.preferredHotel}</p>
      <p><strong>Special Requests:</strong> ${booking.specialRequests || "None"}</p>
    </div>
  `;

  const guestHtml = `
    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #1a1a2e;">Your Booking Request Received!</h2>
      <p>Hi ${booking.fullName},</p>
      <p>We've received your booking request for <strong>${destination}</strong>. Our team will review it and get back to you within 24 hours.</p>
      <hr/>
      <h3>Your Booking Summary</h3>
      <p><strong>Booking ID:</strong> ${bookingId}</p>
      <p><strong>Destination:</strong> ${destination}</p>
      <p><strong>Travel Date:</strong> ${booking.travelDate}</p>
      <p><strong>Travelers:</strong> ${booking.travelers}</p>
      <p><strong>Hotel:</strong> ${booking.preferredHotel}</p>
      <hr/>
      <p style="color: #666;">If you have any questions, please reply to this email.</p>
    </div>
  `;

  await Promise.all([
    transporter.sendMail({
      from: process.env.GMAIL_USER,
      to: process.env.OWNER_EMAIL,
      subject: `New Booking Request – ${destination} (${bookingId})`,
      html: ownerHtml,
    }),
    transporter.sendMail({
      from: process.env.GMAIL_USER,
      to: booking.email,
      subject: `Booking Confirmed – ${destination}`,
      html: guestHtml,
    }),
  ]);
}
