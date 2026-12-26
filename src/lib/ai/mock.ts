import { countTripDays } from "../dates";
import {
  FOOD_PREFERENCE_LABELS,
  STAY_PREFERENCE_LABELS,
  TRANSPORT_PREFERENCE_LABELS,
  TRAVEL_TYPE_LABELS,
  type FoodPreference,
  type Interest,
  type TransportPreference,
} from "../options";
import {
  MAX_TRIP_DAYS,
  type Activity,
  type AiBudget,
  type AiTripResponse,
  type TripDay,
  type TripInput,
} from "../schemas";

/**
 * Deterministic sample itinerary generator used when no Gemini key is set
 * (mock mode). Everything produced here is clearly labelled as sample data in
 * the UI. Costs are crafted to stay within the given budget so the budget
 * warnings can still be exercised by editing the trip budget afterwards.
 */

type Slot = "morning" | "midday" | "afternoon" | "evening";

type ActivityTemplate = {
  name: string;
  description: string;
  time: string;
  duration: string;
  paid: boolean;
  tip: string;
  interest?: Interest;
};

type DayTheme = { title: string; summary: string };

type DraftActivity = {
  name: string;
  description: string;
  time: string;
  duration: string;
  travelMethod: string;
  tip: string;
  paid: boolean;
};

type DraftDay = {
  day: number;
  title: string;
  summary: string;
  activities: DraftActivity[];
};

const SLOTS: Slot[] = ["morning", "midday", "afternoon", "evening"];

const AREA_NAMES = [
  "the old quarter",
  "the lakeside",
  "the market district",
  "the palace quarter",
  "the artists' lane",
  "the garden district",
  "the riverside",
  "the fort side",
  "the temple quarter",
  "the bazaar lanes",
  "the museum district",
  "the cafe quarter",
] as const;

