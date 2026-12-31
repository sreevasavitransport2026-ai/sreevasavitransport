-- ==============================================================================
-- SREE VASAVI TRANSPORT & SREE VASAVI LOGISTICS
-- Migration: LR Enhancements, Duplicate LR Protection, Invoice & Settings Fields
-- Run in Supabase SQL Editor
-- ==============================================================================

-- 1. TRIPS: Lorry Challan Number, Invoice Date Ref, Vehicle Type, Remarks/Description
ALTER TABLE trips
  ADD COLUMN IF NOT EXISTS lorry_challan_number text,
  ADD COLUMN IF NOT EXISTS invoice_date_ref date,
  ADD COLUMN IF NOT EXISTS vehicle_type text,
  ADD COLUMN IF NOT EXISTS remarks text,
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS trip_category text DEFAULT 'lr'; -- 'lr' | 'local'

-- Backfill default unit_type as 'fixed' where null
UPDATE trips SET unit_type = 'fixed' WHERE unit_type IS NULL OR unit_type = '';

-- Index for fast duplicate LR lookup per operating firm
CREATE INDEX IF NOT EXISTS idx_trips_company_lr ON trips(company_gstin, lr_number) WHERE lr_number IS NOT NULL AND lr_number <> '';
CREATE INDEX IF NOT EXISTS idx_trips_challan ON trips(lorry_challan_number) WHERE lorry_challan_number IS NOT NULL;

-- Optional hard constraint to prevent duplicate non-empty LR numbers within same firm:
-- (Uncomment after cleaning any historical duplicate LR numbers in your FY 26-27 data)
-- CREATE UNIQUE INDEX IF NOT EXISTS uq_trips_firm_lr
--   ON trips(company_gstin, lower(trim(lr_number)))
--   WHERE lr_number IS NOT NULL AND trim(lr_number) <> '';

-- 2. COMPANY SETTINGS: Payment/RTGS Details, MSME, Website, Jurisdiction
ALTER TABLE company_settings
  ADD COLUMN IF NOT EXISTS website text DEFAULT 'www.sreevasavilogistics.com',
  ADD COLUMN IF NOT EXISTS msme_number text DEFAULT 'UDYAM-TN-11-0072630',
  ADD COLUMN IF NOT EXISTS jurisdiction_text text DEFAULT 'Subject to Hosur Jurisdiction',
  ADD COLUMN IF NOT EXISTS bank_name text DEFAULT 'ICICI Bank',
  ADD COLUMN IF NOT EXISTS bank_account_name text,
  ADD COLUMN IF NOT EXISTS bank_account_number text,
  ADD COLUMN IF NOT EXISTS bank_account_type text DEFAULT 'Current A/c',
  ADD COLUMN IF NOT EXISTS bank_ifsc text,
  ADD COLUMN IF NOT EXISTS bank_branch text,
  ADD COLUMN IF NOT EXISTS default_reverse_charge boolean DEFAULT true;

-- Seed default settings values for Sree Vasavi Transport (Reverse Charge, Bill Of Supply)
UPDATE company_settings
SET
  website = COALESCE(NULLIF(website, ''), 'www.sreevasavilogistics.com'),
  msme_number = COALESCE(NULLIF(msme_number, ''), 'UDYAM-TN-11-0072630'),
  jurisdiction_text = COALESCE(NULLIF(jurisdiction_text, ''), 'Subject to Hosur Jurisdiction'),
  bank_account_name = COALESCE(NULLIF(bank_account_name, ''), 'SREE VASAVI TRANSPORT (Regd.)'),
  bank_account_number = COALESCE(NULLIF(bank_account_number, ''), '015605000035'),
  bank_account_type = COALESCE(NULLIF(bank_account_type, ''), 'Current A/c'),
  bank_ifsc = COALESCE(NULLIF(bank_ifsc, ''), 'ICIC0000156'),
  default_reverse_charge = true
WHERE gstin IN ('33GUPS2382N1ZF', '33ADIPR3963L1Z2');

-- Seed default settings values for Sree Vasavi Logistics (18% GST Forward Charge, NO Reverse Charge)
UPDATE company_settings
SET
  website = COALESCE(NULLIF(website, ''), 'www.sreevasavilogistics.com'),
  msme_number = COALESCE(NULLIF(msme_number, ''), 'UDYAM-TN-11-0072630'),
  jurisdiction_text = COALESCE(NULLIF(jurisdiction_text, ''), 'Subject to Hosur Jurisdiction'),
  bank_account_name = COALESCE(NULLIF(bank_account_name, ''), 'SREE VASAVI LOGISTICS'),
  bank_account_number = COALESCE(NULLIF(bank_account_number, ''), '478805000299'),
  bank_account_type = COALESCE(NULLIF(bank_account_type, ''), 'Current A/c'),
  bank_ifsc = COALESCE(NULLIF(bank_ifsc, ''), 'ICIC0004788'),
  default_gst_percent = 18.00,
  default_reverse_charge = false
WHERE gstin IN ('33GWYPP4027A1ZD', '33BDCPA8574M1ZD');

-- 3. SAVED LOCATIONS (for fast searchable Loading/Unloading Point autocomplete)
CREATE TABLE IF NOT EXISTS saved_locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_gstin text NOT NULL DEFAULT '33GUPS2382N1ZF',
  name text NOT NULL,
  created_at timestamptz DEFAULT now(),
  UNIQUE(company_gstin, name)
);

ALTER TABLE saved_locations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Enable all access on saved_locations" ON saved_locations;
CREATE POLICY "Enable all access on saved_locations" ON saved_locations FOR ALL USING (true) WITH CHECK (true);
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE saved_locations TO anon, authenticated;

-- 4. INVOICES: Force Sree Vasavi Logistics to 18% GST Forward Charge (No Reverse Charge)
UPDATE invoices
SET
  gst_percent = 18.00,
  reverse_charge = false
WHERE company_gstin IN ('33GWYPP4027A1ZD', '33BDCPA8574M1ZD');

-- 5. GRANTS
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE trips TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE company_settings TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE invoices TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE vehicles TO anon, authenticated;
