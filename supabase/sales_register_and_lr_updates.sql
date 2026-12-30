-- ==============================================================================
-- SQL MIGRATION: E-Way Bill, Split L&U / Other Charges, Credit Bill Days
-- Run once in Supabase SQL Editor. Safe to re-run (uses IF NOT EXISTS).
-- ==============================================================================

-- 1. TRIPS: Split Loading/Unloading + E-Way Bill No + Credit Bill Days
ALTER TABLE trips
  ADD COLUMN IF NOT EXISTS loading_unloading_company_amount numeric(10,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS loading_unloading_lorry_amount numeric(10,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS eway_bill_number text,
  ADD COLUMN IF NOT EXISTS credit_bill_days integer DEFAULT 0;

-- 2. INVOICES: Days-based Credit Period & Due Date
ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS credit_days integer DEFAULT 0,
  ADD COLUMN IF NOT EXISTS due_date date;

-- 3. CREDIT NOTES: Days-based Credit Period & Due Date
ALTER TABLE credit_notes
  ADD COLUMN IF NOT EXISTS credit_days integer DEFAULT 30,
  ADD COLUMN IF NOT EXISTS due_date date;

-- 4. LOCAL TRIPS: E-Way Bill No + Credit Bill Days
ALTER TABLE local_trips
  ADD COLUMN IF NOT EXISTS eway_bill_number text,
  ADD COLUMN IF NOT EXISTS credit_bill_days integer DEFAULT 0;

-- 5. Indexes for fast filtering by E-Way Bill & Credit Due Date
CREATE INDEX IF NOT EXISTS idx_trips_eway_bill ON trips(eway_bill_number);
CREATE INDEX IF NOT EXISTS idx_invoices_due_date ON invoices(due_date);
CREATE INDEX IF NOT EXISTS idx_credit_notes_due_date ON credit_notes(due_date);
