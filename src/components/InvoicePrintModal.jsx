import React, { useState, useMemo } from 'react';
import { 
  X, 
  Printer, 
  Download, 
  CheckCircle, 
  ShieldCheck,
  Layout,
  CheckSquare,
  Square,
  Maximize2,
  FileText
} from 'lucide-react';
import { generateInvoicePDF } from '../utils/invoicePdfGenerator';
import { numberToIndianWords } from '../utils/numberToWords';
import logoImg from '../assets/logo.png';

export const ALL_INVOICE_COLUMNS = [
  { id: 'sno', label: 'Sr. No.', default: true },
  { id: 'from', label: 'Loading Point', default: true },
  { id: 'to', label: 'Unloading Point', default: true },
  { id: 'inv_no_ref', label: 'Invoice No', default: true },
  { id: 'inv_date_ref', label: 'Invoice Date', default: true },
  { id: 'vehicle_no', label: 'Vehicle No', default: true },
  { id: 'vehicle_type', label: 'Vehicle Type', default: true },
  { id: 'date', label: 'Date', default: true },
  { id: 'lr_no', label: 'L.R. No.', default: true },
  { id: 'description', label: 'Description', default: true },
  { id: 'packages', label: 'Cargo / Pkgs', default: false },
  { id: 'qty', label: 'Weight / Qty', default: false },
  { id: 'rate', label: 'Rate', default: false },
  { id: 'amount', label: 'Amount', default: false },
  { id: 'other_charges', label: 'Other Charges', default: false },
  { id: 'total', label: 'Total', default: true },
];

