import React, { useState } from 'react';
import { Lock, Send, X } from 'lucide-react';
import { enterpriseStore } from '../services/enterpriseStore';

export function EditPermissionModal({
  isOpen,
  onClose,
  entityType = 'trip',
  entityId,
  recordLabel,
  currentUser,
  onSubmitted,
}) {
  const [reason, setReason] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    const req = enterpriseStore.submitEditRequest({
      entityType,
      entityId,
      recordLabel,
      reason,
      user: currentUser,
    });
    setReason('');
    if (onSubmitted) onSubmitted(req);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-5 space-y-4"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 rounded-xl bg-amber-50 text-brand-gold-dark border border-amber-200">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-brand-navy font-display">
                Edit Window Expired (30 Min)
              </h3>
              <p className="text-[11px] text-slate-500">Request admin permission to modify this record.</p>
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

        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
          <span className="text-slate-500">Record:</span>{' '}
          <strong className="text-brand-navy font-mono">{recordLabel}</strong>
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
            Reason for Edit *
          </label>
          <textarea
            required
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Explain what mistake needs to be corrected..."
            className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white"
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
            className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-brand-navy hover:bg-brand-navy-light text-white text-xs font-bold cursor-pointer"
          >
            <Send className="w-3.5 h-3.5 text-brand-gold" />
            <span>Send Request to Admin</span>
          </button>
        </div>
      </form>
    </div>
  );
}

export default EditPermissionModal;
