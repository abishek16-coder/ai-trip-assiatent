import { getAuthUser } from "@/lib/auth-server";
import { jsonError, jsonOk } from "@/lib/api";
import { listTrips } from "@/lib/store";

export async function GET(request: Request) {
  const user = await getAuthUser(request);
  if (!user) return jsonError("Please sign in to see your trips.", 401);

  try {
    const trips = await listTrips(user.uid);
    return jsonOk({ trips });
  } catch (error) {
    console.error("[api/trips] list failed:", error);
    return jsonError("Could not load your trips right now. Please try again.", 500);
  }
}
