-- ==============================================================================
-- SREE VASAVI TRANSPORT & SREE VASAVI LOGISTICS — COMPLETE FRESH SUPABASE SETUP
-- ==============================================================================
-- Paste and run this ENTIRE file in Supabase SQL Editor on a fresh database.
-- All tables are created in exact dependency order, followed by indexes, RLS
-- policies, auth stored procedures, and seed data. Safe to re-run.
-- ==============================================================================

-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ==============================================================================
-- 2. CORE TABLES (Dependency Order)
-- ==============================================================================

-- [2.1] APP USERS
CREATE TABLE IF NOT EXISTS app_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username text NOT NULL UNIQUE,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  full_name text NOT NULL,
  phone text,
  role text NOT NULL DEFAULT 'staff' CHECK (role IN ('admin', 'manager', 'staff', 'accountant', 'operator')),
  operating_gstin text NOT NULL DEFAULT '33GUPS2382N1ZF',
  is_active boolean DEFAULT true,
  assigned_modules text[] DEFAULT ARRAY[
    'new-trip', 'direct-invoice', 'status-board', 'driver-tracking',
    'local-trips', 'invoices', 'clients', 'vehicles',
    'reports', 'payments', 'settings'
  ],
  assigned_company_ids text[] DEFAULT ARRAY[]::text[],
  assigned_company_name text DEFAULT 'All Companies',
  last_login timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- [2.2] COMPANY SETTINGS
CREATE TABLE IF NOT EXISTS company_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_name text NOT NULL DEFAULT 'Sree Vasavi Transport',
  address text NOT NULL DEFAULT '1, Sree Vasavi Arcade, Beside Income Tax Office, Near Old Bus Stand, Annamalai Nagar, Hosur, Tamil Nadu 635109',
  email text NOT NULL DEFAULT 'sreevasavitransporthosur@gmail.com',
  phone text NOT NULL DEFAULT '9944121306',
  gstin text NOT NULL DEFAULT '33GUPS2382N1ZF',
  sac_code text NOT NULL DEFAULT '9965',
  branch_state text NOT NULL DEFAULT 'TAMIL NADU',
  pan text NOT NULL DEFAULT 'GLIPS2382N',
  default_gst_percent numeric(5,2) DEFAULT 5.00,
  invoice_prefix text DEFAULT 'SVT-26-27/',
  tagline text DEFAULT 'TRUST • TRANSPORT • TOGETHER',
  updated_at timestamptz DEFAULT now()
);

-- [2.3] CLIENTS
CREATE TABLE IF NOT EXISTS clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_gstin text NOT NULL DEFAULT '33GUPS2382N1ZF',
  company_name text DEFAULT 'Sree Vasavi Transport',
  name text NOT NULL,
  address text,
  gstin text,
  pan text,
  state text,
  phone text,
  email text,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now()
);

-- [2.4] VEHICLES (Own vs Others + RC, Insurance, Compliance & Cloudflare R2 Docs)
CREATE TABLE IF NOT EXISTS vehicles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_gstin text NOT NULL DEFAULT '33GUPS2382N1ZF',
  company_name text DEFAULT 'Sree Vasavi Transport',
  vehicle_number text NOT NULL UNIQUE,
  vehicle_type text,
  ownership_type text DEFAULT 'other', -- 'own' | 'other'
  owner_name text,
  owner_phone text,
  rc_number text,
  registration_date date,
  chassis_number text,
  engine_number text,
  maker_model text,
  fuel_type text,
  rc_doc_url text,
  insurance_policy_no text,
  insurer_name text,
  insurance_expiry date,
  insurance_doc_url text,
  fc_expiry date,
  fc_doc_url text,
  permit_type text,
  permit_expiry date,
  permit_doc_url text,
  puc_expiry date,
  puc_doc_url text,
  tax_expiry date,
  tax_doc_url text,
  compliance_notes text,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now()
);

