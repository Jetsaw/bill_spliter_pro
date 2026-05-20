import { getSupabaseAdmin } from "./supabaseAdmin";
import type { Expense, ExpenseCharge, ExpenseItem, ItemAssignment, Trip } from "./types";

export async function getTripByInvite(invite: string): Promise<Trip | null> {
  const supabase = getSupabaseAdmin();

  const { data: trip, error: tripError } = await supabase
    .from("trips").select("*").eq("invite_code", invite).single();

  if (tripError || !trip) return null;

  const [{ data: members, error: membersError }, { data: expenses, error: expensesError }] = await Promise.all([
    supabase.from("members").select("*").eq("trip_id", trip.id).order("created_at"),
    supabase.from("expenses").select("*").eq("trip_id", trip.id).order("created_at", { ascending: false })
  ]);

  if (membersError) throw membersError;
  if (expensesError) throw expensesError;

  const expenseIds = (expenses || []).map((e) => e.id);
  if (expenseIds.length === 0) return { ...trip, members: members || [], expenses: [] };

  const [{ data: items, error: itemsError }, { data: charges, error: chargesError }] = await Promise.all([
    supabase.from("expense_items").select("*").in("expense_id", expenseIds),
    supabase.from("expense_charges").select("*").in("expense_id", expenseIds)
  ]);

  if (itemsError) throw itemsError;
  if (chargesError) throw chargesError;

  const itemIds = (items || []).map((i) => i.id);
  let assignments: ItemAssignment[] = [];

  if (itemIds.length > 0) {
    const { data, error } = await supabase.from("item_assignments").select("*").in("expense_item_id", itemIds);
    if (error) throw error;
    assignments = (data || []).map((a) => ({
      ...a,
      share_ratio: Number(a.share_ratio),
      amount_original: Number(a.amount_original),
      amount_base: Number(a.amount_base)
    }));
  }

  const hydrated: Expense[] = (expenses || []).map((expense) => {
    const expenseItems: ExpenseItem[] = (items || []).filter((i) => i.expense_id === expense.id).map((item) => ({
      ...item,
      quantity: Number(item.quantity),
      unit_price_original: item.unit_price_original == null ? null : Number(item.unit_price_original),
      total_original: Number(item.total_original),
      total_base: Number(item.total_base),
      confidence: item.confidence == null ? null : Number(item.confidence),
      assignments: assignments.filter((a) => a.expense_item_id === item.id)
    }));

    const expenseCharges: ExpenseCharge[] = (charges || []).filter((c) => c.expense_id === expense.id).map((charge) => ({
      ...charge,
      amount_original: Number(charge.amount_original),
      amount_base: Number(charge.amount_base)
    }));

    return {
      ...expense,
      exchange_rate_to_base: Number(expense.exchange_rate_to_base),
      subtotal_original: Number(expense.subtotal_original),
      charges_original: Number(expense.charges_original),
      total_original: Number(expense.total_original),
      total_base: Number(expense.total_base),
      items: expenseItems,
      charges: expenseCharges
    };
  });

  return { ...trip, members: members || [], expenses: hydrated };
}
