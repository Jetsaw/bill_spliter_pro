"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, ChevronRight, Loader2, Plus, ReceiptText, RefreshCcw, Users, WalletCards, X } from "lucide-react";
import type { Currency, DraftCharge, DraftItem, InputMode, Member, Trip } from "@/lib/types";
import { calculateSettlements, formatMoney, memberConsumedBase, memberNetBase, memberPaidBase, roundNumber } from "@/lib/money";

type FlowStep = "home" | "add" | "capture" | "review" | "assign" | "member";

function dataUrlFromFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function uid() {
  return crypto.randomUUID();
}

export function TripWorkspace({ invite }: { invite: string }) {
  const [trip, setTrip] = useState<Trip | null>(null);
  const [step, setStep] = useState<FlowStep>("home");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [selectedMember, setSelectedMember] = useState<Member | null>(null);

  const [title, setTitle] = useState("Lunch");
  const [payerId, setPayerId] = useState("");
  const [currency, setCurrency] = useState<Currency>("VND");
  const [inputMode, setInputMode] = useState<InputMode>("receipt");
  const [imageDataUrl, setImageDataUrl] = useState("");
  const [imagePath, setImagePath] = useState<string | null>(null);
  const [draftItems, setDraftItems] = useState<DraftItem[]>([]);
  const [draftCharges, setDraftCharges] = useState<DraftCharge[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [rate, setRate] = useState<{ rate: number; source: string; fetchedAt: string } | null>(null);

  const fileRef = useRef<HTMLInputElement | null>(null);

  async function loadTrip() {
    setLoading(true);
    const res = await fetch(`/api/trips/${invite}`, { cache: "no-store" });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to load trip.");
    } else {
      setTrip(data.trip);
      setCurrency(data.trip.travel_currency);
      if (!payerId && data.trip.members[0]) setPayerId(data.trip.members[0].id);
    }
    setLoading(false);
  }

  useEffect(() => {
    loadTrip();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invite]);

  async function fetchRate(from: Currency) {
    if (!trip) return;
    const res = await fetch(`/api/rates?from=${from}&to=${trip.base_currency}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to fetch rate.");
    setRate({ rate: Number(data.rate), source: data.source, fetchedAt: data.fetchedAt });
    return { rate: Number(data.rate), source: data.source, fetchedAt: data.fetchedAt };
  }

  async function handleFile(file: File) {
    const dataUrl = await dataUrlFromFile(file);
    setImageDataUrl(dataUrl);
  }

  async function processImage() {
    setBusy(true);
    setError("");
    try {
      await fetchRate(currency);
      const res = await fetch(`/api/trips/${invite}/ocr`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageDataUrl, inputMode, currency })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "OCR failed.");

      setImagePath(data.imagePath);
      setWarnings(data.result.warnings || []);
      setDraftItems(data.result.items.map((item: any) => ({
        localId: uid(),
        originalName: item.originalName,
        englishName: item.englishName,
        quantity: Number(item.quantity || 1),
        unitPriceOriginal: item.unitPriceOriginal == null ? null : Number(item.unitPriceOriginal),
        totalOriginal: Number(item.amountOriginal || 0),
        source: inputMode === "food" ? "food_ai" : "ocr",
        confidence: item.confidence ?? null,
        assignedMemberIds: []
      })));
      setDraftCharges((data.result.charges || []).map((charge: any) => ({
        localId: uid(),
        label: charge.label,
        description: charge.description || "",
        amountOriginal: Number(charge.amountOriginal || 0),
        allocationMethod: charge.allocationMethod || "proportional"
      })));
      setStep("review");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Image processing failed.");
    } finally {
      setBusy(false);
    }
  }

  function addManualItem() {
    setDraftItems((items) => [
      ...items,
      {
        localId: uid(),
        originalName: "Manual item",
        englishName: "Manual item",
        quantity: 1,
        unitPriceOriginal: null,
        totalOriginal: 0,
        source: "manual",
        assignedMemberIds: []
      }
    ]);
  }

  function updateItem(id: string, patch: Partial<DraftItem>) {
    setDraftItems((items) => items.map((item) => item.localId === id ? { ...item, ...patch } : item));
  }

  function toggleAssign(itemId: string, memberId: string) {
    setDraftItems((items) => items.map((item) => {
      if (item.localId !== itemId) return item;
      const exists = item.assignedMemberIds.includes(memberId);
      return {
        ...item,
        assignedMemberIds: exists ? item.assignedMemberIds.filter((id) => id !== memberId) : [...item.assignedMemberIds, memberId]
      };
    }));
  }

  async function saveExpense() {
    if (!trip || !payerId) return;
    setBusy(true);
    setError("");

    try {
      if (draftItems.some((item) => item.assignedMemberIds.length === 0)) {
        throw new Error("Assign every item to at least one member before saving.");
      }

      const fx = rate || await fetchRate(currency);
      if (!fx) throw new Error("Missing exchange rate.");

      const res = await fetch(`/api/trips/${invite}/expenses`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          paidByMemberId: payerId,
          originalCurrency: currency,
          baseCurrency: trip.base_currency,
          exchangeRateToBase: fx.rate,
          rateSource: fx.source,
          rateFetchedAt: fx.fetchedAt,
          inputMode,
          imagePath,
          ocrReviewed: true,
          items: draftItems.map((item) => ({
            originalName: item.originalName,
            englishName: item.englishName,
            quantity: Number(item.quantity || 1),
            unitPriceOriginal: item.unitPriceOriginal,
            totalOriginal: Number(item.totalOriginal || 0),
            source: item.source,
            confidence: item.confidence,
            assignedMemberIds: item.assignedMemberIds
          })),
          charges: draftCharges.map((charge) => ({
            label: charge.label,
            description: charge.description,
            amountOriginal: Number(charge.amountOriginal || 0),
            allocationMethod: charge.allocationMethod
          }))
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save expense.");

      resetDraft();
      await loadTrip();
      setStep("home");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setBusy(false);
    }
  }

  function resetDraft() {
    setTitle("Lunch");
    setInputMode("receipt");
    setImageDataUrl("");
    setImagePath(null);
    setDraftItems([]);
    setDraftCharges([]);
    setWarnings([]);
    setRate(null);
  }

  const totalBase = useMemo(() => trip?.expenses.reduce((sum, e) => sum + e.total_base, 0) || 0, [trip]);
  const settlements = useMemo(() => trip ? calculateSettlements(trip.members, trip.expenses) : [], [trip]);

  if (loading) {
    return <main className="phone grid min-h-screen place-items-center px-5"><Loader2 className="animate-spin" /></main>;
  }

  if (!trip) {
    return <main className="phone px-5 py-10"><p className="font-bold text-red-600">{error || "Trip not found."}</p></main>;
  }

  if (step === "member" && selectedMember) {
    const paid = memberPaidBase(trip.expenses, selectedMember.id);
    const consumed = memberConsumedBase(trip.expenses, selectedMember.id);
    const net = memberNetBase(trip.expenses, selectedMember.id);
    const related = settlements.filter((s) => s.from_member_id === selectedMember.id || s.to_member_id === selectedMember.id);

    return (
      <main className="phone min-h-screen bg-white px-4 py-5">
        <div className="mb-5 flex items-center justify-between">
          <button onClick={() => setStep("home")} className="rounded-full bg-slate-100 px-4 py-2 font-semibold">Back</button>
          <h1 className="font-black">{selectedMember.name}</h1>
          <span />
        </div>

        <div className="mb-4 flex items-center gap-3 rounded-[1.5rem] bg-blue-50 p-4">
          <div className="text-4xl">{selectedMember.avatar || "🧑🏻"}</div>
          <div>
            <p className="text-xl font-black">{selectedMember.name}</p>
            <p className="text-sm text-slate-500">Who owes who details</p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <SummaryTile label="Paid" value={formatMoney(paid, trip.base_currency)} />
          <SummaryTile label="Consumed" value={formatMoney(consumed, trip.base_currency)} />
          <SummaryTile label="Net" value={`${net >= 0 ? "+" : "-"}${formatMoney(Math.abs(net), trip.base_currency)}`} tone={net >= 0 ? "green" : "red"} />
        </div>

        <section className="mt-5 rounded-[1.5rem] border border-slate-200 p-4">
          <h2 className="mb-3 font-black">Settlement</h2>
          {related.length === 0 ? <p className="text-sm text-slate-500">No settlement needed yet.</p> : (
            <div className="space-y-2">
              {related.map((s, idx) => {
                const from = trip.members.find((m) => m.id === s.from_member_id)!;
                const to = trip.members.find((m) => m.id === s.to_member_id)!;
                return (
                  <div key={idx} className="flex items-center justify-between rounded-2xl bg-slate-50 p-3">
                    <span className="font-semibold">{from.name} → {to.name}</span>
                    <span className="font-black">{formatMoney(s.amount_base, trip.base_currency)}</span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="mt-5 rounded-[1.5rem] bg-amber-50 p-4">
          <p className="text-sm font-semibold">{selectedMember.name} should {net >= 0 ? "receive" : "pay"}</p>
          <p className={`text-3xl font-black ${net >= 0 ? "text-green-600" : "text-red-600"}`}>{formatMoney(Math.abs(net), trip.base_currency)}</p>
        </section>
      </main>
    );
  }

  return (
    <main className="phone min-h-screen px-4 pb-28 pt-4">
      <header className="mb-4 flex items-center justify-between">
        <div>
          <p className="text-sm text-slate-500">Shared trip link</p>
          <h1 className="text-2xl font-black">{trip.name}</h1>
          <p className="text-xs text-slate-500">Base: {trip.base_currency} • Travel: {trip.travel_currency}</p>
        </div>
        <button onClick={loadTrip} className="rounded-full bg-white p-3 shadow-card"><RefreshCcw size={18} /></button>
      </header>

      {error ? <div className="mb-3 rounded-2xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</div> : null}

      {step === "home" && (
        <>
          <section className="overflow-hidden rounded-[2rem] bg-white shadow-soft">
            <div className="bg-gradient-to-br from-blue-600 via-sky-400 to-emerald-300 p-5 text-white">
              <p className="text-sm opacity-90">{trip.members.length} travelers</p>
              <h2 className="mt-2 text-3xl font-black">Total trip spend</h2>
              <p className="mt-4 text-3xl font-black">{formatMoney(totalBase, trip.base_currency)}</p>
            </div>
            <div className="p-4">
              <button onClick={() => setStep("add")} className="flex w-full items-center justify-between rounded-2xl bg-blue-600 p-4 font-black text-white shadow-soft">
                <span className="flex items-center gap-2"><Plus /> Add expense</span>
                <ChevronRight />
              </button>
            </div>
          </section>

          <section className="mt-5">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-black">Members</h2>
              <p className="text-xs text-slate-500">Tap for who owes who</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {trip.members.map((m) => {
                const paid = memberPaidBase(trip.expenses, m.id);
                const consumed = memberConsumedBase(trip.expenses, m.id);
                const net = memberNetBase(trip.expenses, m.id);
                return (
                  <button key={m.id} onClick={() => { setSelectedMember(m); setStep("member"); }} className="rounded-[1.5rem] bg-white p-4 text-left shadow-card">
                    <div className="mb-3 flex items-center gap-2">
                      <span className="text-3xl">{m.avatar || "🧑🏻"}</span>
                      <span className="font-black">{m.name}</span>
                    </div>
                    <p className="text-xs text-slate-500">Paid {formatMoney(paid, trip.base_currency)}</p>
                    <p className="text-xs text-slate-500">Spend {formatMoney(consumed, trip.base_currency)}</p>
                    <p className={`mt-2 font-black ${net >= 0 ? "text-green-600" : "text-red-600"}`}>{net >= 0 ? "+" : "-"}{formatMoney(Math.abs(net), trip.base_currency)}</p>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="mt-5 rounded-[1.5rem] bg-white p-4 shadow-card">
            <h2 className="font-black">Recent expenses</h2>
            {trip.expenses.length === 0 ? <p className="mt-2 text-sm text-slate-500">No expense yet.</p> : (
              <div className="mt-3 space-y-2">
                {trip.expenses.slice(0, 6).map((e) => (
                  <div key={e.id} className="flex justify-between rounded-2xl bg-slate-50 p-3">
                    <span>
                      <span className="block font-bold">{e.title}</span>
                      <span className="text-xs text-slate-500">{e.items.length} items • {e.input_mode}</span>
                    </span>
                    <span className="font-black">{formatMoney(e.total_base, trip.base_currency)}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {step === "add" && (
        <section className="rounded-[2rem] bg-white p-4 shadow-soft">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-black">New expense</h2>
            <button onClick={() => setStep("home")}><X /></button>
          </div>

          <Label>Expense title</Label>
          <input value={title} onChange={(e) => setTitle(e.target.value)} className="mb-4 w-full rounded-2xl border border-slate-200 px-4 py-3" />

          <Label>Currency</Label>
          <select value={currency} onChange={(e) => setCurrency(e.target.value as Currency)} className="mb-4 w-full rounded-2xl border border-slate-200 px-4 py-3">
            {["VND", "MYR", "THB", "USD", "SGD", "JPY", "KRW"].map((c) => <option key={c}>{c}</option>)}
          </select>

          <Label>Who paid?</Label>
          <div className="mb-5 grid grid-cols-4 gap-2">
            {trip.members.map((m) => (
              <button key={m.id} onClick={() => setPayerId(m.id)} className={`rounded-2xl border p-2 ${payerId === m.id ? "border-blue-600 bg-blue-50" : "border-slate-200"}`}>
                <div className="text-2xl">{m.avatar || "🧑🏻"}</div>
                <div className="truncate text-xs font-bold">{m.name}</div>
              </button>
            ))}
          </div>

          <div className="space-y-2">
            <ModeButton icon={<ReceiptText />} title="Scan receipt" desc="OCR + translation + item prices" onClick={() => { setInputMode("receipt"); setStep("capture"); }} />
            <ModeButton icon={<Camera />} title="Take food photo" desc="AI identifies items; prices editable" onClick={() => { setInputMode("food"); setStep("capture"); }} />
            <ModeButton icon={<WalletCards />} title="Manual entry" desc="No image, type items yourself" onClick={async () => { await fetchRate(currency); setDraftItems([]); setDraftCharges([]); setStep("review"); }} />
          </div>
        </section>
      )}

      {step === "capture" && (
        <section className="rounded-[2rem] bg-white p-4 shadow-soft">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-black">{inputMode === "food" ? "Food photo" : "Receipt scan"}</h2>
            <button onClick={() => setStep("add")}><X /></button>
          </div>

          <div className="grid min-h-[280px] place-items-center overflow-hidden rounded-[1.5rem] bg-slate-100">
            {imageDataUrl ? <img src={imageDataUrl} alt="preview" className="max-h-[380px] w-full object-contain" /> : (
              <div className="p-8 text-center text-slate-500"><Camera className="mx-auto mb-3" /><p className="font-bold">Take or upload photo</p></div>
            )}
          </div>

          <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])} />

          <div className="mt-4 space-y-2">
            <button onClick={() => fileRef.current?.click()} className="w-full rounded-2xl border border-slate-200 px-4 py-3 font-bold">Use Camera / Upload Photo</button>
            <button disabled={!imageDataUrl || busy} onClick={processImage} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 px-4 py-3 font-black text-white disabled:opacity-50">
              {busy ? <Loader2 className="animate-spin" /> : null} Process image
            </button>
          </div>
        </section>
      )}

      {step === "review" && (
        <section className="rounded-[2rem] bg-white p-4 shadow-soft">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-black">Review items</h2>
            <button onClick={() => setStep("home")}><X /></button>
          </div>

          {warnings.length > 0 ? <div className="mb-3 rounded-2xl bg-amber-50 p-3 text-sm text-amber-800">{warnings.join(" ")}</div> : null}

          <div className="space-y-3">
            {draftItems.map((item) => (
              <div key={item.localId} className="rounded-2xl border border-slate-200 p-3">
                <input value={item.englishName} onChange={(e) => updateItem(item.localId, { englishName: e.target.value })} className="mb-2 w-full rounded-xl bg-slate-50 px-3 py-2 font-bold" />
                <input value={item.originalName} onChange={(e) => updateItem(item.localId, { originalName: e.target.value })} className="mb-2 w-full rounded-xl bg-slate-50 px-3 py-2 text-sm" />
                <div className="grid grid-cols-2 gap-2">
                  <input type="number" value={item.quantity} onChange={(e) => updateItem(item.localId, { quantity: Number(e.target.value) })} className="rounded-xl bg-slate-50 px-3 py-2" placeholder="Qty" />
                  <input type="number" value={item.totalOriginal} onChange={(e) => updateItem(item.localId, { totalOriginal: Number(e.target.value) })} className="rounded-xl bg-slate-50 px-3 py-2" placeholder={`Total ${currency}`} />
                </div>
              </div>
            ))}
          </div>

          <button onClick={addManualItem} className="mt-3 w-full rounded-2xl border border-slate-200 px-4 py-3 font-bold">+ Add item</button>

          <div className="mt-4 rounded-2xl bg-slate-50 p-3">
            <p className="font-black">Charges / Tax / Discount</p>
            {draftCharges.map((c) => (
              <div key={c.localId} className="mt-2 grid grid-cols-2 gap-2">
                <input value={c.description || c.label} onChange={(e) => setDraftCharges((list) => list.map((x) => x.localId === c.localId ? { ...x, description: e.target.value } : x))} className="rounded-xl bg-white px-3 py-2" />
                <input type="number" value={c.amountOriginal} onChange={(e) => setDraftCharges((list) => list.map((x) => x.localId === c.localId ? { ...x, amountOriginal: Number(e.target.value) } : x))} className="rounded-xl bg-white px-3 py-2" />
              </div>
            ))}
            <button onClick={() => setDraftCharges((x) => [...x, { localId: uid(), label: "other", description: "Other charge", amountOriginal: 0, allocationMethod: "proportional" }])} className="mt-2 text-sm font-bold text-blue-600">+ Add charge</button>
          </div>

          <button onClick={() => setStep("assign")} className="mt-4 w-full rounded-2xl bg-blue-600 px-4 py-3 font-black text-white">Assign items</button>
        </section>
      )}

      {step === "assign" && (
        <section className="rounded-[2rem] bg-white p-4 shadow-soft">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-black">Assign items</h2>
            <button onClick={() => setStep("review")}>Back</button>
          </div>

          <div className="space-y-3">
            {draftItems.map((item) => (
              <div key={item.localId} className="rounded-2xl border border-slate-200 p-3">
                <div className="mb-3 flex items-center justify-between">
                  <span>
                    <span className="block font-black">{item.englishName}</span>
                    <span className="text-xs text-slate-500">{formatMoney(item.totalOriginal, currency)}</span>
                  </span>
                  <button onClick={() => updateItem(item.localId, { assignedMemberIds: trip.members.map((m) => m.id) })} className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">Split all</button>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {trip.members.map((m) => {
                    const selected = item.assignedMemberIds.includes(m.id);
                    return (
                      <button key={m.id} onClick={() => toggleAssign(item.localId, m.id)} className={`rounded-2xl border p-2 ${selected ? "border-blue-600 bg-blue-50" : "border-slate-200"}`}>
                        <div className="text-2xl">{m.avatar || "🧑🏻"}</div>
                        <div className="truncate text-xs font-bold">{m.name}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <button disabled={busy} onClick={saveExpense} className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 px-4 py-3 font-black text-white disabled:opacity-50">
            {busy ? <Loader2 className="animate-spin" /> : null} Save expense
          </button>
        </section>
      )}
    </main>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <label className="mb-1 block text-sm font-black">{children}</label>;
}

function ModeButton({ icon, title, desc, onClick }: { icon: React.ReactNode; title: string; desc: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex w-full items-center justify-between rounded-2xl border border-slate-200 p-3 text-left">
      <span className="flex items-center gap-3">
        <span className="text-blue-600">{icon}</span>
        <span><span className="block font-black">{title}</span><span className="text-xs text-slate-500">{desc}</span></span>
      </span>
      <ChevronRight />
    </button>
  );
}

function SummaryTile({ label, value, tone }: { label: string; value: string; tone?: "green" | "red" }) {
  return (
    <div className="rounded-2xl bg-slate-50 p-3">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`text-sm font-black ${tone === "green" ? "text-green-600" : tone === "red" ? "text-red-600" : ""}`}>{value}</p>
    </div>
  );
}
