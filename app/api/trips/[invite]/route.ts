import { badRequest, notFound, ok, serverError } from "@/lib/apiResponse";
import { getTripByInvite } from "@/lib/tripRepository";

export async function GET(_: Request, { params }: { params: Promise<{ invite: string }> }) {
  try {
    const { invite } = await params;
    if (!invite || invite.length < 4) return badRequest("Invalid invite code.");

    const trip = await getTripByInvite(invite);
    if (!trip) return notFound("Trip not found.");

    return ok({ trip });
  } catch (error) {
    return serverError(error);
  }
}
