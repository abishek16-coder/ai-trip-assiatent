import { getAuthUser } from "@/lib/auth-server";
import { firstZodMessage, jsonError, jsonOk, parseJsonBody, zodFieldErrors } from "@/lib/api";
import { tripEditSchema } from "@/lib/schemas";
import { deleteTrip, getTrip, updateTrip } from "@/lib/store";
import { buildEditedTripPatch } from "@/lib/trips-service";
import { getTripWeather } from "@/lib/weather";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: RouteContext) {
  const user = await getAuthUser(request);
  if (!user) return jsonError("Please sign in to view this trip.", 401);
  const { id } = await params;

  try {
    const trip = await getTrip(user.uid, id);
    if (!trip) return jsonError("Trip not found.", 404);
    // Weather is advisory: getTripWeather never throws and reports "unavailable" instead.
    const weather = await getTripWeather(trip.input.destination, trip.input.startDate, trip.input.endDate);
    return jsonOk({ trip, weather });
  } catch (error) {
    console.error("[api/trips/:id] load failed:", error);
    return jsonError("Could not load this trip right now. Please try again.", 500);
  }
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const user = await getAuthUser(request);
  if (!user) return jsonError("Please sign in to edit this trip.", 401);
  const { id } = await params;

  const parsedBody = await parseJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = tripEditSchema.safeParse(parsedBody.data);
  if (!parsed.success) {
    return jsonError(firstZodMessage(parsed.error), 400, { fieldErrors: zodFieldErrors(parsed.error) });
  }

  try {
    const trip = await getTrip(user.uid, id);
    if (!trip) return jsonError("Trip not found.", 404);

    const patch = buildEditedTripPatch(trip, parsed.data);
    const updated = await updateTrip(user.uid, id, patch);
    if (!updated) return jsonError("Trip not found.", 404);
    return jsonOk({ trip: updated });
  } catch (error) {
    console.error("[api/trips/:id] edit failed:", error);
    return jsonError("Could not save your changes right now. Please try again.", 500);
  }
}

export async function DELETE(request: Request, { params }: RouteContext) {
  const user = await getAuthUser(request);
  if (!user) return jsonError("Please sign in to delete this trip.", 401);
  const { id } = await params;

  try {
    const deleted = await deleteTrip(user.uid, id);
    if (!deleted) return jsonError("Trip not found.", 404);
    return jsonOk({ ok: true });
  } catch (error) {
    console.error("[api/trips/:id] delete failed:", error);
    return jsonError("Could not delete this trip right now. Please try again.", 500);
  }
}
