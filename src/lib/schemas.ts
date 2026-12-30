import { z } from "zod";
import { countTripDays, parseIsoDate } from "./dates";
import { FOOD_PREFERENCES, INTERESTS, STAY_PREFERENCES, TRANSPORT_PREFERENCES, TRAVEL_TYPES } from "./options";

export const MIN_TRIP_DAYS = 1;
export const MAX_TRIP_DAYS = 14;
export const MAX_TRAVELLERS = 20;
export const MIN_BUDGET_INR = 1_000;
export const MAX_BUDGET_INR = 100_000_000;
/** Upper bound for any single AI-provided cost line (guards against nonsense numbers). */
export const MAX_COST_LINE_INR = 50_000_000;

const isoDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date (YYYY-MM-DD)")
  .refine((value) => parseIsoDate(value) !== null, "Enter a valid calendar date");

/* -------------------------------------------------------------------------- */
/*                              Trip input form                               */
/* -------------------------------------------------------------------------- */

export const tripInputSchema = z
  .object({
    startCity: z.string().trim().min(2, "Start city is required").max(80, "Start city is too long"),
    destination: z.string().trim().min(2, "Destination is required").max(80, "Destination is too long"),
    startDate: isoDateSchema,
    endDate: isoDateSchema,
    travellers: z
      .number({ error: "Enter the number of travellers" })
      .int("Use a whole number of travellers")
      .min(1, "At least 1 traveller is required")
      .max(MAX_TRAVELLERS, `Up to ${MAX_TRAVELLERS} travellers`),
    totalBudget: z
      .number({ error: "Enter your total budget in INR" })
      .int("Use whole rupees")
      .min(MIN_BUDGET_INR, `Budget must be at least ₹${MIN_BUDGET_INR.toLocaleString("en-IN")}`)
      .max(MAX_BUDGET_INR, "That budget is too large"),
    travelType: z.enum(TRAVEL_TYPES, { error: "Choose a travel type" }),
    interests: z
      .array(z.enum(INTERESTS, { error: "Unknown interest" }))
      .min(1, "Pick at least one interest")
      .max(INTERESTS.length),
    foodPreference: z.enum(FOOD_PREFERENCES, { error: "Choose a food preference" }),
    cuisineNotes: z.string().trim().max(200, "Keep food notes under 200 characters").optional().default(""),
    stayPreference: z.enum(STAY_PREFERENCES, { error: "Choose a stay preference" }),
    transportPreference: z.enum(TRANSPORT_PREFERENCES, { error: "Choose a transport preference" }),
  })
  .superRefine((value, ctx) => {
    if (value.endDate < value.startDate) {
      ctx.addIssue({ code: "custom", path: ["endDate"], message: "End date must be on or after the start date" });
      return;
    }
    const days = countTripDays(value.startDate, value.endDate);
    if (days < MIN_TRIP_DAYS || days > MAX_TRIP_DAYS) {
      ctx.addIssue({
        code: "custom",
        path: ["endDate"],
        message: `Trips can be between ${MIN_TRIP_DAYS} and ${MAX_TRIP_DAYS} days long`,
      });
    }
  });

export type TripInput = z.infer<typeof tripInputSchema>;
export type TripInputForm = z.input<typeof tripInputSchema>;

/* -------------------------------------------------------------------------- */
/*                                AI output                                   */
/* -------------------------------------------------------------------------- */

export const activitySchema = z.object({
  name: z.string().trim().min(3, "Activity name is too short").max(120),
  description: z.string().trim().min(10, "Activity description is too short").max(700),
  time: z.string().trim().min(2, "Add a start time").max(40),
  duration: z.string().trim().min(2, "Add a duration").max(40),
  /** Whole INR for the entire group (all travellers combined). */
  estimatedCost: z.number().int("Cost must be whole rupees").min(0).max(MAX_COST_LINE_INR),
  travelMethod: z.string().trim().min(2, "Add how to get there").max(120),
  tip: z.string().trim().min(4, "Add a short tip").max(300),
});

export const tripDaySchema = z.object({
  /** 1-based position of the day in the trip. */
  day: z.number().int().min(1).max(MAX_TRIP_DAYS),
  title: z.string().trim().min(2, "Day title is too short").max(120),
  summary: z.string().trim().min(5, "Day summary is too short").max(600),
  activities: z.array(activitySchema).min(2, "Each day needs at least 2 activities").max(8, "Each day can have at most 8 activities"),
});

