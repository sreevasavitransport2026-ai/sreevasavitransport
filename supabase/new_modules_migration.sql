-- ==============================================================================
-- SREE VASAVI TRANSPORT — SUPABASE EXTENSION MIGRATION
-- Run this AFTER the base tables from supabase/schema.sql (Section 2) exist.
-- Safe to run multiple times (uses IF NOT EXISTS / ADD COLUMN IF NOT EXISTS).
-- Covers:
--   1. TDS & Fixed GST (5% / 18%) + Revised Bill columns on invoices
--   2. Credit Bills / Credit Notes (GST Nullification & Revised Bills)
--   3. Admin Notifications (All Changes, Credit Bills, <10% Margin Alerts)
--   4. Staff 30-Minute Edit Permission Requests
--   5. Driver Live Tracking Links & GPS Ping History
--   6. Local Trips & Local Invoices
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ------------------------------------------------------------------------------
-- 1. INVOICES: TDS, Fixed GST (5% / 18%), Revised Bill Reference Columns
-- ------------------------------------------------------------------------------
ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS gst_percent numeric(5,2) DEFAULT 5.00,
  ADD COLUMN IF NOT EXISTS gst_amount numeric(14,2) DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS tds_percent numeric(5,2) DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS tds_amount numeric(14,2) DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS net_after_tds numeric(14,2) DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS tds_status text DEFAULT 'pending', -- 'pending' | 'deducted' | 'certificate_received'
  ADD COLUMN IF NOT EXISTS tds_certificate_no text,
  ADD COLUMN IF NOT EXISTS is_revised boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS credit_note_ref text,
  ADD COLUMN IF NOT EXISTS reverse_charge boolean DEFAULT true;

CREATE INDEX IF NOT EXISTS idx_invoices_tds_status ON invoices(tds_status);
CREATE INDEX IF NOT EXISTS idx_invoices_is_revised ON invoices(is_revised);

-- Update default assigned modules for existing users (non-destructive)
ALTER TABLE app_users
  ALTER COLUMN assigned_modules
  SET DEFAULT ARRAY[
    'new-trip', 'direct-invoice', 'status-board', 'driver-tracking',
    'local-trips', 'invoices', 'clients', 'vehicles',
    'reports', 'payments', 'settings'
  ];

-- ------------------------------------------------------------------------------
-- 2. CREDIT NOTES / CREDIT BILLS (GST Nullification & Revised Bills)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS credit_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  credit_note_number text NOT NULL UNIQUE,
  credit_note_date date NOT NULL DEFAULT CURRENT_DATE,
  original_invoice_id uuid REFERENCES invoices(id) ON DELETE SET NULL,
  original_invoice_number text NOT NULL,
  client_id uuid REFERENCES clients(id) ON DELETE SET NULL,
  client_name text NOT NULL,
  company_gstin text DEFAULT '33GUPS2382N1ZF',
  credit_type text NOT NULL DEFAULT 'gst_nullify', -- 'gst_nullify' | 'partial' | 'full'
  taxable_amount numeric(14,2) DEFAULT 0.00,
  gst_percent numeric(5,2) DEFAULT 5.00,
  gst_amount numeric(14,2) DEFAULT 0.00,
  total_credit_amount numeric(14,2) NOT NULL DEFAULT 0.00,
  reason text,
  revised_invoice_number text,
  status text NOT NULL DEFAULT 'issued', -- 'issued' | 'revised' | 'adjusted'
  created_by text,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_credit_notes_client_id ON credit_notes(client_id);
CREATE INDEX IF NOT EXISTS idx_credit_notes_company_gstin ON credit_notes(company_gstin);
CREATE INDEX IF NOT EXISTS idx_credit_notes_orig_inv ON credit_notes(original_invoice_number);
CREATE INDEX IF NOT EXISTS idx_credit_notes_created_at ON credit_notes(created_at DESC);

ALTER TABLE credit_notes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all access credit_notes" ON credit_notes;
CREATE POLICY "Allow all access credit_notes" ON credit_notes FOR ALL USING (true) WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 3. ADMIN NOTIFICATIONS (Low Margin <10%, Edit Requests, Credit Bills, Changes)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS admin_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL DEFAULT 'activity', -- 'low_margin' | 'edit_request' | 'credit_note' | 'activity'
  severity text NOT NULL DEFAULT 'info', -- 'info' | 'warning' | 'danger' | 'success'
  title text NOT NULL,
  message text NOT NULL,
  module text DEFAULT 'System',
  entity_type text,
  entity_id text,
  actor_name text DEFAULT 'System',
  meta jsonb DEFAULT '{}'::jsonb,
  read boolean DEFAULT false,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_notifications_type ON admin_notifications(type);
CREATE INDEX IF NOT EXISTS idx_admin_notifications_read ON admin_notifications(read);
CREATE INDEX IF NOT EXISTS idx_admin_notifications_created_at ON admin_notifications(created_at DESC);