const SLOT_TEMPLATES: Record<Slot, ActivityTemplate[]> = {
  morning: [
    {
      name: "Orientation walk around {area} in {destination}",
      description:
        "Start with a slow loop around the busiest streets in the centre of {destination} to get your bearings and spot places to come back to.",
      time: "09:00",
      duration: "2 hours",
      paid: false,
      tip: "Go early — landmarks are quieter and the light is better for photos before 10 am.",
      interest: "history",
    },
    {
      name: "Guided heritage walk through {area}, {destination}",
      description:
        "Join a local walking tour covering the old quarter's architecture and stories; the guide fee is included in the estimate.",
      time: "09:30",
      duration: "2 hours",
      paid: true,
      tip: "Carry a refillable water bottle and wear shoes that can handle uneven lanes.",
      interest: "history",
    },
    {
      name: "Local breakfast crawl in {area}, {destination}",
      description:
        "Try two or three classic breakfast dishes from small neighbourhood shops close to the centre of {destination}.",
      time: "08:30",
      duration: "1.5 hours",
      paid: true,
      tip: "Order small portions at each stop so you can try more than one thing.",
      interest: "food",
    },
    {
      name: "Sunrise photography walk in {area}",
      description:
        "Head out at first light to photograph quieter streets and rooftops before the day's traffic builds up.",
      time: "06:45",
      duration: "1.5 hours",
      paid: false,
      tip: "Check sunrise time for your dates and keep a light jacket handy.",
      interest: "photography",
    },
  ],
  midday: [
    {
      name: "Regional thali lunch in {area}",
      description: "Sit down for a generous regional thali or set meal at a busy local restaurant in {destination}.",
      time: "13:00",
      duration: "1.5 hours",
      paid: true,
      tip: "Ask what the day's special is — set meals are usually freshest at peak lunch hour.",
      interest: "food",
    },
    {
      name: "Cafe lunch and people-watching in {area}",
      description: "Take a relaxed lunch at a neighbourhood cafe with a window seat and no rush afterwards.",
      time: "12:45",
      duration: "1 hour",
      paid: true,
      tip: "Keep the receipt if you plan to return for coffee later — many cafes offer a repeat-visit discount.",
      interest: "food",
    },
    {
      name: "Street-food tasting stroll in {area}",
      description: "Graze your way through a cluster of street stalls and small eateries recommended for local snacks.",
      time: "12:30",
      duration: "1.5 hours",
      paid: true,
      tip: "Pick stalls with a fast turnover and a queue of locals; carry cash for small payments.",
      interest: "local-markets",
    },
    {
      name: "Picnic lunch in a green corner of {area}",
      description: "Pick up takeaway food and eat it in one of the city's greener parks or gardens.",
      time: "13:00",
      duration: "1.5 hours",
      paid: true,
      tip: "Buy fruit and snacks from a nearby market in the morning for a cheaper picnic.",
      interest: "nature",
    },
  ],
  afternoon: [
    {
      name: "Museum or heritage site visit in {area}",
      description:
        "Spend the hottest part of the day indoors at a well-known museum or heritage building in {destination}.",
      time: "15:00",
      duration: "2.5 hours",
      paid: true,
      tip: "Check whether tickets are cheaper online and whether photography is allowed inside.",
      interest: "art",
    },
    {
      name: "Nature trail or garden visit nearby",
      description: "Take a short ride out to a park, garden or easy trail on the edge of {destination} and walk at an unhurried pace.",
      time: "15:00",
      duration: "2.5 hours",
      paid: true,
      tip: "Carry mosquito repellent and check the closing time before you set off.",
      interest: "nature",
    },
    {
      name: "Slow afternoon at a local cafe in {area}",
      description: "Ease off the pace with a long coffee or tea break, a book and some people-watching.",
      time: "15:30",
      duration: "2 hours",
      paid: true,
      tip: "This is a good slot to recharge devices and plan tomorrow's meals.",
      interest: "wellness",
    },
    {
      name: "Adventure activity with a local operator near {area}",
      description: "Book a short guided outdoor activity — such as kayaking, cycling or a zip-line — suited to beginners.",
      time: "14:30",
      duration: "3 hours",
      paid: true,
      tip: "Confirm the operator's safety gear and cancellation policy, and never pay the full amount in cash upfront.",
      interest: "adventure",
    },
    {
      name: "Beach or waterfront break",
      description: "Relax by the nearest beach, lake or riverside promenade with time for a swim or a barefoot walk.",
      time: "15:30",
      duration: "2 hours",
      paid: false,
      tip: "Keep valuables minimal and carry a dry bag for your phone.",
      interest: "beaches",
    },
    {
      name: "Browse local craft shops and galleries in {area}",
      description: "Wander through independent shops, studios and small galleries to see what local makers are producing.",
      time: "15:30",
      duration: "2 hours",
      paid: false,
      tip: "Compare prices at two or three shops before buying souvenirs.",
      interest: "shopping",
    },
  ],
  evening: [
    {
      name: "Sunset viewpoint walk near {area}",
      description: "Head to a popular sunset spot in {destination} and watch the sky change before dinner.",
      time: "18:00",
      duration: "1.5 hours",
      paid: false,
      tip: "Arrive 20–30 minutes early to find a comfortable spot.",
      interest: "photography",
    },
    {
      name: "Evening bazaar walk in {area}",
      description: "Explore a lively evening market for snacks, spices, textiles and souvenirs, with plenty of time to bargain.",
      time: "18:30",
      duration: "1.5 hours",
      paid: false,
      tip: "Start with a walk through the whole market before deciding what to buy.",
      interest: "local-markets",
    },
    {
      name: "Dinner featuring regional cuisine in {area}",
      description: "End the day with a proper sit-down dinner of regional dishes at a well-reviewed local restaurant.",
      time: "19:30",
      duration: "2 hours",
      paid: true,
      tip: "Reserve a table for weekends, or arrive early to beat the queue.",
      interest: "food",
    },
    {
      name: "Local cultural performance near {area}",
      description: "Look for a short folk performance, dance show or live acoustic set happening during your visit.",
      time: "19:00",
      duration: "2 hours",
      paid: true,
      tip: "Tickets for small venues are often sold at the door — reach 20 minutes early.",
      interest: "festivals",
    },
    {
      name: "Rooftop dinner over {area}",
      description: "Dine at a rooftop or terrace restaurant with a view over {destination} and a relaxed, unhurried menu.",
      time: "19:30",
      duration: "2 hours",
      paid: true,
      tip: "Ask for a terrace table when booking and check the weather forecast.",
      interest: "nightlife",
    },
    {
      name: "Live music evening in {area}",
      description: "Wind down with live music, a local drink or dessert at a comfortable bar near your stay.",
      time: "21:00",
      duration: "1.5 hours",
      paid: true,
      tip: "Check the venue's entry age and cover charge before you go.",
      interest: "nightlife",
    },
  ],
};

