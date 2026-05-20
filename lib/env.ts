export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable: ${name}`);
  return value;
}

export function getReceiptBucket() {
  return process.env.SUPABASE_RECEIPT_BUCKET || "receipts";
}
