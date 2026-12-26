import { z } from "zod";

export const tripFormSchema = z.object({
  destination: z.string().min(2, "Destination is required"),
  days: z.number().int().min(1).max(14),
  budget: z.enum(["economy", "moderate", "luxury"]),
  group: z.enum(["solo", "couple", "family", "friends"]),
  interests: z.array(z.string()).min(1, "Select at least one interest"),
});

export type TripFormData = z.infer<typeof tripFormSchema>;

export const hotelSchema = z.object({
  name: z.string(),
  address: z.string(),
  priceRange: z.string(),
  rating: z.number(),
  description: z.string(),
  lat: z.number(),
  lng: z.number(),
});

export const activitySchema = z.object({
  name: z.string(),
  description: z.string(),
  ticketPrice: z.string(),
  bestTime: z.string(),
  travelTime: z.string(),
  lat: z.number(),
  lng: z.number(),
});

export const itineraryDaySchema = z.object({
  day: z.number(),
  theme: z.string(),
  activities: z.array(activitySchema),
});

export const generatedTripSchema = z.object({
  destination: z.string(),
  hotels: z.array(hotelSchema),
  itinerary: z.array(itineraryDaySchema),
});

export type GeneratedTrip = z.infer<typeof generatedTripSchema>;
export type Hotel = z.infer<typeof hotelSchema>;
export type Activity = z.infer<typeof activitySchema>;
export type ItineraryDay = z.infer<typeof itineraryDaySchema>;

export const bookingFormSchema = z.object({
  tripId: z.string(),
  fullName: z.string().min(2, "Full name is required"),
  email: z.string().email("Invalid email address"),
  phone: z.string().min(7, "Phone number is required"),
  travelDate: z.string().min(1, "Travel date is required"),
  travelers: z.number().int().min(1).max(20),
  preferredHotel: z.string().min(1, "Please select a hotel"),
  specialRequests: z.string().optional(),
});

export type BookingFormData = z.infer<typeof bookingFormSchema>;
