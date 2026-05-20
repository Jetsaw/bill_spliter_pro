import { badRequest, notFound, ok, serverError } from "@/lib/apiResponse";
import { convertAmount, roundNumber } from "@/lib/money";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { ExpenseInputSchema } from "@/lib/validators";

export async function POST(req: Request, { params }: { params: Promise<{ invite: string }> }) {
  try {
    const { invite } = await params;
    const parsed = ExpenseInputSchema.safeParse(await req.json());
    if (!parsed.success) return badRequest("Invalid expense payload.", parsed.error.flatten());

    for (const item of parsed.data.items) {
      const ratioSum = item.assignedMemberIds.reduce((sum) => sum + 1 / item.assignedMemberIds.length, 0);
      if (item.assignedMemberIds.length === 0 || Math.abs(ratioSum - 1) > 0.001) {
        return badRequest("Every item must be assigned and ratios must equal 1.");
      }
    }

    const supabase = getSupabaseAdmin();

    const { data: trip, error: tripError } = await supabase.from("trips").select("id").eq("invite_code", invite).single();
    if (tripError || !trip) return notFound("Trip not found.");

    const { data: members, error: membersError } = await supabase.from("members").select("id").eq("trip_id", trip.id);
    if (membersError) throw membersError;
    const memberSet = new Set((members || []).map((m) => m.id));

    if (!memberSet.has(parsed.data.paidByMemberId)) return badRequest("Payer is not part of this trip.");

    for (const item of parsed.data.items) {
      for (const id of item.assignedMemberIds) {
        if (!memberSet.has(id)) return badRequest("Assigned member is not part of this trip.");
      }
    }

    const subtotalOriginal = roundNumber(parsed.data.items.reduce((sum, item) => sum + item.totalOriginal, 0));
    const chargesOriginal = roundNumber(parsed.data.charges.reduce((sum, charge) => sum + charge.amountOriginal, 0));
    const totalOriginal = roundNumber(subtotalOriginal + chargesOriginal);
    const totalBase = convertAmount(totalOriginal, parsed.data.exchangeRateToBase, parsed.data.baseCurrency);

    const { data: expense, error: expenseError } = await supabase.from("expenses").insert({
      trip_id: trip.id,
      title: parsed.data.title,
      paid_by_member_id: parsed.data.paidByMemberId,
      original_currency: parsed.data.originalCurrency,
      base_currency: parsed.data.baseCurrency,
      exchange_rate_to_base: parsed.data.exchangeRateToBase,
      rate_source: parsed.data.rateSource,
      rate_fetched_at: parsed.data.rateFetchedAt,
      image_path: parsed.data.imagePath || null,
      input_mode: parsed.data.inputMode,
      subtotal_original: subtotalOriginal,
      charges_original: chargesOriginal,
      total_original: totalOriginal,
      total_base: totalBase,
      ocr_reviewed: parsed.data.ocrReviewed
    }).select("*").single();

    if (expenseError) throw expenseError;

    for (const item of parsed.data.items) {
      const itemBase = convertAmount(item.totalOriginal, parsed.data.exchangeRateToBase, parsed.data.baseCurrency);

      const { data: dbItem, error: itemError } = await supabase.from("expense_items").insert({
        expense_id: expense.id,
        original_name: item.originalName,
        english_name: item.englishName,
        quantity: item.quantity,
        unit_price_original: item.unitPriceOriginal ?? null,
        total_original: item.totalOriginal,
        total_base: itemBase,
        source: item.source,
        confidence: item.confidence ?? null
      }).select("*").single();

      if (itemError) throw itemError;

      const share = 1 / item.assignedMemberIds.length;
      const assignments = item.assignedMemberIds.map((memberId) => ({
        expense_item_id: dbItem.id,
        member_id: memberId,
        share_ratio: share,
        amount_original: roundNumber(item.totalOriginal * share),
        amount_base: roundNumber(itemBase * share)
      }));

      const { error: assignmentError } = await supabase.from("item_assignments").insert(assignments);
      if (assignmentError) throw assignmentError;
    }

    if (parsed.data.charges.length > 0) {
      const charges = parsed.data.charges.map((charge) => ({
        expense_id: expense.id,
        label: charge.label,
        description: charge.description || null,
        amount_original: charge.amountOriginal,
        amount_base: convertAmount(charge.amountOriginal, parsed.data.exchangeRateToBase, parsed.data.baseCurrency),
        allocation_method: charge.allocationMethod
      }));

      const { error: chargeError } = await supabase.from("expense_charges").insert(charges);
      if (chargeError) throw chargeError;
    }

    return ok({ expenseId: expense.id }, { status: 201 });
  } catch (error) {
    return serverError(error);
  }
}