const ARRIVAL_THEME: DayTheme = {
  title: "Arrival & first impressions",
  summary: "Settle in, get oriented and taste a little of {destination} without rushing.",
};

const FAREWELL_THEME: DayTheme = {
  title: "Last tastes & farewell",
  summary: "A lighter final day for favourites, souvenirs and an easy exit from {destination}.",
};

const MID_THEMES: DayTheme[] = [
  { title: "Heritage & hidden lanes", summary: "Old streets, local history and an unhurried afternoon in {destination}." },
  { title: "Nature & open air", summary: "Step outside the busy centre of {destination} for views, green spaces and fresh air." },
  { title: "Food, markets & local life", summary: "Follow your appetite through markets, snack stalls and a relaxed evening in {destination}." },
  { title: "Art, craft & slow mornings", summary: "Museums, workshops and a gentler pace with time for coffee in {destination}." },
  { title: "Adventure day", summary: "A more active day around {destination} with an outdoor highlight and buffer time." },
  { title: "Neighbourhoods & shopping", summary: "Wander quieter districts of {destination}, pick up souvenirs and end with a good meal." },
];

const ALL_THEMES: DayTheme[] = [ARRIVAL_THEME, ...MID_THEMES, FAREWELL_THEME];

function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function fill(template: string, destination: string, area = "the city centre"): string {
  return template.replaceAll("{destination}", destination).replaceAll("{area}", area);
}

/** Picks a neighbourhood label for the day so names stay varied across a long trip. */
function areaForDay(destination: string, dayNumber: number, variant: number, regenerate: boolean): string {
  const base = hashString(destination.toLowerCase());
  const shift = regenerate ? variant : 0;
  const index = (base + (dayNumber - 1) * 5 + shift) % AREA_NAMES.length;
  return AREA_NAMES[Math.abs(index)];
}

function foodSentence(preference: FoodPreference): string {
  switch (preference) {
    case "vegetarian":
      return " Stick to vegetarian kitchens and look for the green-dot mark on packaged food.";
    case "vegan":
      return " Ask for no dairy or ghee and look for vegan-friendly menu labels.";
    case "jain":
      return " Request Jain preparation — no root vegetables, onion or garlic.";
    case "halal":
      return " Look for halal-certified or Muslim-owned eateries.";
    case "non_vegetarian":
      return " Try a regional meat or seafood speciality.";
    default:
      return "";
  }
}

function travelMethodFor(preference: TransportPreference, slotIndex: number): string {
  switch (preference) {
    case "public_transport":
      return slotIndex === 0 ? "Public transport from your stay" : "Local bus or metro, then walk";
    case "auto_rickshaw_taxi":
      return slotIndex === 0 ? "Auto-rickshaw or taxi from your stay" : "Auto-rickshaw or local taxi";
    case "cab":
      return slotIndex === 0 ? "App cab from your stay" : "App cab";
    case "self_drive":
      return "Self-drive or rental vehicle (check parking nearby)";
    case "walking":
      return slotIndex === 0 ? "Walk from your stay" : "On foot (short ride if it is too far)";
    default:
      return slotIndex === 0 ? "Walk or short ride from your stay" : "Walk, auto-rickshaw or local bus";
  }
}

function pickTemplate(
  slot: Slot,
  input: TripInput,
  seed: string,
  usedNames: Set<string>,
  area: string,
): { template: ActivityTemplate; name: string } {
  const variants = SLOT_TEMPLATES[slot];
  const nameOf = (template: ActivityTemplate) => fill(template.name, input.destination, area);
  const preferred = variants.filter((variant) => variant.interest && input.interests.includes(variant.interest));
  const order = hashString(`${seed}|prefer`) % 10 < 7 && preferred.length > 0 ? preferred : variants;
  let template = order[hashString(`${seed}|pick`) % order.length];

  if (usedNames.has(nameOf(template))) {
    // Prefer an unused variant in the same (interest-biased) shortlist, then any unused variant.
    const shortlistUnused = order.filter((variant) => !usedNames.has(nameOf(variant)));
    const allUnused = variants.filter((variant) => !usedNames.has(nameOf(variant)));
    const pool = shortlistUnused.length > 0 ? shortlistUnused : allUnused;
    if (pool.length > 0) {
      template = pool[hashString(`${seed}|alt`) % pool.length];
    }
  }

  let name = nameOf(template);
  if (usedNames.has(name)) {
    // Every variant in this area is taken (very long trips only): keep names unique with a suffix.
    let suffix = 2;
    while (usedNames.has(`${name} (part ${suffix})`)) suffix += 1;
    name = `${name} (part ${suffix})`;
  }
  usedNames.add(name);
  return { template, name };
}

