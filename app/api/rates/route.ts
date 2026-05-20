import { ok, serverError } from "@/lib/apiResponse";
import { FALLBACK_RATES_TO_MYR } from "@/lib/money";
import type { Currency } from "@/lib/types";
import { CurrencySchema } from "@/lib/validators";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const from = CurrencySchema.parse(url.searchParams.get("from") || "VND") as Currency;
    const to = CurrencySchema.parse(url.searchParams.get("to") || "MYR") as Currency;

    if (from === to) {
      return ok({ from, to, rate: 1, source: "same-currency", fetchedAt: new Date().toISOString() });
    }

    try {
      const res = await fetch(`https://api.frankfurter.app/latest?from=${from}&to=${to}`, { next: { revalidate: 3600 } });
      if (res.ok) {
        const data = await res.json();
        const rate = Number(data?.rates?.[to]);
        if (rate > 0) return ok({ from, to, rate, source: "frankfurter", fetchedAt: new Date().toISOString() });
      }
    } catch {}

    const rate = to === "MYR"
      ? FALLBACK_RATES_TO_MYR[from]
      : FALLBACK_RATES_TO_MYR[from] / FALLBACK_RATES_TO_MYR[to];

    return ok({ from, to, rate, source: "fallback-static", fetchedAt: new Date().toISOString() });
  } catch (error) {
    return serverError(error);
  }
}