-- [2.5] INVOICES (Fixed GST 5%/18%, TDS & Revised Bills)
CREATE TABLE IF NOT EXISTS invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_gstin text NOT NULL DEFAULT '33GUPS2382N1ZF',
  company_name text DEFAULT 'Sree Vasavi Transport',
  invoice_number text NOT NULL UNIQUE,
  client_id uuid REFERENCES clients(id) ON DELETE RESTRICT,
  invoice_date date NOT NULL DEFAULT current_date,
  po_number text,
  sub_total numeric(14,2) NOT NULL DEFAULT 0.00,
  gst_percent numeric(5,2) NOT NULL DEFAULT 5.00,
  gst_amount numeric(14,2) NOT NULL DEFAULT 0.00,
  tds_percent numeric(5,2) NOT NULL DEFAULT 0.00,
  tds_amount numeric(14,2) NOT NULL DEFAULT 0.00,
  net_amount numeric(14,2) NOT NULL DEFAULT 0.00,
  net_after_tds numeric(14,2) NOT NULL DEFAULT 0.00,
  tds_status text DEFAULT 'pending', -- 'pending' | 'deducted' | 'certificate_received'
  tds_certificate_no text,
  reverse_charge boolean DEFAULT true,
  is_direct boolean DEFAULT false,
  is_revised boolean DEFAULT false,
  credit_note_ref text,
  notes text,
  created_at timestamptz DEFAULT now()
);

-- [2.6] TRIPS / LR
CREATE TABLE IF NOT EXISTS trips (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_gstin text NOT NULL DEFAULT '33GUPS2382N1ZF',
  company_name text DEFAULT 'Sree Vasavi Transport',
  load_id text NOT NULL UNIQUE,
  loading_date date DEFAULT current_date,
  vehicle_id uuid REFERENCES vehicles(id) ON DELETE RESTRICT,
  client_id uuid REFERENCES clients(id) ON DELETE RESTRICT,
  from_location text,
  to_location text,
  consignor text,
  consignee text,
  invoice_no_ref text,
  invoice_number text,
  invoice_value numeric(12,2) DEFAULT 0,
  po_number text,
  packages text,
  description text,
  actual_weight numeric(10,2),
  charged_weight numeric(10,2),
  unit_type text DEFAULT 'MT',
  custom_unit text,
  rate numeric(10,2),
  has_loading_unloading text DEFAULT 'no',
  loading_unloading_amount numeric(10,2) DEFAULT 0,
  loading_unloading_company_amount numeric(10,2) DEFAULT 0,
  loading_unloading_lorry_amount numeric(10,2) DEFAULT 0,
  other_charges jsonb DEFAULT '[]'::jsonb,
  custom_fields jsonb DEFAULT '[]'::jsonb,
  freight_amount numeric(12,2) NOT NULL DEFAULT 0,
  base_vehicle_freight numeric(12,2) DEFAULT 0,
  vehicle_freight numeric(12,2) NOT NULL DEFAULT 0,
  profit numeric(12,2) GENERATED ALWAYS AS (round((freight_amount - vehicle_freight)::numeric, 2)) STORED,
  status text NOT NULL DEFAULT 'booked' CHECK (status IN ('booked', 'in_transit', 'completed')),
  lr_number text,
  lr_file_url text,
  lr_file_urls text[] DEFAULT ARRAY[]::text[],
  invoiced boolean DEFAULT false,
  invoice_id uuid REFERENCES invoices(id) ON DELETE SET NULL,
  entry_type text DEFAULT 'standard',
  is_direct_invoice boolean DEFAULT false,
  direct_invoice_number text,
  payment_status text DEFAULT 'pending',
  advance_paid numeric(12,2) DEFAULT 0,
  total_paid_amount numeric(12,2) DEFAULT 0,
  balance_amount numeric(12,2) DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

-- [2.7] PAYMENTS
CREATE TABLE IF NOT EXISTS payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_gstin text NOT NULL DEFAULT '33GUPS2382N1ZF',
  company_name text DEFAULT 'Sree Vasavi Transport',
  trip_id uuid REFERENCES trips(id) ON DELETE SET NULL,
  invoice_id uuid REFERENCES invoices(id) ON DELETE SET NULL,
  client_id uuid REFERENCES clients(id) ON DELETE SET NULL,
  load_id text,
  lr_number text,
  total_freight numeric(12,2) NOT NULL DEFAULT 0,
  payment_type text NOT NULL DEFAULT 'advance' CHECK (payment_type IN ('advance', 'half_payment', 'full_payment')),
  payment_mode text NOT NULL DEFAULT 'online' CHECK (payment_mode IN ('cash', 'online')),
  amount numeric(12,2) NOT NULL DEFAULT 0,
  payer_name text,
  utr_number text,
  payment_date date NOT NULL DEFAULT current_date,
  notes text,
  created_at timestamptz DEFAULT now()
);

