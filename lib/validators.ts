import { z } from "zod";

export const CurrencySchema = z.enum(["MYR", "VND", "THB", "USD", "SGD", "JPY", "KRW"]);

export const CreateTripSchema = z.object({
  name: z.string().min(2).max(100),
  baseCurrency: CurrencySchema.default("MYR"),
  travelCurrency: CurrencySchema.default("VND"),
  members: z.array(z.string().min(1).max(60)).min(1).max(12)
});

export const OcrRequestSchema = z.object({
  imageDataUrl: z.string().startsWith("data:image/").max(7_000_000),
  inputMode: z.enum(["receipt", "food", "upload"]),
  currency: CurrencySchema
});

export const OcrResultSchema = z.object({
  merchant: z.string().max(120).optional(),
  currency: CurrencySchema,
  detectedTotalOriginal: z.number().min(0).nullable().optional(),
  subtotalOriginal: z.number().min(0).nullable().optional(),
  charges: z.array(z.object({
    label: z.enum(["tax", "service_charge", "discount", "rounding", "other"]),
    description: z.string().max(100).optional(),
    amountOriginal: z.number(),
    allocationMethod: z.enum(["equal", "proportional", "payer_only"]).optional()
  })).default([]),
  items: z.array(z.object({
    originalName: z.string().min(1).max(120),
    englishName: z.string().min(1).max(120),
    quantity: z.number().min(0).default(1),
    unitPriceOriginal: z.number().min(0).nullable().optional(),
    amountOriginal: z.number().min(0),
    confidence: z.number().min(0).max(1).nullable().optional()
  })).min(1).max(80),
  warnings: z.array(z.string()).default([])
});

export const ExpenseInputSchema = z.object({
  title: z.string().min(1).max(120),
  paidByMemberId: z.string().uuid(),
  originalCurrency: CurrencySchema,
  baseCurrency: CurrencySchema,
  exchangeRateToBase: z.number().gt(0),
  rateSource: z.string().min(1).max(80),
  rateFetchedAt: z.string().datetime(),
  inputMode: z.enum(["receipt", "food", "manual", "upload"]),
  imagePath: z.string().nullable().optional(),
  ocrReviewed: z.boolean(),
  items: z.array(z.object({
    originalName: z.string().min(1).max(120),
    englishName: z.string().min(1).max(120),
    quantity: z.number().min(0),
    unitPriceOriginal: z.number().min(0).nullable().optional(),
    totalOriginal: z.number().min(0),
    source: z.enum(["ocr", "food_ai", "manual"]),
    confidence: z.number().min(0).max(1).nullable().optional(),
    assignedMemberIds: z.array(z.string().uuid()).min(1)
  })).min(1),
  charges: z.array(z.object({
    label: z.enum(["tax", "service_charge", "discount", "rounding", "other"]),
    description: z.string().max(100).optional(),
    amountOriginal: z.number(),
    allocationMethod: z.enum(["equal", "proportional", "payer_only"]).default("proportional")
  })).default([])
});
