import React, { useState } from 'react';
import { FileWarning, X } from 'lucide-react';
import { enterpriseStore } from '../services/enterpriseStore';

const computeDueDate = (dateStr, days) => {
  const d = dateStr ? new Date(dateStr) : new Date();
  const num = parseInt(days, 10) || 0;
  d.setDate(d.getDate() + num);
  return d.toISOString().split('T')[0];
};

export function CreditNoteModal({ isOpen, invoice, currentUser, onClose, onCreated }) {
  const [creditType, setCreditType] = useState('gst_nullify'); // 'gst_nullify' | 'partial' | 'full'
  const [gstPercent, setGstPercent] = useState(() => {
    const g = Number(invoice?.gst_percent);
    return g === 18 ? 18 : g === 0 ? 0 : 5;
  });
  const [creditDays, setCreditDays] = useState(Number(invoice?.credit_days) || 30);
  const [taxableAmount, setTaxableAmount] = useState('');
  const [reason, setReason] = useState('');

  if (!isOpen || !invoice) return null;

  const baseGst =
    gstPercent === 0
      ? 0
      : Number(invoice.gst_amount) > 0
        ? Number(invoice.gst_amount)
        : Math.round(((Number(invoice.sub_total || 0) * gstPercent) / 100) * 100) / 100;

  const computedCredit =
    creditType === 'gst_nullify'
      ? baseGst
      : creditType === 'full'
        ? Number(invoice.sub_total || 0) + baseGst
        : (parseFloat(taxableAmount) || 0) +
          Math.round((((parseFloat(taxableAmount) || 0) * gstPercent) / 100) * 100) / 100;

  const dueDate = computeDueDate(invoice.invoice_date, creditDays);

  const handleSubmit = (e) => {
    e.preventDefault();
    const cn = enterpriseStore.createCreditNote({
      originalInvoice: invoice,
      creditType,
      taxableAmount: creditType === 'partial' ? parseFloat(taxableAmount) || 0 : 0,
      gstPercent,
      gstAmount: baseGst,
      creditDays: parseInt(creditDays, 10) || 0,
      dueDate,
      reason:
        reason.trim() ||
        `Credit period: ${creditDays} days (Due ${dueDate}). ${creditType === 'gst_nullify' ? 'GST nullified.' : ''}`,
      createdBy: currentUser?.full_name || currentUser?.username || 'Admin',
    });
    setReason('');
    setTaxableAmount('');
    if (onCreated) onCreated(cn);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full p-5 space-y-4"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 rounded-xl bg-amber-50 text-brand-gold-dark border border-amber-200">
              <FileWarning className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-brand-navy font-display">
                Issue Credit Bill / Credit Note
              </h3>
              <p className="text-[11px] text-slate-500">
                Against Invoice <strong className="font-mono">{invoice.invoice_number}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {[
            { id: 'gst_nullify', label: 'GST Nullify', desc: 'Avoid double GST' },
            { id: 'partial', label: 'Partial Credit', desc: 'Adjust bill' },
            { id: 'full', label: 'Full Credit', desc: 'Cancel whole bill' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setCreditType(opt.id)}
              className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                creditType === opt.id
                  ? 'bg-brand-navy text-white border-brand-navy'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <span className="block text-xs font-bold">{opt.label}</span>
              <span
                className={`block text-[10px] ${
                  creditType === opt.id ? 'text-slate-200' : 'text-slate-500'
                }`}
              >
                {opt.desc}
              </span>
            </button>
          ))}
        </div>

        {/* Credit Period (Days-Based) */}
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <label className="text-[10px] font-bold uppercase text-slate-600">
              Credit Bill Period (Days)
            </label>
            <span className="text-[11px] font-bold text-brand-navy">
              Due Date: <span className="font-mono">{dueDate}</span>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {[15, 30, 45, 60, 90].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setCreditDays(d)}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                  Number(creditDays) === d
                    ? 'bg-brand-navy text-white border-brand-navy'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                {d} Days
              </button>
            ))}
            <input
              type="number"
              min="0"
              max="365"
              value={creditDays}
              onChange={(e) => setCreditDays(e.target.value)}
              className="w-16 px-2 py-1 rounded-lg border border-slate-300 bg-white text-[11px] font-mono text-right"
              title="Custom Credit Days"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
              GST Rate (0% / 5% / 18%)
            </label>
            <div className="flex gap-1.5">
              {[0, 5, 18].map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => setGstPercent(rate)}
                  className={`flex-1 py-2 rounded-lg border font-bold cursor-pointer ${
                    gstPercent === rate
                      ? 'bg-brand-gold text-brand-navy border-brand-gold'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  {rate}%
                </button>
              ))}
            </div>
          </div>

          {creditType === 'partial' && (
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Taxable Adjustment (₹)
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={taxableAmount}
                onChange={(e) => setTaxableAmount(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 font-mono"
              />
            </div>
          )}
        </div>

        <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-xs space-y-1 tabular-nums">
          <div className="flex justify-between">
            <span>Original Sub Total:</span>
            <strong>₹{Number(invoice.sub_total || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
          </div>
          <div className="flex justify-between">
            <span>Applicable GST ({gstPercent}%):</span>
            <strong>₹{baseGst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
          </div>
          <div className="flex justify-between text-sm font-black text-brand-navy border-t border-amber-200 pt-1">
            <span>Total Credit Bill Amount:</span>
            <span>₹{computedCredit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
            Reason / Notes
          </label>
          <textarea
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Revised bill requested by company; GST nullified."
            className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-brand-navy"
          />
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-brand-navy hover:bg-brand-navy-light text-white text-xs font-bold cursor-pointer"
          >
            Issue Credit Note
          </button>
        </div>
      </form>
    </div>
  );
}

export default CreditNoteModal;