-- [2.8] USER LOGS (Audit Trail)
CREATE TABLE IF NOT EXISTS user_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text,
  user_name text NOT NULL,
  user_email text,
  user_role text DEFAULT 'staff',
  action text NOT NULL,
  module text NOT NULL,
  description text NOT NULL,
  details jsonb DEFAULT '{}'::jsonb,
  company_gstin text DEFAULT '33GUPS2382N1ZF',
  company_name text DEFAULT 'Sree Vasavi Transport',
  created_at timestamptz DEFAULT now()
);

-- ==============================================================================
-- 3. NEW MODULE TABLES
-- ==============================================================================

-- [3.1] CREDIT NOTES / CREDIT BILLS (GST Nullification & Revised Bills)
CREATE TABLE IF NOT EXISTS credit_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  credit_note_number text NOT NULL UNIQUE,
  credit_note_date date NOT NULL DEFAULT current_date,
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

-- [3.2] ADMIN NOTIFICATIONS (Low Margin <10%, Edit Requests, Credit Bills, Activity)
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

-- [3.3] STAFF 30-MIN EDIT PERMISSION REQUESTS
CREATE TABLE IF NOT EXISTS edit_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type text NOT NULL DEFAULT 'trip',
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

-- [3.4] DRIVER LIVE TRACKING LINKS & GPS PINGS
CREATE TABLE IF NOT EXISTS driver_tracking_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token text NOT NULL UNIQUE,
  trip_id text,
  trip_source text DEFAULT 'main',
  company_gstin text DEFAULT '33GUPS2382N1ZF',
  load_id text,
  lr_number text,
  vehicle_number text,
  driver_name text,
  driver_phone text,
  from_location text,
  to_location text,
  client_name text,
  status text NOT NULL DEFAULT 'in_transit',
  is_active boolean DEFAULT true,
  last_ping_at timestamptz,
  last_lat double precision,
  last_lng double precision,
  last_speed_kmh numeric(6,2),
  last_accuracy_m numeric(8,2),
  driver_note text,
  created_at timestamptz DEFAULT now()
);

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

-- [3.5] LOCAL INVOICES & LOCAL TRIPS
CREATE TABLE IF NOT EXISTS local_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number text NOT NULL UNIQUE,
  invoice_date date NOT NULL DEFAULT current_date,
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

