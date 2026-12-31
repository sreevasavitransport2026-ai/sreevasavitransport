import React, { useState, useMemo } from 'react';
import {
  ArrowLeft,
  Search,
  Download,
  Printer,
  RotateCcw,
  FileText,
  FileWarning,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import logoImg from '../assets/logo.png';
import { InvoicePrintModal } from './InvoicePrintModal';
import { CreditNoteModal } from './CreditNoteModal';
import { enterpriseStore } from '../services/enterpriseStore';
import { exportToCSV } from '../utils/excelExport';

const ITEMS_PER_PAGE = 25;

export function BillsView({
  onBack,
  invoices = [],
  clients = [],
  trips = [],
  vehicles = [],
  companySettings,
  currentUser,
  onDeleteInvoice,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [clientFilter, setClientFilter] = useState('all');
  const [firmFilter, setFirmFilter] = useState('all');
  const [gstFilter, setGstFilter] = useState('all');
  const [rcmFilter, setRcmFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [tdsFilter, setTdsFilter] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [sortBy, setSortBy] = useState('date_desc');
  const [page, setPage] = useState(1);
  const [showAdvanced, setShowAdvanced] = useState(true);

  const [tdsStatusMap, setTdsStatusMap] = useState(() => enterpriseStore.getTdsStatusMap());
  const [creditModalInvoice, setCreditModalInvoice] = useState(null);
  const [viewInvoiceModal, setViewInvoiceModal] = useState({
    isOpen: false,
    invoice: null,
    client: null,
    trips: [],
  });

  const getLinkedTrips = (inv) => {
    if (Array.isArray(inv.trips) && inv.trips.length > 0) return inv.trips;
    const invNumLower = String(inv.invoice_number || '').trim().toLowerCase();
    return trips.filter(
      (t) =>
        (inv.id && t.invoice_id === inv.id) ||
        (invNumLower &&
          (String(t.direct_invoice_number || '').trim().toLowerCase() === invNumLower ||
            String(t.invoice_number || '').trim().toLowerCase() === invNumLower))
    );
  };

  const clientOptions = useMemo(() => {
    const map = new Map();
    clients.forEach((c) => c?.id && c?.name && map.set(c.id, c.name));
    invoices.forEach((inv) => {
      const name = inv.client?.name || inv.client_name;
      if (inv.client_id && name && !map.has(inv.client_id)) map.set(inv.client_id, name);
    });
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [clients, invoices]);

  const enriched = useMemo(() => {
    // Bills page shows only valid invoices (exclude empty / 0-value entries)
    return invoices
      .filter((inv) => {
        const amt = Number(inv.net_amount ?? inv.sub_total ?? 0);
        return Boolean(String(inv.invoice_number || '').trim()) && amt > 0;
      })
      .map((inv) => {
        const clientObj = inv.client || clients.find((c) => c.id === inv.client_id) || null;
        const linked = getLinkedTrips(inv);
        const gstin = inv.company_gstin || '33GUPS2382N1ZF';
        const isLogisticsInv = gstin === '33GWYPP4027A1ZD' || gstin === '33BDCPA8574M1ZD' || /logistics/i.test(inv.company_name || '');
        const sub = Number(inv.sub_total || 0);
        // Sree Vasavi Logistics: common 18% GST Forward Charge (no reverse charge)
        const gstPct = isLogisticsInv ? 18 : Number(inv.gst_percent ?? 5);
        const gstAmt = isLogisticsInv
          ? Math.round(((sub * 18) / 100) * 100) / 100
          : Number(inv.gst_amount || 0);
        const tdsPct = Number(inv.tds_percent || 0);
        const tdsAmt = Number(inv.tds_amount || Math.round(((sub * tdsPct) / 100) * 100) / 100);
        const net = isLogisticsInv ? Math.round((sub + gstAmt) * 100) / 100 : Number(inv.net_amount ?? sub);
        const rec = tdsStatusMap[inv.id] || { status: tdsAmt > 0 ? 'pending' : 'deducted' };
        return {
          ...inv,
          reverse_charge: isLogisticsInv ? false : inv.reverse_charge,
          displayClient: clientObj?.name || inv.client_name || 'Client',
          clientObj,
          linkedTrips: linked,
          sub,
          gstPct,
          gstAmt,
          tdsPct,
          tdsAmt,
          net,
          tdsStatus: rec.status,
        };
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoices, clients, trips, tdsStatusMap]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const minN = minAmount !== '' ? parseFloat(minAmount) : null;
    const maxN = maxAmount !== '' ? parseFloat(maxAmount) : null;

    const result = enriched.filter((inv) => {
      if (q) {
        const lrHit = inv.linkedTrips.some(
          (t) =>
            String(t.lr_number || '').toLowerCase().includes(q) ||
            String(t.load_id || '').toLowerCase().includes(q)
        );
        const hit =
          String(inv.invoice_number || '').toLowerCase().includes(q) ||
          inv.displayClient.toLowerCase().includes(q) ||
          String(inv.po_number || '').toLowerCase().includes(q) ||
          String(inv.notes || '').toLowerCase().includes(q) ||
          lrHit;
        if (!hit) return false;
      }

      if (clientFilter !== 'all' && inv.client_id !== clientFilter) return false;
      if (firmFilter !== 'all' && (inv.company_gstin || '33GUPS2382N1ZF') !== firmFilter) return false;
      if (gstFilter !== 'all' && Math.round(inv.gstPct) !== Number(gstFilter)) return false;
      if (rcmFilter === 'rcm' && !inv.reverse_charge) return false;
      if (rcmFilter === 'regular' && inv.reverse_charge) return false;
      if (typeFilter === 'direct' && !inv.is_direct) return false;
      if (typeFilter === 'revised' && !inv.is_revised) return false;
      if (typeFilter === 'standard' && (inv.is_direct || inv.is_revised)) return false;
      if (tdsFilter === 'has_tds' && inv.tdsAmt <= 0) return false;
      if (['pending', 'deducted', 'certificate_received'].includes(tdsFilter) && inv.tdsStatus !== tdsFilter) return false;
      if (startDate && inv.invoice_date && inv.invoice_date < startDate) return false;
      if (endDate && inv.invoice_date && inv.invoice_date > endDate) return false;
      if (minN !== null && !Number.isNaN(minN) && inv.net < minN) return false;
      if (maxN !== null && !Number.isNaN(maxN) && inv.net > maxN) return false;

      return true;
    });

    result.sort((a, b) => {
      if (sortBy === 'date_asc') return String(a.invoice_date || '').localeCompare(String(b.invoice_date || ''));
      if (sortBy === 'amount_desc') return b.net - a.net;
      if (sortBy === 'amount_asc') return a.net - b.net;
      if (sortBy === 'inv_no') return String(a.invoice_number || '').localeCompare(String(b.invoice_number || ''));
      return String(b.invoice_date || '').localeCompare(String(a.invoice_date || ''));
    });

    return result;
  }, [enriched, searchQuery, clientFilter, firmFilter, gstFilter, rcmFilter, typeFilter, tdsFilter, startDate, endDate, minAmount, maxAmount, sortBy]);

  const totals = useMemo(() => ({
    count: filtered.length,
    sub: filtered.reduce((s, r) => s + r.sub, 0),
    gst: filtered.reduce((s, r) => s + r.gstAmt, 0),
    tds: filtered.reduce((s, r) => s + r.tdsAmt, 0),
    net: filtered.reduce((s, r) => s + r.net, 0),
  }), [filtered]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const pageRows = filtered.slice((safePage - 1) * ITEMS_PER_PAGE, safePage * ITEMS_PER_PAGE);

  const resetFilters = () => {
    setSearchQuery('');
    setClientFilter('all');
    setFirmFilter('all');
    setGstFilter('all');
    setRcmFilter('all');
    setTypeFilter('all');
    setTdsFilter('all');
    setStartDate('');
    setEndDate('');
    setMinAmount('');
    setMaxAmount('');
    setSortBy('date_desc');
    setPage(1);
  };

  const applyDatePreset = (preset) => {
    const now = new Date();
    if (preset === 'all') {
      setStartDate('');
      setEndDate('');
    } else if (preset === 'this_month') {
      setStartDate(new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0]);
      setEndDate(now.toISOString().split('T')[0]);
    } else if (preset === '30d') {
      setStartDate(new Date(now.getTime() - 30 * 86400000).toISOString().split('T')[0]);
      setEndDate(now.toISOString().split('T')[0]);
    } else if (preset === 'fy2627') {
      setStartDate('2026-04-01');
      setEndDate('2027-03-31');
    }
    setPage(1);
  };

  const handleExport = () => {
    exportToCSV(
      `All_Bills_${new Date().toISOString().slice(0, 10)}.csv`,
      filtered.map((r) => ({
        'Invoice #': r.invoice_number,
        'Invoice Date': r.invoice_date,
        'Company / Client': r.displayClient,
        'Operating Firm GSTIN': r.company_gstin || '33GUPS2382N1ZF',
        'Linked LRs': r.linkedTrips.length,
        'LR Numbers': r.linkedTrips.map((t) => t.lr_number || t.load_id).join(' | '),
        'PO Number': r.po_number || '',
        'Taxable SubTotal (INR)': r.sub,
        'GST %': r.gstPct,
        'GST Amt (INR)': r.gstAmt,
        'Reverse Charge': r.reverse_charge ? 'Yes' : 'No',
        'TDS %': r.tdsPct,
        'TDS Amt (INR)': r.tdsAmt,
        'Net Billed (INR)': r.net,
        'Credit Days': r.credit_days || 0,
        'Due Date': r.due_date || '',
        'TDS Status': r.tdsStatus,
      }))
    );
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-5 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200/80">
        <div className="flex items-center space-x-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center space-x-2 text-xs sm:text-sm font-bold text-brand-navy px-3.5 py-2 rounded-xl bg-white border border-slate-200 shadow-sm hover:bg-slate-50 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-brand-gold-dark" />
            <span>Back</span>
          </button>
          <div className="hidden md:flex items-center space-x-2.5 pl-3 border-l border-slate-200">
            <img src={logoImg} alt="Sree Vasavi Transport" className="h-8 w-auto object-contain" />
            <div>
              <span className="text-xs font-black tracking-widest text-brand-navy uppercase block">
                {companySettings?.company_name || 'Sree Vasavi Transport'}
              </span>
              <span className="text-[10px] font-mono text-slate-500 font-bold">
                GSTIN: {companySettings?.gstin || '33GUPS2382N1ZF'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-brand-navy hover:bg-slate-50 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-brand-gold-dark" />
            <span>{showAdvanced ? 'Hide Filters' : 'Show Filters'}</span>
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <div className="text-left sm:text-right pl-1">
            <span className="text-[10px] font-black uppercase tracking-widest text-brand-gold-dark bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
              All Invoices Register
            </span>
            <h1 className="text-lg sm:text-xl font-black text-brand-navy font-display">Bills Directory</h1>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 tabular-nums">
        <div className="bg-white rounded-xl p-4 border border-slate-200">
          <p className="text-[10px] font-bold uppercase text-slate-500">Filtered Bills</p>
          <p className="text-xl font-black text-brand-navy mt-0.5">{totals.count.toLocaleString('en-IN')}</p>
        </div>
        <div className="bg-white rounded-xl p-4 border border-slate-200">
          <p className="text-[10px] font-bold uppercase text-slate-500">Taxable SubTotal</p>
          <p className="text-lg font-black text-slate-900 mt-0.5">₹{Math.round(totals.sub).toLocaleString('en-IN')}</p>
        </div>
        <div className="bg-white rounded-xl p-4 border border-emerald-200 bg-emerald-50/30">
          <p className="text-[10px] font-bold uppercase text-emerald-700">Total GST</p>
          <p className="text-lg font-black text-emerald-800 mt-0.5">₹{Math.round(totals.gst).toLocaleString('en-IN')}</p>
        </div>
        <div className="bg-white rounded-xl p-4 border border-amber-200 bg-amber-50/30">
          <p className="text-[10px] font-bold uppercase text-amber-800">Total TDS</p>
          <p className="text-lg font-black text-amber-900 mt-0.5">₹{Math.round(totals.tds).toLocaleString('en-IN')}</p>
        </div>
        <div className="bg-brand-navy text-white rounded-xl p-4">
          <p className="text-[10px] font-bold uppercase text-brand-gold-light">Net Billed Total</p>
          <p className="text-lg font-black mt-0.5">₹{Math.round(totals.net).toLocaleString('en-IN')}</p>
        </div>
      </div>

      {/* Filters Panel */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-soft p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
              placeholder="Search Invoice #, Company Name, PO #, Linked LR #, Notes..."
              className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all', label: 'All Dates' },
              { id: 'this_month', label: 'This Month' },
              { id: '30d', label: 'Last 30d' },
              { id: 'fy2627', label: 'FY 26-27' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyDatePreset(p.id)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-brand-navy hover:text-white text-[11px] font-bold text-slate-700 transition cursor-pointer"
              >
                {p.label}
              </button>
            ))}
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {showAdvanced && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-2 border-t border-slate-100 text-xs">
            <select value={clientFilter} onChange={(e) => { setClientFilter(e.target.value); setPage(1); }} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-semibold">
              <option value="all">All Companies ({clientOptions.length})</option>
              {clientOptions.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>

            <select value={firmFilter} onChange={(e) => { setFirmFilter(e.target.value); setPage(1); }} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-semibold">
              <option value="all">All Operating Firms</option>
              <option value="33GUPS2382N1ZF">Sree Vasavi Transport</option>
              <option value="33GWYPP4027A1ZD">Sree Vasavi Logistics</option>
            </select>

            <select value={gstFilter} onChange={(e) => { setGstFilter(e.target.value); setPage(1); }} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-semibold">
              <option value="all">All GST Rates</option>
              <option value="0">0% GST</option>
              <option value="5">5% GST</option>
              <option value="18">18% GST</option>
            </select>

            <select value={rcmFilter} onChange={(e) => { setRcmFilter(e.target.value); setPage(1); }} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-semibold">
              <option value="all">RCM &amp; Regular GST</option>
              <option value="rcm">RCM Only</option>
              <option value="regular">Regular GST Only</option>
            </select>

            <select value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-semibold">
              <option value="all">All Bill Types</option>
              <option value="standard">Standard Bills</option>
              <option value="direct">Direct Invoices</option>
              <option value="revised">Revised Bills</option>
            </select>

            <select value={tdsFilter} onChange={(e) => { setTdsFilter(e.target.value); setPage(1); }} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-semibold">
              <option value="all">All TDS Status</option>
              <option value="has_tds">Has TDS (&gt; ₹0)</option>
              <option value="pending">TDS Pending</option>
              <option value="deducted">TDS Deducted</option>
              <option value="certificate_received">Certificate Received</option>
            </select>

            <input type="date" value={startDate} onChange={(e) => { setStartDate(e.target.value); setPage(1); }} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200" title="From Date" />
            <input type="date" value={endDate} onChange={(e) => { setEndDate(e.target.value); setPage(1); }} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200" title="To Date" />

            <div className="flex gap-1.5">
              <input type="number" placeholder="Min ₹" value={minAmount} onChange={(e) => { setMinAmount(e.target.value); setPage(1); }} className="w-1/2 px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200 font-mono" />
              <input type="number" placeholder="Max ₹" value={maxAmount} onChange={(e) => { setMaxAmount(e.target.value); setPage(1); }} className="w-1/2 px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200 font-mono" />
            </div>

            <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-semibold">
              <option value="date_desc">Sort: Newest First</option>
              <option value="date_asc">Sort: Oldest First</option>
              <option value="amount_desc">Sort: Highest Amount</option>
              <option value="amount_asc">Sort: Lowest Amount</option>
              <option value="inv_no">Sort: Invoice # (A–Z)</option>
            </select>
          </div>
        )}
      </div>

      {/* Bills Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-soft overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-left text-xs">
            <thead className="bg-brand-navy text-white font-bold uppercase text-[10px] tracking-wider">
              <tr>
                <th className="py-3 px-3">Invoice #</th>
                <th className="py-3 px-3">Date</th>
                <th className="py-3 px-3">Company / Client</th>
                <th className="py-3 px-3 text-center">Linked LRs</th>
                <th className="py-3 px-3 text-right">Sub Total</th>
                <th className="py-3 px-3 text-right">GST</th>
                <th className="py-3 px-3 text-right">TDS</th>
                <th className="py-3 px-3 text-right">Net Billed</th>
                <th className="py-3 px-3 text-center">TDS Status</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {pageRows.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50">
                  <td className="py-3 px-3 whitespace-nowrap">
                    <div className="flex items-center space-x-1.5 font-mono font-bold text-brand-navy">
                      <FileText className="w-3.5 h-3.5 text-brand-gold shrink-0" />
                      <span>{inv.invoice_number}</span>
                    </div>
                    {inv.credit_days > 0 && (
                      <span className="text-[10px] text-slate-500">Credit: {inv.credit_days}d</span>
                    )}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap text-slate-600">{inv.invoice_date}</td>
                  <td className="py-3 px-3 max-w-[240px]">
                    <div className="font-bold text-slate-900 truncate">{inv.displayClient}</div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {inv.company_name || (inv.company_gstin === '33GWYPP4027A1ZD' ? 'Sree Vasavi Logistics' : 'Sree Vasavi Transport')}
                    </div>
                  </td>
                  <td className="py-3 px-3 text-center whitespace-nowrap">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${inv.linkedTrips.length > 0 ? 'bg-teal-50 text-brand-navy border-teal-200' : 'bg-slate-50 text-slate-400 border-slate-200'}`}>
                      {inv.linkedTrips.length} LR{inv.linkedTrips.length === 1 ? '' : 's'}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-right font-semibold text-slate-700 whitespace-nowrap">
                    ₹{inv.sub.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-3 px-3 text-right whitespace-nowrap">
                    <span className="text-emerald-700 font-semibold">
                      {inv.gstPct}% · ₹{inv.gstAmt.toLocaleString('en-IN')}
                    </span>
                    {inv.reverse_charge && <span className="block text-[9px] text-slate-400 font-bold">RCM</span>}
                  </td>
                  <td className="py-3 px-3 text-right whitespace-nowrap text-amber-800 font-semibold">
                    {inv.tdsAmt > 0 ? `${inv.tdsPct}% · ₹${inv.tdsAmt.toLocaleString('en-IN')}` : '—'}
                  </td>
                  <td className="py-3 px-3 text-right font-black text-brand-navy whitespace-nowrap">
                    ₹{inv.net.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-3 px-3 text-center whitespace-nowrap">
                    <select
                      value={inv.tdsStatus}
                      onChange={(e) => {
                        enterpriseStore.setTdsStatus(inv.id, e.target.value, '');
                        setTdsStatusMap(enterpriseStore.getTdsStatusMap());
                      }}
                      className="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 text-[10px] font-bold cursor-pointer"
                    >
                      <option value="pending">Pending</option>
                      <option value="deducted">Deducted</option>
                      <option value="certificate_received">Cert. Received</option>
                    </select>
                  </td>
                  <td className="py-3 px-3 text-right whitespace-nowrap space-x-1">
                    <button
                      type="button"
                      onClick={() =>
                        setViewInvoiceModal({
                          isOpen: true,
                          invoice: inv,
                          client: inv.clientObj,
                          trips: inv.linkedTrips,
                        })
                      }
                      className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-brand-navy hover:bg-brand-navy-light text-white text-[11px] font-bold cursor-pointer"
                    >
                      <Printer className="w-3 h-3 text-brand-gold" />
                      <span>View</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCreditModalInvoice(inv)}
                      title="Issue Credit Bill"
                      className="p-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 cursor-pointer align-middle"
                    >
                      <FileWarning className="w-3.5 h-3.5" />
                    </button>
                    {onDeleteInvoice && (
                      <button
                        type="button"
                        onClick={() => {
                          if (confirm(`Delete invoice #${inv.invoice_number}?`)) onDeleteInvoice(inv.id);
                        }}
                        title="Delete Invoice"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer align-middle"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {pageRows.length === 0 && (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-400">
                    No bills match your current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
          <span>
            Showing <strong>{filtered.length === 0 ? 0 : (safePage - 1) * ITEMS_PER_PAGE + 1}</strong>–
            <strong>{Math.min(safePage * ITEMS_PER_PAGE, filtered.length)}</strong> of{' '}
            <strong>{filtered.length}</strong> bills
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 font-semibold cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5 mr-1" /> Prev
            </button>
            <span className="px-2 font-bold">Page {safePage} / {totalPages}</span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 font-semibold cursor-pointer"
            >
              Next <ChevronRight className="w-3.5 h-3.5 ml-1" />
            </button>
          </div>
        </div>
      </div>

      <CreditNoteModal
        isOpen={!!creditModalInvoice}
        invoice={creditModalInvoice}
        currentUser={currentUser}
        onClose={() => setCreditModalInvoice(null)}
      />

      <InvoicePrintModal
        isOpen={viewInvoiceModal.isOpen}
        invoice={viewInvoiceModal.invoice}
        client={viewInvoiceModal.client}
        trips={viewInvoiceModal.trips}
        vehicles={vehicles}
        companySettings={companySettings}
        onClose={() => setViewInvoiceModal((p) => ({ ...p, isOpen: false }))}
      />
    </div>
  );
}

export default BillsView;
