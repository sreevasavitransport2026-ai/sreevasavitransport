import { supabase, isSupabaseConfigured } from '../lib/supabaseClient';
import { generateUuid, calculateProfit } from './db';

const OFFLINE_PING_KEY = 'svt_pending_sync_pings_v1';

// Strictly Supabase-backed live cache (zero dummy data when Supabase is configured)
const cache = {
  trackingLinks: [],
  trackingPings: [],
  localTrips: [],
  localInvoices: [],
};

const isUuid = (v) =>
  typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);

const nowIso = () => new Date().toISOString();

// Purge legacy dummy local data when connected to Supabase
if (typeof window !== 'undefined' && isSupabaseConfigured) {
  try {
    localStorage.removeItem('svt_tracking_links_v1');
    localStorage.removeItem('svt_tracking_pings_v1');
    localStorage.removeItem('svt_local_trips_v1');
    localStorage.removeItem('svt_local_invoices_v1');
  } catch {
    // ignore storage errors
  }
}

export const generateTrackingToken = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let token = 'SVT-';
  for (let i = 0; i < 6; i++) {
    token += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return token;
};

export const buildTrackingUrl = (token) => {
  if (typeof window === 'undefined') return `/?track=${encodeURIComponent(token)}`;
  return `${window.location.origin}${window.location.pathname}?track=${encodeURIComponent(token)}`;
};

export const buildCustomerTrackingUrl = (token) => {
  if (typeof window === 'undefined') return `/?customer-track=${encodeURIComponent(token)}`;
  return `${window.location.origin}${window.location.pathname}?customer-track=${encodeURIComponent(token)}`;
};

export const parseDeviceSummary = (ua = '') => {
  if (!ua) return 'Unknown Browser';
  let os = 'Desktop';
  if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browser = 'Chrome';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';

  return `${browser} · ${os}`;
};

export const getNextLocalInvoiceNumber = (invoices = [], prefix = 'SVT-LOC-26-27/') => {
  let maxSeq = 100;
  if (Array.isArray(invoices)) {
    for (const inv of invoices) {
      if (!inv || !inv.invoice_number) continue;
      const match = String(inv.invoice_number).trim().match(/(\d+)$/);
      if (match) {
        const val = parseInt(match[1], 10);
        if (!Number.isNaN(val) && val < 9000 && val > maxSeq) maxSeq = val;
      }
    }
  }
  return `${prefix}${maxSeq + 1}`;
};

