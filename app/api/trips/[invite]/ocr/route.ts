import { badRequest, notFound, ok, serverError } from "@/lib/apiResponse";
import { getReceiptBucket } from "@/lib/env";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { OcrRequestSchema, OcrResultSchema } from "@/lib/validators";

function parseDataUrl(dataUrl: string) {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) throw new Error("Invalid image data.");
  const mimeType = match[1];
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.length > 5_000_000) throw new Error("Image too large. Max 5MB.");
  return { mimeType, buffer };
}

function demoResult(inputMode: string, currency: string) {
  if (inputMode === "food") {
    return {
      merchant: "Food photo estimate",
      currency,
      detectedTotalOriginal: null,
      subtotalOriginal: null,
      charges: [],
      warnings: ["Food photo mode identifies dishes only. Please enter prices manually."],
      items: [
        { originalName: "Cơm chiên", englishName: "Fried rice", quantity: 1, unitPriceOriginal: null, amountOriginal: 0, confidence: 0.76 },
        { originalName: "Cà phê sữa đá", englishName: "Iced milk coffee", quantity: 1, unitPriceOriginal: null, amountOriginal: 0, confidence: 0.8 },
        { originalName: "Gỏi cuốn", englishName: "Spring rolls", quantity: 1, unitPriceOriginal: null, amountOriginal: 0, confidence: 0.7 }
      ]
    };
  }

  return {
    merchant: "Highlands Coffee",
    currency,
    detectedTotalOriginal: 165900,
    subtotalOriginal: 158000,
    charges: [
      { label: "service_charge", description: "Service charge 5%", amountOriginal: 7900, allocationMethod: "proportional" }
    ],
    warnings: [],
    items: [
      { originalName: "Cà phê sữa đá", englishName: "Iced milk coffee", quantity: 2, unitPriceOriginal: 39000, amountOriginal: 78000, confidence: 0.92 },
      { originalName: "Bánh mì gà", englishName: "Chicken banh mi", quantity: 1, unitPriceOriginal: 45000, amountOriginal: 45000, confidence: 0.9 },
      { originalName: "Trà đào", englishName: "Peach tea", quantity: 1, unitPriceOriginal: 35000, amountOriginal: 35000, confidence: 0.89 }
    ]
  };
}

async function runVision(imageDataUrl: string, inputMode: string, currency: string) {
  if (!process.env.OPENAI_API_KEY) {
    if (process.env.NODE_ENV === "production") throw new Error("OPENAI_API_KEY is missing.");
    return demoResult(inputMode, currency);
  }

  const prompt = `
Return only JSON. Parse this image for a travel bill splitting app.
If it is a Vietnamese receipt, extract line items, charges and translate item names to English.
If it is a food photo, identify dishes but set amountOriginal to 0 when price is unknown.
Use currency ${currency}.
Schema:
{
 "merchant": string,
 "currency": "${currency}",
 "detectedTotalOriginal": number|null,
 "subtotalOriginal": number|null,
 "charges": [{"label":"tax|service_charge|discount|rounding|other","description":string,"amountOriginal":number,"allocationMethod":"equal|proportional|payer_only"}],
 "items": [{"originalName":string,"englishName":string,"quantity":number,"unitPriceOriginal":number|null,"amountOriginal":number,"confidence":number}],
 "warnings": string[]
}`;

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: process.env.OPENAI_VISION_MODEL || "gpt-4o-mini",
      temperature: 0.1,
      response_format: { type: "json_object" },
      messages: [
        { role: "user", content: [
          { type: "text", text: prompt },
          { type: "image_url", image_url: { url: imageDataUrl } }
        ]}
      ]
    })
  });

  if (!res.ok) throw new Error(`Vision API failed: ${await res.text()}`);

  const json = await res.json();
  const content = json.choices?.[0]?.message?.content;
  const parsed = OcrResultSchema.safeParse(JSON.parse(content));
  if (!parsed.success) throw new Error("OCR result failed schema validation.");
  return parsed.data;
}

export async function POST(req: Request, { params }: { params: Promise<{ invite: string }> }) {
  try {
    const { invite } = await params;
    const parsed = OcrRequestSchema.safeParse(await req.json());
    if (!parsed.success) return badRequest("Invalid OCR request.", parsed.error.flatten());

    const supabase = getSupabaseAdmin();
    const { data: trip, error: tripError } = await supabase.from("trips").select("id").eq("invite_code", invite).single();
    if (tripError || !trip) return notFound("Trip not found.");

    const { mimeType, buffer } = parseDataUrl(parsed.data.imageDataUrl);
    const ext = mimeType.includes("png") ? "png" : "jpg";
    const imagePath = `${trip.id}/${Date.now()}-${crypto.randomUUID()}.${ext}`;

    const { error: uploadError } = await supabase.storage.from(getReceiptBucket()).upload(imagePath, buffer, {
      contentType: mimeType,
      upsert: false
    });
    if (uploadError) throw uploadError;

    const result = await runVision(parsed.data.imageDataUrl, parsed.data.inputMode, parsed.data.currency);
    return ok({ imagePath, result });
  } catch (error) {
    return serverError(error);
  }
}
