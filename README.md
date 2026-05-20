# Travel Bill Splitter — Production Starter

A production-oriented Next.js PWA for shared travel bill splitting.

## Features

- Shared trip link
- Supabase Postgres schema
- Supabase Storage receipt upload
- Choose payer before splitting
- Receipt photo OCR
- Food photo mode when there is no receipt
- Vietnamese-to-English item translation
- OCR review/edit screen
- Tax/service charge/discount support
- Tap-to-assign items to members
- Equal split per item
- Currency conversion with saved rate
- Dashboard with member totals
- Member detail page showing who owes who
- Server-side validation with Zod
- Server-only Supabase service role usage

## Setup

### 1. Install

```bash
npm install
```

### 2. Create Supabase project

Run the SQL in:

```text
supabase/migrations/001_initial_schema.sql
```

Create a private storage bucket:

```text
receipts
```

### 3. Environment

Copy:

```bash
cp .env.example .env.local
```

Fill:

```bash
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_RECEIPT_BUCKET=receipts
OPENAI_API_KEY=
```

Without `OPENAI_API_KEY`, OCR demo output works only in development.

### 4. Run

```bash
npm run dev
```

Open:

```text
http://localhost:3000
```

## Production deployment

Deploy to Vercel and add the same environment variables.

## Important production notes

1. Service role key is used only inside server Route Handlers. Never expose it to client components.
2. OCR output must always go through review before saving.
3. Old expenses save the exact exchange rate used at creation time.
4. Food photo mode should not hallucinate prices. Users must confirm item prices.
5. The UI uses tap-to-assign instead of drag-and-drop because it is more reliable on mobile.
6. Supabase RLS is enabled. Since this starter writes through server routes, policies are intentionally not opened to anon clients.
7. Add auth and per-user permissions if this becomes a public SaaS.

## Architecture

```text
Next.js App Router PWA
↓
Route Handlers
↓
Zod validation
↓
Supabase Postgres + Storage
↓
OpenAI Vision OCR
↓
Settlement calculation
```
