import { badRequest, ok, serverError } from "@/lib/apiResponse";
import { createInviteCode } from "@/lib/invite";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { CreateTripSchema } from "@/lib/validators";

const avatars = ["😎", "👩🏻", "👨🏻‍💻", "🧑🏻", "🧕🏻", "🧔🏻", "👩🏻‍🎨", "🧑🏻‍✈️"];

export async function POST(req: Request) {
  try {
    const parsed = CreateTripSchema.safeParse(await req.json());
    if (!parsed.success) return badRequest("Invalid trip payload.", parsed.error.flatten());

    const supabase = getSupabaseAdmin();
    const inviteCode = createInviteCode();

    const { data: trip, error: tripError } = await supabase.from("trips").insert({
      name: parsed.data.name,
      base_currency: parsed.data.baseCurrency,
      travel_currency: parsed.data.travelCurrency,
      invite_code: inviteCode
    }).select("*").single();

    if (tripError) throw tripError;

    const payload = parsed.data.members.map((name, index) => ({
      trip_id: trip.id,
      name,
      avatar: avatars[index % avatars.length]
    }));

    const { data: members, error: membersError } = await supabase.from("members").insert(payload).select("*");
    if (membersError) throw membersError;

    return ok({ trip: { ...trip, members, expenses: [] }, inviteUrl: `/trip/${inviteCode}` }, { status: 201 });
  } catch (error) {
    return serverError(error);
  }
}