function buildDayDraft(
  input: TripInput,
  dayNumber: number,
  totalDays: number,
  variant: number,
  usedNames: Set<string>,
  regenerate: boolean,
): DraftDay {
  const seedBase = `${input.destination.toLowerCase()}|${dayNumber}|${variant}`;
  const area = areaForDay(input.destination, dayNumber, variant, regenerate);

  let theme: DayTheme;
  if (regenerate) {
    theme = ALL_THEMES[hashString(`${seedBase}|theme`) % ALL_THEMES.length];
  } else if (dayNumber === 1) {
    theme = ARRIVAL_THEME;
  } else if (dayNumber === totalDays && totalDays > 1) {
    theme = FAREWELL_THEME;
  } else {
    theme = MID_THEMES[hashString(`${seedBase}|theme`) % MID_THEMES.length];
  }

  const activities: DraftActivity[] = SLOTS.map((slot, slotIndex) => {
    const { template, name } = pickTemplate(slot, input, `${seedBase}|${slot}`, usedNames, area);
    const isFoodStop = slot === "midday";
    return {
      name,
      description: fill(template.description, input.destination, area) + (isFoodStop ? foodSentence(input.foodPreference) : ""),
      time: template.time,
      duration: template.duration,
      travelMethod: travelMethodFor(input.transportPreference, slotIndex),
      tip: fill(template.tip, input.destination),
      paid: template.paid,
    };
  });

  return {
    day: dayNumber,
    title: fill(theme.title, input.destination, area),
    summary: fill(theme.summary, input.destination, area),
    activities,
  };
}

type BudgetEnvelope = {
  stay: number;
  food: number;
  localTransport: number;
  miscellaneous: number;
  activities: number;
  nights: number;
};

/** Splits ~88% of the total budget across categories, leaving a small headroom. */
function mockBudgetEnvelope(input: TripInput, totalDays: number): BudgetEnvelope {
  const target = Math.round(input.totalBudget * 0.88);
  const nights = Math.max(0, totalDays - 1);
  const stay = nights === 0 ? 0 : Math.round(target * 0.36);
  const food = Math.round(target * 0.24);
  const localTransport = Math.round(target * 0.12);
  const miscellaneous = Math.round(target * 0.08);
  const activities = Math.max(0, target - stay - food - localTransport - miscellaneous);
  return { stay, food, localTransport, miscellaneous, activities, nights };
}

function travellersLabel(travellers: number): string {
  return `${travellers} traveller${travellers === 1 ? "" : "s"}`;
}

function buildMockBudget(input: TripInput, envelope: BudgetEnvelope): AiBudget {
  const stayNote =
    envelope.nights === 0
      ? "Day trip — no overnight stay included. Sample estimate."
      : `Approx. ${envelope.nights} night${envelope.nights === 1 ? "" : "s"} · stay type: ${STAY_PREFERENCE_LABELS[input.stayPreference]} · ${travellersLabel(input.travellers)}. Sample estimate.`;

  return {
    stay: {
      estimatedCost: envelope.stay,
      note: stayNote,
    },
    food: {
      estimatedCost: envelope.food,
      note: `Meals, snacks and drinks for ${travellersLabel(input.travellers)} · ${FOOD_PREFERENCE_LABELS[input.foodPreference]} preference. Sample estimate.`,
    },
    localTransport: {
      estimatedCost: envelope.localTransport,
      note: `Local travel by ${TRANSPORT_PREFERENCE_LABELS[input.transportPreference].toLowerCase()} within ${input.destination}. Excludes travel from ${input.startCity}. Sample estimate.`,
    },
    miscellaneous: {
      estimatedCost: envelope.miscellaneous,
      note: "Shopping, tips and a small buffer. Sample estimate.",
    },
  };
}

