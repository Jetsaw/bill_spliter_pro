import type { Currency, Expense, Member } from "./types";

export const FALLBACK_RATES_TO_MYR: Record<Currency, number> = {
  MYR: 1,
  VND: 0.000169,
  THB: 0.13,
  USD: 4.72,
  SGD: 3.49,
  JPY: 0.032,
  KRW: 0.0034
};

export function roundNumber(value: number) {
  return Math.round(value * 100) / 100;
}

export function roundMoney(value: number, currency: Currency) {
  if (["VND", "JPY", "KRW"].includes(currency)) return Math.round(value);
  return roundNumber(value);
}

export function convertAmount(amount: number, rate: number, currency: Currency) {
  return roundMoney(amount * rate, currency);
}

export function formatMoney(amount: number, currency: Currency) {
  if (["VND", "JPY", "KRW"].includes(currency)) {
    return `${Math.round(amount).toLocaleString("en-US")} ${currency}`;
  }
  return `${currency} ${amount.toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function memberPaidBase(expenses: Expense[], memberId: string) {
  return roundNumber(expenses.reduce((sum, e) => e.paid_by_member_id === memberId ? sum + e.total_base : sum, 0));
}

function allocateChargesBase(expense: Expense, memberId: string) {
  const assignedIds = new Set<string>();
  expense.items.forEach((item) => item.assignments.forEach((a) => assignedIds.add(a.member_id)));
  if (!assignedIds.has(memberId)) return 0;

  const memberItemsBase = expense.items.reduce((sum, item) => {
    return sum + item.assignments.filter((a) => a.member_id === memberId).reduce((s, a) => s + a.amount_base, 0);
  }, 0);

  const subtotalBase = expense.items.reduce((sum, item) => sum + item.total_base, 0);

  return expense.charges.reduce((sum, charge) => {
    if (charge.allocation_method === "equal") return sum + charge.amount_base / Math.max(assignedIds.size, 1);
    if (charge.allocation_method === "payer_only") return expense.paid_by_member_id === memberId ? sum + charge.amount_base : sum;
    if (subtotalBase <= 0) return sum;
    return sum + charge.amount_base * (memberItemsBase / subtotalBase);
  }, 0);
}

export function memberConsumedBase(expenses: Expense[], memberId: string) {
  return roundNumber(expenses.reduce((sum, expense) => {
    const itemSum = expense.items.reduce((s, item) => {
      return s + item.assignments.filter((a) => a.member_id === memberId).reduce((aSum, a) => aSum + a.amount_base, 0);
    }, 0);
    return sum + itemSum + allocateChargesBase(expense, memberId);
  }, 0));
}

export function memberNetBase(expenses: Expense[], memberId: string) {
  return roundNumber(memberPaidBase(expenses, memberId) - memberConsumedBase(expenses, memberId));
}

export function calculateSettlements(members: Member[], expenses: Expense[]) {
  const creditors = members.map((m) => ({ member: m, amount: memberNetBase(expenses, m.id) }))
    .filter((x) => x.amount > 0.01).sort((a, b) => b.amount - a.amount);
  const debtors = members.map((m) => ({ member: m, amount: -memberNetBase(expenses, m.id) }))
    .filter((x) => x.amount > 0.01).sort((a, b) => b.amount - a.amount);

  const settlements: Array<{ from_member_id: string; to_member_id: string; amount_base: number }> = [];
  let i = 0, j = 0;

  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i].amount, creditors[j].amount);
    settlements.push({ from_member_id: debtors[i].member.id, to_member_id: creditors[j].member.id, amount_base: roundNumber(amount) });
    debtors[i].amount = roundNumber(debtors[i].amount - amount);
    creditors[j].amount = roundNumber(creditors[j].amount - amount);
    if (debtors[i].amount <= 0.01) i++;
    if (creditors[j].amount <= 0.01) j++;
  }

  return settlements;
}
