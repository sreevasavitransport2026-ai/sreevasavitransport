-- Run once in Supabase SQL Editor to add split Loading & Unloading columns to trips
ALTER TABLE trips
  ADD COLUMN IF NOT EXISTS loading_unloading_company_amount numeric(10,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS loading_unloading_lorry_amount numeric(10,2) DEFAULT 0;
