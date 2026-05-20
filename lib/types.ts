export type Currency = "MYR" | "VND" | "THB" | "USD" | "SGD" | "JPY" | "KRW";
export type InputMode = "receipt" | "food" | "manual" | "upload";
export type ChargeLabel = "tax" | "service_charge" | "discount" | "rounding" | "other";
export type AllocationMethod = "equal" | "proportional" | "payer_only";

export type Member = {
  id: string;
  trip_id: string;
  name: string;
  avatar: string | null;
  created_at?: string;
};

export type ItemAssignment = {
  id?: string;
  expense_item_id?: string;
  member_id: string;
  share_ratio: number;
  amount_original: number;
  amount_base: number;
};

export type ExpenseItem = {
  id: string;
  expense_id?: string;
  original_name: string;
  english_name: string;
  quantity: number;
  unit_price_original?: number | null;
  total_original: number;
  total_base: number;
  source: "ocr" | "food_ai" | "manual";
  confidence?: number | null;
  assignments: ItemAssignment[];
};

export type ExpenseCharge = {
  id?: string;
  label: ChargeLabel;
  description?: string | null;
  amount_original: number;
  amount_base: number;
  allocation_method: AllocationMethod;
};

export type Expense = {
  id: string;
  trip_id: string;
  title: string;
  paid_by_member_id: string;
  original_currency: Currency;
  base_currency: Currency;
  exchange_rate_to_base: number;
  rate_source: string;
  rate_fetched_at: string;
  image_path?: string | null;
  input_mode: InputMode;
  subtotal_original: number;
  charges_original: number;
  total_original: number;
  total_base: number;
  ocr_reviewed: boolean;
  created_at: string;
  items: ExpenseItem[];
  charges: ExpenseCharge[];
};

export type Trip = {
  id: string;
  name: string;
  base_currency: Currency;
  travel_currency: Currency;
  invite_code: string;
  created_at: string;
  members: Member[];
  expenses: Expense[];
};

export type DraftItem = {
  localId: string;
  originalName: string;
  englishName: string;
  quantity: number;
  unitPriceOriginal: number | null;
  totalOriginal: number;
  source: "ocr" | "food_ai" | "manual";
  confidence?: number | null;
  assignedMemberIds: string[];
};

export type DraftCharge = {
  localId: string;
  label: ChargeLabel;
  description?: string;
  amountOriginal: number;
  allocationMethod: AllocationMethod;
};
