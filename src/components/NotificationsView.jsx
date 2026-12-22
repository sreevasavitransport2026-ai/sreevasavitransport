import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowLeft,
  Bell,
  AlertTriangle,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  FileWarning,
  Activity,
  CheckCheck,
  Trash2,
  Clock,
} from 'lucide-react';
import { enterpriseStore } from '../services/enterpriseStore';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread' },
  { id: 'low_margin', label: 'Low Margin (<10%)' },
  { id: 'edit_request', label: 'Edit Requests' },
  { id: 'credit_note', label: 'Credit Bills' },
  { id: 'activity', label: 'Changes / Activity' },
];

export function NotificationsView({ onBack, currentUser }) {
  const [notifications, setNotifications] = useState(() => enterpriseStore.getNotifications());
  const [editRequests, setEditRequests] = useState(() => enterpriseStore.getEditRequests());
  const [activeFilter, setActiveFilter] = useState('all');

  const isAdmin = currentUser?.role === 'admin';

  const refresh = () => {
    setNotifications(enterpriseStore.getNotifications());
    setEditRequests(enterpriseStore.getEditRequests());
  };

  useEffect(() => {
    const onUpdate = () => refresh();
    window.addEventListener('svt-enterprise-update', onUpdate);
    return () => window.removeEventListener('svt-enterprise-update', onUpdate);
  }, []);

  const filtered = useMemo(() => {
    return notifications.filter((n) => {
      if (activeFilter === 'all') return true;
      if (activeFilter === 'unread') return !n.read;
      return n.type === activeFilter;
    });
  }, [notifications, activeFilter]);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const lowMarginCount = notifications.filter((n) => n.type === 'low_margin').length;
  const pendingReqCount = editRequests.filter((r) => r.status === 'pending').length;

  const handleDecision = (reqId, decision) => {
    enterpriseStore.reviewEditRequest(
      reqId,
      decision,
      currentUser?.full_name || currentUser?.username || 'Admin'
    );
    refresh();
  };

  const getIcon = (n) => {
    if (n.type === 'low_margin') return <AlertTriangle className="w-4 h-4 text-rose-600" />;
    if (n.type === 'edit_request') return <ShieldCheck className="w-4 h-4 text-amber-700" />;
    if (n.type === 'credit_note') return <FileWarning className="w-4 h-4 text-teal-700" />;
    return <Activity className="w-4 h-4 text-brand-navy" />;
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-5 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <div className="flex items-center space-x-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center space-x-2 text-xs sm:text-sm font-bold text-brand-navy px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-brand-gold-dark" />
            <span>Back</span>
          </button>
          <div>
            <h1 className="text-lg sm:text-xl font-black text-brand-navy font-display flex items-center gap-2">
              <Bell className="w-5 h-5 text-brand-gold-dark" />
              <span>Admin Notifications & Edit Approvals</span>
            </h1>
            <p className="text-xs text-slate-500">
              All data changes, low-profit LR alerts (&lt; 10% margin), and staff 30-min edit requests.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              enterpriseStore.markAllRead();
              refresh();
            }}
            className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-brand-navy cursor-pointer"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>Mark All Read</span>
          </button>
          <button
            type="button"
            onClick={() => {
              enterpriseStore.clearReadNotifications();
              refresh();
            }}
            className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear Read</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl p-4 border border-slate-200">
          <p className="text-[11px] font-bold uppercase text-slate-500">Unread Alerts</p>
          <p className="text-2xl font-black text-brand-navy tabular-nums mt-0.5">{unreadCount}</p>
        </div>
        <div className="bg-white rounded-xl p-4 border border-rose-200 bg-rose-50/30">
          <p className="text-[11px] font-bold uppercase text-rose-700">Low Margin (&lt;10%)</p>
          <p className="text-2xl font-black text-rose-700 tabular-nums mt-0.5">{lowMarginCount}</p>
        </div>
        <div className="bg-white rounded-xl p-4 border border-amber-200 bg-amber-50/30">
          <p className="text-[11px] font-bold uppercase text-amber-800">Pending Edit Requests</p>
          <p className="text-2xl font-black text-amber-800 tabular-nums mt-0.5">{pendingReqCount}</p>
        </div>
        <div className="bg-white rounded-xl p-4 border border-slate-200">
          <p className="text-[11px] font-bold uppercase text-slate-500">Total Logged</p>
          <p className="text-2xl font-black text-slate-800 tabular-nums mt-0.5">{notifications.length}</p>
        </div>
      </div>

      {/* Pending Staff Edit Permission Requests Queue (Admin Action Panel) */}
      {isAdmin && (
        <section className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black text-brand-navy uppercase tracking-wider flex items-center gap-2">
              <Clock className="w-4 h-4 text-brand-gold-dark" />
              <span>Staff Edit Permission Queue (After 30-Min Window)</span>
            </h2>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
              {pendingReqCount} Pending
            </span>
          </div>

          <div className="space-y-2.5">
            {editRequests.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No staff edit requests yet.</p>
            ) : (
              editRequests.map((req) => (
                <div
                  key={req.id}
                  className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-black text-brand-navy">{req.record_label}</span>
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${
                          req.status === 'approved'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : req.status === 'rejected'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {req.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700">Reason: &ldquo;{req.reason}&rdquo;</p>
                    <p className="text-[11px] text-slate-500">
                      Requested by <strong>{req.requested_by_name}</strong> ·{' '}
                      {new Date(req.requested_at).toLocaleString('en-IN')}
                      {req.status === 'approved' && req.expires_at && (
                        <span className="text-emerald-700 font-semibold">
                          {' '}· Unlock active until {new Date(req.expires_at).toLocaleTimeString('en-IN')}
                        </span>
                      )}
                    </p>
                  </div>

                  {req.status === 'pending' && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleDecision(req.id, 'approved')}
                        className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Approve (60 min)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDecision(req.id, 'rejected')}
                        className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* Filter Pills & Notifications List */}
      <section className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setActiveFilter(f.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                activeFilter === f.id
                  ? 'bg-brand-navy text-white border-brand-navy'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="divide-y divide-slate-100">
          {filtered.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-8">No notifications in this category.</p>
          ) : (
            filtered.map((n) => (
              <div
                key={n.id}
                onClick={() => {
                  if (!n.read) {
                    enterpriseStore.markRead(n.id);
                    refresh();
                  }
                }}
                className={`py-3.5 px-2 flex items-start justify-between gap-3 cursor-pointer rounded-lg transition ${
                  !n.read ? 'bg-amber-50/40 hover:bg-amber-50/70' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-start space-x-3 min-w-0">
                  <div
                    className={`p-2 rounded-lg shrink-0 mt-0.5 ${
                      n.type === 'low_margin'
                        ? 'bg-rose-50 border border-rose-200'
                        : n.type === 'edit_request'
                          ? 'bg-amber-50 border border-amber-200'
                          : 'bg-slate-100 border border-slate-200'
                    }`}
                  >
                    {getIcon(n)}
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {!n.read && <span className="w-2 h-2 rounded-full bg-brand-gold shrink-0" />}
                      <h3 className="text-xs sm:text-sm font-bold text-brand-navy">{n.title}</h3>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                        {n.module}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{n.message}</p>
                    <p className="text-[10px] text-slate-400">
                      By {n.actor_name} · {new Date(n.created_at).toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

export default NotificationsView;
