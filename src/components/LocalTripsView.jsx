import React, { useState, useMemo, useEffect } from 'react';
import {
  ArrowLeft,
  Plus,
  Truck,
  FileCheck,
  Search,
  Edit3,
  Trash2,
  CheckCircle2,
  Clock,
  Navigation,
  Download,
  Printer,
  Share2,
  CheckSquare,
  Square,
  TrendingUp,
  TrendingDown,
  Receipt,
  Save,
  X,
  AlertCircle,
} from 'lucide-react';
import logoImg from '../assets/logo.png';
import { calculateProfit } from '../services/db';
import { enterpriseStore } from '../services/enterpriseStore';
import {
  localModulesDb,
  getNextLocalInvoiceNumber,
  buildTrackingUrl,
} from '../services/localModulesDb';
import { numberToIndianWords } from '../utils/numberToWords';
import { exportToCSV } from '../utils/excelExport';
import { generateInvoicePDF } from '../utils/invoicePdfGenerator';

const EMPTY_TRIP_FORM = (gstin) => ({
  id: null,
  company_gstin: gstin || '33GUPS2382N1ZF',
  load_id: '',
  lr_number: '',
  loading_date: new Date().toISOString().split('T')[0],
  client_id: '',
  vehicle_id: '',
  from_location: '',
  to_location: '',
  local_zone: '',
  driver_name: '',
  driver_phone: '',
  consignor: '',
  consignee: '',
  invoice_no_ref: '',
  invoice_value: '',
  packages: '',
  description: '',
  unit_type: 'MT',
  custom_unit: '',
  actual_weight: '',
  charged_weight: '',
  rate: '',
  vehicle_rate: '',
  has_loading_unloading: 'no',
  loading_unloading_amount: '',
  other_charges: [],
  freight_amount: '',
  base_vehicle_freight: '',
  vehicle_freight: '',
  status: 'booked',
  notes: '',
});

