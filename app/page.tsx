"use client";

import { useState } from "react";
import { Loader2, Plane } from "lucide-react";

export default function HomePage() {
  const [name, setName] = useState("Da Nang Trip 2026");
  const [members, setMembers] = useState("Jet, Aina, Marcus, Li Wei");
  const [baseCurrency, setBaseCurrency] = useState("MYR");
  const [travelCurrency, setTravelCurrency] = useState("VND");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function createTrip() {
    setBusy(true);
    setError("");

    try {
      const res = await fetch("/api/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          baseCurrency,
          travelCurrency,
          members: members.split(",").map((m) => m.trim()).filter(Boolean)
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create trip.");
      window.location.href = data.inviteUrl;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create trip.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="phone min-h-screen px-4 py-8">
      <section className="rounded-[2rem] bg-white p-5 shadow-soft">
        <div className="mb-5 flex items-center gap-3">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-blue-600 text-white"><Plane /></div>
          <div>
            <h1 className="text-2xl font-black">Travel Bill Splitter</h1>
            <p className="text-sm text-slate-500">Shared link • OCR • currency • settlement</p>
          </div>
        </div>

        {error ? <div className="mb-3 rounded-2xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</div> : null}

        <Label>Trip name</Label>
        <input value={name} onChange={(e) => setName(e.target.value)} className="mb-4 w-full rounded-2xl border border-slate-200 px-4 py-3" />

        <Label>Members, comma separated</Label>
        <input value={members} onChange={(e) => setMembers(e.target.value)} className="mb-4 w-full rounded-2xl border border-slate-200 px-4 py-3" />

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Base currency</Label>
            <select value={baseCurrency} onChange={(e) => setBaseCurrency(e.target.value)} className="w-full rounded-2xl border border-slate-200 px-4 py-3">
              <option>MYR</option><option>USD</option><option>SGD</option>
            </select>
          </div>
          <div>
            <Label>Travel currency</Label>
            <select value={travelCurrency} onChange={(e) => setTravelCurrency(e.target.value)} className="w-full rounded-2xl border border-slate-200 px-4 py-3">
              <option>VND</option><option>THB</option><option>JPY</option><option>KRW</option><option>MYR</option><option>USD</option><option>SGD</option>
            </select>
          </div>
        </div>

        <button disabled={busy} onClick={createTrip} className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 px-4 py-3 font-black text-white disabled:opacity-50">
          {busy ? <Loader2 className="animate-spin" /> : null} Create shared trip
        </button>
      </section>
    </main>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <label className="mb-1 block text-sm font-black">{children}</label>;
}
