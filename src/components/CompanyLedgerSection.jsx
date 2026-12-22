import React, { useState, useMemo } from 'react';
import { Download, Printer, FileText, X } from 'lucide-react';
import logoImg from '../assets/logo.png';
import { enterpriseStore } from '../services/enterpriseStore';
import { exportLedgerPDF } from '../utils/ledgerPdfGenerator';
import { exportToCSV } from '../utils/excelExport';

export function CompanyLedgerSection({
  clients = [],
  trips = [],
  invoices = [],
  payments = [],
  companySettings,
  onClose,
}) {
  const [ledgerClientId, setLedgerClientId] = useState(clients[0]?.id || 'ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const creditNotes = useMemo(() => enterpriseStore.getCreditNotes(), []);

  const ledger = useMemo(
    () =>
      enterpriseStore.buildCompanyLedger({
        clientId: ledgerClientId,
        clients,
        trips,
        invoices,
        payments,
        creditNotes,
        startDate,
        endDate,
      }),
    [ledgerClientId, clients, trips, invoices, payments, creditNotes, startDate, endDate]
  );

  const handleDownloadPdf = () => {
    exportLedgerPDF({
      ledger,
      companySettings,
      startDate,
      endDate,
      logoBase64: logoImg,
    });
  };

  const handleExportCsv = () => {
    exportToCSV(
      `Ledger_${(ledger.client?.name || 'All_Companies').replace(/[^a-zA-Z0-9]+/g, '_')}.csv`,
      ledger.rows.map((r) => ({
        Date: r.date,
        Type: r.type,
        Ref: r.ref,
        Particulars: r.particulars,
        'Debit (Payable INR)': r.debit || 0,
        'Credit (Paid/TDS/CN INR)': r.credit || 0,
        'Running Balance (INR)': r.balance,
      }))
    );
  };

  return (
    <section className="bg-white rounded-2xl border border-slate-200 shadow-soft p-4 sm:p-6 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div>
          <span className="text-[10px] font-black uppercase tracking-widest text-brand-gold-dark">
            Account Statement
          </span>
          <h2 className="text-lg font-black text-brand-navy font-display flex items-center gap-2">
            <FileText className="w-5 h-5 text-brand-gold-dark" />
            <span>Company Ledger Statement</span>
          </h2>
          <p className="text-xs text-slate-500">
            Shows everything billed / payable (Debits) alongside payments received, TDS deductions, and Credit Bills (Credits).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-brand-navy text-xs font-bold cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-brand-navy hover:bg-brand-navy-light text-white text-xs font-bold cursor-pointer shadow-sm"
          >
            <Download className="w-3.5 h-3.5 text-brand-gold" />
            <span>Download Ledger PDF</span>
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              aria-label="Close ledger"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
            Filter Company / Client
          </label>
          <select
            value={ledgerClientId}
            onChange={(e) => setLedgerClientId(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-navy"
          >
            <option value="ALL">All Companies (Consolidated)</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} {c.gstin ? `(${c.gstin})` : ''}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">From Date</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">To Date</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
          />
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs tabular-nums">
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
          <p className="text-[10px] font-bold uppercase text-slate-500">Total Receivable (Dr)</p>
          <p className="text-sm font-black text-brand-navy mt-0.5">
            ₹{ledger.totalDebit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </p>
        </div>
        <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200">
          <p className="text-[10px] font-bold uppercase text-emerald-700">Paid (Receipts)</p>
          <p className="text-sm font-black text-emerald-800 mt-0.5">
            ₹{ledger.totalPaidOnly.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </p>
        </div>
        <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200">
          <p className="text-[10px] font-bold uppercase text-amber-800">TDS Credits</p>
          <p className="text-sm font-black text-amber-900 mt-0.5">
            ₹{ledger.totalTdsOnly.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </p>
        </div>
        <div className="p-3 rounded-xl bg-teal-50/70 border border-teal-200">
          <p className="text-[10px] font-bold uppercase text-teal-800">Credit Bills</p>
          <p className="text-sm font-black text-teal-900 mt-0.5">
            ₹{ledger.totalCreditNotesOnly.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </p>
        </div>
        <div className={`p-3 rounded-xl border ${ledger.closingBalance > 0 ? 'bg-rose-50 border-rose-200' : 'bg-emerald-50 border-emerald-200'}`}>
          <p className={`text-[10px] font-bold uppercase ${ledger.closingBalance > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
            Balance Due
          </p>
          <p className={`text-sm font-black mt-0.5 ${ledger.closingBalance > 0 ? 'text-rose-700' : 'text-emerald-800'}`}>
            ₹{ledger.closingBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </p>
        </div>
      </div>

      {/* Ledger Table */}
      <div id="printable-invoice" className="overflow-x-auto border border-slate-200 rounded-xl">
        <table className="w-full min-w-[780px] text-left text-xs">
          <thead className="bg-brand-navy text-white font-bold uppercase text-[10px] tracking-wider">
            <tr>
              <th className="py-2.5 px-3">Date</th>
              <th className="py-2.5 px-3">Type</th>
              <th className="py-2.5 px-3">Ref No.</th>
              <th className="py-2.5 px-3">Particulars</th>
              <th className="py-2.5 px-3 text-right">Debit (Payable)</th>
              <th className="py-2.5 px-3 text-right">Credit (Paid / Cr)</th>
              <th className="py-2.5 px-3 text-right">Running Balance</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 tabular-nums">
            {ledger.rows.map((r) => (
              <tr key={r.id} className="hover:bg-slate-50">
                <td className="py-2.5 px-3 whitespace-nowrap text-slate-600">{r.date || '-'}</td>
                <td className="py-2.5 px-3 whitespace-nowrap">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                      r.type === 'PAYMENT'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : r.type === 'TDS'
                          ? 'bg-amber-50 text-amber-900 border-amber-200'
                          : r.type === 'CREDIT BILL'
                            ? 'bg-teal-50 text-teal-800 border-teal-200'
                            : 'bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    {r.type}
                  </span>
                </td>
                <td className="py-2.5 px-3 font-mono font-bold text-brand-navy whitespace-nowrap">{r.ref}</td>
                <td className="py-2.5 px-3 text-slate-700">{r.particulars}</td>
                <td className="py-2.5 px-3 text-right font-semibold text-slate-900 whitespace-nowrap">
                  {r.debit > 0 ? `₹${r.debit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—'}
                </td>
                <td className="py-2.5 px-3 text-right font-semibold text-emerald-700 whitespace-nowrap">
                  {r.credit > 0 ? `₹${r.credit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—'}
                </td>
                <td className={`py-2.5 px-3 text-right font-black whitespace-nowrap ${r.balance > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                  ₹{r.balance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </td>
              </tr>
            ))}
            {ledger.rows.length === 0 && (
              <tr>
                <td colSpan={7} className="py-8 text-center text-slate-400">
                  No ledger transactions found for the selected company and date range.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default CompanyLedgerSection;