ALTER TABLE admin_notifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all access admin_notifications" ON admin_notifications;
CREATE POLICY "Allow all access admin_notifications" ON admin_notifications FOR ALL USING (true) WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 4. STAFF 30-MINUTE EDIT PERMISSION REQUESTS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS edit_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type text NOT NULL DEFAULT 'trip', -- 'trip' | 'local_trip' | 'invoice' | 'payment'
  entity_id text NOT NULL,
  record_label text NOT NULL,
  reason text NOT NULL,
  requested_by_id text,
  requested_by_name text NOT NULL,
  requested_at timestamptz DEFAULT now(),
  status text NOT NULL DEFAULT 'pending', -- 'pending' | 'approved' | 'rejected'
  reviewed_by text,
  reviewed_at timestamptz,
  expires_at timestamptz,
  admin_note text
);

CREATE INDEX IF NOT EXISTS idx_edit_requests_entity ON edit_requests(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_edit_requests_status ON edit_requests(status);
CREATE INDEX IF NOT EXISTS idx_edit_requests_requested_at ON edit_requests(requested_at DESC);

ALTER TABLE edit_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all access edit_requests" ON edit_requests;
CREATE POLICY "Allow all access edit_requests" ON edit_requests FOR ALL USING (true) WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 5. DRIVER LIVE TRACKING LINKS & GPS PINGS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS driver_tracking_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token text NOT NULL UNIQUE,
  trip_id text,
  trip_source text DEFAULT 'main', -- 'main' | 'local' | 'custom'
  company_gstin text DEFAULT '33GUPS2382N1ZF',
  load_id text,
  lr_number text,
  vehicle_number text,
  driver_name text,
  driver_phone text,
  from_location text,
  to_location text,
  client_name text,
  status text NOT NULL DEFAULT 'in_transit', -- 'in_transit' | 'at_checkpoint' | 'delivered' | 'completed'
  is_active boolean DEFAULT true,
  last_ping_at timestamptz,
  last_lat double precision,
  last_lng double precision,
  last_speed_kmh numeric(6,2),
  last_accuracy_m numeric(8,2),
  driver_note text,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tracking_links_token ON driver_tracking_links(token);
CREATE INDEX IF NOT EXISTS idx_tracking_links_gstin ON driver_tracking_links(company_gstin);
CREATE INDEX IF NOT EXISTS idx_tracking_links_active ON driver_tracking_links(is_active);

ALTER TABLE driver_tracking_links ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all access driver_tracking_links" ON driver_tracking_links;
CREATE POLICY "Allow all access driver_tracking_links" ON driver_tracking_links FOR ALL USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS driver_tracking_pings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  link_id uuid REFERENCES driver_tracking_links(id) ON DELETE CASCADE,
  token text NOT NULL,
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  accuracy numeric(8,2),
  speed_kmh numeric(6,2) DEFAULT 0,
  heading numeric(6,2) DEFAULT 0,
  status text DEFAULT 'in_transit',
  note text,
  device text,
  recorded_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tracking_pings_token ON driver_tracking_pings(token);
CREATE INDEX IF NOT EXISTS idx_tracking_pings_recorded_at ON driver_tracking_pings(recorded_at DESC);

ALTER TABLE driver_tracking_pings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all access driver_tracking_pings" ON driver_tracking_pings;
CREATE POLICY "Allow all access driver_tracking_pings" ON driver_tracking_pings FOR ALL USING (true) WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 6. LOCAL TRIPS & LOCAL INVOICES
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS local_trips (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_gstin text DEFAULT '33GUPS2382N1ZF',
  company_name text DEFAULT 'Sree Vasavi Transport',
  trip_category text DEFAULT 'local',
  load_id text NOT NULL,
  lr_number text,
  loading_date date NOT NULL DEFAULT CURRENT_DATE,
  client_id uuid REFERENCES clients(id) ON DELETE SET NULL,
  client_name text,
  vehicle_id uuid REFERENCES vehicles(id) ON DELETE SET NULL,
  vehicle_number text,
  from_location text,
  to_location text,
  local_zone text,
  driver_name text,
  driver_phone text,
  consignor text,
  consignee text,
  invoice_no_ref text,
  invoice_value numeric(14,2),
  packages text,
  description text,
  unit_type text DEFAULT 'MT', -- 'MT' | 'fixed' | 'custom'
  custom_unit text,
  actual_weight numeric(10,3),
  charged_weight numeric(10,3),
  rate numeric(12,2),
  vehicle_rate numeric(12,2),
  has_loading_unloading text DEFAULT 'no',
  loading_unloading_amount numeric(12,2) DEFAULT 0,
  other_charges jsonb DEFAULT '[]'::jsonb,
  freight_amount numeric(14,2) NOT NULL DEFAULT 0.00,
  base_vehicle_freight numeric(14,2) DEFAULT 0.00,
  vehicle_freight numeric(14,2) DEFAULT 0.00,
  profit numeric(14,2) DEFAULT 0.00,
  status text NOT NULL DEFAULT 'booked', -- 'booked' | 'in_transit' | 'completed'
  invoiced boolean DEFAULT false,
  local_invoice_id uuid,
  local_invoice_number text,
  notes text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_local_trips_gstin ON local_trips(company_gstin);
CREATE INDEX IF NOT EXISTS idx_local_trips_client_id ON local_trips(client_id);
CREATE INDEX IF NOT EXISTS idx_local_trips_status ON local_trips(status);
CREATE INDEX IF NOT EXISTS idx_local_trips_loading_date ON local_trips(loading_date DESC);

ALTER TABLE local_trips ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all access local_trips" ON local_trips;
CREATE POLICY "Allow all access local_trips" ON local_trips FOR ALL USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS local_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number text NOT NULL UNIQUE,
  invoice_date date NOT NULL DEFAULT CURRENT_DATE,
  company_gstin text DEFAULT '33GUPS2382N1ZF',
  company_name text DEFAULT 'Sree Vasavi Transport',
  client_id uuid REFERENCES clients(id) ON DELETE SET NULL,
  client_name text,
  po_number text,
  sub_total numeric(14,2) NOT NULL DEFAULT 0.00,
  gst_percent numeric(5,2) DEFAULT 5.00,
  gst_amount numeric(14,2) DEFAULT 0.00,
  tds_percent numeric(5,2) DEFAULT 0.00,
  tds_amount numeric(14,2) DEFAULT 0.00,
  net_amount numeric(14,2) NOT NULL DEFAULT 0.00,
  reverse_charge boolean DEFAULT true,
  notes text,
  trip_ids uuid[] DEFAULT ARRAY[]::uuid[],
  trips jsonb DEFAULT '[]'::jsonb,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_local_invoices_gstin ON local_invoices(company_gstin);
CREATE INDEX IF NOT EXISTS idx_local_invoices_client_id ON local_invoices(client_id);
CREATE INDEX IF NOT EXISTS idx_local_invoices_date ON local_invoices(invoice_date DESC);

ALTER TABLE local_invoices ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all access local_invoices" ON local_invoices;
CREATE POLICY "Allow all access local_invoices" ON local_invoices FOR ALL USING (true) WITH CHECK (true);

-- Add FK from local_trips -> local_invoices safely
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_local_trips_invoice'
  ) THEN
    ALTER TABLE local_trips
      ADD CONSTRAINT fk_local_trips_invoice
      FOREIGN KEY (local_invoice_id)
      REFERENCES local_invoices(id)
      ON DELETE SET NULL;
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 7. VEHICLES: Ownership Classification (Own vs Other), RC, Insurance & R2 Docs
-- ------------------------------------------------------------------------------
ALTER TABLE vehicles
  ADD COLUMN IF NOT EXISTS ownership_type text DEFAULT 'other', -- 'own' | 'other'
  ADD COLUMN IF NOT EXISTS rc_number text,
  ADD COLUMN IF NOT EXISTS registration_date date,
  ADD COLUMN IF NOT EXISTS chassis_number text,
  ADD COLUMN IF NOT EXISTS engine_number text,
  ADD COLUMN IF NOT EXISTS maker_model text,
  ADD COLUMN IF NOT EXISTS fuel_type text,
  ADD COLUMN IF NOT EXISTS rc_doc_url text, -- Cloudflare R2 URL
  ADD COLUMN IF NOT EXISTS insurance_policy_no text,
  ADD COLUMN IF NOT EXISTS insurer_name text,
  ADD COLUMN IF NOT EXISTS insurance_expiry date,
  ADD COLUMN IF NOT EXISTS insurance_doc_url text, -- Cloudflare R2 URL
  ADD COLUMN IF NOT EXISTS fc_expiry date,
  ADD COLUMN IF NOT EXISTS fc_doc_url text, -- Cloudflare R2 URL
  ADD COLUMN IF NOT EXISTS permit_type text,
  ADD COLUMN IF NOT EXISTS permit_expiry date,
  ADD COLUMN IF NOT EXISTS permit_doc_url text, -- Cloudflare R2 URL
  ADD COLUMN IF NOT EXISTS puc_expiry date,
  ADD COLUMN IF NOT EXISTS puc_doc_url text, -- Cloudflare R2 URL
  ADD COLUMN IF NOT EXISTS tax_expiry date,
  ADD COLUMN IF NOT EXISTS tax_doc_url text, -- Cloudflare R2 URL
  ADD COLUMN IF NOT EXISTS compliance_notes text;

CREATE INDEX IF NOT EXISTS idx_vehicles_ownership_type ON vehicles(ownership_type);
CREATE INDEX IF NOT EXISTS idx_vehicles_insurance_expiry ON vehicles(insurance_expiry);
CREATE INDEX IF NOT EXISTS idx_vehicles_fc_expiry ON vehicles(fc_expiry);

-- ==============================================================================
-- VERIFICATION QUERY (Optional - run to confirm all new tables exist)
-- ==============================================================================
-- SELECT table_name FROM information_schema.tables
-- WHERE table_schema = 'public'
-- ORDER BY table_name;
