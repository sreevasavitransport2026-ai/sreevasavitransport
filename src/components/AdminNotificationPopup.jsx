import React, { useState, useEffect } from 'react';
import {
  Bell,
  AlertTriangle,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  X,
  ArrowRight,
  CheckCheck,
  FileWarning,
  Activity,
} from 'lucide-react';
import { enterpriseStore } from '../services/enterpriseStore';

export function AdminNotificationPopup({ isOpen, currentUser, onClose, onViewAll }) {
  const [notifications, setNotifications] = useState(() => enterpriseStore.getNotifications());
  const [editRequests, setEditRequests] = useState(() => enterpriseStore.getEditRequests());

  const refresh = () => {
    setNotifications(enterpriseStore.getNotifications());
    setEditRequests(enterpriseStore.getEditRequests());
  };

  useEffect(() => {
    if (!isOpen) return;
    refresh();
    const onUpdate = () => refresh();
    window.addEventListener('svt-enterprise-update', onUpdate);
    return () => window.removeEventListener('svt-enterprise-update', onUpdate);
  }, [isOpen]);

  if (!isOpen || currentUser?.role !== 'admin') return null;

  const unread = notifications.filter((n) => !n.read);
  const lowMarginAlerts = unread.filter((n) => n.type === 'low_margin');
  const pendingReqs = editRequests.filter((r) => r.status === 'pending');

  const handleDecision = (reqId, decision) => {
    enterpriseStore.reviewEditRequest(
      reqId,
      decision,
      currentUser?.full_name || currentUser?.username || 'Admin'
    );
    refresh();
  };

  const renderIcon = (type) => {
    if (type === 'low_margin') return <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />;
    if (type === 'edit_request') return <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0" />;
    if (type === 'credit_note') return <FileWarning className="w-4 h-4 text-teal-700 shrink-0" />;
    return <Activity className="w-4 h-4 text-brand-navy shrink-0" />;
  };

  return (
    <div className="no-print fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[88vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-brand-navy text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-xl bg-brand-gold/20 border border-brand-gold/40">
              <Bell className="w-5 h-5 text-brand-gold" />
            </div>
            <div>
              <h2 className="text-base font-black font-display">Admin Notifications</h2>
              <p className="text-[11px] text-slate-300">
                {unread.length} unread alerts · {lowMarginAlerts.length} low margin (&lt;10%) · {pendingReqs.length} edit requests
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notifications popup"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {pendingReqs.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-amber-800">
                Pending Staff Edit Requests ({pendingReqs.length})
              </h3>
              {pendingReqs.map((req) => (
                <div
                  key={req.id}
                  className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="text-xs min-w-0">
                    <p className="font-bold text-brand-navy">{req.record_label}</p>
                    <p className="text-slate-700">&ldquo;{req.reason}&rdquo;</p>
                    <p className="text-[10px] text-slate-500">By {req.requested_by_name}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleDecision(req.id, 'approved')}
                      className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approve</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDecision(req.id, 'rejected')}
                      className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">
              Recent Unread Alerts ({unread.length})
            </h3>
            {unread.slice(0, 6).map((n) => (
              <div
                key={n.id}
                className={`p-3 rounded-xl border flex items-start gap-2.5 text-xs ${
                  n.type === 'low_margin'
                    ? 'bg-rose-50/70 border-rose-200'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="mt-0.5">{renderIcon(n.type)}</div>
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-brand-navy">{n.title}</p>
                  <p className="text-slate-600 mt-0.5">{n.message}</p>
                  <p className="text-[10px] text-slate-400 mt-1">
                    {n.module} · {new Date(n.created_at).toLocaleString('en-IN')}
                  </p>
                </div>
              </div>
            ))}
            {unread.length === 0 && (
              <p className="text-xs text-slate-400 text-center py-6">All caught up! No unread notifications.</p>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              enterpriseStore.markAllRead();
              refresh();
            }}
            className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>Mark All Read</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-slate-200 hover:bg-slate-300 text-xs font-bold text-slate-800 cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                if (onViewAll) onViewAll();
              }}
              className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-lg bg-brand-navy hover:bg-brand-navy-light text-white text-xs font-bold cursor-pointer"
            >
              <span>Open Notifications Center</span>
              <ArrowRight className="w-3.5 h-3.5 text-brand-gold" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default AdminNotificationPopup;