export const aiBudgetCategorySchema = z.object({
  estimatedCost: z.number().int("Cost must be whole rupees").min(0).max(MAX_COST_LINE_INR),
  note: z.string().trim().max(300).optional().default(""),
});

export const aiBudgetSchema = z.object({
  stay: aiBudgetCategorySchema,
  food: aiBudgetCategorySchema,
  localTransport: aiBudgetCategorySchema,
  miscellaneous: aiBudgetCategorySchema,
});

const aiTripResponseBaseSchema = z.object({
  summary: z.string().trim().min(10, "Trip summary is too short").max(1200),
  days: z.array(tripDaySchema).min(MIN_TRIP_DAYS).max(MAX_TRIP_DAYS),
  budget: aiBudgetSchema,
});

/** Validates the itinerary structure; day numbering/order is checked by a superRefine. */
export const aiTripResponseSchema = aiTripResponseBaseSchema.superRefine((value, ctx) => {
  value.days.forEach((day, index) => {
    if (day.day !== index + 1) {
      ctx.addIssue({
        code: "custom",
        path: ["days", index, "day"],
        message: `Days must be numbered sequentially starting at 1 (expected ${index + 1}, got ${day.day})`,
      });
    }
  });
});

export type Activity = z.infer<typeof activitySchema>;
export type TripDay = z.infer<typeof tripDaySchema>;
export type AiBudget = z.infer<typeof aiBudgetSchema>;
export type AiTripResponse = z.infer<typeof aiTripResponseBaseSchema>;

export const regeneratedDayResponseSchema = z.object({
  day: tripDaySchema,
});

export type RegeneratedDayResponse = z.infer<typeof regeneratedDayResponseSchema>;

/* -------------------------------------------------------------------------- */
/*                              Computed budget                               */
/* -------------------------------------------------------------------------- */

export const BUDGET_LINE_KEYS = ["stay", "food", "activities", "localTransport", "miscellaneous"] as const;
export type BudgetLineKey = (typeof BUDGET_LINE_KEYS)[number];

export const budgetLineSchema = z.object({
  key: z.enum(BUDGET_LINE_KEYS),
  label: z.string(),
  /** Whole INR for the entire group. */
  estimatedCost: z.number().int().min(0),
  note: z.string(),
});

export const budgetSummarySchema = z.object({
  currency: z.literal("INR"),
  lines: z.array(budgetLineSchema),
  activitiesTotal: z.number().int().min(0),
  totalEstimatedCost: z.number().int().min(0),
  perPersonCost: z.number().int().min(0),
  totalBudget: z.number().int().min(0),
  /** totalBudget - totalEstimatedCost (negative when over budget). */
  remaining: z.number().int(),
  withinBudget: z.boolean(),
  overBy: z.number().int().min(0),
  /** 0..100, capped for progress bars. */
  budgetUsedPercent: z.number().min(0).max(100),
});

export type BudgetLine = z.infer<typeof budgetLineSchema>;
export type BudgetSummary = z.infer<typeof budgetSummarySchema>;

/* -------------------------------------------------------------------------- */
/*                           Geocoding + saved trip                           */
/* -------------------------------------------------------------------------- */

export const placeSchema = z.object({
  day: z.number().int().min(1),
  activityIndex: z.number().int().min(0),
  name: z.string(),
  query: z.string(),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  displayName: z.string(),
  /** True when the marker is an illustrative offset (mock itinerary) rather than an exact geocode. */
  approximate: z.boolean(),
});

export const skippedPlaceSchema = z.object({
  day: z.number().int().min(1),
  activityIndex: z.number().int().min(0),
  name: z.string(),
  reason: z.string(),
});

export type Place = z.infer<typeof placeSchema>;
export type SkippedPlace = z.infer<typeof skippedPlaceSchema>;

/**
 * "gemini" is kept only so older saved trips still parse; new AI trips are
 * labelled with the provider that actually generated them ("openrouter" or
 * "groq" after the fallback).
 */
export const tripSourceSchema = z.enum(["openrouter", "groq", "gemini", "mock"]);
export type TripSource = z.infer<typeof tripSourceSchema>;