export const localModulesDb = {
  async syncFromSupabase() {
    if (!isSupabaseConfigured || !supabase) return cache;
    try {
      const [linksRes, pingsRes, tripsRes, invRes] = await Promise.all([
        supabase.from('driver_tracking_links').select('*').order('created_at', { ascending: false }),
        supabase.from('driver_tracking_pings').select('*').order('recorded_at', { ascending: false }).limit(500),
        supabase.from('local_trips').select('*').order('loading_date', { ascending: false }),
        supabase.from('local_invoices').select('*').order('created_at', { ascending: false }),
      ]);

      if (!linksRes.error && Array.isArray(linksRes.data)) cache.trackingLinks = linksRes.data;
      if (!pingsRes.error && Array.isArray(pingsRes.data)) cache.trackingPings = pingsRes.data;
      if (!tripsRes.error && Array.isArray(tripsRes.data)) cache.localTrips = tripsRes.data;
      if (!invRes.error && Array.isArray(invRes.data)) cache.localInvoices = invRes.data;
    } catch (err) {
      console.error('localModulesDb syncFromSupabase error:', err);
    }
    return cache;
  },

  // ---------- DRIVER LIVE TRACKING LINKS ----------
  getTrackingLinks() {
    return [...cache.trackingLinks].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  },

  getTrackingLinkByToken(token) {
    if (!token) return null;
    const t = String(token).trim().toLowerCase();
    return cache.trackingLinks.find((l) => l.token?.toLowerCase() === t) || null;
  },

  async fetchTrackingLinkByToken(token) {
    if (!token) return null;
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('driver_tracking_links')
        .select('*')
        .ilike('token', String(token).trim())
        .maybeSingle();
      if (!error && data) {
        const exists = cache.trackingLinks.some((l) => l.id === data.id);
        cache.trackingLinks = exists
          ? cache.trackingLinks.map((l) => (l.id === data.id ? data : l))
          : [data, ...cache.trackingLinks];
        return data;
      }
    }
    return this.getTrackingLinkByToken(token);
  },

  createTrackingLink(payload) {
    let token = generateTrackingToken();
    while (cache.trackingLinks.some((l) => l.token === token)) {
      token = generateTrackingToken();
    }
    const record = {
      id: generateUuid(),
      token,
      trip_id: payload.trip_id || null,
      trip_source: payload.trip_source || 'custom',
      company_gstin: payload.company_gstin || '33GUPS2382N1ZF',
      load_id: payload.load_id || '',
      lr_number: payload.lr_number || '',
      vehicle_number: payload.vehicle_number || '',
      driver_name: payload.driver_name || 'Assigned Driver',
      driver_phone: payload.driver_phone || '',
      from_location: payload.from_location || '',
      to_location: payload.to_location || '',
      client_name: payload.client_name || '',
      status: payload.status || 'in_transit',
      is_active: true,
      created_at: nowIso(),
      last_ping_at: null,
      last_lat: null,
      last_lng: null,
      last_speed_kmh: null,
      last_accuracy_m: null,
      driver_note: '',
    };
    cache.trackingLinks = [record, ...cache.trackingLinks];
    if (isSupabaseConfigured && supabase) {
      supabase.from('driver_tracking_links').insert(record).then(({ error }) => {
        if (error) console.error('Supabase insert tracking link error:', error.message);
      });
    }
    return record;
  },

  updateTrackingLink(id, updates) {
    cache.trackingLinks = cache.trackingLinks.map((l) => (l.id === id ? { ...l, ...updates } : l));
    if (isSupabaseConfigured && supabase) {
      supabase.from('driver_tracking_links').update(updates).eq('id', id).then(({ error }) => {
        if (error) console.error('Supabase updateTrackingLink error:', error.message);
      });
    }
    return cache.trackingLinks.find((l) => l.id === id) || null;
  },

  updateTrackingLinkByToken(token, updates) {
    const target = String(token || '').trim().toLowerCase();
    cache.trackingLinks = cache.trackingLinks.map((l) =>
      l.token?.toLowerCase() === target ? { ...l, ...updates } : l
    );
    if (isSupabaseConfigured && supabase) {
      supabase.from('driver_tracking_links').update(updates).ilike('token', String(token).trim()).then(({ error }) => {
        if (error) console.error('Supabase updateTrackingLinkByToken error:', error.message);
      });
    }
    return cache.trackingLinks.find((l) => l.token?.toLowerCase() === target) || null;
  },

  deleteTrackingLink(id) {
    const target = cache.trackingLinks.find((l) => l.id === id);
    cache.trackingLinks = cache.trackingLinks.filter((l) => l.id !== id);
    if (target) {
      cache.trackingPings = cache.trackingPings.filter((p) => p.token !== target.token);
    }
    if (isSupabaseConfigured && supabase) {
      supabase.from('driver_tracking_links').delete().eq('id', id).then(({ error }) => {
        if (error) console.error('Supabase deleteTrackingLink error:', error.message);
      });
    }
    return true;
  },

  getAllLocationPings() {
    return [...cache.trackingPings].sort((a, b) => new Date(b.recorded_at) - new Date(a.recorded_at));
  },

  getLocationPings(token) {
    if (!token) return [];
    const t = String(token).trim().toLowerCase();
    return cache.trackingPings.filter((p) => p.token?.toLowerCase() === t);
  },

  recordLocationPing(token, pingData) {
    const target = String(token || '').trim().toLowerCase();
    const link = cache.trackingLinks.find((l) => l.token?.toLowerCase() === target);
    const linkToken = link?.token || String(token).trim();

    const ping = {
      id: generateUuid(),
      link_id: link?.id || null,
      token: linkToken,
      lat: Number(pingData.lat),
      lng: Number(pingData.lng),
      accuracy: pingData.accuracy != null ? Math.round(Number(pingData.accuracy)) : null,
      speed_kmh: pingData.speed_kmh != null ? Math.round(Number(pingData.speed_kmh)) : 0,
      heading: pingData.heading != null ? Math.round(Number(pingData.heading)) : 0,
      status: pingData.status || link?.status || 'in_transit',
      note: pingData.note || '',
      device: pingData.device || (typeof navigator !== 'undefined' ? parseDeviceSummary(navigator.userAgent) : 'Browser'),
      recorded_at: pingData.recorded_at || nowIso(),
    };

    cache.trackingPings = [ping, ...cache.trackingPings].slice(0, 500);
    if (link) {
      const linkUpdates = {
        last_ping_at: ping.recorded_at,
        last_lat: ping.lat,
        last_lng: ping.lng,
        last_speed_kmh: ping.speed_kmh,
        last_accuracy_m: ping.accuracy,
        status: ping.status,
        driver_note: ping.note || link.driver_note,
      };
      cache.trackingLinks = cache.trackingLinks.map((l) => (l.id === link.id ? { ...l, ...linkUpdates } : l));
      if (isSupabaseConfigured && supabase) {
        supabase.from('driver_tracking_links').update(linkUpdates).eq('id', link.id).then(() => {});
      }
    }

    if (isSupabaseConfigured && supabase) {
      supabase.from('driver_tracking_pings').insert(ping).then(({ error }) => {
        if (error) console.error('Supabase insert tracking ping error:', error.message);
      });
    }
    return ping;
  },

  queueOfflinePing(token, pingData) {
    try {
      const raw = localStorage.getItem(OFFLINE_PING_KEY);
      const pending = raw ? JSON.parse(raw) : [];
      pending.push({ token, pingData, queued_at: nowIso() });
      localStorage.setItem(OFFLINE_PING_KEY, JSON.stringify(pending.slice(-100)));
    } catch {
      // ignore
    }
  },

  flushOfflinePings() {
    try {
      const raw = localStorage.getItem(OFFLINE_PING_KEY);
      const pending = raw ? JSON.parse(raw) : [];
      if (!pending.length) return 0;
      let count = 0;
      for (const item of pending) {
        if (this.recordLocationPing(item.token, item.pingData)) count++;
      }
      localStorage.setItem(OFFLINE_PING_KEY, '[]');
      return count;
    } catch {
      return 0;
    }
  },

  // ---------- LOCAL TRIPS ----------
  getLocalTrips() {
    return [...cache.localTrips].sort(
      (a, b) => new Date(b.loading_date || b.created_at) - new Date(a.loading_date || a.created_at)
    );
  },

  saveLocalTrip(tripData) {
    const freightAmt = parseFloat(tripData.freight_amount) || 0;
    const vehicleAmt = parseFloat(tripData.vehicle_freight) || 0;
    const profit = calculateProfit(freightAmt, vehicleAmt);

    const dbPayload = {
      company_gstin: tripData.company_gstin || '33GUPS2382N1ZF',
      company_name: tripData.company_name || 'Sree Vasavi Transport',
      trip_category: 'local',
      load_id: tripData.load_id?.trim() || `LOC-${cache.localTrips.length + 2601}`,
      lr_number: tripData.lr_number?.trim() || `L-${cache.localTrips.length + 101}`,
      loading_date: tripData.loading_date || new Date().toISOString().split('T')[0],
      client_id: isUuid(tripData.client_id) ? tripData.client_id : null,
      client_name: tripData.client_name || '',
      vehicle_id: isUuid(tripData.vehicle_id) ? tripData.vehicle_id : null,
      vehicle_number: tripData.vehicle_number || '',
      from_location: tripData.from_location || '',
      to_location: tripData.to_location || '',
      local_zone: tripData.local_zone || '',
      driver_name: tripData.driver_name || '',
      driver_phone: tripData.driver_phone || '',
      consignor: tripData.consignor || '',
      consignee: tripData.consignee || '',
      invoice_no_ref: tripData.invoice_no_ref || '',
      invoice_value: parseFloat(tripData.invoice_value) || 0,
      packages: tripData.packages || '',
      description: tripData.description || '',
      unit_type: tripData.unit_type || 'MT',
      custom_unit: tripData.custom_unit || '',
      actual_weight: parseFloat(tripData.actual_weight) || 0,
      charged_weight: parseFloat(tripData.charged_weight) || 0,
      rate: parseFloat(tripData.rate) || 0,
      vehicle_rate: parseFloat(tripData.vehicle_rate) || 0,
      has_loading_unloading: tripData.has_loading_unloading || 'no',
      loading_unloading_amount: parseFloat(tripData.loading_unloading_amount) || 0,
      other_charges: Array.isArray(tripData.other_charges) ? tripData.other_charges : [],
      freight_amount: freightAmt,
      base_vehicle_freight: parseFloat(tripData.base_vehicle_freight) || 0,
      vehicle_freight: vehicleAmt,
      profit,
      status: tripData.status || 'booked',
      notes: tripData.notes || '',
      updated_at: nowIso(),
    };

    if (tripData.id) {
      cache.localTrips = cache.localTrips.map((t) => (t.id === tripData.id ? { ...t, ...dbPayload } : t));
      if (isSupabaseConfigured && supabase) {
        supabase.from('local_trips').update(dbPayload).eq('id', tripData.id).then(({ error }) => {
          if (error) console.error('Supabase update local_trip error:', error.message);
        });
      }
      return cache.localTrips.find((t) => t.id === tripData.id);
    }

    const record = {
      ...dbPayload,
      id: generateUuid(),
      invoiced: false,
      local_invoice_id: null,
      local_invoice_number: null,
      created_at: nowIso(),
    };
    cache.localTrips = [record, ...cache.localTrips];
    if (isSupabaseConfigured && supabase) {
      supabase.from('local_trips').insert(record).then(({ error }) => {
        if (error) console.error('Supabase insert local_trip error:', error.message);
      });
    }
    return record;
  },

  updateLocalTripStatus(id, newStatus) {
    cache.localTrips = cache.localTrips.map((t) =>
      t.id === id ? { ...t, status: newStatus, updated_at: nowIso() } : t
    );
    if (isSupabaseConfigured && supabase) {
      supabase.from('local_trips').update({ status: newStatus, updated_at: nowIso() }).eq('id', id).then(({ error }) => {
        if (error) console.error('Supabase updateLocalTripStatus error:', error.message);
      });
    }
    return cache.localTrips.find((t) => t.id === id) || null;
  },

  deleteLocalTrip(id) {
    cache.localTrips = cache.localTrips.filter((t) => t.id !== id);
    if (isSupabaseConfigured && supabase) {
      supabase.from('local_trips').delete().eq('id', id).then(({ error }) => {
        if (error) console.error('Supabase deleteLocalTrip error:', error.message);
      });
    }
    return true;
  },

  // ---------- LOCAL INVOICES ----------
  getLocalInvoices() {
    return [...cache.localInvoices].sort(
      (a, b) => new Date(b.created_at || b.invoice_date) - new Date(a.created_at || a.invoice_date)
    );
  },

  generateLocalInvoice({
    clientId,
    clientName,
    tripIds,
    invoiceNumber,
    invoiceDate,
    poNumber,
    gstPercent = 5,
    tdsPercent = 0,
    reverseCharge = true,
    notes = '',
    companyGstin = '33GUPS2382N1ZF',
    companyName = 'Sree Vasavi Transport',
  }) {
    const selectedTrips = cache.localTrips.filter((t) => tripIds.includes(t.id));
    if (selectedTrips.length === 0) {
      throw new Error('Please select at least one completed local trip to invoice.');
    }

    const subTotal = selectedTrips.reduce((sum, t) => sum + (parseFloat(t.freight_amount) || 0), 0);
    const gstAmount = Math.round(((subTotal * gstPercent) / 100) * 100) / 100;
    const tdsAmount = Math.round(((subTotal * (parseFloat(tdsPercent) || 0)) / 100) * 100) / 100;
    const netAmount = reverseCharge ? subTotal : Math.round((subTotal + gstAmount) * 100) / 100;
    const id = generateUuid();
    const invNo = (invoiceNumber || '').trim() || getNextLocalInvoiceNumber(cache.localInvoices);

    const invoice = {
      id,
      invoice_number: invNo,
      invoice_date: invoiceDate || new Date().toISOString().split('T')[0],
      company_gstin: companyGstin,
      company_name: companyName,
      client_id: isUuid(clientId) ? clientId : null,
      client_name: clientName || selectedTrips[0]?.client_name || '',
      po_number: poNumber || '',
      sub_total: subTotal,
      gst_percent: gstPercent,
      gst_amount: gstAmount,
      tds_percent: parseFloat(tdsPercent) || 0,
      tds_amount: tdsAmount,
      net_amount: netAmount,
      reverse_charge: reverseCharge,
      notes,
      trip_ids: tripIds.filter(isUuid),
      trips: selectedTrips.map((t) => ({
        id: t.id,
        load_id: t.load_id,
        lr_number: t.lr_number,
        loading_date: t.loading_date,
        vehicle_number: t.vehicle_number,
        vehicle: { vehicle_number: t.vehicle_number },
        from_location: t.from_location,
        to_location: t.to_location,
        packages: t.packages,
        charged_weight: t.charged_weight,
        rate: t.rate,
        freight_amount: t.freight_amount,
      })),
      created_at: nowIso(),
    };

    cache.localInvoices = [invoice, ...cache.localInvoices];
    cache.localTrips = cache.localTrips.map((t) =>
      tripIds.includes(t.id) ? { ...t, invoiced: true, local_invoice_id: id, local_invoice_number: invNo } : t
    );

    if (isSupabaseConfigured && supabase) {
      supabase.from('local_invoices').insert(invoice).then(({ error }) => {
        if (error) console.error('Supabase insert local_invoice error:', error.message);
        else {
          supabase
            .from('local_trips')
            .update({ invoiced: true, local_invoice_id: id, local_invoice_number: invNo })
            .in('id', tripIds.filter(isUuid))
            .then(() => {});
        }
      });
    }
    return invoice;
  },

  deleteLocalInvoice(id) {
    const target = cache.localInvoices.find((i) => i.id === id);
    cache.localInvoices = cache.localInvoices.filter((i) => i.id !== id);
    if (target) {
      const tripIdSet = new Set(target.trip_ids || []);
      cache.localTrips = cache.localTrips.map((t) =>
        t.local_invoice_id === id || tripIdSet.has(t.id)
          ? { ...t, invoiced: false, local_invoice_id: null, local_invoice_number: null }
          : t
      );
    }
    if (isSupabaseConfigured && supabase) {
      supabase.from('local_invoices').delete().eq('id', id).then(({ error }) => {
        if (error) console.error('Supabase deleteLocalInvoice error:', error.message);
      });
    }
    return true;
  },
};
