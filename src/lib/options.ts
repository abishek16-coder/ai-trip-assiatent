/**
 * Shared option lists + human-readable labels used by the planner form,
 * validation schemas and AI prompts.
 */

export const TRAVEL_TYPES = ["leisure", "adventure", "cultural", "romantic", "family", "workation"] as const;
export type TravelType = (typeof TRAVEL_TYPES)[number];

export const TRAVEL_TYPE_OPTIONS: ReadonlyArray<{ value: TravelType; label: string; description: string }> = [
  { value: "leisure", label: "Leisure", description: "Easy pace, sightseeing and good food" },
  { value: "adventure", label: "Adventure", description: "Trekking, water sports and outdoors" },
  { value: "cultural", label: "Cultural", description: "Heritage, museums and local traditions" },
  { value: "romantic", label: "Romantic", description: "Slow mornings and special evenings" },
  { value: "family", label: "Family", description: "Kid-friendly and comfortable pacing" },
  { value: "workation", label: "Workation", description: "Work-friendly hours with room to explore" },
];
export const TRAVEL_TYPE_LABELS: Record<TravelType, string> = Object.fromEntries(
  TRAVEL_TYPE_OPTIONS.map((o) => [o.value, o.label]),
) as Record<TravelType, string>;

export const INTERESTS = [
  "history",
  "food",
  "nature",
  "beaches",
  "nightlife",
  "shopping",
  "art",
  "adventure",
  "wellness",
  "photography",
  "festivals",
  "local-markets",
] as const;
export type Interest = (typeof INTERESTS)[number];

export const INTEREST_OPTIONS: ReadonlyArray<{ value: Interest; label: string }> = [
  { value: "history", label: "History & heritage" },
  { value: "food", label: "Food & street eats" },
  { value: "nature", label: "Nature & landscapes" },
  { value: "beaches", label: "Beaches" },
  { value: "nightlife", label: "Nightlife" },
  { value: "shopping", label: "Shopping" },
  { value: "art", label: "Art & museums" },
  { value: "adventure", label: "Adventure sports" },
  { value: "wellness", label: "Wellness & spas" },
  { value: "photography", label: "Photography spots" },
  { value: "festivals", label: "Festivals & events" },
  { value: "local-markets", label: "Local markets" },
];
export const INTEREST_LABELS: Record<Interest, string> = Object.fromEntries(
  INTEREST_OPTIONS.map((o) => [o.value, o.label]),
) as Record<Interest, string>;

export const FOOD_PREFERENCES = ["any", "vegetarian", "vegan", "jain", "halal", "non_vegetarian"] as const;
export type FoodPreference = (typeof FOOD_PREFERENCES)[number];

export const FOOD_PREFERENCE_OPTIONS: ReadonlyArray<{ value: FoodPreference; label: string }> = [
  { value: "any", label: "No restriction" },
  { value: "vegetarian", label: "Vegetarian" },
  { value: "vegan", label: "Vegan" },
  { value: "jain", label: "Jain" },
  { value: "halal", label: "Halal" },
  { value: "non_vegetarian", label: "Non-vegetarian" },
];
export const FOOD_PREFERENCE_LABELS: Record<FoodPreference, string> = Object.fromEntries(
  FOOD_PREFERENCE_OPTIONS.map((o) => [o.value, o.label]),
) as Record<FoodPreference, string>;

export const STAY_PREFERENCES = [
  "hostel",
  "budget_hotel",
  "midrange_hotel",
  "boutique_homestay",
  "luxury_hotel",
  "apartment",
] as const;
export type StayPreference = (typeof STAY_PREFERENCES)[number];

export const STAY_PREFERENCE_OPTIONS: ReadonlyArray<{ value: StayPreference; label: string }> = [
  { value: "hostel", label: "Hostel / dorm" },
  { value: "budget_hotel", label: "Budget hotel" },
  { value: "midrange_hotel", label: "Mid-range hotel" },
  { value: "boutique_homestay", label: "Boutique stay / homestay" },
  { value: "luxury_hotel", label: "Luxury hotel" },
  { value: "apartment", label: "Apartment / self-catering" },
];
export const STAY_PREFERENCE_LABELS: Record<StayPreference, string> = Object.fromEntries(
  STAY_PREFERENCE_OPTIONS.map((o) => [o.value, o.label]),
) as Record<StayPreference, string>;

export const TRANSPORT_PREFERENCES = [
  "public_transport",
  "auto_rickshaw_taxi",
  "cab",
  "self_drive",
  "walking",
  "mixed",
] as const;
export type TransportPreference = (typeof TRANSPORT_PREFERENCES)[number];

export const TRANSPORT_PREFERENCE_OPTIONS: ReadonlyArray<{ value: TransportPreference; label: string }> = [
  { value: "public_transport", label: "Public transport" },
  { value: "auto_rickshaw_taxi", label: "Auto-rickshaw / taxi" },
  { value: "cab", label: "App cab" },
  { value: "self_drive", label: "Self-drive / rental" },
  { value: "walking", label: "Mostly walking" },
  { value: "mixed", label: "A mix of everything" },
];
export const TRANSPORT_PREFERENCE_LABELS: Record<TransportPreference, string> = Object.fromEntries(
  TRANSPORT_PREFERENCE_OPTIONS.map((o) => [o.value, o.label]),
) as Record<TransportPreference, string>;

export const BUDGET_LINE_LABELS = {
  stay: "Stay",
  food: "Food & drinks",
  activities: "Activities & entry tickets",
  localTransport: "Local transport",
  miscellaneous: "Miscellaneous & buffer",
} as const;