export const tripRouteSchema = z.object({
  day: z.number().int().min(1),
  /** Ordered [lat, lon] points of the road route returned by Geoapify Routing. */
  coordinates: z.array(z.tuple([z.number().min(-90).max(90), z.number().min(-180).max(180)])).min(2),
  provider: z.enum(["geoapify", "mapbox", "google"]),
});
export type TripRoute = z.infer<typeof tripRouteSchema>;

export const tripSchema = z.object({
  id: z.string().min(8).max(80),
  ownerUid: z.string().min(1),
  title: z.string().min(2).max(140),
  createdAt: z.string(),
  updatedAt: z.string(),
  source: tripSourceSchema,
  summary: z.string(),
  input: tripInputSchema,
  days: z.array(tripDaySchema).min(1).max(MAX_TRIP_DAYS),
  aiBudget: aiBudgetSchema,
  budget: budgetSummarySchema,
  places: z.array(placeSchema),
  skippedPlaces: z.array(skippedPlaceSchema),
  /** Optional road-route geometry per day (Geoapify Routing, live mode only). */
  routes: z.array(tripRouteSchema).max(MAX_TRIP_DAYS).optional().default([]),
  shareToken: z.string().nullable(),
  shareCreatedAt: z.string().nullable(),
});

export type Trip = z.infer<typeof tripSchema>;

/* -------------------------------------------------------------------------- */
/*                         Edit / share / mock auth                           */
/* -------------------------------------------------------------------------- */

export const tripEditSchema = z.object({
  title: z.string().trim().min(3, "Title must be at least 3 characters").max(120, "Title is too long"),
  travellers: z
    .number({ error: "Enter the number of travellers" })
    .int("Use a whole number of travellers")
    .min(1, "At least 1 traveller is required")
    .max(MAX_TRAVELLERS, `Up to ${MAX_TRAVELLERS} travellers`),
  totalBudget: z
    .number({ error: "Enter your total budget in INR" })
    .int("Use whole rupees")
    .min(MIN_BUDGET_INR, `Budget must be at least ₹${MIN_BUDGET_INR.toLocaleString("en-IN")}`)
    .max(MAX_BUDGET_INR, "That budget is too large"),
});

export type TripEdit = z.infer<typeof tripEditSchema>;

export const regenerateDayRequestSchema = z.object({
  day: z.number().int().min(1).max(MAX_TRIP_DAYS),
});

export const mockSignInSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(120),
  name: z.string().trim().min(1, "Enter your name").max(60).optional(),
});

export const shareTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{20,64}$/, "Invalid share token");

/* -------------------------------------------------------------------------- */
/*                              Booking request                               */
/* -------------------------------------------------------------------------- */

export const bookingRequestSchema = z.object({
  name: z.string().trim().min(2, "Please enter your full name").max(80, "Name is too long"),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9()\-\s]{7,20}$/, "Enter a valid phone number (digits, spaces, + and - only)"),
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(160),
  travellers: z
    .number({ error: "Enter the number of travellers" })
    .int("Use a whole number of travellers")
    .min(1, "At least 1 traveller is required")
    .max(MAX_TRAVELLERS, `Up to ${MAX_TRAVELLERS} travellers`),
  preferredDates: z.string().trim().min(3, "Tell us your preferred dates").max(120, "Keep preferred dates under 120 characters"),
  notes: z.string().trim().max(1000, "Keep notes under 1000 characters").optional().default(""),
  consent: z.boolean().refine((value) => value === true, {
    message: "Please confirm we may contact you about this request",
  }),
});

export type BookingRequest = z.infer<typeof bookingRequestSchema>;

export const bookingStatusSchema = z.enum(["new", "email_failed"]);
export type BookingStatus = z.infer<typeof bookingStatusSchema>;

export const emailStatusSchema = z.enum(["pending", "sent", "mock", "failed"]);
export type EmailStatus = z.infer<typeof emailStatusSchema>;

export const bookingSchema = z.object({
  id: z.string().min(8),
  referenceId: z.string().min(4),
  tripId: z.string().min(8),
  /** Auth uid of the user who submitted the request. */
  uid: z.string().min(1),
  name: z.string(),
  phone: z.string(),
  email: z.string(),
  travellers: z.number().int(),
  preferredDates: z.string(),
  notes: z.string(),
  consent: z.literal(true),
  status: bookingStatusSchema,
  emailStatus: emailStatusSchema,
  emailError: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type Booking = z.infer<typeof bookingSchema>;
