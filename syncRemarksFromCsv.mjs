import fs from 'fs';

// Load .env
const env = Object.fromEntries(
  fs.readFileSync('.env', 'utf8')
    .split('\n')
    .filter(l => l.includes('=') && !l.trim().startsWith('#'))
    .map(l => {
      const i = l.indexOf('=');
      return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')];
    })
);

const SUPABASE_URL = env.VITE_SUPABASE_URL;
const SUPABASE_KEY = env.VITE_SUPABASE_ANON_KEY;
const headers = {
  apikey: SUPABASE_KEY,
  Authorization: `Bearer ${SUPABASE_KEY}`,
  'Content-Type': 'application/json',
};

// RFC-4180 CSV parser (handles quoted commas/newlines)
function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\r') {
        // skip
      } else if (ch === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

const normLr = (v) => String(v || '').trim().toLowerCase().replace(/\s+/g, '');
const normDate = (v) => {
  const s = String(v || '').trim();
  const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : '';
};

async function fetchAllTrips() {
  const countRes = await fetch(`${SUPABASE_URL}/rest/v1/trips?select=id`, {
    method: 'HEAD',
    headers: { ...headers, Prefer: 'count=exact' },
  });
  const contentRange = countRes.headers.get('content-range') || '0-0/0';
  const total = parseInt(contentRange.split('/')[1] || '0', 10);
  const pageSize = 1000;
  const pages = Math.ceil(total / pageSize);
  const all = [];
  for (let p = 0; p < pages; p++) {
    const from = p * pageSize;
    const to = from + pageSize - 1;
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/trips?select=id,lr_number,load_id,loading_date,description,remarks,vehicle_type,lorry_challan_number,invoice_date_ref,invoice_no_ref,company_gstin`,
      { headers: { ...headers, Range: `${from}-${to}` } }
    );
    const data = await res.json();
    if (Array.isArray(data)) all.push(...data);
  }
  return all;
}

async function run() {
  console.log('1. Reading backup/backup/mssql-query-result-2.csv ...');
  const raw = fs.readFileSync('backup/backup/mssql-query-result-2.csv', 'utf8').replace(/^\uFEFF/, '');
  const parsed = parseCSV(raw);
  const header = parsed[0];
  const idx = (name) => header.indexOf(name);

  const iLrDate = idx('LrDate');
  const iLrNo = idx('LrNo');
  const iCenterLrNo = idx('CenterLrNo');
  const iNarration = idx('Narration');
  const iUfRemark = idx('UF_Remark');
  const iTruckType = idx('UF_TruckType');
  const iChallan = idx('UF_chaalln');
  const iInvDate = idx('InvDate');
  const iInvNo = idx('AllInvNo');

  // Index FY 2026-27 CSV rows by (normLr|date) and normLr
  const byLrDate = new Map();
  const byLr = new Map();
  let fyCsvCount = 0;

  for (let r = 1; r < parsed.length; r++) {
    const row = parsed[r];
    if (!row || row.length < 10) continue;
    const lrDate = normDate(row[iLrDate]);
    if (!lrDate || lrDate < '2026-04-01') continue;
    const centerLr = normLr(row[iCenterLrNo]);
    const rawLr = normLr(row[iLrNo]);
    if (!centerLr && !rawLr) continue;

    const narration = (row[iNarration] || '').trim();
    const ufRemark = (row[iUfRemark] || '').trim();
    const remarks = [narration, ufRemark].filter(Boolean).join(' | ');
    const vehicleType = (row[iTruckType] || '').trim();
    const challan = (row[iChallan] || '').trim();
    const invDate = normDate(row[iInvDate]);
    const invNo = (row[iInvNo] || '').trim();

    if (!remarks && !vehicleType && !challan && !invDate && !invNo) continue;
    fyCsvCount++;
    const rec = { lrNo: centerLr || rawLr, lrDate, remarks, vehicleType, challan, invDate, invNo };
    if (centerLr) {
      byLrDate.set(`${centerLr}|${lrDate}`, rec);
      if (!byLr.has(centerLr)) byLr.set(centerLr, rec);
    }
    if (rawLr) {
      if (!byLrDate.has(`${rawLr}|${lrDate}`)) byLrDate.set(`${rawLr}|${lrDate}`, rec);
      if (!byLr.has(rawLr)) byLr.set(rawLr, rec);
    }
  }
  console.log(`   FY 2026-27 useful CSV rows indexed: ${fyCsvCount}`);

  console.log('2. Fetching trips from Supabase ...');
  const trips = await fetchAllTrips();
  console.log(`   Total Supabase trips fetched: ${trips.length}`);

  const updates = [];
  let matchedByDate = 0;
  let matchedByLr = 0;
  let stats = { remarks: 0, description: 0, vehicle_type: 0, lorry_challan_number: 0, invoice_date_ref: 0, invoice_no_ref: 0 };

  for (const t of trips) {
    const lr = normLr(t.lr_number || t.load_id);
    if (!lr) continue;
    const tDate = normDate(t.loading_date);
    const exact = tDate ? byLrDate.get(`${lr}|${tDate}`) : undefined;
    const match = exact || byLr.get(lr);
    if (!match) continue;

    if (exact) matchedByDate++;
    else matchedByLr++;

    const patch = {};
    if (match.remarks && (!t.remarks || t.remarks.trim() === '')) {
      patch.remarks = match.remarks;
      stats.remarks++;
    }
    if (match.remarks && (!t.description || t.description.trim() === '')) {
      patch.description = match.remarks;
      stats.description++;
    }
    if (match.vehicleType && (!t.vehicle_type || t.vehicle_type.trim() === '')) {
      patch.vehicle_type = match.vehicleType;
      stats.vehicle_type++;
    }
    if (match.challan && (!t.lorry_challan_number || t.lorry_challan_number.trim() === '')) {
      patch.lorry_challan_number = match.challan;
      stats.lorry_challan_number++;
    }
    if (match.invDate && !t.invoice_date_ref) {
      patch.invoice_date_ref = match.invDate;
      stats.invoice_date_ref++;
    }
    if (match.invNo && (!t.invoice_no_ref || t.invoice_no_ref.trim() === '')) {
      patch.invoice_no_ref = match.invNo;
      stats.invoice_no_ref++;
    }

    if (Object.keys(patch).length > 0) {
      updates.push({ id: t.id, patch });
    }
  }

  console.log(`3. Matched trips: ${matchedByDate + matchedByLr} (exact LR+Date: ${matchedByDate}, LR fallback: ${matchedByLr})`);
  console.log(`   Trips to update: ${updates.length}`);
  console.log('   Field update counts:', stats);

  let ok = 0;
  let fail = 0;
  const concurrency = 20;
  for (let i = 0; i < updates.length; i += concurrency) {
    const batch = updates.slice(i, i + concurrency);
    const results = await Promise.all(
      batch.map(async (u) => {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/trips?id=eq.${u.id}`, {
          method: 'PATCH',
          headers: { ...headers, Prefer: 'return=minimal' },
          body: JSON.stringify(u.patch),
        });
        return res.ok;
      })
    );
    for (const r of results) {
      if (r) ok++;
      else fail++;
    }
    if ((i + concurrency) % 200 === 0 || i + concurrency >= updates.length) {
      console.log(`   Progress: ${Math.min(i + concurrency, updates.length)} / ${updates.length} (ok=${ok}, fail=${fail})`);
    }
  }

  console.log(`DONE! Updated=${ok}, Failed=${fail}`);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
