import React, { useState, useMemo, useEffect } from 'react';
import {
  ArrowLeft,
  Link2,
  Copy,
  Check,
  ExternalLink,
  MapPin,
  Navigation,
  Plus,
  Trash2,
  Radio,
  Share2,
  X,
  Download,
  Crosshair,
  Truck,
  Info,
  Power,
  Smartphone,
} from 'lucide-react';
import logoImg from '../assets/logo.png';
import { localModulesDb, buildTrackingUrl, buildCustomerTrackingUrl } from '../services/localModulesDb';
import { exportToCSV } from '../utils/excelExport';

const STATUS_BADGE = {
  in_transit: { label: 'In Transit', cls: 'bg-blue-50 text-blue-800 border-blue-200' },
  at_checkpoint: { label: 'At Checkpoint', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  delivered: { label: 'Delivered', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  completed: { label: 'Completed', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
};

export function DriverTrackingView({ onBack, trips = [], localTrips = [], companySettings }) {
  const [links, setLinks] = useState(() => localModulesDb.getTrackingLinks());
  const [allPings, setAllPings] = useState(() => localModulesDb.getAllLocationPings());
  const [copiedToken, setCopiedToken] = useState(null);
  const [selectedLinkForDetail, setSelectedLinkForDetail] = useState(null);
  const [showCreateForm, setShowCreateForm] = useState(false);

  const [formState, setFormState] = useState({
    sourceType: 'main', // 'main' | 'local' | 'custom'
    selectedTripId: '',
    load_id: '',
    lr_number: '',
    vehicle_number: '',
    driver_name: '',
    driver_phone: '',
    from_location: '',
    to_location: '',
    client_name: '',
  });

  const refreshData = async () => {
    await localModulesDb.syncFromSupabase();
    setLinks(localModulesDb.getTrackingLinks());
    setAllPings(localModulesDb.getAllLocationPings());
  };

  // Auto-refresh when another tab (like DriverTrackPage) records a ping in localStorage
  useEffect(() => {
    const onStorage = () => refreshData();
    window.addEventListener('storage', onStorage);
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') refreshData();
    }, 30000);
    return () => {
      window.removeEventListener('storage', onStorage);
      clearInterval(interval);
    };
  }, []);

  const selectableTrips = useMemo(() => {
    if (formState.sourceType === 'local') {
      return localTrips.filter((t) => t.status !== 'completed');
    }
    return trips.filter((t) => t.status === 'in_transit' || t.status === 'booked');
  }, [formState.sourceType, trips, localTrips]);

  const handleSelectTrip = (tripId) => {
    const found = selectableTrips.find((t) => t.id === tripId);
    if (!found) {
      setFormState((p) => ({ ...p, selectedTripId: tripId }));
      return;
    }
    setFormState((p) => ({
      ...p,
      selectedTripId: tripId,
      load_id: found.load_id || '',
      lr_number: found.lr_number || '',
      vehicle_number: found.vehicle?.vehicle_number || found.vehicle_number || '',
      driver_name: found.driver_name || found.vehicle?.owner_name || '',
      driver_phone: found.driver_phone || found.vehicle?.owner_phone || '',
      from_location: found.from_location || '',
      to_location: found.to_location || '',
      client_name: found.client?.name || found.client_name || '',
    }));
  };

  const handleCreateLink = (e) => {
    e.preventDefault();
    if (!formState.vehicle_number.trim() && !formState.load_id.trim()) return;
    const created = localModulesDb.createTrackingLink({
      trip_id: formState.selectedTripId || null,
      trip_source: formState.sourceType,
      company_gstin: companySettings?.gstin || '33GUPS2382N1ZF',
      load_id: formState.load_id.trim(),
      lr_number: formState.lr_number.trim(),
      vehicle_number: formState.vehicle_number.trim().toUpperCase(),
      driver_name: formState.driver_name.trim() || 'Assigned Driver',
      driver_phone: formState.driver_phone.trim(),
      from_location: formState.from_location.trim(),
      to_location: formState.to_location.trim(),
      client_name: formState.client_name.trim(),
      status: 'in_transit',
    });
    refreshData();
    setShowCreateForm(false);
    setSelectedLinkForDetail(created);
    setFormState({
      sourceType: 'main',
      selectedTripId: '',
      load_id: '',
      lr_number: '',
      vehicle_number: '',
      driver_name: '',
      driver_phone: '',
      from_location: '',
      to_location: '',
      client_name: '',
    });
  };

  const handleCopyLink = async (token) => {
    const url = buildTrackingUrl(token);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedToken(token);
    setTimeout(() => setCopiedToken(null), 2000);
  };

  const handleWhatsAppShare = (lnk) => {
    const url = buildTrackingUrl(lnk.token);
    const msg = `Sree Vasavi Transport — Live Trip Tracking\nTrip: ${lnk.from_location} to ${lnk.to_location}\nVehicle: ${lnk.vehicle_number}\nLR/Load: ${lnk.lr_number || lnk.load_id}\n\nOpen this link and tap "Start Live Sharing" to share your transit location:\n${url}`;
    const phoneDigits = String(lnk.driver_phone || '').replace(/\D/g, '');
    const waBase = phoneDigits.length >= 10
      ? `https://wa.me/91${phoneDigits.slice(-10)}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(waBase, '_blank', 'noopener,noreferrer');
  };

  const handleSimulatePing = (lnk) => {
    const baseLat = lnk.last_lat ?? 12.7409;
    const baseLng = lnk.last_lng ?? 77.8253;
    const jitterLat = baseLat + (Math.random() - 0.5) * 0.015;
    const jitterLng = baseLng + (Math.random() - 0.5) * 0.015;
    localModulesDb.recordLocationPing(lnk.token, {
      lat: Number(jitterLat.toFixed(6)),
      lng: Number(jitterLng.toFixed(6)),
      accuracy: Math.floor(8 + Math.random() * 14),
      speed_kmh: Math.floor(28 + Math.random() * 32),
      status: lnk.status || 'in_transit',
      note: 'Simulated GPS check-in (local test)',
      device: 'Test Simulator · Local',
    });
    refreshData();
    if (selectedLinkForDetail?.token === lnk.token) {
      setSelectedLinkForDetail(localModulesDb.getTrackingLinkByToken(lnk.token));
    }
  };

  const handleToggleActive = (lnk) => {
    localModulesDb.updateTrackingLink(lnk.id, { is_active: !lnk.is_active });
    refreshData();
  };

  const handleDeleteLink = (lnk) => {
    if (confirm(`Delete tracking link ${lnk.token} and its location history?`)) {
      localModulesDb.deleteTrackingLink(lnk.id);
      if (selectedLinkForDetail?.id === lnk.id) setSelectedLinkForDetail(null);
      refreshData();
    }
  };

  const detailPings = useMemo(() => {
    if (!selectedLinkForDetail) return [];
    return allPings.filter((p) => p.token === selectedLinkForDetail.token);
  }, [selectedLinkForDetail, allPings]);

  const handleExportPings = (lnk) => {
    const pings = allPings.filter((p) => p.token === lnk.token);
    exportToCSV(`Tracking_${lnk.token}.csv`, pings.map((p) => ({
      'Tracking Code': p.token,
      'Vehicle': lnk.vehicle_number,
      'Timestamp': p.recorded_at,
      'Latitude': p.lat,
      'Longitude': p.lng,
      'Accuracy (m)': p.accuracy ?? '',
      'Speed (km/h)': p.speed_kmh ?? '',
      'Status': p.status,
      'Device / Browser': p.device,
      'Note': p.note,
    })));
  };

  const activeCount = links.filter((l) => l.is_active !== false).length;
  const inTransitCount = links.filter((l) => l.status === 'in_transit' && l.is_active !== false).length;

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

        <div className="flex items-center justify-between sm:justify-end gap-3">
          <div className="text-left sm:text-right">
            <span className="text-[10px] font-black uppercase tracking-widest text-brand-gold-dark bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
              Live Transit Sharing
            </span>
            <h2 className="text-lg sm:text-xl font-black text-brand-navy font-display">Driver Tracking Links</h2>
          </div>

          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="inline-flex items-center space-x-1.5 px-4 py-2.5 rounded-xl bg-brand-navy hover:bg-brand-navy-light text-white text-xs font-bold shadow-sm transition cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4 text-brand-gold" />
            <span>New Tracking Link</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          { label: 'Active Links', value: activeCount, icon: Link2, tone: 'bg-blue-50 text-blue-700' },
          { label: 'In Transit', value: inTransitCount, icon: Truck, tone: 'bg-amber-50 text-brand-gold-dark' },
          { label: 'Total GPS Pings', value: allPings.length, icon: Radio, tone: 'bg-emerald-50 text-emerald-700' },
          { label: 'Total Links Created', value: links.length, icon: Navigation, tone: 'bg-slate-100 text-brand-navy' },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-soft flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{kpi.label}</p>
                <p className="text-2xl font-black text-brand-navy font-display tabular-nums mt-0.5">{kpi.value}</p>
              </div>
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${kpi.tone}`}>
                <Icon className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Technical Browser Notice */}
      <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-3.5 text-xs text-amber-950 flex items-start space-x-2.5">
        <Info className="w-4 h-4 text-brand-gold-dark shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong>How Link Tracking Works:</strong> Share the generated link with the driver via WhatsApp or Copy Link. When opened, the driver grants browser location permission and the page records live GPS coordinates with <strong>Screen Wake Lock</strong> and a <strong>Service Worker offline queue</strong> while Chrome/Safari stays open (or installed as a Home Screen app). True locked-screen/closed-browser background tracking requires a native mobile app wrapper once Supabase is connected.
        </p>
      </div>

      {/* Create Link Form */}
      {showCreateForm && (
        <form onSubmit={handleCreateLink} className="bg-white rounded-2xl p-5 border border-slate-200 shadow-soft space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 className="text-sm font-black text-brand-navy font-display">Create Shareable Driver Tracking Link</h3>
            <button type="button" onClick={() => setShowCreateForm(false)} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer" aria-label="Close form">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { id: 'main', label: 'From LR Trips' },
              { id: 'local', label: 'From Local Trips' },
              { id: 'custom', label: 'Manual Entry' },
            ].map((src) => (
              <button
                key={src.id}
                type="button"
                onClick={() => setFormState((p) => ({ ...p, sourceType: src.id, selectedTripId: '' }))}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  formState.sourceType === src.id
                    ? 'bg-brand-navy text-white border-brand-navy'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {src.label}
              </button>
            ))}
          </div>

          {formState.sourceType !== 'custom' && (
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                Select Active Trip
              </label>
              <select
                value={formState.selectedTripId}
                onChange={(e) => handleSelectTrip(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white"
              >
                <option value="">-- Choose a trip to pre-fill details --</option>
                {selectableTrips.map((t) => (
                  <option key={t.id} value={t.id}>
                    #{t.lr_number || t.load_id} · {t.vehicle?.vehicle_number || t.vehicle_number || 'No Vehicle'} · {t.from_location} → {t.to_location} ({t.status})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Load ID *</label>
              <input
                type="text"
                required
                value={formState.load_id}
                onChange={(e) => setFormState((p) => ({ ...p, load_id: e.target.value }))}
                placeholder="e.g. 22026110"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">LR Number</label>
              <input
                type="text"
                value={formState.lr_number}
                onChange={(e) => setFormState((p) => ({ ...p, lr_number: e.target.value }))}
                placeholder="e.g. 9091"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Vehicle Number *</label>
              <input
                type="text"
                required
                value={formState.vehicle_number}
                onChange={(e) => setFormState((p) => ({ ...p, vehicle_number: e.target.value }))}
                placeholder="e.g. TN70AP3051"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono uppercase font-bold focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Client Name</label>
              <input
                type="text"
                value={formState.client_name}
                onChange={(e) => setFormState((p) => ({ ...p, client_name: e.target.value }))}
                placeholder="Optional"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">From Location *</label>
              <input
                type="text"
                required
                value={formState.from_location}
                onChange={(e) => setFormState((p) => ({ ...p, from_location: e.target.value }))}
                placeholder="Hosur"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">To Location *</label>
              <input
                type="text"
                required
                value={formState.to_location}
                onChange={(e) => setFormState((p) => ({ ...p, to_location: e.target.value }))}
                placeholder="Bangalore"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Driver Name</label>
              <input
                type="text"
                value={formState.driver_name}
                onChange={(e) => setFormState((p) => ({ ...p, driver_name: e.target.value }))}
                placeholder="e.g. Suresh Kumar"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Driver Phone</label>
              <input
                type="tel"
                value={formState.driver_phone}
                onChange={(e) => setFormState((p) => ({ ...p, driver_phone: e.target.value }))}
                placeholder="10-digit mobile"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center space-x-1.5 px-5 py-2 rounded-xl bg-brand-gold hover:bg-brand-gold-dark text-brand-navy text-xs font-black shadow-sm cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Generate Link</span>
            </button>
          </div>
        </form>
      )}

      {/* Tracking Links Grid */}
      {links.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center space-y-2">
          <MapPin className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700">No tracking links created yet</p>
          <p className="text-xs text-slate-500">Create a shareable link to track an in-transit vehicle in real time.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {links.map((lnk) => {
            const st = STATUS_BADGE[lnk.status] || STATUS_BADGE.in_transit;
            const pingCount = allPings.filter((p) => p.token === lnk.token).length;
            const url = buildTrackingUrl(lnk.token);
            return (
              <div
                key={lnk.id}
                className={`bg-white rounded-2xl border p-4 sm:p-5 shadow-soft space-y-4 ${
                  lnk.is_active === false ? 'border-slate-200 opacity-75' : 'border-slate-200/80'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-black px-2 py-0.5 rounded bg-brand-navy text-brand-gold">
                        {lnk.token}
                      </span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${st.cls}`}>
                        {st.label}
                      </span>
                      {lnk.is_active === false && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200">
                          Closed
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm sm:text-base font-black text-brand-navy font-display truncate">
                      {lnk.from_location || 'Origin'} → {lnk.to_location || 'Destination'}
                    </h3>
                    <p className="text-xs text-slate-500">
                      <span className="font-mono font-bold text-slate-800">{lnk.vehicle_number}</span>
                      {' · '}Driver: <span className="font-semibold text-slate-700">{lnk.driver_name}</span>
                      {lnk.driver_phone ? ` (${lnk.driver_phone})` : ''}
                    </p>
                  </div>

                  <div className="flex items-center space-x-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleActive(lnk)}
                      title={lnk.is_active === false ? 'Re-activate Link' : 'Close Link'}
                      className="p-2 rounded-lg text-slate-400 hover:text-brand-navy hover:bg-slate-100 cursor-pointer"
                    >
                      <Power className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteLink(lnk)}
                      title="Delete Link"
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Last Location Snapshot */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <p className="text-[10px] font-bold uppercase text-slate-400">Last GPS</p>
                    <p className="font-mono font-bold text-slate-800 tabular-nums text-[11px] truncate mt-0.5">
                      {lnk.last_lat != null ? `${lnk.last_lat.toFixed(4)}, ${lnk.last_lng.toFixed(4)}` : 'Pending'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase text-slate-400">Speed</p>
                    <p className="font-mono font-bold text-slate-800 tabular-nums mt-0.5">
                      {lnk.last_speed_kmh != null ? `${lnk.last_speed_kmh} km/h` : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase text-slate-400">Pings</p>
                    <p className="font-mono font-bold text-brand-navy tabular-nums mt-0.5">
                      {pingCount} {lnk.last_ping_at ? `· ${new Date(lnk.last_ping_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}` : ''}
                    </p>
                  </div>
                </div>

                {lnk.driver_note && (
                  <p className="text-xs text-slate-600 italic border-l-2 border-brand-gold pl-2.5">
                    "{lnk.driver_note}"
                  </p>
                )}

                {/* Shareable URL Row */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleCopyLink(lnk.token)}
                    className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition cursor-pointer"
                  >
                    {copiedToken === lnk.token ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedToken === lnk.token ? 'Copied' : 'Copy Link'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleWhatsAppShare(lnk)}
                    className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </button>

                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 hover:border-brand-navy text-brand-navy text-xs font-bold transition"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Driver View</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => setSelectedLinkForDetail(lnk)}
                    className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-brand-navy hover:bg-brand-navy-light text-white text-xs font-bold transition cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5 text-brand-gold" />
                    <span>Map & Log</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSimulatePing(lnk)}
                    title="Simulate a GPS ping locally for testing"
                    className="inline-flex items-center space-x-1 px-2.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-brand-gold-dark text-xs font-bold transition cursor-pointer"
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                    <span>Test Ping</span>
                  </button>
                </div>

                {/* Customer Read-Only Tracking Link Strip */}
                <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 mr-1">
                    Customer Link:
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      const cUrl = buildCustomerTrackingUrl(lnk.token);
                      try {
                        await navigator.clipboard.writeText(cUrl);
                      } catch {
                        const ta = document.createElement('textarea');
                        ta.value = cUrl;
                        document.body.appendChild(ta);
                        ta.select();
                        document.execCommand('copy');
                        document.body.removeChild(ta);
                      }
                      setCopiedToken(`cust_${lnk.token}`);
                      setTimeout(() => setCopiedToken(null), 2000);
                    }}
                    className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-brand-navy border border-teal-200 text-[11px] font-bold transition cursor-pointer"
                  >
                    {copiedToken === `cust_${lnk.token}` ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedToken === `cust_${lnk.token}` ? 'Copied!' : 'Copy Customer Link'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const cUrl = buildCustomerTrackingUrl(lnk.token);
                      const msg = `Sree Vasavi Transport — Live Shipment Tracking\nVehicle: ${lnk.vehicle_number}\nRoute: ${lnk.from_location} → ${lnk.to_location}\nLR No: ${lnk.lr_number || lnk.load_id}\n\nTrack your shipment live:\n${cUrl}`;
                      window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
                    }}
                    className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold transition cursor-pointer"
                  >
                    <Share2 className="w-3 h-3" />
                    <span>WhatsApp Customer</span>
                  </button>
                  <a
                    href={buildCustomerTrackingUrl(lnk.token)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-brand-navy text-slate-700 text-[11px] font-bold transition"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Customer View</span>
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Map & Location Ping History Modal */}
      {selectedLinkForDetail && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center space-x-2">
                  <span className="font-mono text-xs font-black px-2 py-0.5 rounded bg-brand-navy text-brand-gold">
                    {selectedLinkForDetail.token}
                  </span>
                  <h3 className="text-base font-black text-brand-navy font-display">
                    Live Map & Location Log — {selectedLinkForDetail.vehicle_number}
                  </h3>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedLinkForDetail.from_location} → {selectedLinkForDetail.to_location} · Driver: {selectedLinkForDetail.driver_name}
                </p>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => handleExportPings(selectedLinkForDetail)}
                  className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Export CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedLinkForDetail(null)}
                  className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                  aria-label="Close modal"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
              {selectedLinkForDetail.last_lat != null && selectedLinkForDetail.last_lng != null ? (
                <div className="space-y-2">
                  <div className="rounded-xl overflow-hidden border border-slate-200 h-64 bg-slate-100">
                    <iframe
                      title="Latest driver GPS location"
                      src={`https://www.openstreetmap.org/export/embed.html?bbox=${(selectedLinkForDetail.last_lng - 0.03).toFixed(5)}%2C${(selectedLinkForDetail.last_lat - 0.02).toFixed(5)}%2C${(selectedLinkForDetail.last_lng + 0.03).toFixed(5)}%2C${(selectedLinkForDetail.last_lat + 0.02).toFixed(5)}&layer=mapnik&marker=${selectedLinkForDetail.last_lat.toFixed(5)}%2C${selectedLinkForDetail.last_lng.toFixed(5)}`}
                      className="w-full h-full border-0"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-slate-600 tabular-nums">
                      Latest pin: {selectedLinkForDetail.last_lat.toFixed(6)}, {selectedLinkForDetail.last_lng.toFixed(6)} (±{selectedLinkForDetail.last_accuracy_m || 0}m)
                    </span>
                    <a
                      href={`https://www.google.com/maps?q=${selectedLinkForDetail.last_lat},${selectedLinkForDetail.last_lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center space-x-1 font-bold text-brand-navy hover:underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open in Google Maps</span>
                    </a>
                  </div>
                </div>
              ) : (
                <div className="p-8 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
                  No GPS pings recorded yet. Share the link or click "Test Ping" to preview a location point.
                </div>
              )}

              <div>
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-600 mb-2">
                  Ping History ({detailPings.length})
                </h4>
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full min-w-[640px] text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 font-bold uppercase text-[10px] border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3">Time</th>
                        <th className="py-2.5 px-3">Coordinates</th>
                        <th className="py-2.5 px-3">Speed</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3">Device</th>
                        <th className="py-2.5 px-3">Note</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detailPings.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 whitespace-nowrap text-slate-600 tabular-nums">
                            {new Date(p.recorded_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-semibold text-brand-navy tabular-nums">
                            <a
                              href={`https://www.google.com/maps?q=${p.lat},${p.lng}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="hover:underline"
                            >
                              {Number(p.lat).toFixed(5)}, {Number(p.lng).toFixed(5)}
                            </a>
                          </td>
                          <td className="py-2.5 px-3 font-mono tabular-nums">{p.speed_kmh || 0} km/h</td>
                          <td className="py-2.5 px-3 capitalize font-semibold">{String(p.status || '').replace('_', ' ')}</td>
                          <td className="py-2.5 px-3 text-slate-600">
                            <span className="inline-flex items-center space-x-1">
                              <Smartphone className="w-3 h-3 text-slate-400" />
                              <span>{p.device || 'Browser'}</span>
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-slate-600 max-w-[200px] truncate">{p.note || '—'}</td>
                        </tr>
                      ))}
                      {detailPings.length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-6 text-center text-slate-400">
                            No location updates recorded for this link yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default DriverTrackingView;
