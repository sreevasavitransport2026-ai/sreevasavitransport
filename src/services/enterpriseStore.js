import { supabase, isSupabaseConfigured } from '../lib/supabaseClient';
import { generateUuid } from './db';

export const EDIT_WINDOW_MINUTES = 30;
export const LOW_MARGIN_THRESHOLD_PCT = 10;

// Strictly Supabase-backed live cache (zero dummy data when Supabase is configured)
const cache = {
  notifications: [],
  editRequests: [],
  creditNotes: [],
  tdsStatusMap: {},
  loaded: false,
};

const emitUpdate = () => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('svt-enterprise-update'));
  }
};

const nowIso = () => new Date().toISOString();

// Purge any legacy local demo cache when Supabase is connected
if (typeof window !== 'undefined' && isSupabaseConfigured) {
  try {
    localStorage.removeItem('svt_admin_notifications_v1');
    localStorage.removeItem('svt_edit_requests_v1');
    localStorage.removeItem('svt_credit_notes_v1');
    localStorage.removeItem('svt_tds_status_v1');
  } catch {
    // ignore storage errors
  }
}

export const enterpriseStore = {
  async syncFromSupabase() {
    if (!isSupabaseConfigured || !supabase) return cache;
    try {
      const [nRes, eRes, cRes, iRes] = await Promise.all([
        supabase.from('admin_notifications').select('*').order('created_at', { ascending: false }).limit(200),
        supabase.from('edit_requests').select('*').order('requested_at', { ascending: false }).limit(200),
        supabase.from('credit_notes').select('*').order('created_at', { ascending: false }).limit(200),
        supabase.from('invoices').select('id, tds_status, tds_certificate_no'),
      ]);

      if (!nRes.error && Array.isArray(nRes.data)) cache.notifications = nRes.data;
      if (!eRes.error && Array.isArray(eRes.data)) cache.editRequests = eRes.data;
      if (!cRes.error && Array.isArray(cRes.data)) cache.creditNotes = cRes.data;
      if (!iRes.error && Array.isArray(iRes.data)) {
        const map = {};
        iRes.data.forEach((inv) => {
          map[inv.id] = {
            status: inv.tds_status || 'pending',
            certificate_no: inv.tds_certificate_no || '',
          };
        });
        cache.tdsStatusMap = map;
      }
      cache.loaded = true;
      emitUpdate();
    } catch (err) {
      console.error('enterpriseStore syncFromSupabase error:', err);
    }
    return cache;
  },

  // ---------------- NOTIFICATIONS ----------------
  getNotifications() {
    return [...cache.notifications].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  },

  getUnreadCount() {
    return cache.notifications.filter((n) => !n.read).length;
  },

  pushNotification({
    type = 'activity',
    severity = 'info',
    title,
    message,
    module = 'System',
    entity_type = null,
    entity_id = null,
    actor_name = 'System',
    meta = {},
  }) {
    const item = {
      id: generateUuid(),
      type,
      severity,
      title,
      message,
      module,
      entity_type,
      entity_id: entity_id ? String(entity_id) : null,
      actor_name,
      meta: meta || {},
      read: false,
      created_at: nowIso(),
    };
    cache.notifications = [item, ...cache.notifications].slice(0, 200);
    emitUpdate();

    if (isSupabaseConfigured && supabase) {
      supabase.from('admin_notifications').insert(item).then(({ error }) => {
        if (error) console.error('Supabase insert admin_notifications error:', error.message);
      });
    }
    return item;
  },

  markRead(id) {
    cache.notifications = cache.notifications.map((n) => (n.id === id ? { ...n, read: true } : n));
    emitUpdate();
    if (isSupabaseConfigured && supabase) {
      supabase.from('admin_notifications').update({ read: true }).eq('id', id).then(({ error }) => {
        if (error) console.error('Supabase markRead error:', error.message);
      });
    }
  },

  markAllRead() {
    cache.notifications = cache.notifications.map((n) => ({ ...n, read: true }));
    emitUpdate();
    if (isSupabaseConfigured && supabase) {
      supabase.from('admin_notifications').update({ read: true }).eq('read', false).then(({ error }) => {
        if (error) console.error('Supabase markAllRead error:', error.message);
      });
    }
  },

  clearReadNotifications() {
    cache.notifications = cache.notifications.filter((n) => !n.read);
    emitUpdate();
    if (isSupabaseConfigured && supabase) {
      supabase.from('admin_notifications').delete().eq('read', true).then(({ error }) => {
        if (error) console.error('Supabase clearReadNotifications error:', error.message);
      });
    }
  },

  checkAndNotifyLowMargin(tripData, actorName = 'Staff') {
    const freight = parseFloat(tripData.freight_amount) || 0;
    const hire = parseFloat(tripData.vehicle_freight) || 0;
    if (freight <= 0) return null;
    const profit = freight - hire;
    const marginPct = (profit / freight) * 100;
    if (marginPct < LOW_MARGIN_THRESHOLD_PCT) {
      return this.pushNotification({
        type: 'low_margin',
        severity: marginPct < 0 ? 'danger' : 'warning',
        title: `Low Profit Margin Alert (${marginPct.toFixed(1)}%)`,
        message: `LR #${tripData.lr_number || tripData.load_id || 'Draft'} has freight ₹${freight.toLocaleString('en-IN')} vs lorry hire ₹${hire.toLocaleString('en-IN')} (Profit ₹${Math.round(profit).toLocaleString('en-IN')}, margin below 10%).`,
        module: tripData.trip_category === 'local' ? 'Local Trips' : 'LR / Trip Entry',
        entity_type: tripData.trip_category === 'local' ? 'local_trip' : 'trip',
        entity_id: tripData.id || null,
        actor_name: actorName,
        meta: {
          margin_pct: Number(marginPct.toFixed(2)),
          freight,
          lorry_hire: hire,
          profit,
          load_id: tripData.load_id || '',
        },
      });
    }
    return null;
  },

  // ---------------- 30-MIN EDIT PERMISSION SYSTEM ----------------
  getEditRequests() {
    return [...cache.editRequests].sort((a, b) => new Date(b.requested_at) - new Date(a.requested_at));
  },

  getPendingEditRequestsCount() {
    return cache.editRequests.filter((r) => r.status === 'pending').length;
  },

  getMinutesSinceCreation(record) {
    const ts = record?.created_at || record?.createdAt || record?.loading_date;
    if (!ts) return 9999;
    const createdMs = new Date(ts).getTime();
    if (Number.isNaN(createdMs)) return 9999;
    return Math.max(0, (Date.now() - createdMs) / 60000);
  },

  canUserEditRecord(user, record, entityType = 'trip') {
    if (!user) return { allowed: false, reason: 'expired', remainingMins: 0 };
    if (user.role === 'admin') return { allowed: true, reason: 'admin' };

    const mins = this.getMinutesSinceCreation(record);
    if (mins <= EDIT_WINDOW_MINUTES) {
      return {
        allowed: true,
        reason: 'within_window',
        remainingMins: Math.max(1, Math.ceil(EDIT_WINDOW_MINUTES - mins)),
      };
    }

    const reqs = cache.editRequests.filter(
      (r) =>
        r.entity_type === entityType &&
        String(r.entity_id) === String(record?.id) &&
        (r.requested_by_id === user.id || r.requested_by_name === (user.full_name || user.username))
    );

    const approved = reqs.find(
      (r) => r.status === 'approved' && (!r.expires_at || new Date(r.expires_at).getTime() > Date.now())
    );
    if (approved) {
      return {
        allowed: true,
        reason: 'approved',
        remainingMins: approved.expires_at
          ? Math.max(1, Math.ceil((new Date(approved.expires_at).getTime() - Date.now()) / 60000))
          : 30,
      };
    }

    const pending = reqs.find((r) => r.status === 'pending') || null;
    return { allowed: false, reason: 'expired', pendingRequest: pending };
  },

  submitEditRequest({ entityType, entityId, recordLabel, reason, user }) {
    const req = {
      id: generateUuid(),
      entity_type: entityType,
      entity_id: String(entityId),
      record_label: recordLabel || `${entityType} #${entityId}`,
      reason: (reason || '').trim() || 'Correction requested by staff',
      requested_by_id: user?.id || 'staff',
      requested_by_name: user?.full_name || user?.username || 'Staff User',
      requested_at: nowIso(),
      status: 'pending',
      reviewed_by: null,
      reviewed_at: null,
      expires_at: null,
      admin_note: '',
    };
    cache.editRequests = [req, ...cache.editRequests];
    emitUpdate();

    if (isSupabaseConfigured && supabase) {
      supabase.from('edit_requests').insert(req).then(({ error }) => {
        if (error) console.error('Supabase insert edit_requests error:', error.message);
      });
    }

    this.pushNotification({
      type: 'edit_request',
      severity: 'info',
      title: 'Staff Edit Permission Request',
      message: `${req.requested_by_name} requested edit access for ${req.record_label}. Reason: "${req.reason}"`,
      module: entityType === 'invoice' ? 'Invoices' : entityType === 'local_trip' ? 'Local Trips' : 'Trip Status Board',
      entity_type: entityType,
      entity_id: String(entityId),
      actor_name: req.requested_by_name,
      meta: { request_id: req.id },
    });

    return req;
  },

  reviewEditRequest(requestId, decision, adminName = 'Admin', adminNote = '') {
    const expiresAt =
      decision === 'approved' ? new Date(Date.now() + 60 * 60000).toISOString() : null;
    const reviewedAt = nowIso();
    cache.editRequests = cache.editRequests.map((r) =>
      r.id === requestId
        ? { ...r, status: decision, reviewed_by: adminName, reviewed_at: reviewedAt, expires_at: expiresAt, admin_note: adminNote }
        : r
    );
    emitUpdate();

    if (isSupabaseConfigured && supabase) {
      supabase
        .from('edit_requests')
        .update({ status: decision, reviewed_by: adminName, reviewed_at: reviewedAt, expires_at: expiresAt, admin_note: adminNote })
        .eq('id', requestId)
        .then(({ error }) => {
          if (error) console.error('Supabase reviewEditRequest error:', error.message);
        });
    }

    const target = cache.editRequests.find((r) => r.id === requestId);
    if (target) {
      this.pushNotification({
        type: 'activity',
        severity: decision === 'approved' ? 'success' : 'warning',
        title: `Edit Request ${decision === 'approved' ? 'Approved' : 'Rejected'}`,
        message: `${adminName} ${decision} edit access for ${target.record_label} (requested by ${target.requested_by_name}).`,
        module: 'Access Control',
        entity_type: target.entity_type,
        entity_id: target.entity_id,
        actor_name: adminName,
      });
    }
    return target;
  },

  // ---------------- TDS TRACKING STATUS ----------------
  getTdsStatusMap() {
    return { ...cache.tdsStatusMap };
  },

  setTdsStatus(invoiceId, status, certificateNo = '') {
    cache.tdsStatusMap[invoiceId] = {
      status,
      certificate_no: certificateNo,
      updated_at: nowIso(),
    };
    emitUpdate();
    if (isSupabaseConfigured && supabase && invoiceId) {
      supabase
        .from('invoices')
        .update({ tds_status: status, tds_certificate_no: certificateNo || null })
        .eq('id', invoiceId)
        .then(({ error }) => {
          if (error) console.error('Supabase setTdsStatus error:', error.message);
        });
    }
    return cache.tdsStatusMap[invoiceId];
  },

  // ---------------- CREDIT NOTES / CREDIT BILLS & REVISED BILLS ----------------
  getCreditNotes() {
    return [...cache.creditNotes].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  },

  getNextCreditNoteNumber() {
    const notes = cache.creditNotes;
    let maxSeq = notes.length;
    for (const n of notes) {
      const m = String(n.credit_note_number || '').match(/(\d+)$/);
      if (m) {
        const v = parseInt(m[1], 10);
        if (!Number.isNaN(v) && v > maxSeq) maxSeq = v;
      }
    }
    return `SVT-CN-26-27/${String(maxSeq + 1).padStart(3, '0')}`;
  },

  createCreditNote({
    originalInvoice,
    creditType = 'gst_nullify',
    taxableAmount = 0,
    gstPercent = 5,
    gstAmount = 0,
    creditDays = 30,
    dueDate = null,
    reason = '',
    createdBy = 'Admin',
  }) {
    const invGst = Number(gstAmount || originalInvoice?.gst_amount || 0);
    let finalTaxable = Number(taxableAmount || 0);
    let finalGst = invGst;

    if (creditType === 'gst_nullify') {
      finalTaxable = 0;
      finalGst =
        invGst > 0
          ? invGst
          : Math.round(((Number(originalInvoice?.sub_total || 0) * gstPercent) / 100) * 100) / 100;
    } else if (creditType === 'full') {
      finalTaxable = Number(originalInvoice?.sub_total || 0);
      finalGst = invGst;
    } else {
      finalGst = Math.round(((finalTaxable * gstPercent) / 100) * 100) / 100;
    }

    const totalCredit = Math.round((finalTaxable + finalGst) * 100) / 100;
    const isUuid = (v) =>
      typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);

    const cn = {
      id: generateUuid(),
      credit_note_number: this.getNextCreditNoteNumber(),
      credit_note_date: new Date().toISOString().split('T')[0],
      original_invoice_id: isUuid(originalInvoice?.id) ? originalInvoice.id : null,
      original_invoice_number: originalInvoice?.invoice_number || '',
      client_id: isUuid(originalInvoice?.client_id) ? originalInvoice.client_id : null,
      client_name: originalInvoice?.client?.name || originalInvoice?.client_name || 'Client',
      company_gstin: originalInvoice?.company_gstin || '33GUPS2382N1ZF',
      credit_type: creditType,
      taxable_amount: finalTaxable,
      gst_percent: gstPercent,
      gst_amount: finalGst,
      total_credit_amount: totalCredit,
      credit_days: parseInt(creditDays, 10) || 0,
      due_date: dueDate || null,
      reason:
        reason ||
        (creditType === 'gst_nullify'
          ? 'GST nullification credit bill to avoid double GST on revised invoice.'
          : 'Invoice credit note adjustment.'),
      revised_invoice_number: '',
      status: 'issued',
      created_by: createdBy,
      created_at: nowIso(),
    };

    cache.creditNotes = [cn, ...cache.creditNotes];
    emitUpdate();

    if (isSupabaseConfigured && supabase) {
      supabase.from('credit_notes').insert(cn).then(({ error }) => {
        if (error) console.error('Supabase insert credit_notes error:', error.message);
      });
    }

    this.pushNotification({
      type: 'credit_note',
      severity: 'info',
      title: `Credit Bill Issued: ${cn.credit_note_number}`,
      message: `${createdBy} issued a ${creditType === 'gst_nullify' ? 'GST Nullification' : creditType} Credit Note of ₹${totalCredit.toLocaleString('en-IN')} against Invoice ${cn.original_invoice_number}.`,
      module: 'Invoices & Credit Bills',
      entity_type: 'credit_note',
      entity_id: cn.id,
      actor_name: createdBy,
    });

    return cn;
  },

  linkRevisedInvoiceToCreditNote(creditNoteId, revisedInvoiceNumber) {
    cache.creditNotes = cache.creditNotes.map((n) =>
      n.id === creditNoteId ? { ...n, revised_invoice_number: revisedInvoiceNumber, status: 'revised' } : n
    );
    emitUpdate();
    if (isSupabaseConfigured && supabase) {
      supabase
        .from('credit_notes')
        .update({ revised_invoice_number: revisedInvoiceNumber, status: 'revised' })
        .eq('id', creditNoteId)
        .then(({ error }) => {
          if (error) console.error('Supabase linkRevisedInvoice error:', error.message);
        });
    }
    return cache.creditNotes.find((n) => n.id === creditNoteId) || null;
  },

  deleteCreditNote(id) {
    cache.creditNotes = cache.creditNotes.filter((n) => n.id !== id);
    emitUpdate();
    if (isSupabaseConfigured && supabase) {
      supabase.from('credit_notes').delete().eq('id', id).then(({ error }) => {
        if (error) console.error('Supabase deleteCreditNote error:', error.message);
      });
    }
  },

  // ---------------- COMPANY LEDGER BUILDER ----------------
  buildCompanyLedger({
    clientId,
    clients = [],
    trips = [],
    invoices = [],
    payments = [],
    creditNotes = [],
    startDate = '',
    endDate = '',
  }) {
    const targetClient = clients.find((c) => c.id === clientId) || null;
    const matchClient = (rec) => {
      if (!clientId || clientId === 'ALL') return true;
      if (rec.client_id && String(rec.client_id) === String(clientId)) return true;
      if (targetClient && rec.client_name && rec.client_name.toLowerCase() === targetClient.name.toLowerCase()) return true;
      return false;
    };
    const inRange = (d) => {
      if (!d) return true;
      const ds = String(d).slice(0, 10);
      if (startDate && ds < startDate) return false;
      if (endDate && ds > endDate) return false;
      return true;
    };

    const entries = [];
    const invoicedTripIds = new Set();

    invoices.filter(matchClient).forEach((inv) => {
      const date = inv.invoice_date || inv.created_at?.slice(0, 10) || '';
      if (Array.isArray(inv.trips)) {
        inv.trips.forEach((t) => t?.id && invoicedTripIds.add(t.id));
      }
      if (!inRange(date)) return;
      const debitAmt = Number(inv.net_amount || inv.sub_total || 0);
      const gstNote = inv.reverse_charge ? `RCM ${inv.gst_percent || 5}%` : `GST ${inv.gst_percent || 5}%`;
      const tdsAmt = Number(inv.tds_amount || 0);
      entries.push({
        id: `inv-${inv.id}`,
        date,
        type: 'INVOICE',
        ref: inv.invoice_number,
        particulars: `Freight Bill (${gstNote})${inv.is_revised ? ' [Revised]' : ''}${inv.po_number ? ` · PO: ${inv.po_number}` : ''}`,
        debit: debitAmt,
        credit: 0,
      });
      if (tdsAmt > 0) {
        entries.push({
          id: `tds-${inv.id}`,
          date,
          type: 'TDS',
          ref: inv.invoice_number,
          particulars: `TDS Deducted (${inv.tds_percent || 0}%) on ${inv.invoice_number}`,
          debit: 0,
          credit: tdsAmt,
        });
      }
    });

    trips.filter(matchClient).forEach((t) => {
      if (t.invoiced || invoicedTripIds.has(t.id)) return;
      const date = t.loading_date || t.created_at?.slice(0, 10) || '';
      if (!inRange(date)) return;
      const amt = Number(t.freight_amount || 0);
      if (amt <= 0) return;
      entries.push({
        id: `trip-${t.id}`,
        date,
        type: 'UNBILLED LR',
        ref: t.lr_number || t.load_id,
        particulars: `Unbilled Freight: ${t.from_location || ''} to ${t.to_location || ''} (${t.vehicle?.vehicle_number || t.vehicle_number || ''})`,
        debit: amt,
        credit: 0,
      });
    });

    payments.filter(matchClient).forEach((p) => {
      const date = p.payment_date || p.created_at?.slice(0, 10) || '';
      if (!inRange(date)) return;
      const amt = Number(p.amount || 0);
      if (amt <= 0) return;
      entries.push({
        id: `pay-${p.id}`,
        date,
        type: 'PAYMENT',
        ref: p.utr_number || p.lr_number || p.load_id || 'RECEIPT',
        particulars: `Payment Received (${String(p.payment_mode || 'cash').toUpperCase()} · ${String(p.payment_type || 'payment').replace('_', ' ')})${p.payer_name ? ` — ${p.payer_name}` : ''}`,
        debit: 0,
        credit: amt,
      });
    });

    creditNotes.filter(matchClient).forEach((cn) => {
      const date = cn.credit_note_date || cn.created_at?.slice(0, 10) || '';
      if (!inRange(date)) return;
      const amt = Number(cn.total_credit_amount || 0);
      if (amt <= 0) return;
      entries.push({
        id: `cn-${cn.id}`,
        date,
        type: 'CREDIT BILL',
        ref: cn.credit_note_number,
        particulars: `Credit Note (${cn.credit_type === 'gst_nullify' ? 'GST Nullified' : cn.credit_type}) against ${cn.original_invoice_number}`,
        debit: 0,
        credit: amt,
      });
    });

    entries.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    let running = 0;
    const rows = entries.map((e) => {
      running += (e.debit || 0) - (e.credit || 0);
      return { ...e, balance: running };
    });

    const totalDebit = rows.reduce((s, r) => s + (r.debit || 0), 0);
    const totalCredit = rows.reduce((s, r) => s + (r.credit || 0), 0);
    return {
      client: targetClient,
      rows,
      totalDebit,
      totalCredit,
      totalPaidOnly: rows.filter((r) => r.type === 'PAYMENT').reduce((s, r) => s + r.credit, 0),
      totalTdsOnly: rows.filter((r) => r.type === 'TDS').reduce((s, r) => s + r.credit, 0),
      totalCreditNotesOnly: rows.filter((r) => r.type === 'CREDIT BILL').reduce((s, r) => s + r.credit, 0),
      closingBalance: totalDebit - totalCredit,
    };
  },
};
