import { getAuthUser } from "@/lib/auth-server";
import { getPublicOrigin, jsonError, jsonOk } from "@/lib/api";
import { ensureShare, revokeShare } from "@/lib/store";

type RouteContext = { params: Promise<{ id: string }> };

/**
 * Create (or reuse) the single revocable public share link for a trip.
 * Returns the unguessable token and the full read-only URL.
 */
export async function POST(request: Request, { params }: RouteContext) {
  const user = await getAuthUser(request);
  if (!user) return jsonError("Please sign in to share a trip.", 401);
  const { id } = await params;

  try {
    const share = await ensureShare(user.uid, id);
    if (!share) return jsonError("Trip not found.", 404);
    const url = `${getPublicOrigin(request)}/share/${share.token}`;
    return jsonOk({ share: { token: share.token, createdAt: share.createdAt, url } }, 201);
  } catch (error) {
    console.error("[api/trips/:id/share] create failed:", error);
    return jsonError("Could not create a share link right now. Please try again.", 500);
  }
}

/** Revoke the current share link. Old links stop working immediately. */
export async function DELETE(request: Request, { params }: RouteContext) {
  const user = await getAuthUser(request);
  if (!user) return jsonError("Please sign in to manage share links.", 401);
  const { id } = await params;

  try {
    const trip = await revokeShare(user.uid, id);
    if (!trip) return jsonError("Trip not found.", 404);
    return jsonOk({ ok: true, trip });
  } catch (error) {
    console.error("[api/trips/:id/share] revoke failed:", error);
    return jsonError("Could not revoke the share link right now. Please try again.", 500);
  }
}
