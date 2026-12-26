import React, { useState, useEffect } from 'react';
import {
  MapPin,
  Navigation,
  Truck,
  CheckCircle2,
  Clock,
  AlertCircle,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import logoImg from '../assets/logo.png';
import { localModulesDb } from '../services/localModulesDb';

const STATUS_META = {
  in_transit: { label: 'In Transit', cls: 'bg-blue-50 text-blue-800 border-blue-200' },
  at_checkpoint: { label: 'At Checkpoint', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  delivered: { label: 'Reached Destination', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  completed: { label: 'Delivered', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
};

export function CustomerTrackPage({ token }) {
  const [link, setLink] = useState(() => localModulesDb.getTrackingLinkByToken(token));
  const [pings, setPings] = useState(() => localModulesDb.getLocationPings(token));
  const [loading, setLoading] = useState(!link);
  const [lastRefreshed, setLastRefreshed] = useState(new Date());

  const refreshLive = async () => {
    await localModulesDb.syncFromSupabase();
    const remote = await localModulesDb.fetchTrackingLinkByToken(token);
    if (remote) {
      setLink(remote);
      setPings(localModulesDb.getLocationPings(remote.token));
    }
    setLoading(false);
    setLastRefreshed(new Date());
  };

  useEffect(() => {
    refreshLive();
    const timer = setInterval(refreshLive, 20000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  if (loading && !link) {
    return (
      <div className="min-h-screen bg-brand-bg flex items-center justify-center p-4">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-4 border-brand-navy border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-bold text-brand-navy">Loading live shipment location...</p>
        </div>
      </div>
    );
  }

  if (!link) {
    return (
      <div className="min-h-screen bg-brand-bg flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-4 shadow-soft">
          <img src={logoImg} alt="Sree Vasavi Transport" className="h-12 w-auto mx-auto object-contain" />
          <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto border border-rose-200">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-black text-brand-navy font-display">Tracking Link Not Found</h1>
          <p className="text-xs text-slate-600">
            Shipment tracking ID <span className="font-mono font-bold text-slate-900">{token}</span> is invalid or has expired.
          </p>
        </div>
      </div>
    );
  }

  const st = STATUS_META[link.status] || STATUS_META.in_transit;
  const hasCoords = link.last_lat != null && link.last_lng != null;
  const mapUrl = hasCoords
    ? `https://www.openstreetmap.org/export/embed.html?bbox=${(link.last_lng - 0.03).toFixed(5)}%2C${(link.last_lat - 0.02).toFixed(5)}%2C${(link.last_lng + 0.03).toFixed(5)}%2C${(link.last_lat + 0.02).toFixed(5)}&layer=mapnik&marker=${link.last_lat.toFixed(5)}%2C${link.last_lng.toFixed(5)}`
    : null;

  return (
    <div className="min-h-screen bg-brand-bg text-slate-800 pb-10">
      <header className="bg-brand-navy text-white border-b border-brand-navy-light">
        <div className="max-w-3xl mx-auto px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center space-x-3 min-w-0">
            <div className="bg-white p-1.5 rounded-lg shrink-0">
              <img src={logoImg} alt="Sree Vasavi Transport" className="h-7 sm:h-8 w-auto object-contain" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-black font-display truncate">Sree Vasavi Transport</p>
              <p className="text-[11px] text-slate-300 truncate">Customer Live Shipment Tracking</p>
            </div>
          </div>
          <button
            type="button"
            onClick={refreshLive}
            className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-5 space-y-4">
        {/* Shipment Summary */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-soft space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-brand-gold-dark">
                Tracking ID: {link.token}
              </span>
              <h1 className="text-lg sm:text-xl font-black text-brand-navy font-display mt-0.5 flex items-center flex-wrap gap-2">
                <span>{link.from_location || 'Origin'}</span>
                <Navigation className="w-4 h-4 text-brand-gold-dark shrink-0" />
                <span>{link.to_location || 'Destination'}</span>
              </h1>
            </div>
            <span className={`px-3 py-1 rounded-full text-xs font-bold border ${st.cls}`}>{st.label}</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100 text-xs">
            <div>
              <p className="text-[10px] uppercase font-bold text-slate-400">LR / Load No.</p>
              <p className="font-mono font-bold text-slate-900 mt-0.5">{link.lr_number || link.load_id || '—'}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase font-bold text-slate-400">Vehicle No.</p>
              <p className="font-mono font-bold text-slate-900 mt-0.5">{link.vehicle_number || '—'}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase font-bold text-slate-400">Speed</p>
              <p className="font-mono font-bold text-slate-900 mt-0.5 tabular-nums">
                {link.last_speed_kmh != null ? `${link.last_speed_kmh} km/h` : '—'}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase font-bold text-slate-400">Last Updated</p>
              <p className="font-mono font-bold text-slate-900 mt-0.5 text-[11px] tabular-nums">
                {link.last_ping_at
                  ? new Date(link.last_ping_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
                  : 'Awaiting GPS'}
              </p>
            </div>
          </div>

          {link.driver_note && (
            <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-xs text-slate-700">
              <strong className="text-brand-navy">Latest Update:</strong> {link.driver_note}
            </div>
          )}
        </section>

        {/* Live Map */}
        <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-soft space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black text-brand-navy font-display flex items-center gap-2">
              <MapPin className="w-4 h-4 text-brand-gold-dark" />
              <span>Live Vehicle Location</span>
            </h2>
            {hasCoords && (
              <a
                href={`https://www.google.com/maps?q=${link.last_lat},${link.last_lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center space-x-1 text-xs font-bold text-brand-navy hover:underline"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open in Google Maps</span>
              </a>
            )}
          </div>

          {mapUrl ? (
            <div className="rounded-xl overflow-hidden border border-slate-200 h-72 bg-slate-100">
              <iframe title="Live vehicle location" src={mapUrl} className="w-full h-full border-0" loading="lazy" />
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center space-y-2">
              <Truck className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-xs font-bold text-slate-600">Waiting for first live GPS update from vehicle</p>
              <p className="text-[11px] text-slate-400">This page refreshes automatically every 20 seconds.</p>
            </div>
          )}
        </section>

        {/* Recent Checkpoints */}
        {pings.length > 0 && (
          <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-soft space-y-3">
            <h2 className="text-sm font-black text-brand-navy font-display flex items-center gap-2">
              <Clock className="w-4 h-4 text-brand-gold-dark" />
              <span>Recent Transit Updates</span>
            </h2>
            <div className="divide-y divide-slate-100 text-xs">
              {pings.slice(0, 10).map((p) => (
                <div key={p.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div className="flex items-start space-x-2.5 min-w-0">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="font-bold text-slate-800 capitalize">
                        {String(p.status || 'in_transit').replace('_', ' ')}
                      </p>
                      {p.note && <p className="text-slate-600 truncate">{p.note}</p>}
                    </div>
                  </div>
                  <span className="text-[11px] text-slate-500 font-mono whitespace-nowrap tabular-nums">
                    {new Date(p.recorded_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        <footer className="text-center text-[11px] text-slate-500 pt-2 space-y-1">
          <div className="inline-flex items-center space-x-1.5 font-semibold text-slate-600">
            <ShieldCheck className="w-3.5 h-3.5 text-brand-gold-dark" />
            <span>Sree Vasavi Transport · Annamalai Nagar, Hosur</span>
          </div>
          <p className="text-[10px] text-slate-400">
            Auto-synced at {lastRefreshed.toLocaleTimeString('en-IN')} · Read-only customer tracking view
          </p>
        </footer>
      </main>
    </div>
  );
}

export default CustomerTrackPage;