CREATE TABLE IF NOT EXISTS local_trips (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_gstin text DEFAULT '33GUPS2382N1ZF',
  company_name text DEFAULT 'Sree Vasavi Transport',
  trip_category text DEFAULT 'local',
  load_id text NOT NULL,
  lr_number text,
  loading_date date NOT NULL DEFAULT current_date,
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
  unit_type text DEFAULT 'MT',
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
  status text NOT NULL DEFAULT 'booked',
  invoiced boolean DEFAULT false,
  local_invoice_id uuid REFERENCES local_invoices(id) ON DELETE SET NULL,
  local_invoice_number text,
  notes text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- ==============================================================================
-- 4. INDEXES
-- ==============================================================================
CREATE INDEX IF NOT EXISTS idx_app_users_operating_gstin ON app_users(operating_gstin);
CREATE INDEX IF NOT EXISTS idx_clients_company_gstin ON clients(company_gstin);
CREATE INDEX IF NOT EXISTS idx_vehicles_company_gstin ON vehicles(company_gstin);
CREATE INDEX IF NOT EXISTS idx_vehicles_ownership_type ON vehicles(ownership_type);
CREATE INDEX IF NOT EXISTS idx_vehicles_insurance_expiry ON vehicles(insurance_expiry);
CREATE INDEX IF NOT EXISTS idx_vehicles_fc_expiry ON vehicles(fc_expiry);
CREATE INDEX IF NOT EXISTS idx_invoices_company_gstin ON invoices(company_gstin);
CREATE INDEX IF NOT EXISTS idx_invoices_tds_status ON invoices(tds_status);
CREATE INDEX IF NOT EXISTS idx_trips_company_gstin ON trips(company_gstin);
CREATE INDEX IF NOT EXISTS idx_trips_invoice_id ON trips(invoice_id);
CREATE INDEX IF NOT EXISTS idx_payments_company_gstin ON payments(company_gstin);
CREATE INDEX IF NOT EXISTS idx_payments_trip_id ON payments(trip_id);
CREATE INDEX IF NOT EXISTS idx_payments_invoice_id ON payments(invoice_id);
CREATE INDEX IF NOT EXISTS idx_user_logs_company_gstin ON user_logs(company_gstin);
CREATE INDEX IF NOT EXISTS idx_user_logs_created_at ON user_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_credit_notes_client_id ON credit_notes(client_id);
CREATE INDEX IF NOT EXISTS idx_credit_notes_orig_inv ON credit_notes(original_invoice_number);
CREATE INDEX IF NOT EXISTS idx_admin_notifications_read ON admin_notifications(read);
CREATE INDEX IF NOT EXISTS idx_admin_notifications_created_at ON admin_notifications(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_edit_requests_status ON edit_requests(status);
CREATE INDEX IF NOT EXISTS idx_tracking_links_token ON driver_tracking_links(token);
CREATE INDEX IF NOT EXISTS idx_tracking_pings_token ON driver_tracking_pings(token);
CREATE INDEX IF NOT EXISTS idx_local_trips_gstin ON local_trips(company_gstin);
CREATE INDEX IF NOT EXISTS idx_local_invoices_gstin ON local_invoices(company_gstin);

-- ==============================================================================
-- 5. ROW LEVEL SECURITY (RLS) POLICIES
-- ==============================================================================
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'app_users', 'company_settings', 'clients', 'vehicles', 'invoices', 'trips',
    'payments', 'user_logs', 'credit_notes', 'admin_notifications', 'edit_requests',
    'driver_tracking_links', 'driver_tracking_pings', 'local_invoices', 'local_trips'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS "Enable all access on %I" ON %I', t, t);
    EXECUTE format('CREATE POLICY "Enable all access on %I" ON %I FOR ALL USING (true) WITH CHECK (true)', t, t);
  END LOOP;
END $$;

-- ==============================================================================
-- 5B. GRANT TABLE / SEQUENCE / FUNCTION PRIVILEGES FOR SUPABASE ANON & AUTH
-- (Required on newer Supabase projects so RLS policies take effect without 42501)
-- ==============================================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated;

-- ==============================================================================
-- 6. AUTH STORED PROCEDURES
-- ==============================================================================
CREATE OR REPLACE FUNCTION register_app_user(
  p_username text,
  p_email text,
  p_password text,
  p_full_name text,
  p_role text DEFAULT 'staff',
  p_phone text DEFAULT NULL,
  p_assigned_modules text[] DEFAULT ARRAY['new-trip', 'direct-invoice', 'status-board', 'driver-tracking', 'local-trips', 'invoices', 'clients', 'vehicles', 'reports', 'payments', 'settings'],
  p_assigned_company_ids text[] DEFAULT ARRAY[]::text[],
  p_assigned_company_name text DEFAULT 'All Companies',
  p_operating_gstin text DEFAULT '33GUPS2382N1ZF'
) RETURNS uuid AS $$
DECLARE
  v_user_id uuid;
BEGIN
  INSERT INTO app_users (
    username, email, password_hash, full_name, role, phone,
    assigned_modules, assigned_company_ids, assigned_company_name, operating_gstin
  )
  VALUES (
    lower(trim(p_username)),
    lower(trim(p_email)),
    crypt(p_password, gen_salt('bf', 10)),
    p_full_name,
    p_role,
    p_phone,
    p_assigned_modules,
    p_assigned_company_ids,
    p_assigned_company_name,
    p_operating_gstin
  )
  RETURNING id INTO v_user_id;
  RETURN v_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION change_app_user_password(
  p_email text,
  p_new_password text
) RETURNS boolean AS $$
BEGIN
  UPDATE app_users
  SET password_hash = crypt(p_new_password, gen_salt('bf', 10)),
      updated_at = now()
  WHERE lower(email) = lower(trim(p_email));
  RETURN found;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION verify_app_user_login(
  p_identifier text,
  p_password text
) RETURNS TABLE (
  id uuid,
  username text,
  email text,
  full_name text,
  role text,
  is_active boolean,
  assigned_modules text[],
  assigned_company_ids text[],
  assigned_company_name text,
  operating_gstin text
) AS $$
BEGIN
  UPDATE app_users au
  SET last_login = now()
  WHERE (lower(au.email) = lower(trim(p_identifier)) OR lower(au.username) = lower(trim(p_identifier)))
    AND au.password_hash = crypt(p_password, au.password_hash)
    AND au.is_active = true;

  RETURN QUERY
  SELECT
    u.id,
    u.username,
    u.email,
    u.full_name,
    u.role,
    u.is_active,
    COALESCE(u.assigned_modules, ARRAY['new-trip', 'direct-invoice', 'status-board', 'driver-tracking', 'local-trips', 'invoices', 'clients', 'vehicles', 'reports', 'payments', 'settings'])::text[],
    COALESCE(u.assigned_company_ids, ARRAY[]::text[])::text[],
    COALESCE(u.assigned_company_name, 'All Companies')::text,
    COALESCE(u.operating_gstin, '33GUPS2382N1ZF')::text
  FROM app_users u
  WHERE (lower(u.email) = lower(trim(p_identifier)) OR lower(u.username) = lower(trim(p_identifier)))
    AND u.password_hash = crypt(p_password, u.password_hash)
    AND u.is_active = true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ==============================================================================
-- 7. SEED DATA
-- ==============================================================================

INSERT INTO app_users (username, email, password_hash, full_name, phone, role, operating_gstin)
VALUES
  ('admin', 'admin@sreevasavitransport.com', crypt('Admin@123', gen_salt('bf', 10)), 'Sree Vasavi Admin', '9944121306', 'admin', '33GUPS2382N1ZF'),
  ('manager', 'manager@sreevasavitransport.com', crypt('Manager@123', gen_salt('bf', 10)), 'SVT Dispatch Manager', '9845012345', 'manager', '33GUPS2382N1ZF'),
  ('staff', 'staff@sreevasavitransport.com', crypt('Staff@123', gen_salt('bf', 10)), 'SVT Booking Staff', '9443012345', 'staff', '33GUPS2382N1ZF'),
  ('svl_manager', 'manager@sreevasavilogistics.com', crypt('Manager@123', gen_salt('bf', 10)), 'SVL Logistics Coordinator', '9698389111', 'manager', '33GWYPP4027A1ZD'),
  ('svl_staff', 'staff@sreevasavilogistics.com', crypt('Staff@123', gen_salt('bf', 10)), 'SVL Hosur Staff', '9944121306', 'staff', '33GWYPP4027A1ZD')
ON CONFLICT (email) DO UPDATE SET operating_gstin = EXCLUDED.operating_gstin;

INSERT INTO clients (id, name, address, gstin, pan, state, phone, email, is_active, company_gstin, company_name)
VALUES
  ('a0000000-0000-0000-0000-000000000001', 'Ashirvad Pipes Pvt Ltd', 'Plot 32 - WH, Sy No. 32/2 & Sy No.38/2 Krishnasagara Village, Attibele Hobli, Anekal, BANGALORE, 562107', '29AABCA7061K1ZH', 'AABCA7061K', 'KARNATAKA', '080-27847000', 'dispatch@ashirvadpipes.com', true, '33GUPS2382N1ZF', 'Sree Vasavi Transport'),
  ('a0000000-0000-0000-0000-000000000002', 'Sri Venkata Sai Agencies', 'Parvatipuram Main Road, Vizianagaram District, Andhra Pradesh, 535501', '37AABCS1234F1Z8', 'AABCS1234F', 'ANDHRA PRADESH', '9440187654', 'info@venkatasai.com', true, '33GUPS2382N1ZF', 'Sree Vasavi Transport'),
  ('a0000000-0000-0000-0000-000000000003', 'Jaibalaji Electricals', 'Bazaar Street, Salem West, Tamil Nadu, 636001', '33AACFJ9876Q1ZM', 'AACFJ9876Q', 'TAMIL NADU', '9443214567', 'billing@jaibalaji.in', true, '33GUPS2382N1ZF', 'Sree Vasavi Transport'),
  ('a0000000-0000-0000-0000-000000000101', 'Sree Vasavi Logistics — Attibele Cargo Hub', '1, Sree Vasavi Arcade, Beside Income Tax Office, Near Old Bus Stand, Annamalai Nagar, Hosur, Tamil Nadu 635109', '33GWYPP4027A1ZD', 'GWYPP4027A', 'TAMIL NADU', '99441 21306', 'sreevasavitransporthosur@gmail.com', true, '33GWYPP4027A1ZD', 'Sree Vasavi Logistics'),
  ('a0000000-0000-0000-0000-000000000102', 'Hosur Precision Auto Components Ltd', 'Phase II, SIPCOT Industrial Complex, Mornapalli, Hosur - 635109', '33AABCH8877K1ZZ', 'AABCH8877K', 'TAMIL NADU', '04344-278900', 'logistics@hosurprecision.com', true, '33GWYPP4027A1ZD', 'Sree Vasavi Logistics')
ON CONFLICT (id) DO NOTHING;

INSERT INTO vehicles (id, vehicle_number, vehicle_type, ownership_type, owner_name, owner_phone, is_active, company_gstin, company_name)
VALUES
  ('b0000000-0000-0000-0000-000000000001', 'KA01AB5401', '19FT-SA-IIMT', 'own', 'Sree Vasavi Transport', '9944121306', true, '33GUPS2382N1ZF', 'Sree Vasavi Transport'),
  ('b0000000-0000-0000-0000-000000000002', 'KA53B3784', '22FT-TB-10MT', 'other', 'Manjunath Gowda', '9845123456', true, '33GUPS2382N1ZF', 'Sree Vasavi Transport'),
  ('b0000000-0000-0000-0000-000000000003', 'TN70AP3051', '14FT-LCV-4 MT', 'own', 'Sree Vasavi Transport', '9944121306', true, '33GUPS2382N1ZF', 'Sree Vasavi Transport'),
  ('b0000000-0000-0000-0000-000000000101', 'TN70AX9922', '19FT Container Closed', 'own', 'Sree Vasavi Logistics', '9698389111', true, '33GWYPP4027A1ZD', 'Sree Vasavi Logistics')
ON CONFLICT (vehicle_number) DO NOTHING;

INSERT INTO invoices (id, invoice_number, client_id, invoice_date, sub_total, gst_percent, gst_amount, tds_percent, tds_amount, net_amount, net_after_tds, reverse_charge, notes, is_direct, company_gstin, company_name)
VALUES
  ('d0000000-0000-0000-0000-000000000112', 'SVT-26-27/112', 'a0000000-0000-0000-0000-000000000002', '2026-06-05', 64300.00, 5.00, 3215.00, 0.00, 0.00, 64300.00, 64300.00, true, 'Vizianagaram multi-drop consignment billing', false, '33GUPS2382N1ZF', 'Sree Vasavi Transport'),
  ('d0000000-0000-0000-0000-000000000111', 'SVT-26-27/111', 'a0000000-0000-0000-0000-000000000001', '2026-06-03', 86100.00, 5.00, 4305.00, 1.00, 861.00, 86100.00, 85239.00, true, 'Consolidated CPVC & SWR pipe consignments', false, '33GUPS2382N1ZF', 'Sree Vasavi Transport')
ON CONFLICT (id) DO NOTHING;

INSERT INTO trips (
  id, load_id, loading_date, vehicle_id, client_id,
  from_location, to_location, consignor, consignee,
  packages, description, actual_weight, charged_weight, rate,
  freight_amount, vehicle_freight, status, lr_number,
  invoiced, invoice_id, company_gstin, company_name,
  payment_status, advance_paid, total_paid_amount, balance_amount
)
VALUES
  ('c0000000-0000-0000-0000-000000000001', '21913689', '2026-06-02', 'b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'BANGALORE, Jigani', 'BANGALORE', 'Ashirvad Pipes Pvt Ltd', 'Local Depot Warehouse', '42 Bundles', 'PVC Conduit Pipes & Bends', 4.5, 4.5, 2200, 9900.00, 8400.00, 'completed', '9081', false, NULL, '33GUPS2382N1ZF', 'Sree Vasavi Transport', 'advance', 5000.00, 5000.00, 4900.00),
  ('c0000000-0000-0000-0000-000000000002', '21914630', '2026-06-02', 'b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'BANGALORE', 'RAMANAGAR', 'Ashirvad Pipes Pvt Ltd', 'Ramanagar Pipe Traders', '30 Bundles', 'CPVC Fitting Boxes', 3.2, 3.5, 2285, 7998.00, 6700.00, 'completed', '9082', false, NULL, '33GUPS2382N1ZF', 'Sree Vasavi Transport', 'half_payment', 4000.00, 4000.00, 3998.00)
ON CONFLICT (id) DO NOTHING;

INSERT INTO payments (
  id, company_gstin, company_name, trip_id, client_id,
  load_id, lr_number, total_freight, payment_type, payment_mode,
  amount, payer_name, utr_number, payment_date, notes
)
VALUES
  ('e0000000-0000-0000-0000-000000000001', '33GUPS2382N1ZF', 'Sree Vasavi Transport', 'c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', '21913689', '9081', 9900.00, 'advance', 'online', 5000.00, 'Ashirvad Finance Desk', 'CMS290184719', '2026-06-02', 'Advance booking NEFT transfer'),
  ('e0000000-0000-0000-0000-000000000002', '33GUPS2382N1ZF', 'Sree Vasavi Transport', 'c0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', '21914630', '9082', 7998.00, 'half_payment', 'online', 4000.00, 'Ashirvad Pipes Pvt Ltd', 'HDFC00012948', '2026-06-03', '50% installment on dispatch')
ON CONFLICT (id) DO NOTHING;
