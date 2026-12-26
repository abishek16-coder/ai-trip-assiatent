import { NextRequest, NextResponse } from "next/server";
import { GoogleGenerativeAI, SchemaType, type Schema } from "@google/generative-ai";
import { auth } from "@/lib/auth";
import { ensureDatabase, requireSql } from "@/lib/db";
import { tripFormSchema, generatedTripSchema } from "@/lib/schemas";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY ?? "");

const responseSchema = {
  type: SchemaType.OBJECT,
  properties: {
    destination: { type: SchemaType.STRING },
    hotels: { type: SchemaType.ARRAY, items: { type: SchemaType.OBJECT, properties: { name: { type: SchemaType.STRING }, address: { type: SchemaType.STRING }, priceRange: { type: SchemaType.STRING }, rating: { type: SchemaType.NUMBER }, description: { type: SchemaType.STRING }, lat: { type: SchemaType.NUMBER }, lng: { type: SchemaType.NUMBER } }, required: ["name", "address", "priceRange", "rating", "description", "lat", "lng"] } },
    itinerary: { type: SchemaType.ARRAY, items: { type: SchemaType.OBJECT, properties: { day: { type: SchemaType.NUMBER }, theme: { type: SchemaType.STRING }, activities: { type: SchemaType.ARRAY, items: { type: SchemaType.OBJECT, properties: { name: { type: SchemaType.STRING }, description: { type: SchemaType.STRING }, ticketPrice: { type: SchemaType.STRING }, bestTime: { type: SchemaType.STRING }, travelTime: { type: SchemaType.STRING }, lat: { type: SchemaType.NUMBER }, lng: { type: SchemaType.NUMBER } }, required: ["name", "description", "ticketPrice", "bestTime", "travelTime", "lat", "lng"] } } }, required: ["day", "theme", "activities"] } },
  },
  required: ["destination", "hotels", "itinerary"],
};

function buildPrompt(data: { destination: string; days: number; budget: string; group: string; interests: string[] }) {
  return `Create a realistic ${data.days}-day ${data.budget}-budget trip to ${data.destination} for ${data.group}. Interests: ${data.interests.join(", ")}. Return 3-4 hotels with accurate coordinates and ${data.days} themed itinerary days containing 3-5 achievable activities per day. Include descriptions, ticket prices, best times, travel times, and coordinates. Tailor all recommendations to the group and budget.`;
}

async function generate(prompt: string) {
  const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash", generationConfig: { responseMimeType: "application/json", responseSchema: responseSchema as Schema, temperature: 0.7 } });
  const response = await model.generateContent(prompt);
  return JSON.parse(response.response.text());
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const parsed = tripFormSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid input", details: parsed.error.flatten() }, { status: 400 });

    await ensureDatabase();
    const sql = requireSql();
    const [limit] = await sql`INSERT INTO generation_limits (user_id, day, count) VALUES (${userId}, CURRENT_DATE, 1) ON CONFLICT (user_id, day) DO UPDATE SET count = generation_limits.count + 1 RETURNING count`;
    if (Number(limit.count) > 5) {
      await sql`UPDATE generation_limits SET count = count - 1 WHERE user_id = ${userId} AND day = CURRENT_DATE`;
      return NextResponse.json({ error: "Daily limit reached. You can generate up to 5 trips per day." }, { status: 429 });
    }

    let aiData: unknown;
    try {
      aiData = await generate(buildPrompt(parsed.data));
      let validated = generatedTripSchema.safeParse(aiData);
      if (!validated.success) {
        aiData = await generate(buildPrompt(parsed.data));
        validated = generatedTripSchema.safeParse(aiData);
      }
      if (!validated.success) return NextResponse.json({ error: "AI returned invalid data. Please try again." }, { status: 502 });

      const tripId = crypto.randomUUID();
      await sql`INSERT INTO trips (id, user_id, form_data, trip_data) VALUES (${tripId}, ${userId}, ${JSON.stringify(parsed.data)}::jsonb, ${JSON.stringify(validated.data)}::jsonb)`;
      return NextResponse.json({ tripId });
    } catch (error) {
      await sql`UPDATE generation_limits SET count = GREATEST(count - 1, 0) WHERE user_id = ${userId} AND day = CURRENT_DATE`;
      throw error;
    }
  } catch (error) {
    console.error("[generate-trip]", error);
    return NextResponse.json({ error: "Trip generation failed. Check server configuration and try again." }, { status: 500 });
  }
}