export function InvoicePrintModal({ isOpen, onClose, invoice, client, trips = [], vehicles = [], companySettings }) {
  const [orientation, setOrientation] = useState('portrait'); // 'portrait' | 'landscape'
  
  // Default selected columns
  const [selectedColumns, setSelectedColumns] = useState(() => {
    return ALL_INVOICE_COLUMNS.filter(col => col.default).map(c => c.id);
  });

  const [showColumnPicker, setShowColumnPicker] = useState(true);

  // Resolve trips: guarantees LR consignment details are never empty
  const resolvedTrips = useMemo(() => {
    if (!invoice) return [];
    if (Array.isArray(trips) && trips.length > 0) return trips;
    if (Array.isArray(invoice.trips) && invoice.trips.length > 0) return invoice.trips;
    
    // Look up in localStorage trips
    try {
      const allLocal = JSON.parse(localStorage.getItem('SVT_TRIPS') || '[]');
      const invNumLower = String(invoice.invoice_number || '').trim().toLowerCase();
      const matched = allLocal.filter(t => 
        (invoice.id && t.invoice_id === invoice.id) ||
        (invNumLower && (
          String(t.direct_invoice_number || '').trim().toLowerCase() === invNumLower ||
          String(t.invoice_number || '').trim().toLowerCase() === invNumLower ||
          String(t.invoice_no_ref || '').trim().toLowerCase() === invNumLower
        ))
      );
      if (matched.length > 0) return matched;
    } catch (e) {}

    // Fallback: If invoice has sub_total > 0, generate a clean consignment item from invoice details
    const invAmt = parseFloat(invoice.sub_total || invoice.net_amount) || 0;
    if (invAmt > 0) {
      return [{
        id: invoice.id ? `fallback-${invoice.id}` : 'fallback-trip-1',
        load_id: invoice.invoice_number || 'CONSIGNMENT-1',
        lr_number: invoice.lr_number || invoice.invoice_number || 'LR-DIR-001',
        loading_date: invoice.invoice_date || new Date().toISOString().split('T')[0],
        vehicle: null,
        vehicle_number: invoice.vehicle_number || '-',
        from_location: invoice.from_location || 'ORIGIN',
        to_location: invoice.to_location || 'DESTINATION',
        packages: invoice.packages || 'Commercial Cargo Freight',
        charged_weight: invoice.charged_weight || '1.00',
        unit_type: 'fixed',
        rate: invAmt,
        freight_amount: invAmt,
        vehicle_freight: 0,
      }];
    }
    return [];
  }, [trips, invoice]);

  if (!isOpen || !invoice) return null;

  const activeGstin = invoice.company_gstin || companySettings?.gstin || '33GUPS2382N1ZF';
  const isLogistics =
    activeGstin === '33GWYPP4027A1ZD' ||
    activeGstin === '33BDCPA8574M1ZD' ||
    /logistics/i.test(companySettings?.company_name || '') ||
    /logistics/i.test(invoice.company_name || '');

  // Filter out 0-amount entries (keep non-zero trips only)
  const visibleTrips = resolvedTrips.filter(t => (parseFloat(t.freight_amount) || 0) > 0);
  const rowsToRender = visibleTrips.length > 0 ? visibleTrips : resolvedTrips;

  const subTotal = Number(
    invoice.sub_total || rowsToRender.reduce((acc, t) => acc + (parseFloat(t.freight_amount) || 0), 0)
  );
  // Sree Vasavi Logistics: ALWAYS 18% GST Forward Charge (CGST 9% + SGST 9%), NO Reverse Charge
  const gstPercent = isLogistics ? 18.00 : Number(invoice.gst_percent ?? companySettings?.default_gst_percent ?? 5.00);
  const cgstAmt = isLogistics ? Math.round((subTotal * 9 / 100) * 100) / 100 : 0;
  const sgstAmt = isLogistics ? Math.round((subTotal * 9 / 100) * 100) / 100 : 0;
  const gstAmount = isLogistics ? Math.round((cgstAmt + sgstAmt) * 100) / 100 : Math.round((subTotal * gstPercent / 100) * 100) / 100;
  const grandTotal = isLogistics ? Math.round((subTotal + gstAmount) * 100) / 100 : subTotal;
  const words = numberToIndianWords(grandTotal);

  const jurisdictionText = companySettings?.jurisdiction_text || 'Subject to Hosur Jurisdiction';
  const msmeNumber = companySettings?.msme_number || 'UDYAM-TN-11-0072630';
  const websiteText = companySettings?.website || 'www.sreevasavilogistics.com';
  const rtgsName = companySettings?.bank_account_name || companySettings?.company_name || (isLogistics ? 'SREE VASAVI LOGISTICS' : 'SREE VASAVI TRANSPORT (Regd.)');
  const rtgsAccNo = companySettings?.bank_account_number || (isLogistics ? '478805000299' : '015605000035');
  const rtgsAccType = companySettings?.bank_account_type || 'Current A/c';
  const rtgsIfsc = companySettings?.bank_ifsc || (isLogistics ? 'ICIC0004788' : 'ICIC0000156');

  const toggleColumn = (colId) => {
    setSelectedColumns(prev => 
      prev.includes(colId) ? prev.filter(c => c !== colId) : [...prev, colId]
    );
  };

  const selectAllColumns = () => {
    setSelectedColumns(ALL_INVOICE_COLUMNS.map(c => c.id));
  };

  const resetDefaultColumns = () => {
    setSelectedColumns(ALL_INVOICE_COLUMNS.filter(col => col.default).map(c => c.id));
  };

  const handleDownloadPDF = () => {
    const doc = generateInvoicePDF({ 
      invoice, 
      client, 
      trips: resolvedTrips, 
      vehicles, 
      companySettings, 
      logoUrl: logoImg,
      orientation,
      selectedColumns
    });
    doc.save(`${invoice.invoice_number ? invoice.invoice_number.replace(/\//g, '_') : 'Invoice'}_${orientation}.pdf`);
  };

  const handlePrint = () => {
    window.print();
  };

  const isAllFixed = trips.length > 0 && trips.every(t => t.unit_type === 'fixed' || t.rate_type === 'fixed');
  const hasMTFixed = trips.some(t => t.unit_type === 'MT-fixed' || t.rate_type === 'MT-fixed');
  const qtyHeaderLabel = isAllFixed ? 'FIXED' : (hasMTFixed ? 'MT / FIXED' : 'MT');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-sm p-1 sm:p-4 overflow-y-auto animate-fade-in print:static print:block print:bg-white print:p-0 print:overflow-visible">
      {/* Dynamic browser print page size injection */}
      <style>{`
        @media print {
          @page {
            size: A4 ${orientation === 'landscape' ? 'landscape' : 'portrait'} !important;
            margin: 6mm !important;
          }
        }
      `}</style>

      <div className={`bg-white rounded-2xl sm:rounded-3xl shadow-2xl w-full my-auto overflow-hidden border border-slate-200 flex flex-col max-h-[96vh] sm:max-h-[94vh] transition-all print:block print:max-h-none print:max-w-none print:w-full print:rounded-none print:border-0 print:shadow-none print:overflow-visible ${
        orientation === 'landscape' ? 'max-w-6xl' : 'max-w-4xl'
      }`}>
        {/* Modal Action Header (Hidden in Print) */}
        <div className="no-print bg-brand-navy text-white px-3 sm:px-6 py-2.5 sm:py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0 border-b border-brand-navy-light/40">
          <div className="flex items-center space-x-2.5 sm:space-x-3">
            <div className="bg-white p-1 rounded-lg shrink-0">
              <img src={logoImg} alt="Sree Vasavi Transport" className="h-6 sm:h-7 w-auto object-contain" />
            </div>
            <div>
              <h3 className="font-bold text-sm sm:text-base tracking-wide font-display">Tax Invoice Document Customizer</h3>
              <p className="text-[10px] sm:text-xs text-brand-gold-light truncate max-w-[200px] sm:max-w-none">
                Invoice #{invoice.invoice_number} • Format: <strong className="capitalize">{orientation}</strong> ({selectedColumns.length} Columns)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 justify-end">
            <button
              type="button"
              onClick={() => setShowColumnPicker(!showColumnPicker)}
              className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 border cursor-pointer ${
                showColumnPicker 
                  ? 'bg-brand-gold/20 text-brand-gold border-brand-gold/40' 
                  : 'bg-white/10 hover:bg-white/20 text-white border-white/20'
              }`}
            >
              <Layout className="w-3.5 h-3.5" />
              <span>{showColumnPicker ? 'Hide Customizer' : 'Customize Fields & Layout'}</span>
            </button>

            <button
              onClick={handlePrint}
              className="px-2.5 sm:px-3.5 py-1 sm:py-1.5 bg-brand-navy-dark hover:bg-brand-navy-light text-white rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition border border-brand-navy-light/50 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-brand-gold" />
              <span>Print</span>
            </button>
            <button
              onClick={handleDownloadPDF}
              className="px-3 sm:px-4 py-1 sm:py-1.5 bg-brand-gold hover:bg-brand-gold-dark text-brand-navy font-black rounded-xl text-xs flex items-center space-x-1.5 transition shadow-sm cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download PDF</span>
            </button>
            <button
              onClick={onClose}
              className="text-slate-300 hover:text-white p-1 sm:p-1.5 rounded-lg transition ml-1 cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* FIELD SELECTION & ORIENTATION CUSTOMIZER TOOLBAR (Interactive Non-Print Panel) */}
        {showColumnPicker && (
          <div className="no-print bg-slate-50 border-b border-slate-200 p-3 sm:p-4 space-y-3 shrink-0 animate-fade-in text-xs">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              {/* 1. Orientation Selector */}
              <div className="flex items-center space-x-2">
                <span className="font-bold text-slate-700 uppercase tracking-wider text-[11px]">
                  Page Orientation:
                </span>
                <div className="inline-flex rounded-xl p-1 bg-white border border-slate-200 shadow-xs">
                  <button
                    type="button"
                    onClick={() => setOrientation('portrait')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer ${
                      orientation === 'portrait' 
                        ? 'bg-brand-navy text-white shadow-xs' 
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <span>📄 Portrait (Standard A4)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrientation('landscape')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer ${
                      orientation === 'landscape' 
                        ? 'bg-brand-navy text-white shadow-xs' 
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <span>📃 Landscape (Wide Table)</span>
                  </button>
                </div>
              </div>

              {/* Quick Select Actions */}
              <div className="flex items-center space-x-2">
                <span className="text-[11px] text-slate-500 font-medium">
                  {selectedColumns.length} of {ALL_INVOICE_COLUMNS.length} fields active
                </span>
                <button
                  type="button"
                  onClick={selectAllColumns}
                  className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 transition"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={resetDefaultColumns}
                  className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 transition"
                >
                  Reset Default
                </button>
              </div>
            </div>

            {/* 2. Column Checkbox Chips */}
            <div>
              <span className="block font-bold text-slate-600 text-[10px] uppercase tracking-wider mb-1.5">
                Select Table Fields To Include In Invoice:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {ALL_INVOICE_COLUMNS.map(col => {
                  const isChecked = selectedColumns.includes(col.id);
                  return (
                    <label
                      key={col.id}
                      className={`inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer transition border select-none ${
                        isChecked 
                          ? 'bg-brand-navy text-white border-brand-navy shadow-xs' 
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleColumn(col.id)}
                        className="hidden"
                      />
                      <span>{isChecked ? '✓' : '+'}</span>
                      <span>{col.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Scrollable Printable Invoice Content */}
        <div className="overflow-y-auto overflow-x-auto p-2 sm:p-6 bg-slate-100/60 flex justify-center">
          <div 
            id="printable-invoice" 
            className={`bg-white border border-slate-400 rounded-none shadow-sm p-4 sm:p-8 w-full text-slate-900 font-sans text-xs space-y-4 mx-auto transition-all ${
              orientation === 'landscape' ? 'max-w-[297mm] min-w-[270mm]' : 'max-w-[210mm] min-w-[200mm]'
            }`}
          >
            {/* Official Reference Header Box */}
            <div className="border border-slate-700 overflow-hidden">
              <div className="text-center text-[10px] font-bold text-slate-800 pt-1.5">
                {jurisdictionText}
              </div>

              <div className="flex items-center gap-3 px-4 py-2">
                <img 
                  src={logoImg} 
                  alt="Sree Vasavi Logo" 
                  className="h-14 w-auto object-contain shrink-0" 
                />
                <div className="flex-1 text-center">
                  <h1 className="text-xl sm:text-2xl font-black text-brand-navy tracking-tight uppercase font-display">
                    {companySettings?.company_name || (isLogistics ? 'SREE VASAVI LOGISTICS' : 'SREE VASAVI TRANSPORT (Regd.)')}
                  </h1>
                  <p className="text-[9.5px] text-slate-700 font-medium leading-snug">
                    {companySettings?.address || '1st Floor, Sree Vasavi Arcade, NH-7, Above ICICI Bank, Maruthi Nagar, Hosur-635109'}
                  </p>
                  <div className="flex flex-wrap justify-center gap-x-4 text-[9.5px] text-slate-800 font-semibold mt-0.5">
                    <span>GST No : <strong className="font-mono">{activeGstin}</strong></span>
                    <span>PAN No : <strong className="font-mono">{companySettings?.pan || (isLogistics ? 'BDCPA8574M' : 'GLIPS2382N')}</strong></span>
                  </div>
                  <div className="flex flex-wrap justify-center gap-x-4 text-[9.5px] text-slate-800 font-semibold">
                    <span>E-Mail : {companySettings?.email || (isLogistics ? 'sreevasavilogistics@gmail.com' : 'sreevasavitransporthosur@gmail.com')}</span>
                    <span>Website : {websiteText}</span>
                  </div>
                </div>
              </div>

              {/* MSME Strip */}
              <div className="border-t border-b border-slate-700 bg-slate-50 text-center py-0.5 text-[10px] font-black tracking-wide text-slate-900">
                MSME : {msmeNumber}
              </div>

              {/* Document Title Strip */}
              <div className="border-b border-slate-700 text-center py-1 text-xs font-black tracking-wide text-brand-navy uppercase">
                {isLogistics ? 'Tax Invoice' : 'Bill Of Supply'}
              </div>

              {/* Bill To & Invoice Info Box */}
              <div className="grid grid-cols-1 sm:grid-cols-12">
                <div className="sm:col-span-7 p-2.5 sm:border-r border-slate-700 text-[10px] space-y-0.5">
                  <p className="font-bold text-slate-900">To :</p>
                  <p className="font-black text-[11px] text-brand-navy">M/s. : {client?.name || invoice.client_name || 'Client'}</p>
                  {client?.address && <p className="text-slate-700 leading-tight">{client.address}</p>}
                  <p className="font-bold text-slate-900 pt-0.5">
                    GSTIN : <span className="font-mono">{client?.gstin || '-'}</span>
                  </p>
                </div>

                <div className="sm:col-span-5 text-[10px] divide-y divide-slate-400">
                  <div className="flex justify-between px-2.5 py-1">
                    <span className="font-bold text-slate-700">Invoice No</span>
                    <span className="font-mono font-black text-brand-navy">{invoice.invoice_number}</span>
                  </div>
                  <div className="flex justify-between px-2.5 py-1">
                    <span className="font-bold text-slate-700">Invoice Date</span>
                    <span className="font-mono font-bold text-slate-900">{invoice.invoice_date || '-'}</span>
                  </div>
                  <div className="flex justify-between px-2.5 py-1">
                    <span className="font-bold text-slate-700">GST(HSN/SAC Code)</span>
                    <span className="font-mono font-bold text-slate-900">{companySettings?.sac_code || '996511'}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Sub-bar */}
            <div className="font-bold text-[11px] text-slate-800 px-1">
              Transportation charges as per detail given below:--
            </div>

            {/* Dynamic Selected Columns Table */}
            <div className="border border-slate-700 overflow-x-auto w-full">
              <table className="w-full text-left text-[10px] border-collapse">
                <thead className="bg-slate-100 border-b border-slate-700 font-bold text-slate-900 text-center uppercase tracking-wider text-[9.5px]">
                  <tr>
                    {selectedColumns.includes('sno') && (
                      <th className="border-r border-slate-700 py-2 px-1.5 w-9 text-center">Sr. No.</th>
                    )}
                    {selectedColumns.includes('from') && (
                      <th className="border-r border-slate-700 py-2 px-2 text-left">Loading Point</th>
                    )}
                    {selectedColumns.includes('to') && (
                      <th className="border-r border-slate-700 py-2 px-2 text-left">Unloading Point</th>
                    )}
                    {selectedColumns.includes('inv_no_ref') && (
                      <th className="border-r border-slate-700 py-2 px-2 text-center">Invoice No</th>
                    )}
                    {selectedColumns.includes('inv_date_ref') && (
                      <th className="border-r border-slate-700 py-2 px-2 text-center">Invoice Date</th>
                    )}
                    {selectedColumns.includes('vehicle_no') && (
                      <th className="border-r border-slate-700 py-2 px-2 text-center w-24">Vehicle No</th>
                    )}
                    {selectedColumns.includes('vehicle_type') && (
                      <th className="border-r border-slate-700 py-2 px-2 text-center">Vehicle Type</th>
                    )}
                    {selectedColumns.includes('date') && (
                      <th className="border-r border-slate-700 py-2 px-2 text-center w-20">Date</th>
                    )}
                    {selectedColumns.includes('lr_no') && (
                      <th className="border-r border-slate-700 py-2 px-2 text-center w-20">L.R. No.</th>
                    )}
                    {selectedColumns.includes('description') && (
                      <th className="border-r border-slate-700 py-2 px-2 text-left">Description</th>
                    )}
                    {selectedColumns.includes('packages') && (
                      <th className="border-r border-slate-700 py-2 px-2 text-left w-28">Cargo / Pkgs</th>
                    )}
                    {selectedColumns.includes('qty') && (
                      <th className="border-r border-slate-700 py-2 px-2 text-center w-22">{qtyHeaderLabel}</th>
                    )}
                    {selectedColumns.includes('rate') && (
                      <th className="border-r border-slate-700 py-2 px-2 text-right w-20">Rate</th>
                    )}
                    {selectedColumns.includes('amount') && (
                      <th className="border-r border-slate-700 py-2 px-2 text-right w-22">Amount</th>
                    )}
                    {selectedColumns.includes('other_charges') && (
                      <th className="border-r border-slate-700 py-2 px-2 text-right w-22">Other Chgs</th>
                    )}
                    {selectedColumns.includes('total') && (
                      <th className="py-2 px-2.5 text-right w-24">Total</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-300">
                  {rowsToRender.map((t, idx) => {
                    const charged = parseFloat(t.charged_weight || t.tons || t.quantity) || 0;
                    const rate = parseFloat(t.rate || t.freight_rate) || 0;
                    const totalFreight = parseFloat(t.freight_amount) || 0;
                    const isFixedUnit = t.unit_type === 'fixed' || t.rate_type === 'fixed';
                    const isMTFixed = t.unit_type === 'MT-fixed' || t.rate_type === 'MT-fixed';

                    const baseAmount = (isFixedUnit || isMTFixed) 
                      ? totalFreight 
                      : ((charged > 0 && rate > 0) ? Math.round(charged * rate * 100) / 100 : totalFreight);

                    let otherChargesNet = 0;
                    if (t.has_loading_unloading === 'yes' && t.loading_unloading_amount) {
                      otherChargesNet -= (parseFloat(t.loading_unloading_amount) || 0);
                    }
                    if (Array.isArray(t.other_charges)) {
                      t.other_charges.forEach(c => {
                        const a = parseFloat(c.amount) || 0;
                        if (c.type === 'add') otherChargesNet += a;
                        else if (c.type === 'subtract') otherChargesNet -= a;
                      });
                    }
                    if (otherChargesNet === 0 && Math.abs(totalFreight - baseAmount) > 0.01) {
                      otherChargesNet = totalFreight - baseAmount;
                    }

                    const rateNum = Number(rate || (isFixedUnit || isMTFixed ? totalFreight : 0));
                    const rateFormatted = isMTFixed
                      ? `${rateNum > 0 ? rateNum.toLocaleString('en-IN') : Number(totalFreight).toLocaleString('en-IN')} (FIXED)`
                      : (rateNum > 0 ? rateNum.toLocaleString('en-IN', { minimumFractionDigits: rateNum % 1 === 0 ? 0 : 2 }) : '');

                    const qtyText = isFixedUnit 
                      ? 'FIXED' 
                      : isMTFixed
                      ? `${charged > 0 ? charged.toLocaleString('en-IN', { minimumFractionDigits: charged % 1 === 0 ? 0 : 2 }) : '1.00'} MT`
                      : (charged > 0 ? `${charged.toLocaleString('en-IN', { minimumFractionDigits: charged % 1 === 0 ? 0 : 2 })} MT` : '1.00 MT');

                    let rawVehNo = t.vehicle?.vehicle_number || t.vehicle_number;
                    if (!rawVehNo && t.vehicle_id) {
                      const vList = (vehicles && vehicles.length > 0) ? vehicles : (() => {
                        try { return JSON.parse(localStorage.getItem('svt_vehicles_v1') || '[]'); } catch(e) { return []; }
                      })();
                      const found = vList.find(v => v.id === t.vehicle_id);
                      if (found) rawVehNo = found.vehicle_number;
                    }
                    const cleanVehNo = (rawVehNo || '-').replace(/\s*\(.*?\)/g, '');

                    const descText = (t.remarks || t.description || (isFixedUnit ? 'FIXED FREIGHT' : 'FREIGHT CHARGES')).toUpperCase();
                    const vehTypeText = t.vehicle_type || t.vehicle?.vehicle_type || '-';
                    return (
                      <tr key={t.id || idx} className="hover:bg-slate-50/50">
                        {selectedColumns.includes('sno') && (
                          <td className="border-r border-slate-700 py-1.5 px-1.5 text-center font-bold text-slate-700">{idx + 1}</td>
                        )}
                        {selectedColumns.includes('from') && (
                          <td className="border-r border-slate-700 py-1.5 px-2 font-medium uppercase text-slate-700">{t.from_location || 'HOSUR'}</td>
                        )}
                        {selectedColumns.includes('to') && (
                          <td className="border-r border-slate-700 py-1.5 px-2 font-bold uppercase text-slate-900">{t.to_location || '-'}</td>
                        )}
                        {selectedColumns.includes('inv_no_ref') && (
                          <td className="border-r border-slate-700 py-1.5 px-2 text-center font-mono text-slate-800">{t.invoice_no_ref || t.invoice_number || '-'}</td>
                        )}
                        {selectedColumns.includes('inv_date_ref') && (
                          <td className="border-r border-slate-700 py-1.5 px-2 text-center font-mono whitespace-nowrap text-slate-800">{t.invoice_date_ref || '-'}</td>
                        )}
                        {selectedColumns.includes('vehicle_no') && (
                          <td className="border-r border-slate-700 py-1.5 px-2 text-center font-mono font-bold text-slate-800">{cleanVehNo}</td>
                        )}
                        {selectedColumns.includes('vehicle_type') && (
                          <td className="border-r border-slate-700 py-1.5 px-2 text-center font-semibold uppercase text-slate-700">{vehTypeText}</td>
                        )}
                        {selectedColumns.includes('date') && (
                          <td className="border-r border-slate-700 py-1.5 px-2 text-center font-mono whitespace-nowrap text-slate-800">{t.loading_date || '-'}</td>
                        )}
                        {selectedColumns.includes('lr_no') && (
                          <td className="border-r border-slate-700 py-1.5 px-2 text-center font-mono font-black text-brand-navy">{t.lr_number || t.load_id || '-'}</td>
                        )}
                        {selectedColumns.includes('description') && (
                          <td className="border-r border-slate-700 py-1.5 px-2 font-medium uppercase text-slate-800">{descText}</td>
                        )}
                        {selectedColumns.includes('packages') && (
                          <td className="border-r border-slate-700 py-1.5 px-2 text-slate-700">{t.packages || t.description || '-'}</td>
                        )}
                        {selectedColumns.includes('qty') && (
                          <td className="border-r border-slate-700 py-1.5 px-2 text-center font-mono font-bold text-slate-800 whitespace-nowrap">
                            <span className={isFixedUnit ? "text-[9.5px] font-black uppercase text-slate-700" : "text-[10px] font-bold text-slate-900"}>{qtyText}</span>
                          </td>
                        )}
                        {selectedColumns.includes('rate') && (
                          <td className="border-r border-slate-700 py-1.5 px-2 text-right font-mono font-bold text-slate-800 whitespace-nowrap">
                            {rateFormatted || '-'}
                          </td>
                        )}
                        {selectedColumns.includes('amount') && (
                          <td className="border-r border-slate-700 py-1.5 px-2 text-right font-mono font-semibold text-slate-800 whitespace-nowrap">
                            {Number(baseAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                        )}
                        {selectedColumns.includes('other_charges') && (
                          <td className="border-r border-slate-700 py-1.5 px-2 text-right font-mono font-medium text-slate-700 whitespace-nowrap">
                            {otherChargesNet === 0 ? '0.00' : (otherChargesNet < 0 ? `-${Math.abs(otherChargesNet).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : `+${otherChargesNet.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`)}
                          </td>
                        )}
                        {selectedColumns.includes('total') && (
                          <td className="py-1.5 px-2.5 text-right font-mono font-black text-brand-navy whitespace-nowrap">
                            {Number(totalFreight).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Total & Tax Summary Section (Forward 18% GST for Logistics / Reverse Charge for Transport) */}
            <div className="border border-slate-700 grid grid-cols-1 sm:grid-cols-12 text-[10.5px]">
              <div className="sm:col-span-7 sm:border-r border-slate-700 flex flex-col">
                <div className="bg-slate-100 border-b border-slate-700 text-center font-black py-1 px-2 text-slate-900">
                  Total Invoice amount in words
                </div>
                <div className="p-2.5 flex-1 flex items-center justify-center text-center font-bold text-slate-800">
                  {words}
                </div>
              </div>
              <div className="sm:col-span-5 divide-y divide-slate-400">
                <div className="flex justify-between px-3 py-1 font-black text-slate-900 bg-slate-50">
                  <span>Total Amount</span>
                  <span className="font-mono">₹{Number(subTotal).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                </div>
                {isLogistics ? (
                  <>
                    <div className="flex justify-between px-3 py-1 font-bold text-slate-800">
                      <span>CGST 9%</span>
                      <span className="font-mono">₹{cgstAmt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                    </div>
                    <div className="flex justify-between px-3 py-1 font-bold text-slate-800">
                      <span>SGST 9%</span>
                      <span className="font-mono">₹{sgstAmt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                    </div>
                    <div className="flex justify-between px-3 py-1.5 font-black text-brand-navy bg-slate-100 text-xs">
                      <span>Grand Total</span>
                      <span className="font-mono">₹{grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                    </div>
                  </>
                ) : (
                  <div className="p-2 text-center font-bold text-slate-800 text-[10px]">
                    Transportation GST on Reverse Charge, Payable<br />by Consignee (or) Consignor.
                  </div>
                )}
              </div>
            </div>

            {/* Official RTGS Details / Bill Received / Authorised Signatory Block */}
            <div className="border border-slate-700 grid grid-cols-3 break-inside-avoid text-[10px]">
              <div className="p-3 border-r border-slate-700 space-y-0.5">
                <p className="font-black text-slate-900 mb-1">RTGS Details :</p>
                <p className="font-bold text-slate-800 uppercase">{rtgsName}</p>
                <p className="font-mono font-bold text-slate-900">{rtgsAccNo} ({rtgsAccType})</p>
                <p className="font-mono font-bold text-slate-900">IFSC : {rtgsIfsc}</p>
              </div>
              <div className="p-3 border-r border-slate-700 flex flex-col justify-end items-center text-center min-h-[100px]">
                <p className="font-bold text-slate-800">Bill Received (Seal &amp; Sign)</p>
              </div>
              <div className="p-3 flex flex-col justify-between text-right min-h-[100px]">
                <p className="font-black text-slate-900 uppercase">
                  For, {companySettings?.company_name || (isLogistics ? 'SREE VASAVI LOGISTICS' : 'SREE VASAVI TRANSPORT (Regd.)')}
                </p>
                <p className="font-bold text-slate-800">Authorised Signatory</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