const STATUS_META = {
  booked: { label: 'Booked', cls: 'bg-amber-50 text-amber-800 border-amber-200', icon: Clock },
  in_transit: { label: 'In Transit', cls: 'bg-blue-50 text-blue-800 border-blue-200', icon: Navigation },
  completed: { label: 'Completed', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200', icon: CheckCircle2 },
};

export function LocalTripsView({
  onBack,
  clients = [],
  vehicles = [],
  companySettings,
  onNavigateToTracking,
}) {
  const [activeTab, setActiveTab] = useState('trips'); // 'trips' | 'add' | 'invoices'
  const [localTrips, setLocalTrips] = useState(() => localModulesDb.getLocalTrips());
  const [localInvoices, setLocalInvoices] = useState(() => localModulesDb.getLocalInvoices());
  const [formData, setFormData] = useState(() => EMPTY_TRIP_FORM(companySettings?.gstin));
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [banner, setBanner] = useState(null); // { type: 'success'|'error', msg: '' }

  // Invoice builder state
  const [selectedClientId, setSelectedClientId] = useState(clients[0]?.id || '');
  const [selectedTripIds, setSelectedTripIds] = useState([]);
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().split('T')[0]);
  const [poNumber, setPoNumber] = useState('');
  const [reverseCharge, setReverseCharge] = useState(true);
  const [invoiceNotes, setInvoiceNotes] = useState('');
  const [previewInvoice, setPreviewInvoice] = useState(null);

  const reload = () => {
    setLocalTrips(localModulesDb.getLocalTrips());
    setLocalInvoices(localModulesDb.getLocalInvoices());
  };

  useEffect(() => {
    if (!selectedClientId && clients[0]?.id) {
      setSelectedClientId(clients[0].id);
    }
  }, [clients, selectedClientId]);

  useEffect(() => {
    setInvoiceNumber(getNextLocalInvoiceNumber(localInvoices));
  }, [localInvoices]);

  const showNotice = (type, msg) => {
    setBanner({ type, msg });
    setTimeout(() => setBanner(null), 4500);
  };

  // Auto-calculate Freight & Vehicle Freight (matching LR entry formula)
  const recalc = (draft) => {
    const next = { ...draft };
    const charged = parseFloat(next.charged_weight) || 0;
    const clientRate = parseFloat(next.rate) || 0;

    if (next.unit_type === 'fixed') {
      if (clientRate > 0) next.freight_amount = String(clientRate);
    } else if (charged > 0 && clientRate > 0) {
      next.freight_amount = String(Math.round(charged * clientRate * 100) / 100);
    }

    const lorryRate = parseFloat(next.vehicle_rate) || 0;
    let baseLorry = 0;
    if (next.unit_type === 'fixed' && lorryRate > 0) {
      baseLorry = lorryRate;
      next.base_vehicle_freight = String(baseLorry);
    } else if (charged > 0 && lorryRate > 0) {
      baseLorry = Math.round(charged * lorryRate * 100) / 100;
      next.base_vehicle_freight = String(baseLorry);
    } else if (next.base_vehicle_freight !== '') {
      baseLorry = parseFloat(next.base_vehicle_freight) || 0;
    }

    let lorryNet = baseLorry;
    if (next.has_loading_unloading === 'yes') {
      lorryNet += parseFloat(next.loading_unloading_amount) || 0;
    }
    if (Array.isArray(next.other_charges)) {
      next.other_charges.forEach((c) => {
        const a = parseFloat(c.amount) || 0;
        if (c.type === 'add') lorryNet += a;
        else lorryNet -= a;
      });
    }
    if (baseLorry > 0 || next.has_loading_unloading === 'yes' || (next.other_charges || []).length > 0) {
      next.vehicle_freight = String(Math.max(0, Math.round(lorryNet * 100) / 100));
    }
    return next;
  };

  const handleFieldChange = (field, value) => {
    setFormData((prev) => {
      const updated = { ...prev, [field]: value };
      if (field === 'charged_weight') updated.actual_weight = value;
      if (field === 'client_id') {
        const cli = clients.find((c) => c.id === value);
        if (cli && !updated.consignor) updated.consignor = cli.name;
      }
      if (field === 'vehicle_id') {
        const veh = vehicles.find((v) => v.id === value);
        if (veh) {
          if (!updated.driver_name) updated.driver_name = veh.owner_name || '';
          if (!updated.driver_phone) updated.driver_phone = veh.owner_phone || '';
        }
      }
      if (['charged_weight', 'rate', 'vehicle_rate', 'unit_type', 'has_loading_unloading', 'loading_unloading_amount'].includes(field)) {
        return recalc(updated);
      }
      return updated;
    });
  };

  const handleAddOtherCharge = () => {
    setFormData((prev) => ({
      ...prev,
      other_charges: [
        ...(prev.other_charges || []),
        { id: `chg_${Date.now()}`, name: '', type: 'add', amount: '' },
      ],
    }));
  };

  const handleUpdateOtherCharge = (id, key, val) => {
    setFormData((prev) =>
      recalc({
        ...prev,
        other_charges: (prev.other_charges || []).map((c) =>
          c.id === id ? { ...c, [key]: val } : c
        ),
      })
    );
  };

  const handleRemoveOtherCharge = (id) => {
    setFormData((prev) =>
      recalc({
        ...prev,
        other_charges: (prev.other_charges || []).filter((c) => c.id !== id),
      })
    );
  };

  const freightNum = parseFloat(formData.freight_amount) || 0;
  const vehicleFreightNum = parseFloat(formData.vehicle_freight) || 0;
  const liveProfit = calculateProfit(freightNum, vehicleFreightNum);
  const marginPct = freightNum > 0 ? ((liveProfit / freightNum) * 100).toFixed(1) : '0.0';

  const handleSaveLocalTrip = (e) => {
    e.preventDefault();
    if (!formData.from_location.trim() || !formData.to_location.trim()) {
      showNotice('error', 'Please enter both From and To locations.');
      return;
    }
    const clientObj = clients.find((c) => c.id === formData.client_id);
    const vehicleObj = vehicles.find((v) => v.id === formData.vehicle_id);

    const saved = localModulesDb.saveLocalTrip({
      ...formData,
      company_gstin: companySettings?.gstin || '33GUPS2382N1ZF',
      company_name: companySettings?.company_name || 'Sree Vasavi Transport',
      client_name: clientObj?.name || formData.consignor || 'Walk-in Local Client',
      vehicle_number: vehicleObj?.vehicle_number || formData.vehicle_number || 'LOCAL',
    });

    enterpriseStore.checkAndNotifyLowMargin(
      { ...saved, trip_category: 'local' },
      'Local Trip Desk'
    );

    reload();
    setFormData(EMPTY_TRIP_FORM(companySettings?.gstin));
    setActiveTab('trips');
    showNotice('success', `Local trip #${saved.load_id} (${saved.lr_number}) saved successfully.`);
  };

  const handleEditTrip = (trip) => {
    setFormData({
      ...EMPTY_TRIP_FORM(companySettings?.gstin),
      ...trip,
      freight_amount: trip.freight_amount != null ? String(trip.freight_amount) : '',
      vehicle_freight: trip.vehicle_freight != null ? String(trip.vehicle_freight) : '',
      base_vehicle_freight: trip.base_vehicle_freight != null ? String(trip.base_vehicle_freight) : '',
    });
    setActiveTab('add');
  };

  const handleAdvanceStatus = (trip) => {
    const next = trip.status === 'booked' ? 'in_transit' : 'completed';
    localModulesDb.updateLocalTripStatus(trip.id, next);
    reload();
    showNotice('success', `Local trip #${trip.load_id} marked as ${STATUS_META[next].label}.`);
  };

  const handleShareDriverLink = (trip) => {
    const existing = localModulesDb.getTrackingLinks().find((l) => l.trip_id === trip.id);
    const link = existing || localModulesDb.createTrackingLink({
      trip_id: trip.id,
      trip_source: 'local',
      company_gstin: companySettings?.gstin || '33GUPS2382N1ZF',
      load_id: trip.load_id,
      lr_number: trip.lr_number,
      vehicle_number: trip.vehicle_number,
      driver_name: trip.driver_name || 'Assigned Driver',
      driver_phone: trip.driver_phone || '',
      from_location: trip.from_location,
      to_location: trip.to_location,
      client_name: trip.client_name,
      status: 'in_transit',
    });
    const url = buildTrackingUrl(link.token);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).catch(() => {});
    }
    showNotice('success', `Tracking link ${link.token} created and copied! Open Driver Tracking to monitor live GPS.`);
    if (onNavigateToTracking) {
      // Optional quick jump stays user-controlled via toast or nav
    }
  };

  const handleDeleteTrip = (trip) => {
    if (confirm(`Delete local trip #${trip.load_id}?`)) {
      localModulesDb.deleteLocalTrip(trip.id);
      reload();
      showNotice('success', `Local trip #${trip.load_id} deleted.`);
    }
  };

  const filteredTrips = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return localTrips.filter((t) => {
      const matchStatus = statusFilter === 'all' || t.status === statusFilter;
      const matchSearch =
        !q ||
        (t.load_id || '').toLowerCase().includes(q) ||
        (t.lr_number || '').toLowerCase().includes(q) ||
        (t.vehicle_number || '').toLowerCase().includes(q) ||
        (t.client_name || '').toLowerCase().includes(q) ||
        (t.from_location || '').toLowerCase().includes(q) ||
        (t.to_location || '').toLowerCase().includes(q);
      return matchStatus && matchSearch;
    });
  }, [localTrips, searchQuery, statusFilter]);

  // Invoice eligible trips
  const billableTrips = useMemo(
    () =>
      localTrips.filter(
        (t) =>
          t.status === 'completed' &&
          !t.invoiced &&
          (!selectedClientId || t.client_id === selectedClientId)
      ),
    [localTrips, selectedClientId]
  );

  useEffect(() => {
    setSelectedTripIds(billableTrips.map((t) => t.id));
  }, [selectedClientId, billableTrips.length]);

  const selectedForInvoice = billableTrips.filter((t) => selectedTripIds.includes(t.id));
  const invSubTotal = selectedForInvoice.reduce((s, t) => s + (parseFloat(t.freight_amount) || 0), 0);
  const invGstPercent = companySettings?.default_gst_percent || 5;
  const invGstAmt = Math.round(((invSubTotal * invGstPercent) / 100) * 100) / 100;
  const invNetTotal = reverseCharge ? invSubTotal : Math.round((invSubTotal + invGstAmt) * 100) / 100;

  const handleGenerateInvoice = () => {
    try {
      const clientObj = clients.find((c) => c.id === selectedClientId);
      const created = localModulesDb.generateLocalInvoice({
        clientId: selectedClientId,
        clientName: clientObj?.name || selectedForInvoice[0]?.client_name || 'Local Client',
        tripIds: selectedTripIds,
        invoiceNumber,
        invoiceDate,
        poNumber,
        gstPercent: invGstPercent,
        reverseCharge,
        notes: invoiceNotes,
        companyGstin: companySettings?.gstin || '33GUPS2382N1ZF',
        companyName: companySettings?.company_name || 'Sree Vasavi Transport',
      });
      reload();
      setPreviewInvoice(created);
      setPoNumber('');
      setInvoiceNotes('');
      showNotice('success', `Local Invoice #${created.invoice_number} generated.`);
    } catch (err) {
      showNotice('error', err.message || 'Could not generate invoice.');
    }
  };

  const handleDeleteInvoice = (inv) => {
    if (confirm(`Delete local invoice #${inv.invoice_number}? Linked trips will return to un-invoiced.`)) {
      localModulesDb.deleteLocalInvoice(inv.id);
      reload();
      showNotice('success', `Local invoice #${inv.invoice_number} deleted.`);
    }
  };

  const handleDownloadPdf = (inv) => {
    const cli = clients.find((c) => c.id === inv.client_id) || {
      name: inv.client_name,
      address: '',
      gstin: '-',
      pan: '-',
      state: 'TAMIL NADU',
    };
    generateInvoicePDF({
      invoice: inv,
      client: cli,
      trips: inv.trips || [],
      companySettings: {
        company_name: 'Sree Vasavi Transport',
        address: '1, Sree Vasavi Arcade, Beside Income Tax Office, Near Old Bus Stand, Annamalai Nagar, Hosur, Tamil Nadu 635109',
        email: 'sreevasavitransporthosur@gmail.com',
        phone: '9944121306',
        gstin: '33GUPS2382N1ZF',
        branch_state: 'TAMIL NADU',
        ...companySettings,
      },
      logoBase64: logoImg,
    });
  };

  const handleExportTrips = () => {
    exportToCSV('Sree_Vasavi_Local_Trips.csv', filteredTrips.map((t) => ({
      'Load ID': t.load_id,
      'Local LR': t.lr_number,
      'Date': t.loading_date,
      'Client': t.client_name,
      'Vehicle': t.vehicle_number,
      'Driver': t.driver_name,
      'From': t.from_location,
      'To': t.to_location,
      'Zone': t.local_zone,
      'Weight': t.charged_weight,
      'Freight (INR)': t.freight_amount,
      'Lorry Freight (INR)': t.vehicle_freight,
      'Profit (INR)': t.profit,
      'Status': t.status,
      'Invoice #': t.local_invoice_number || 'Pending',
    })));
  };

  const kpis = {
    total: localTrips.length,
    active: localTrips.filter((t) => t.status !== 'completed').length,
    unbilled: localTrips.filter((t) => t.status === 'completed' && !t.invoiced).length,
    profit: localTrips.reduce((s, t) => s + (parseFloat(t.profit) || 0), 0),
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-5 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200/70">
        <div className="flex items-center space-x-3 sm:space-x-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center space-x-2 text-xs sm:text-sm font-bold text-brand-navy hover:text-brand-navy-light px-3.5 py-2 rounded-xl bg-white border border-slate-200 shadow-sm hover:shadow transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-brand-gold-dark" />
            <span>Back to Dashboard</span>
          </button>

          <div className="hidden md:flex items-center space-x-2.5 pl-3 border-l border-slate-200">
            <img src={logoImg} alt="Sree Vasavi Transport" className="h-8 w-auto object-contain" />
            <span className="text-xs font-black tracking-widest text-brand-navy uppercase">Sree Vasavi Transport</span>
          </div>
        </div>

        <div className="text-left sm:text-right">
          <span className="text-[10px] font-black uppercase tracking-widest text-brand-gold-dark bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
            Local Operations & Billing
          </span>
          <h2 className="text-lg sm:text-xl font-black text-brand-navy font-display">Local Trip Management</h2>
        </div>
      </div>

      {/* Feedback Banner */}
      {banner && (
        <div className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between ${
          banner.type === 'error'
            ? 'bg-rose-50 border-rose-200 text-rose-800'
            : 'bg-emerald-50 border-emerald-200 text-emerald-800'
        }`}>
          <div className="flex items-center space-x-2">
            {banner.type === 'error' ? <AlertCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
            <span>{banner.msg}</span>
          </div>
          <button type="button" onClick={() => setBanner(null)} className="p-1 cursor-pointer"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-soft">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Total Local Trips</p>
          <p className="text-2xl font-black text-brand-navy font-display tabular-nums mt-0.5">{kpis.total}</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-soft">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Active / In Transit</p>
          <p className="text-2xl font-black text-blue-700 font-display tabular-nums mt-0.5">{kpis.active}</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-soft">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Ready to Invoice</p>
          <p className="text-2xl font-black text-brand-gold-dark font-display tabular-nums mt-0.5">{kpis.unbilled}</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-soft">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Local Trip Profit</p>
          <p className="text-2xl font-black text-emerald-700 font-display tabular-nums mt-0.5">
            ₹{Math.round(kpis.profit).toLocaleString('en-IN')}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 bg-white p-1.5 rounded-2xl border border-slate-200/80 shadow-sm w-fit">
        {[
          { id: 'trips', label: `Trip Management (${localTrips.length})`, icon: Truck },
          { id: 'add', label: formData.id ? 'Edit Local Trip' : 'Add Local Trip', icon: Plus },
          { id: 'invoices', label: `Local Invoices (${localInvoices.length})`, icon: FileCheck },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                if (tab.id !== 'add' && formData.id) setFormData(EMPTY_TRIP_FORM(companySettings?.gstin));
                setActiveTab(tab.id);
                window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
              }}
              className={`inline-flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-brand-navy text-white shadow-sm'
                  : 'text-slate-600 hover:text-brand-navy hover:bg-slate-50'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${activeTab === tab.id ? 'text-brand-gold' : ''}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ================= TAB 1: TRIP MANAGEMENT ================= */}
      {activeTab === 'trips' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-soft p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search Load ID, LR #, Vehicle, Client, Area..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700"
              >
                <option value="all">All Statuses</option>
                <option value="booked">Booked</option>
                <option value="in_transit">In Transit</option>
                <option value="completed">Completed</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportTrips}
                className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setFormData(EMPTY_TRIP_FORM(companySettings?.gstin));
                  setActiveTab('add');
                }}
                className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-brand-gold hover:bg-brand-gold-dark text-brand-navy text-xs font-black cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Trip</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full min-w-[900px] text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="py-3 px-3">Load / Local LR</th>
                  <th className="py-3 px-3">Date</th>
                  <th className="py-3 px-3">Client / Route</th>
                  <th className="py-3 px-3">Vehicle & Driver</th>
                  <th className="py-3 px-3 text-right">Freight</th>
                  <th className="py-3 px-3 text-right">Profit</th>
                  <th className="py-3 px-3 text-center">Status</th>
                  <th className="py-3 px-3 text-center">Invoice</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTrips.map((trip) => {
                  const st = STATUS_META[trip.status] || STATUS_META.booked;
                  const StIcon = st.icon;
                  return (
                    <tr key={trip.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-mono font-bold text-brand-navy">{trip.load_id}</div>
                        <div className="text-[11px] font-mono text-slate-500">LR: {trip.lr_number}</div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-slate-600 tabular-nums">{trip.loading_date}</td>
                      <td className="py-3 px-3 max-w-[240px]">
                        <div className="font-bold text-slate-900 truncate">{trip.client_name}</div>
                        <div className="text-[11px] text-slate-500 truncate">{trip.from_location} → {trip.to_location}</div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-mono font-bold text-slate-800">{trip.vehicle_number}</div>
                        <div className="text-[11px] text-slate-500">{trip.driver_name || '—'}</div>
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                        ₹{Number(trip.freight_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td className={`py-3 px-3 text-right font-bold tabular-nums whitespace-nowrap ${(trip.profit || 0) >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                        ₹{Number(trip.profit || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <span className={`inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${st.cls}`}>
                          <StIcon className="w-3 h-3" />
                          <span>{st.label}</span>
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        {trip.invoiced ? (
                          <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                            {trip.local_invoice_number || 'Invoiced'}
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">Pending</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {trip.status !== 'completed' && (
                            <button
                              type="button"
                              onClick={() => handleAdvanceStatus(trip)}
                              className="px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 text-[10px] font-bold border border-blue-200 cursor-pointer"
                            >
                              {trip.status === 'booked' ? 'Dispatch' : 'Complete'}
                            </button>
                          )}
                          {trip.status === 'in_transit' && (
                            <button
                              type="button"
                              onClick={() => handleShareDriverLink(trip)}
                              title="Create & copy driver tracking link"
                              className="p-1.5 rounded-lg text-brand-navy hover:bg-amber-50 cursor-pointer"
                            >
                              <Share2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleEditTrip(trip)}
                            title="Edit trip"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-brand-navy hover:bg-slate-100 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTrip(trip)}
                            title="Delete trip"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredTrips.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-slate-400">
                      No local trips found. Add your first local trip entry to get started.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================= TAB 2: ADD / EDIT LOCAL TRIP (LR-MIRRORING FIELDS) ================= */}
      {activeTab === 'add' && (
        <form onSubmit={handleSaveLocalTrip} className="bg-white rounded-2xl border border-slate-200/80 shadow-soft p-4 sm:p-6 space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-base font-black text-brand-navy font-display">
                {formData.id ? `Edit Local Trip #${formData.load_id}` : 'Add Local Trip Entry'}
              </h3>
              <p className="text-xs text-slate-500">Uses the same consignment data structure as LR entry for seamless local billing.</p>
            </div>
            <div className={`px-3 py-1.5 rounded-xl border text-xs font-black flex items-center space-x-1.5 tabular-nums ${
              liveProfit >= 0 ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-700'
            }`}>
              {liveProfit >= 0 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
              <span>Profit: ₹{liveProfit.toLocaleString('en-IN', { minimumFractionDigits: 2 })} ({marginPct}%)</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Local Load ID</label>
              <input type="text" value={formData.load_id} onChange={(e) => handleFieldChange('load_id', e.target.value)} placeholder="Auto (LOC-2604)" className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono font-bold focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white" />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Local LR / Slip No.</label>
              <input type="text" value={formData.lr_number} onChange={(e) => handleFieldChange('lr_number', e.target.value)} placeholder="Auto (L-104)" className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono font-bold focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white" />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Loading Date *</label>
              <input type="date" required value={formData.loading_date} onChange={(e) => handleFieldChange('loading_date', e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white" />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Trip Status</label>
              <select value={formData.status} onChange={(e) => handleFieldChange('status', e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white">
                <option value="booked">Booked</option>
                <option value="in_transit">In Transit</option>
                <option value="completed">Completed</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Client Account</label>
              <select value={formData.client_id} onChange={(e) => handleFieldChange('client_id', e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white">
                <option value="">-- Select Client --</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Vehicle / Lorry</label>
              <select value={formData.vehicle_id} onChange={(e) => handleFieldChange('vehicle_id', e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono font-semibold focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white">
                <option value="">-- Select Vehicle --</option>
                {vehicles.map((v) => <option key={v.id} value={v.id}>{v.vehicle_number} ({v.vehicle_type})</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Driver Name</label>
              <input type="text" value={formData.driver_name} onChange={(e) => handleFieldChange('driver_name', e.target.value)} placeholder="Driver full name" className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white" />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Driver Phone</label>
              <input type="tel" value={formData.driver_phone} onChange={(e) => handleFieldChange('driver_phone', e.target.value)} placeholder="10-digit mobile" className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white" />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">From Location *</label>
              <input type="text" required value={formData.from_location} onChange={(e) => handleFieldChange('from_location', e.target.value)} placeholder="e.g. Annamalai Nagar, Hosur" className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white" />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">To Location *</label>
              <input type="text" required value={formData.to_location} onChange={(e) => handleFieldChange('to_location', e.target.value)} placeholder="e.g. SIPCOT Phase II" className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white" />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Local Area / Zone</label>
              <input type="text" value={formData.local_zone} onChange={(e) => handleFieldChange('local_zone', e.target.value)} placeholder="e.g. Hosur - Attibele Belt" className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white" />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Ref Invoice No.</label>
              <input type="text" value={formData.invoice_no_ref} onChange={(e) => handleFieldChange('invoice_no_ref', e.target.value)} placeholder="Client DC / Inv #" className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white" />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Consignor</label>
              <input type="text" value={formData.consignor} onChange={(e) => handleFieldChange('consignor', e.target.value)} placeholder="Sender party" className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white" />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Consignee</label>
              <input type="text" value={formData.consignee} onChange={(e) => handleFieldChange('consignee', e.target.value)} placeholder="Receiver party" className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white" />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">No. of Packages</label>
              <input type="text" value={formData.packages} onChange={(e) => handleFieldChange('packages', e.target.value)} placeholder="e.g. 20 Boxes" className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white" />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Goods Description</label>
              <input type="text" value={formData.description} onChange={(e) => handleFieldChange('description', e.target.value)} placeholder="Material details" className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white" />
            </div>
          </div>

          {/* Freight & Weight Pricing Block */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-4">
            <h4 className="text-xs font-black uppercase tracking-wider text-brand-navy">Weight, Freight & Lorry Hire</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Unit Type</label>
                <select value={formData.unit_type} onChange={(e) => handleFieldChange('unit_type', e.target.value)} className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold">
                  <option value="MT">Per MT (Weight × Rate)</option>
                  <option value="fixed">Fixed Trip Rate</option>
                  <option value="custom">Custom Unit</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Charged Weight</label>
                <input type="number" step="0.01" value={formData.charged_weight} onChange={(e) => handleFieldChange('charged_weight', e.target.value)} placeholder="e.g. 3.5" className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-mono tabular-nums" />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Client Rate (₹)</label>
                <input type="number" step="0.01" value={formData.rate} onChange={(e) => handleFieldChange('rate', e.target.value)} placeholder="Rate" className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-mono tabular-nums" />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Vehicle / Lorry Rate (₹)</label>
                <input type="number" step="0.01" value={formData.vehicle_rate} onChange={(e) => handleFieldChange('vehicle_rate', e.target.value)} placeholder="Hire rate" className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-mono tabular-nums" />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Loading / Unloading</label>
                <select value={formData.has_loading_unloading} onChange={(e) => handleFieldChange('has_loading_unloading', e.target.value)} className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold">
                  <option value="no">No</option>
                  <option value="yes">Yes (Add to Hire)</option>
                </select>
              </div>
              {formData.has_loading_unloading === 'yes' && (
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Loading Charge (₹)</label>
                  <input type="number" step="0.01" value={formData.loading_unloading_amount} onChange={(e) => handleFieldChange('loading_unloading_amount', e.target.value)} placeholder="0" className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-mono tabular-nums" />
                </div>
              )}
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Client Freight Total (₹) *</label>
                <input type="number" step="0.01" required value={formData.freight_amount} onChange={(e) => setFormData((p) => ({ ...p, freight_amount: e.target.value }))} placeholder="0.00" className="w-full px-3 py-2 rounded-xl bg-white border border-brand-navy/40 text-xs font-mono font-black text-brand-navy tabular-nums" />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Lorry Hire Total (₹)</label>
                <input type="number" step="0.01" value={formData.vehicle_freight} onChange={(e) => setFormData((p) => ({ ...p, vehicle_freight: e.target.value }))} placeholder="0.00" className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs font-mono font-bold text-slate-800 tabular-nums" />
              </div>
            </div>

            {/* Other Charges */}
            <div className="space-y-2 pt-2 border-t border-slate-200/70">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase text-slate-500">Other Adjustments (Hamali, Waiting, Toll)</span>
                <button type="button" onClick={handleAddOtherCharge} className="text-xs font-bold text-brand-navy hover:underline cursor-pointer">
                  + Add Charge
                </button>
              </div>
              {(formData.other_charges || []).map((chg) => (
                <div key={chg.id} className="flex flex-wrap items-center gap-2">
                  <input type="text" value={chg.name} onChange={(e) => handleUpdateOtherCharge(chg.id, 'name', e.target.value)} placeholder="Charge label" className="flex-1 min-w-[140px] px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs" />
                  <select value={chg.type} onChange={(e) => handleUpdateOtherCharge(chg.id, 'type', e.target.value)} className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-bold">
                    <option value="add">+ Add</option>
                    <option value="subtract">- Deduct</option>
                  </select>
                  <input type="number" step="0.01" value={chg.amount} onChange={(e) => handleUpdateOtherCharge(chg.id, 'amount', e.target.value)} placeholder="₹" className="w-28 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-mono" />
                  <button type="button" onClick={() => handleRemoveOtherCharge(chg.id)} className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button type="button" onClick={() => { setFormData(EMPTY_TRIP_FORM(companySettings?.gstin)); setActiveTab('trips'); }} className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="inline-flex items-center space-x-2 px-5 py-2.5 rounded-xl bg-brand-navy hover:bg-brand-navy-light text-white text-xs font-bold shadow-sm cursor-pointer">
              <Save className="w-4 h-4 text-brand-gold" />
              <span>{formData.id ? 'Update Local Trip' : 'Save Local Trip'}</span>
            </button>
          </div>
        </form>
      )}

      {/* ================= TAB 3: LOCAL INVOICES ================= */}
      {activeTab === 'invoices' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
            {/* Trip Picker */}
            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 shadow-soft p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h3 className="text-sm font-black text-brand-navy font-display">Select Completed Local Trips to Invoice</h3>
                <select
                  value={selectedClientId}
                  onChange={(e) => setSelectedClientId(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800"
                >
                  <option value="">All Clients</option>
                  {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>

              {billableTrips.length > 0 ? (
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full min-w-[600px] text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px]">
                      <tr>
                        <th className="py-2.5 px-3 w-10 text-center">Sel</th>
                        <th className="py-2.5 px-3">Load / LR</th>
                        <th className="py-2.5 px-3">Date</th>
                        <th className="py-2.5 px-3">Vehicle</th>
                        <th className="py-2.5 px-3">Route</th>
                        <th className="py-2.5 px-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {billableTrips.map((t) => {
                        const checked = selectedTripIds.includes(t.id);
                        return (
                          <tr
                            key={t.id}
                            onClick={() => setSelectedTripIds((prev) => checked ? prev.filter((x) => x !== t.id) : [...prev, t.id])}
                            className={`cursor-pointer ${checked ? 'bg-amber-50/60' : 'hover:bg-slate-50'}`}
                          >
                            <td className="py-2.5 px-3 text-center">
                              {checked ? <CheckSquare className="w-4 h-4 text-brand-navy inline" /> : <Square className="w-4 h-4 text-slate-300 inline" />}
                            </td>
                            <td className="py-2.5 px-3 font-mono font-bold text-brand-navy">{t.load_id} / {t.lr_number}</td>
                            <td className="py-2.5 px-3 text-slate-600 tabular-nums">{t.loading_date}</td>
                            <td className="py-2.5 px-3 font-mono">{t.vehicle_number}</td>
                            <td className="py-2.5 px-3 text-slate-700 truncate max-w-[180px]">{t.from_location} → {t.to_location}</td>
                            <td className="py-2.5 px-3 text-right font-bold tabular-nums">₹{Number(t.freight_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="py-10 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  No completed un-invoiced local trips for the selected client.
                </div>
              )}
            </div>

            {/* Invoice Summary */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-soft p-5 space-y-3.5">
              <h3 className="text-sm font-black text-brand-navy font-display flex items-center space-x-2">
                <Receipt className="w-4 h-4 text-brand-gold-dark" />
                <span>Local Invoice Summary</span>
              </h3>
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Invoice Number</label>
                <input type="text" value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono font-bold" />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Invoice Date</label>
                <input type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs" />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">PO Number (Optional)</label>
                <input type="text" value={poNumber} onChange={(e) => setPoNumber(e.target.value)} placeholder="PO / Ref #" className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs" />
              </div>
              <div className="flex items-center justify-between text-xs pt-1">
                <span className="font-semibold text-slate-700">Reverse Charge (RCM {invGstPercent}%)</span>
                <input type="checkbox" checked={reverseCharge} onChange={(e) => setReverseCharge(e.target.checked)} className="w-4 h-4 accent-brand-navy cursor-pointer" />
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5 tabular-nums">
                <div className="flex justify-between"><span>Selected Trips:</span><strong>{selectedForInvoice.length}</strong></div>
                <div className="flex justify-between"><span>Sub Total:</span><strong>₹{invSubTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong></div>
                <div className="flex justify-between text-slate-600"><span>GST ({invGstPercent}% {reverseCharge ? 'RCM' : 'Added'}):</span><span>₹{invGstAmt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span></div>
                <div className="flex justify-between text-sm font-black text-brand-navy border-t border-slate-300 pt-1.5">
                  <span>Net Payable:</span>
                  <span>₹{invNetTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                </div>
                <p className="text-[10px] text-slate-500 pt-1">{numberToIndianWords(invNetTotal)}</p>
              </div>
              <button
                type="button"
                disabled={selectedTripIds.length === 0}
                onClick={handleGenerateInvoice}
                className="w-full py-3 rounded-xl bg-brand-gold hover:bg-brand-gold-dark text-brand-navy font-black text-xs shadow-sm disabled:opacity-50 cursor-pointer"
              >
                Generate Local Invoice ({selectedTripIds.length})
              </button>
            </div>
          </div>

          {/* Local Invoices History */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-soft p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-black text-brand-navy font-display">Generated Local Invoices</h3>
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full min-w-[700px] text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px]">
                  <tr>
                    <th className="py-2.5 px-3">Invoice #</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Client</th>
                    <th className="py-2.5 px-3 text-center">Trips</th>
                    <th className="py-2.5 px-3 text-right">Net Amount</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {localInvoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-mono font-bold text-brand-navy">{inv.invoice_number}</td>
                      <td className="py-2.5 px-3 tabular-nums text-slate-600">{inv.invoice_date}</td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">{inv.client_name}</td>
                      <td className="py-2.5 px-3 text-center">{(inv.trips || []).length}</td>
                      <td className="py-2.5 px-3 text-right font-black tabular-nums">₹{Number(inv.net_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-1.5">
                        <button type="button" onClick={() => setPreviewInvoice(inv)} className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-brand-navy text-white text-[11px] font-bold cursor-pointer">
                          <Printer className="w-3 h-3 text-brand-gold" />
                          <span>View</span>
                        </button>
                        <button type="button" onClick={() => handleDownloadPdf(inv)} className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer">
                          <Download className="w-3 h-3" />
                          <span>PDF</span>
                        </button>
                        <button type="button" onClick={() => handleDeleteInvoice(inv)} className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer align-middle" title="Delete invoice">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Printable Invoice Preview Modal */}
      {previewInvoice && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200">
            <div className="no-print p-4 border-b border-slate-100 flex items-center justify-between gap-2">
              <span className="text-sm font-black text-brand-navy font-display">Local Tax Invoice — {previewInvoice.invoice_number}</span>
              <div className="flex items-center space-x-2">
                <button type="button" onClick={() => handleDownloadPdf(previewInvoice)} className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer">
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </button>
                <button type="button" onClick={() => window.print()} className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-xl bg-brand-navy text-white text-xs font-bold cursor-pointer">
                  <Printer className="w-3.5 h-3.5 text-brand-gold" />
                  <span>Print</span>
                </button>
                <button type="button" onClick={() => setPreviewInvoice(null)} className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"><X className="w-5 h-5" /></button>
              </div>
            </div>

            <div id="printable-invoice" className="p-6 overflow-y-auto space-y-5 text-xs text-slate-800">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-2 border-brand-navy pb-4">
                <div className="flex items-center space-x-3">
                  <img src={logoImg} alt="Sree Vasavi Transport" className="h-14 w-auto object-contain" />
                  <div>
                    <h2 className="text-lg font-black text-brand-navy font-display uppercase">Sree Vasavi Transport</h2>
                    <p className="text-[11px] text-slate-600 max-w-sm leading-snug">
                      1, Sree Vasavi Arcade, Beside Income Tax Office, Near Old Bus Stand, Annamalai Nagar, Hosur, Tamil Nadu 635109
                    </p>
                    <p className="text-[10px] text-slate-500 mt-0.5">GSTIN: {companySettings?.gstin || '33GUPS2382N1ZF'} · Phone: {companySettings?.phone || '9944121306'}</p>
                  </div>
                </div>
                <div className="sm:text-right">
                  <p className="text-[10px] font-black uppercase tracking-widest text-brand-gold-dark">Local Trip Tax Invoice</p>
                  <p className="font-mono text-sm font-black text-brand-navy">{previewInvoice.invoice_number}</p>
                  <p className="text-[11px] text-slate-600">Date: {previewInvoice.invoice_date}</p>
                  {previewInvoice.po_number && <p className="text-[11px] text-slate-600">PO: {previewInvoice.po_number}</p>}
                </div>
              </div>

              <div>
                <p className="text-[10px] font-bold uppercase text-slate-500">Billed To</p>
                <p className="text-sm font-bold text-slate-900">{previewInvoice.client_name}</p>
              </div>

              <table className="w-full border-collapse border border-slate-300 text-xs">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="border border-slate-300 p-2 text-left">S.No</th>
                    <th className="border border-slate-300 p-2 text-left">Date</th>
                    <th className="border border-slate-300 p-2 text-left">LR / Load</th>
                    <th className="border border-slate-300 p-2 text-left">Vehicle</th>
                    <th className="border border-slate-300 p-2 text-left">Route</th>
                    <th className="border border-slate-300 p-2 text-right">Freight (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  {(previewInvoice.trips || []).map((t, idx) => (
                    <tr key={t.id || idx}>
                      <td className="border border-slate-300 p-2">{idx + 1}</td>
                      <td className="border border-slate-300 p-2 whitespace-nowrap">{t.loading_date}</td>
                      <td className="border border-slate-300 p-2 font-mono">{t.lr_number || t.load_id}</td>
                      <td className="border border-slate-300 p-2 font-mono">{t.vehicle_number || t.vehicle?.vehicle_number}</td>
                      <td className="border border-slate-300 p-2">{t.from_location} → {t.to_location}</td>
                      <td className="border border-slate-300 p-2 text-right font-bold tabular-nums">{Number(t.freight_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="flex flex-col sm:flex-row justify-between gap-4 pt-2">
                <div className="text-[11px] text-slate-600 max-w-md space-y-1">
                  <p><strong>Amount in Words:</strong> {numberToIndianWords(previewInvoice.net_amount || 0)}</p>
                  <p>All disputes are subject to Hosur jurisdiction only.</p>
                </div>
                <div className="w-full sm:w-64 space-y-1 text-xs tabular-nums">
                  <div className="flex justify-between"><span>Sub Total:</span><strong>₹{Number(previewInvoice.sub_total || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong></div>
                  <div className="flex justify-between"><span>GST ({previewInvoice.gst_percent || 5}% {previewInvoice.reverse_charge ? 'RCM' : ''}):</span><span>₹{Number(previewInvoice.gst_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span></div>
                  <div className="flex justify-between text-sm font-black text-brand-navy border-t border-slate-300 pt-1">
                    <span>Net Total:</span>
                    <span>₹{Number(previewInvoice.net_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                </div>
              </div>

              <div className="text-right pt-8 text-xs font-bold text-brand-navy">
                For Sree Vasavi Transport
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default LocalTripsView;
