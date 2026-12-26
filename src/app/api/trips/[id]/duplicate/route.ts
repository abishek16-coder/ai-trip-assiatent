import { getAuthUser } from "@/lib/auth-server";
import { jsonError, jsonOk } from "@/lib/api";
import { duplicateTrip } from "@/lib/store";

type RouteContext = { params: Promise<{ id: string }> };

/** Duplicate a trip owned by the signed-in user as a new trip (no share link copied). */
export async function POST(request: Request, { params }: RouteContext) {
  const user = await getAuthUser(request);
  if (!user) return jsonError("Please sign in to duplicate a trip.", 401);
  const { id } = await params;

  try {
    const trip = await duplicateTrip(user.uid, id);
    if (!trip) return jsonError("Trip not found.", 404);
    return jsonOk({ trip }, 201);
  } catch (error) {
    console.error("[api/trips/:id/duplicate] failed:", error);
    return jsonError("Could not duplicate this trip right now. Please try again.", 500);
  }
}
