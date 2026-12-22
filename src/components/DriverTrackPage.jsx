import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  MapPin,
  Navigation,
  Truck,
  CheckCircle2,
  AlertCircle,
  Wifi,
  WifiOff,
  Play,
  Square,
  ExternalLink,
  Smartphone,
  ShieldCheck,
  Radio,
  Info,
  Send,
  RefreshCw,
} from 'lucide-react';
import logoImg from '../assets/logo.png';
import { localModulesDb, parseDeviceSummary } from '../services/localModulesDb';

const STATUS_OPTIONS = [
  { id: 'in_transit', label: 'In Transit', color: 'bg-blue-600 text-white border-blue-600' },
  { id: 'at_checkpoint', label: 'At Checkpoint', color: 'bg-amber-500 text-brand-navy border-amber-500' },
  { id: 'delivered', label: 'Reached Destination', color: 'bg-emerald-600 text-white border-emerald-600' },
];

const getStatusMeta = (status) => {
  switch (status) {
    case 'delivered':
    case 'completed':
      return { label: 'Reached Destination', badge: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
    case 'at_checkpoint':
      return { label: 'At Checkpoint', badge: 'bg-amber-50 text-amber-800 border-amber-200' };
    default:
      return { label: 'In Transit', badge: 'bg-blue-50 text-blue-800 border-blue-200' };
  }
};

export function DriverTrackPage({ token }) {
  const [link, setLink] = useState(() => localModulesDb.getTrackingLinkByToken(token));
  const [loadingLink, setLoadingLink] = useState(!link);
  const [tripStatus, setTripStatus] = useState(link?.status || 'in_transit');

  useEffect(() => {
    let active = true;
    localModulesDb.fetchTrackingLinkByToken(token).then((remote) => {
      if (!active) return;
      if (remote) {
        setLink(remote);
        setTripStatus(remote.status || 'in_transit');
        if (remote.last_lat != null && remote.last_lng != null) {
          setCurrentCoords({
            lat: remote.last_lat,
            lng: remote.last_lng,
            accuracy: remote.last_accuracy_m,
            speed_kmh: remote.last_speed_kmh || 0,
          });
        }
        if (remote.last_ping_at) setLastPingTime(remote.last_ping_at);
      }
      setLoadingLink(false);
    });
    return () => {
      active = false;
    };
  }, [token]);
  const [driverNote, setDriverNote] = useState('');
  const [isTracking, setIsTracking] = useState(false);
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [permissionState, setPermissionState] = useState('prompt'); // 'granted' | 'prompt' | 'denied' | 'unsupported'
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [swActive, setSwActive] = useState(false);
  const [currentCoords, setCurrentCoords] = useState(
    link?.last_lat != null && link?.last_lng != null
      ? { lat: link.last_lat, lng: link.last_lng, accuracy: link.last_accuracy_m, speed_kmh: link.last_speed_kmh || 0 }
      : null
  );
  const [pingCount, setPingCount] = useState(() => localModulesDb.getLocationPings(token).length);
  const [lastPingTime, setLastPingTime] = useState(link?.last_ping_at || null);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusFeedback, setStatusFeedback] = useState('');

  const watchIdRef = useRef(null);
  const wakeLockRef = useRef(null);
  const keepAliveTimerRef = useRef(null);
  const lastRecordedRef = useRef(0);
  const tripStatusRef = useRef(tripStatus);
  const driverNoteRef = useRef(driverNote);

  useEffect(() => { tripStatusRef.current = tripStatus; }, [tripStatus]);
  useEffect(() => { driverNoteRef.current = driverNote; }, [driverNote]);

  const requestWakeLock = useCallback(async () => {
    try {
      if ('wakeLock' in navigator && document.visibilityState === 'visible') {
        const lock = await navigator.wakeLock.request('screen');
        wakeLockRef.current = lock;
        setWakeLockActive(true);
        lock.addEventListener('release', () => {
          setWakeLockActive(false);
        });
      }
    } catch {
      setWakeLockActive(false);
    }
  }, []);

  const releaseWakeLock = useCallback(async () => {
    try {
      if (wakeLockRef.current) {
        await wakeLockRef.current.release();
        wakeLockRef.current = null;
      }
    } catch {
      // ignore
    }
    setWakeLockActive(false);
  }, []);

  const persistPing = useCallback((coords, overrideStatus, overrideNote) => {
    const payload = {
      lat: coords.lat,
      lng: coords.lng,
      accuracy: coords.accuracy,
      speed_kmh: coords.speed_kmh || 0,
      heading: coords.heading || 0,
      status: overrideStatus || tripStatusRef.current,
      note: overrideNote !== undefined ? overrideNote : driverNoteRef.current,
      device: parseDeviceSummary(navigator.userAgent),
      recorded_at: new Date().toISOString(),
    };

    if (navigator.onLine) {
      const saved = localModulesDb.recordLocationPing(token, payload);
      if (saved) {
        setLastPingTime(saved.recorded_at);
        setPingCount((c) => c + 1);
        setLink(localModulesDb.getTrackingLinkByToken(token));
      }
    } else {
      localModulesDb.queueOfflinePing(token, payload);
      setLastPingTime(payload.recorded_at);
      setStatusFeedback('Offline: location saved locally and will sync when back online.');
    }
  }, [token]);

  const stopTracking = useCallback(() => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (keepAliveTimerRef.current) {
      clearInterval(keepAliveTimerRef.current);
      keepAliveTimerRef.current = null;
    }
    releaseWakeLock();
    setIsTracking(false);
  }, [releaseWakeLock]);

  const startTracking = useCallback(() => {
    setErrorMsg('');
    setStatusFeedback('');
    if (!('geolocation' in navigator)) {
      setPermissionState('unsupported');
      setErrorMsg('Geolocation is not supported on this browser or device.');
      return;
    }

    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
    }

    setIsTracking(true);
    requestWakeLock();

    const handlePosition = (pos) => {
      const { latitude, longitude, accuracy, speed, heading } = pos.coords;
      const speedKmh = speed != null && speed >= 0 ? Math.round(speed * 3.6) : 0;
      const coords = {
        lat: latitude,
        lng: longitude,
        accuracy: Math.round(accuracy || 0),
        speed_kmh: speedKmh,
        heading: heading || 0,
      };
      setCurrentCoords(coords);
      setPermissionState('granted');
      setErrorMsg('');

      const now = Date.now();
      // Record at most once every 10 seconds to keep localStorage fast
      if (now - lastRecordedRef.current >= 10000) {
        lastRecordedRef.current = now;
        persistPing(coords);
      }
    };

    const handleError = (err) => {
      if (err.code === 1) {
        setPermissionState('denied');
        setErrorMsg('Location permission was denied. Please enable location access in your browser site settings and tap Start again.');
        stopTracking();
      } else if (err.code === 2) {
        setErrorMsg('GPS signal unavailable right now. Move outdoors or check device location settings.');
      } else if (err.code === 3) {
        setErrorMsg('GPS request timed out. Retrying automatically...');
      }
    };

    watchIdRef.current = navigator.geolocation.watchPosition(handlePosition, handleError, {
      enableHighAccuracy: true,
      maximumAge: 5000,
      timeout: 15000,
    });

    // Periodic heartbeat to service worker & force wake-lock awareness
    if (keepAliveTimerRef.current) clearInterval(keepAliveTimerRef.current);
    keepAliveTimerRef.current = setInterval(() => {
      if (navigator.serviceWorker?.controller) {
        navigator.serviceWorker.controller.postMessage({ type: 'SVT_KEEP_ALIVE_PING' });
      }
      if (navigator.geolocation && navigator.onLine) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const { latitude, longitude, accuracy, speed, heading } = pos.coords;
            const coords = {
              lat: latitude,
              lng: longitude,
              accuracy: Math.round(accuracy || 0),
              speed_kmh: speed != null && speed >= 0 ? Math.round(speed * 3.6) : 0,
              heading: heading || 0,
            };
            setCurrentCoords(coords);
            lastRecordedRef.current = Date.now();
            persistPing(coords);
          },
          () => {},
          { enableHighAccuracy: true, maximumAge: 10000, timeout: 10000 }
        );
      }
    }, 30000);
  }, [persistPing, requestWakeLock, stopTracking]);

  // Register Service Worker, monitor connectivity & visibility, and auto-start if permission already granted
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw-tracker.js')
        .then(() => setSwActive(true))
        .catch(() => setSwActive(false));

      const onSwMessage = (event) => {
        if (event.data?.type === 'SVT_FLUSH_PENDING_PINGS') {
          const flushed = localModulesDb.flushOfflinePings();
          if (flushed > 0) {
            setStatusFeedback(`Synced ${flushed} queued offline location updates.`);
            setPingCount(localModulesDb.getLocationPings(token).length);
          }
        }
      };
      navigator.serviceWorker.addEventListener('message', onSwMessage);
      return () => navigator.serviceWorker.removeEventListener('message', onSwMessage);
    }
  }, [token]);

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      const flushed = localModulesDb.flushOfflinePings();
      if (flushed > 0) {
        setStatusFeedback(`Back online — synced ${flushed} queued location updates.`);
        setPingCount(localModulesDb.getLocationPings(token).length);
      }
    };
    const onOffline = () => setIsOnline(false);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && isTracking) {
        requestWakeLock();
      }
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [isTracking, requestWakeLock, token]);

  useEffect(() => {
    if (link && link.is_active !== false && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((res) => {
          setPermissionState(res.state);
          if (res.state === 'granted') {
            startTracking();
          }
          res.onchange = () => setPermissionState(res.state);
        })
        .catch(() => {});
    }
    return () => stopTracking();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleStatusUpdate = (nextStatus) => {
    setTripStatus(nextStatus);
    localModulesDb.updateTrackingLinkByToken(token, { status: nextStatus });
    if (currentCoords) {
      persistPing(currentCoords, nextStatus, driverNote);
    }
    setLink(localModulesDb.getTrackingLinkByToken(token));
    const meta = getStatusMeta(nextStatus);
    setStatusFeedback(`Trip status updated to "${meta.label}".`);
  };

  const handleSendNote = (e) => {
    e.preventDefault();
    if (!driverNote.trim()) return;
    localModulesDb.updateTrackingLinkByToken(token, { driver_note: driverNote.trim() });
    if (currentCoords) {
      persistPing(currentCoords, tripStatus, driverNote.trim());
      setStatusFeedback('Note and latest GPS location shared.');
    } else if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: Math.round(pos.coords.accuracy || 0),
            speed_kmh: pos.coords.speed != null && pos.coords.speed >= 0 ? Math.round(pos.coords.speed * 3.6) : 0,
            heading: pos.coords.heading || 0,
          };
          setCurrentCoords(coords);
          persistPing(coords, tripStatus, driverNote.trim());
          setStatusFeedback('Note and GPS location shared.');
        },
        () => {
          setStatusFeedback('Status note saved. Allow location permission to attach GPS coordinates.');
        }
      );
    }
    setDriverNote('');
  };

  if (loadingLink && !link) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-4 border-brand-navy border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-bold text-brand-navy">Loading live tracking details from database...</p>
        </div>
      </div>
    );
  }

  if (!link) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 text-center space-y-4 shadow-soft">
          <img src={logoImg} alt="Sree Vasavi Transport" className="h-12 w-auto mx-auto object-contain" />
          <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto border border-rose-200">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-black text-brand-navy font-display">Tracking Link Not Found</h1>
          <p className="text-xs text-slate-600 leading-relaxed">
            The tracking code <span className="font-mono font-bold text-slate-900">{token}</span> does not exist or has been removed by dispatch.
          </p>
          <p className="text-[11px] text-slate-500">
            Note: In local demo mode, tracking links are stored in this browser. Open the link from the same browser where it was generated, or connect Supabase for cross-device live syncing.
          </p>
          <a
            href={window.location.pathname}
            className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-brand-navy text-white text-xs font-bold hover:bg-brand-navy-light transition"
          >
            Go to Sree Vasavi Transport Portal
          </a>
        </div>
      </div>
    );
  }

  const statusMeta = getStatusMeta(tripStatus);
  const mapUrl = currentCoords
    ? `https://www.openstreetmap.org/export/embed.html?bbox=${(currentCoords.lng - 0.025).toFixed(5)}%2C${(currentCoords.lat - 0.018).toFixed(5)}%2C${(currentCoords.lng + 0.025).toFixed(5)}%2C${(currentCoords.lat + 0.018).toFixed(5)}&layer=mapnik&marker=${currentCoords.lat.toFixed(5)}%2C${currentCoords.lng.toFixed(5)}`
    : null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-10">
      {/* Top Brand Bar */}
      <header className="bg-brand-navy text-white border-b border-brand-navy-light">
        <div className="max-w-3xl mx-auto px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center space-x-3 min-w-0">
            <div className="bg-white p-1.5 rounded-lg shrink-0">
              <img src={logoImg} alt="Sree Vasavi Transport" className="h-7 sm:h-8 w-auto object-contain" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-black font-display tracking-tight truncate">Sree Vasavi Transport</p>
              <p className="text-[11px] text-slate-300 truncate">Live Trip Transit Sharing</p>
            </div>
          </div>

          <div className="flex items-center space-x-2 shrink-0">
            <span className={`inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${isOnline ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30' : 'bg-rose-500/20 text-rose-200 border border-rose-400/30'}`}>
              {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              <span>{isOnline ? 'Online' : 'Offline'}</span>
            </span>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-5 space-y-4">
        {/* Trip Summary Card */}
        <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-soft space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-brand-gold-dark">
                Tracking Code: {link.token}
              </span>
              <h1 className="text-lg sm:text-xl font-black text-brand-navy font-display mt-0.5 flex items-center flex-wrap gap-2">
                <span>{link.from_location || 'Origin'}</span>
                <Navigation className="w-4 h-4 text-brand-gold-dark shrink-0" aria-hidden="true" />
                <span>{link.to_location || 'Destination'}</span>
              </h1>
            </div>
            <span className={`px-3 py-1 rounded-full text-xs font-bold border ${statusMeta.badge}`}>
              {statusMeta.label}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100 text-xs">
            <div>
              <p className="text-[10px] uppercase font-bold text-slate-400">Load / LR No.</p>
              <p className="font-mono font-bold text-slate-900 mt-0.5">{link.lr_number || link.load_id || '—'}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase font-bold text-slate-400">Vehicle</p>
              <p className="font-mono font-bold text-slate-900 mt-0.5">{link.vehicle_number || '—'}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase font-bold text-slate-400">Driver</p>
              <p className="font-semibold text-slate-800 mt-0.5 truncate">{link.driver_name || 'Assigned'}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase font-bold text-slate-400">Client</p>
              <p className="font-semibold text-slate-800 mt-0.5 truncate">{link.client_name || '—'}</p>
            </div>
          </div>
        </section>

        {/* Location Sharing Control Card */}
        <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-soft space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start space-x-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${isTracking ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-brand-gold-dark border-amber-200'}`}>
                <Radio className={`w-5 h-5 ${isTracking ? 'animate-pulse' : ''}`} />
              </div>
              <div>
                <h2 className="text-base font-black text-brand-navy font-display">
                  {isTracking ? 'Live Location Sharing Active' : 'Share Your Live Location'}
                </h2>
                <p className="text-xs text-slate-600">
                  {isTracking
                    ? 'Your GPS position updates automatically every 10–30 seconds while this page stays open.'
                    : 'Tap Start below and allow browser location permission to share live transit updates with dispatch.'}
                </p>
              </div>
            </div>

            {link.is_active !== false && (
              isTracking ? (
                <button
                  type="button"
                  onClick={stopTracking}
                  className="inline-flex items-center justify-center space-x-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition cursor-pointer shrink-0"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>Stop Sharing</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startTracking}
                  className="inline-flex items-center justify-center space-x-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-brand-navy hover:bg-brand-navy-light text-white text-xs font-bold transition cursor-pointer shrink-0"
                >
                  <Play className="w-3.5 h-3.5 fill-current text-brand-gold" />
                  <span>Start Live Sharing</span>
                </button>
              )
            )}
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {statusFeedback && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start space-x-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <span>{statusFeedback}</span>
            </div>
          )}

          {/* Live Telemetry Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
              <p className="text-[10px] font-bold uppercase text-slate-400">Latitude / Longitude</p>
              <p className="font-mono font-bold text-slate-900 mt-1 tabular-nums text-[11px]">
                {currentCoords ? `${currentCoords.lat.toFixed(5)}, ${currentCoords.lng.toFixed(5)}` : 'Waiting for GPS'}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
              <p className="text-[10px] font-bold uppercase text-slate-400">Speed / Accuracy</p>
              <p className="font-mono font-bold text-slate-900 mt-1 tabular-nums">
                {currentCoords ? `${currentCoords.speed_kmh || 0} km/h · ±${currentCoords.accuracy || 0}m` : '—'}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
              <p className="text-[10px] font-bold uppercase text-slate-400">Pings Sent</p>
              <p className="font-mono font-bold text-brand-navy mt-1 tabular-nums">{pingCount}</p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
              <p className="text-[10px] font-bold uppercase text-slate-400">Last Update</p>
              <p className="font-mono font-bold text-slate-900 mt-1 tabular-nums text-[11px]">
                {lastPingTime ? new Date(lastPingTime).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : 'Not yet'}
              </p>
            </div>
          </div>

          {/* Browser Capability Badges */}
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
            <span className={`inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full border ${permissionState === 'granted' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-slate-50 text-slate-600 border-slate-200'}`}>
              <MapPin className="w-3 h-3" />
              <span>GPS: {permissionState}</span>
            </span>
            <span className={`inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full border ${wakeLockActive ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-slate-50 text-slate-600 border-slate-200'}`}>
              <Smartphone className="w-3 h-3" />
              <span>Screen Wake Lock: {wakeLockActive ? 'On' : 'Off'}</span>
            </span>
            <span className={`inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full border ${swActive ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-slate-50 text-slate-600 border-slate-200'}`}>
              <RefreshCw className="w-3 h-3" />
              <span>Offline Queue SW: {swActive ? 'Ready' : 'Standard'}</span>
            </span>
          </div>

          {/* Live Map Embed */}
          {mapUrl && (
            <div className="space-y-2">
              <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-100 h-56 sm:h-64">
                <iframe
                  title="Live driver position map"
                  src={mapUrl}
                  className="w-full h-full border-0"
                  loading="lazy"
                />
              </div>
              <div className="flex justify-end">
                <a
                  href={`https://www.google.com/maps?q=${currentCoords.lat},${currentCoords.lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center space-x-1.5 text-xs font-bold text-brand-navy hover:text-brand-navy-light underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Pin in Google Maps</span>
                </a>
              </div>
            </div>
          )}

          {/* Browser Background Tracking Notice */}
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-start space-x-2 leading-relaxed">
            <Info className="w-4 h-4 text-brand-navy shrink-0 mt-0.5" />
            <span>
              <strong>Keep Browser Open for Continuous Tracking:</strong> For security and battery reasons, Chrome and Safari only allow live GPS updates while this page stays open (or pinned to your Home Screen as an app) with Screen Wake Lock enabled. If the browser is force-closed or the phone locks, updates pause until you return — offline pings queue automatically and sync on reconnect.
            </span>
          </div>
        </section>

        {/* Trip Status Quick Controls & Note */}
        <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-soft space-y-4">
          <h2 className="text-sm font-black text-brand-navy font-display flex items-center space-x-2">
            <Truck className="w-4 h-4 text-brand-gold-dark" />
            <span>Update Trip Status</span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {STATUS_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleStatusUpdate(opt.id)}
                className={`min-h-[44px] px-3 py-2.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                  tripStatus === opt.id
                    ? opt.color
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSendNote} className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-100">
            <input
              type="text"
              value={driverNote}
              onChange={(e) => setDriverNote(e.target.value)}
              placeholder="Optional note (e.g., Toll delay, unloading started)"
              className="flex-1 px-3.5 py-2.5 min-h-[44px] rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center space-x-1.5 px-4 py-2.5 min-h-[44px] rounded-xl bg-brand-gold hover:bg-brand-gold-dark text-brand-navy text-xs font-black transition cursor-pointer shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send Update</span>
            </button>
          </form>
        </section>

        <footer className="text-center text-[11px] text-slate-500 pt-2 space-y-1">
          <div className="inline-flex items-center space-x-1.5 font-semibold text-slate-600">
            <ShieldCheck className="w-3.5 h-3.5 text-brand-gold-dark" />
            <span>Sree Vasavi Transport · Annamalai Nagar, Hosur</span>
          </div>
          <p className="text-[10px] text-slate-400">
            Location is shared only with your explicit browser permission for active trip transit updates.
          </p>
        </footer>
      </main>
    </div>
  );
}

export default DriverTrackPage;
