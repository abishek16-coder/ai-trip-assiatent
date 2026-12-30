/**
 * JSON Schema definitions sent to the AI providers in the prompt so the model
 * returns structured JSON (OpenRouter / Groq are OpenAI-compatible and asked
 * for `response_format: { type: "json_object" }`). Responses are still
 * validated with Zod afterwards — never trusted blindly.
 */

const ACTIVITY_PROPERTIES = {
  name: { type: "string", description: "Specific activity or stop name (do not invent hotel names, ratings or booking links)." },
  description: { type: "string", description: "One or two sentences describing what to do and why it suits this traveller." },
  time: { type: "string", description: "Start time in 24-hour format, e.g. 09:30." },
  duration: { type: "string", description: "Approximate duration, e.g. '2 hours'." },
  estimatedCost: {
    type: "integer",
    description: "Estimated cost in whole INR for ALL travellers combined (tickets/entries/experiences only; 0 if free).",
  },
  travelMethod: { type: "string", description: "How to reach this stop from the previous one, using the preferred transport." },
  tip: { type: "string", description: "One practical tip for this stop." },
} as const;

const DAY_PROPERTIES = {
  day: { type: "integer", description: "1-based day number of the trip." },
  title: { type: "string", description: "Short memorable theme for the day (max ~10 words)." },
  summary: { type: "string", description: "One or two sentences summarising the day." },
  activities: {
    type: "array",
    description: "3 to 5 activities in visit order.",
    minItems: 3,
    maxItems: 5,
    items: {
      type: "object",
      properties: ACTIVITY_PROPERTIES,
      required: ["name", "description", "time", "duration", "estimatedCost", "travelMethod", "tip"],
      additionalProperties: false,
      propertyOrdering: ["name", "description", "time", "duration", "estimatedCost", "travelMethod", "tip"],
    },
  },
} as const;

const CATEGORY_SCHEMA = {
  type: "object",
  properties: {
    estimatedCost: { type: "integer", description: "Estimated cost in whole INR for ALL travellers combined." },
    note: { type: "string", description: "Short explanation of what this estimate covers." },
  },
  required: ["estimatedCost", "note"],
  additionalProperties: false,
  propertyOrdering: ["estimatedCost", "note"],
} as const;

const BUDGET_SCHEMA = {
  type: "object",
  description:
    "Category estimates for the whole group in INR. Do NOT include totals or per-person amounts — the app calculates those.",
  properties: {
    stay: { ...CATEGORY_SCHEMA, description: "Accommodation for all nights." },
    food: { ...CATEGORY_SCHEMA, description: "Meals, snacks and drinks not already counted as activities." },
    localTransport: { ...CATEGORY_SCHEMA, description: "Local transport within the destination (no intercity travel)." },
    miscellaneous: { ...CATEGORY_SCHEMA, description: "Shopping, tips and a small buffer." },
  },
  required: ["stay", "food", "localTransport", "miscellaneous"],
  additionalProperties: false,
  propertyOrdering: ["stay", "food", "localTransport", "miscellaneous"],
} as const;

export function buildTripJsonSchema(expectedDays: number): Record<string, unknown> {
  return {
    type: "object",
    properties: {
      summary: { type: "string", description: "2–3 sentence overview of the trip and why it fits this traveller." },
      days: {
        type: "array",
        description: `Exactly ${expectedDays} day objects numbered 1..${expectedDays} in order.`,
        minItems: expectedDays,
        maxItems: expectedDays,
        items: {
          type: "object",
          properties: DAY_PROPERTIES,
          required: ["day", "title", "summary", "activities"],
          additionalProperties: false,
          propertyOrdering: ["day", "title", "summary", "activities"],
        },
      },
      budget: BUDGET_SCHEMA,
    },
    required: ["summary", "days", "budget"],
    additionalProperties: false,
    propertyOrdering: ["summary", "days", "budget"],
  };
}

export function buildDayJsonSchema(): Record<string, unknown> {
  return {
    type: "object",
    properties: {
      day: {
        type: "object",
        properties: DAY_PROPERTIES,
        required: ["day", "title", "summary", "activities"],
        additionalProperties: false,
        propertyOrdering: ["day", "title", "summary", "activities"],
      },
    },
    required: ["day"],
    additionalProperties: false,
    propertyOrdering: ["day"],
  };
}