function toActivity(draft: DraftActivity, estimatedCost: number): Activity {
  return {
    name: draft.name,
    description: draft.description,
    time: draft.time,
    duration: draft.duration,
    travelMethod: draft.travelMethod,
    tip: draft.tip,
    estimatedCost,
  };
}

function distributeCosts(drafts: DraftDay[], envelopeActivities: number): Map<string, number> {
  const paidPositions: Array<{ dayIndex: number; activityIndex: number }> = [];
  drafts.forEach((day, dayIndex) => {
    day.activities.forEach((activity, activityIndex) => {
      if (activity.paid) paidPositions.push({ dayIndex, activityIndex });
    });
  });

  const costs = new Map<string, number>();
  if (paidPositions.length === 0) return costs;

  const base = Math.floor(envelopeActivities / paidPositions.length);
  const remainder = envelopeActivities - base * paidPositions.length;
  paidPositions.forEach((position, index) => {
    costs.set(`${position.dayIndex}:${position.activityIndex}`, base + (index < remainder ? 1 : 0));
  });
  return costs;
}

function finalizeDays(drafts: DraftDay[], costs: Map<string, number>): TripDay[] {
  return drafts.map((draft, dayIndex) => ({
    day: draft.day,
    title: draft.title,
    summary: draft.summary,
    activities: draft.activities.map((activity, activityIndex) =>
      toActivity(activity, costs.get(`${dayIndex}:${activityIndex}`) ?? 0),
    ),
  }));
}

/* -------------------------------------------------------------------------- */
/*                              Public functions                              */
/* -------------------------------------------------------------------------- */

export function generateMockItinerary(input: TripInput): AiTripResponse {
  const requestedDays = countTripDays(input.startDate, input.endDate);
  const totalDays = Math.max(1, Math.min(requestedDays || 1, MAX_TRIP_DAYS));

  const usedNames = new Set<string>();
  const drafts = Array.from({ length: totalDays }, (_, index) =>
    buildDayDraft(input, index + 1, totalDays, 0, usedNames, false),
  );

  const envelope = mockBudgetEnvelope(input, totalDays);
  const days = finalizeDays(drafts, distributeCosts(drafts, envelope.activities));

  const summary = `A sample ${totalDays}-day ${TRAVEL_TYPE_LABELS[input.travelType].toLowerCase()} itinerary for ${input.destination} for ${travellersLabel(input.travellers)}. This is demo data generated without an AI key — explore it to see how Roamwise presents a plan, then add GEMINI_API_KEY and GEMINI_MODEL for a personalised one.`;

  return {
    summary,
    days,
    budget: buildMockBudget(input, envelope),
  };
}

export function generateMockDay(
  input: TripInput,
  dayNumber: number,
  existingDays: TripDay[],
  variant: number,
): TripDay {
  const requestedDays = countTripDays(input.startDate, input.endDate);
  const totalDays = Math.max(1, Math.min(requestedDays || 1, MAX_TRIP_DAYS));
  const envelope = mockBudgetEnvelope(input, totalDays);
  const dayAllowance = Math.floor(envelope.activities / totalDays);

  const namesInUse = new Set(existingDays.flatMap((day) => day.activities.map((activity) => activity.name)));
  const currentNames = existingDays.find((day) => day.day === dayNumber)?.activities.map((activity) => activity.name) ?? [];

  let fallback: DraftDay | null = null;
  for (let attempt = 0; attempt < 6; attempt++) {
    const draft = buildDayDraft(input, dayNumber, totalDays, variant + attempt * 37, new Set(namesInUse), true);
    fallback = draft;
    const newNames = draft.activities.map((activity) => activity.name);
    const isIdentical = newNames.length === currentNames.length && newNames.every((name, index) => name === currentNames[index]);
    if (!isIdentical) {
      const costs = distributeCosts([draft], dayAllowance);
      return finalizeDays([draft], costs)[0];
    }
  }

  // Extremely unlikely: every variant matched the current day. Return the last draft anyway.
  const costs = distributeCosts([fallback as DraftDay], dayAllowance);
  return finalizeDays([fallback as DraftDay], costs)[0];
}
