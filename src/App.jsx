import React, { useState, useEffect, useMemo, lazy, Suspense } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { db } from './services/db';
import { Dashboard } from './components/Dashboard';
import { LoginPage } from './components/LoginPage';
import { CompanySelectionModal } from './components/CompanySelectionModal';
import { AdminNotificationPopup } from './components/AdminNotificationPopup';
import { Navbar } from './components/Navbar';
import { localModulesDb } from './services/localModulesDb';
import { enterpriseStore } from './services/enterpriseStore';
import logoImg from './assets/logo.png';

// Lazy-load secondary modules so initial bundle parses & boots much faster
const NewTripEntry = lazy(() => import('./components/NewTripEntry').then(m => ({ default: m.NewTripEntry })));
const TripStatusBoard = lazy(() => import('./components/TripStatusBoard').then(m => ({ default: m.TripStatusBoard })));
const GenerateInvoice = lazy(() => import('./components/GenerateInvoice').then(m => ({ default: m.GenerateInvoice })));
const ClientsView = lazy(() => import('./components/ClientsView').then(m => ({ default: m.ClientsView })));
const VehiclesView = lazy(() => import('./components/VehiclesView').then(m => ({ default: m.VehiclesView })));
const ReportsView = lazy(() => import('./components/ReportsView').then(m => ({ default: m.ReportsView })));
const SettingsView = lazy(() => import('./components/SettingsView').then(m => ({ default: m.SettingsView })));
const UserManagementView = lazy(() => import('./components/UserManagementView').then(m => ({ default: m.UserManagementView })));
const PaymentsView = lazy(() => import('./components/PaymentsView').then(m => ({ default: m.PaymentsView })));
const DirectInvoiceEntry = lazy(() => import('./components/DirectInvoiceEntry').then(m => ({ default: m.DirectInvoiceEntry })));
const UserLogsView = lazy(() => import('./components/UserLogsView').then(m => ({ default: m.UserLogsView })));
const DriverTrackingView = lazy(() => import('./components/DriverTrackingView').then(m => ({ default: m.DriverTrackingView })));
const DriverTrackPage = lazy(() => import('./components/DriverTrackPage').then(m => ({ default: m.DriverTrackPage })));
const CustomerTrackPage = lazy(() => import('./components/CustomerTrackPage').then(m => ({ default: m.CustomerTrackPage })));
const LocalTripsView = lazy(() => import('./components/LocalTripsView').then(m => ({ default: m.LocalTripsView })));
const NotificationsView = lazy(() => import('./components/NotificationsView').then(m => ({ default: m.NotificationsView })));
const BillsView = lazy(() => import('./components/BillsView').then(m => ({ default: m.BillsView })));

const ViewLoader = () => (
  <div className="min-h-[50vh] flex items-center justify-center p-8 text-brand-navy">
    <div className="flex items-center gap-3 text-sm font-semibold">
      <div className="w-5 h-5 border-2 border-brand-navy border-t-transparent rounded-full animate-spin" />
      <span>Loading module...</span>
    </div>
  </div>
);

const VALID_VIEWS = [
  'dashboard',
  'new-trip',
  'direct-invoice',
  'status-board',
  'driver-tracking',
  'local-trips',
  'invoices',
  'bills',
  'clients',
  'vehicles',
  'reports',
  'payments',
  'settings',
  'users',
  'user-logs',
  'notifications',
];

const getViewFromUrl = () => {
  if (typeof window === 'undefined') return 'dashboard';
  const hash = window.location.hash.replace(/^#\/?/, '').split('?')[0].trim();
  if (hash && VALID_VIEWS.includes(hash)) return hash;
  try {
    const saved = sessionStorage.getItem('svt_current_view');
    if (saved && VALID_VIEWS.includes(saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return 'dashboard';
};

const scrollPageToTop = () => {
  if (typeof window === 'undefined') return;
  window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  if (document.documentElement) document.documentElement.scrollTop = 0;
  if (document.body) document.body.scrollTop = 0;
  const rootEl = document.getElementById('root');
  if (rootEl) rootEl.scrollTop = 0;
};

export function App() {
  // Public standalone route for shared Customer Read-Only Tracking links (?customer-track=TOKEN)
  const customerTrackToken = typeof window !== 'undefined'
    ? new URLSearchParams(window.location.search).get('customer-track')
    : null;
  if (customerTrackToken) {
    return (
      <Suspense fallback={<ViewLoader />}>
        <CustomerTrackPage token={customerTrackToken} />
      </Suspense>
    );
  }

  // Public standalone route for shared Driver Live Tracking links (?track=TOKEN)
  const trackToken = typeof window !== 'undefined'
    ? new URLSearchParams(window.location.search).get('track')
    : null;
  if (trackToken) {
    return (
      <Suspense fallback={<ViewLoader />}>
        <DriverTrackPage token={trackToken} />
      </Suspense>
    );
  }
  return <MainApp />;
}

function MainApp() {
  const [currentUser, setCurrentUser] = useState(() => db.getCurrentUser());
  const [activeCompanyGstin, setActiveCompanyGstin] = useState(() => {
    const user = db.getCurrentUser();
    if (user && user.role !== 'admin' && user.operating_gstin && user.operating_gstin !== 'ALL') {
      db.setActiveCompanyGstin(user.operating_gstin);
      return user.operating_gstin;
    }
    return db.getActiveCompanyGstin();
  });
  const [showCompanyModal, setShowCompanyModal] = useState(false);
  const [showAdminNotifPopup, setShowAdminNotifPopup] = useState(false);
  const [successModal, setSuccessModal] = useState(null);
  const [currentView, setCurrentViewState] = useState(() => getViewFromUrl());

  const setCurrentView = (viewId) => {
    const nextView = VALID_VIEWS.includes(viewId) ? viewId : 'dashboard';
    setCurrentViewState(nextView);
    try {
      sessionStorage.setItem('svt_current_view', nextView);
    } catch {
      // ignore storage errors
    }
    if (typeof window !== 'undefined') {
      const targetHash = nextView === 'dashboard' ? '#/dashboard' : `#/${nextView}`;
      if (window.location.hash !== targetHash) {
        window.history.pushState({ view: nextView }, '', targetHash);
      }
      // Reset scroll immediately and on next frame after React renders the new view
      scrollPageToTop();
      requestAnimationFrame(() => scrollPageToTop());
    }
  };

  // Sync browser Back / Forward buttons and keep scroll at top on every view change
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    if (!window.location.hash) {
      const initialHash = currentView === 'dashboard' ? '#/dashboard' : `#/${currentView}`;
      window.history.replaceState({ view: currentView }, '', initialHash);
    }
    const handleHashOrPop = () => {
      const hashView = window.location.hash.replace(/^#\/?/, '').split('?')[0].trim();
      const next = VALID_VIEWS.includes(hashView) ? hashView : 'dashboard';
      setCurrentViewState(next);
      try {
        sessionStorage.setItem('svt_current_view', next);
      } catch {
        // ignore storage errors
      }
      scrollPageToTop();
      requestAnimationFrame(() => scrollPageToTop());
    };
    window.addEventListener('popstate', handleHashOrPop);
    window.addEventListener('hashchange', handleHashOrPop);
    return () => {
      window.removeEventListener('popstate', handleHashOrPop);
      window.removeEventListener('hashchange', handleHashOrPop);
    };
  }, []);

  // Ensure every view transition lands at the very top of the page
  useEffect(() => {
    scrollPageToTop();
    const timer = setTimeout(() => scrollPageToTop(), 0);
    return () => clearTimeout(timer);
  }, [currentView]);
  const [clients, setClients] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [trips, setTrips] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [payments, setPayments] = useState([]);
  const [userLogs, setUserLogs] = useState([]);
  const [selectedPaymentTripId, setSelectedPaymentTripId] = useState(null);
  const [editingTrip, setEditingTrip] = useState(null);
  const [companySettings, setCompanySettings] = useState(null);
  const [localTrips, setLocalTrips] = useState(() => localModulesDb.getLocalTrips());
  const [trackingLinks, setTrackingLinks] = useState(() => localModulesDb.getTrackingLinks());
  const [isLoading, setIsLoading] = useState(true);

  // Active Company Profile merged with live saved Supabase companySettings
  const activeCompany = db.getCompanyEntity(activeCompanyGstin);
  const effectiveSettings = companySettings
    ? { ...activeCompany, ...companySettings, gstin: companySettings.gstin || activeCompany.gstin }
    : activeCompany;

  // Load core data first so UI unlocks immediately, then sync secondary tables in background
  const loadAllData = async () => {
    try {
      const freshUser = db.getCurrentUser();
      if (freshUser) {
        setCurrentUser(freshUser);
      }
      const [cList, vList, tList, invList, pList, setts] = await Promise.all([
        db.getClients(),
        db.getVehicles(),
        db.getTrips(),
        db.getInvoices(),
        db.getPayments(),
        db.getCompanySettings(activeCompanyGstin),
      ]);

      // Stitch trips onto invoices in O(N) to avoid race condition during parallel fetch
      const tripsByInvId = new Map();
      const tripsByInvNo = new Map();
      for (let i = 0; i < tList.length; i++) {
        const t = tList[i];
        if (t.invoice_id) {
          if (!tripsByInvId.has(t.invoice_id)) tripsByInvId.set(t.invoice_id, []);
          tripsByInvId.get(t.invoice_id).push(t);
        }
        const noKey = t.direct_invoice_number || t.invoice_number;
        if (noKey) {
          if (!tripsByInvNo.has(noKey)) tripsByInvNo.set(noKey, []);
          tripsByInvNo.get(noKey).push(t);
        }
      }
      const stitchedInvoices = invList.map(inv => {
        if (inv.trips && inv.trips.length > 0) return inv;
        const byId = tripsByInvId.get(inv.id) || [];
        const byNo = inv.invoice_number ? (tripsByInvNo.get(inv.invoice_number) || []) : [];
        const tripsForInv = byId.length === 0 ? byNo : byNo.length === 0 ? byId : (() => {
          const seen = new Set(byId.map(x => x.id));
          return [...byId, ...byNo.filter(x => !seen.has(x.id))];
        })();
        return { ...inv, trips: tripsForInv };
      });

      setClients(cList);
      setVehicles(vList);
      setTrips(tList);
      setInvoices(stitchedInvoices);
      setPayments(pList);
      setCompanySettings(setts);
      setIsLoading(false);

      // Background sync for secondary modules (logs, notifications, local trips, tracking)
      Promise.all([
        db.getUserLogs().then(logs => setUserLogs(logs || [])).catch(() => {}),
        enterpriseStore.syncFromSupabase().then(() => {
          if (freshUser?.role === 'admin' && enterpriseStore.getUnreadCount() > 0) {
            setShowAdminNotifPopup(true);
          }
        }).catch(() => {}),
        localModulesDb.syncFromSupabase().then(() => {
          setLocalTrips(localModulesDb.getLocalTrips());
          setTrackingLinks(localModulesDb.getTrackingLinks());
        }).catch(() => {}),
      ]);
    } catch (err) {
      console.error('Failed to load application data', err);
      setIsLoading(false);
    }
  };

  useEffect(() => {
    document.documentElement.dataset.firm = activeCompanyGstin === '33GWYPP4027A1ZD' ? 'logistics' : 'transport';
    loadAllData();
  }, [activeCompanyGstin]);

  // DUAL OPERATING FIRM & COMPANY VISIBILITY SCOPING
  const isUserAdmin = currentUser?.role === 'admin';
  const hasCompanyFilter = !isUserAdmin && 
    currentUser?.assigned_company_ids && 
    currentUser.assigned_company_ids.length > 0 && 
    !currentUser.assigned_company_ids.includes('ALL');

  // 1. Filter trips strictly by active firm GSTIN (Sree Vasavi Transport vs Sree Vasavi Logistics)
  const firmTrips = useMemo(
    () => trips.filter(t => (t.company_gstin || '33GUPS2382N1ZF') === activeCompanyGstin),
    [trips, activeCompanyGstin]
  );

  // 2. Filter invoices strictly by active firm GSTIN
  const firmInvoices = useMemo(
    () => invoices.filter(inv => (inv.company_gstin || '33GUPS2382N1ZF') === activeCompanyGstin),
    [invoices, activeCompanyGstin]
  );

  // 3. Filter clients strictly by active firm GSTIN
  const firmClients = useMemo(
    () => clients.filter(c => (c.company_gstin || '33GUPS2382N1ZF') === activeCompanyGstin),
    [clients, activeCompanyGstin]
  );

  // 4. Filter vehicles strictly by active firm GSTIN
  const firmVehicles = useMemo(
    () => vehicles.filter(v => (v.company_gstin || '33GUPS2382N1ZF') === activeCompanyGstin),
    [vehicles, activeCompanyGstin]
  );

  // 5. Filter clients based on user assigned company scope (within active firm)
  const accessibleClients = useMemo(
    () => hasCompanyFilter
      ? firmClients.filter(c => currentUser.assigned_company_ids.includes(c.id))
      : firmClients,
    [hasCompanyFilter, firmClients, currentUser]
  );

  // 6. Filter trips based on user assigned company scope
  const accessibleTrips = useMemo(
    () => hasCompanyFilter
      ? firmTrips.filter(t => currentUser.assigned_company_ids.includes(t.client_id))
      : firmTrips,
    [hasCompanyFilter, firmTrips, currentUser]
  );

  // 7. Filter invoices based on user assigned company scope
  const accessibleInvoices = useMemo(
    () => hasCompanyFilter
      ? firmInvoices.filter(inv => currentUser.assigned_company_ids.includes(inv.client_id))
      : firmInvoices,
    [hasCompanyFilter, firmInvoices, currentUser]
  );

  // 8. Accessible vehicles strictly for active firm
  const accessibleVehicles = firmVehicles;

  // Compute live dashboard metrics scoped to accessible data (memoized)
  const dashboardMetrics = useMemo(() => {
    let bookedCount = 0;
    let inTransitCount = 0;
    let completedCount = 0;
    let unInvoicedCount = 0;
    let totalFreight = 0;
    let totalPaid = 0;
    let totalProfit = 0;
    let totalCollected = 0;
    let pendingPaymentsCount = 0;

    for (let i = 0; i < accessibleTrips.length; i++) {
      const t = accessibleTrips[i];
      if (t.status === 'booked') bookedCount++;
      else if (t.status === 'in_transit') inTransitCount++;
      else if (t.status === 'completed') {
        completedCount++;
        if (!t.invoiced) unInvoicedCount++;
      }
      totalFreight += parseFloat(t.freight_amount) || 0;
      totalPaid += parseFloat(t.vehicle_freight) || 0;
      totalProfit += parseFloat(t.profit) || 0;
      totalCollected += parseFloat(t.total_paid_amount) || 0;
      if ((t.payment_status || 'pending') !== 'full_payment') pendingPaymentsCount++;
    }

    return {
      totalTrips: accessibleTrips.length,
      bookedCount,
      inTransitCount,
      completedCount,
      unInvoicedCount,
      clientsCount: accessibleClients.length,
      vehiclesCount: accessibleVehicles.length,
      totalProfit,
      totalFreight,
      totalPaid,
      totalCollected,
      pendingPaymentsCount,
      trackingLinksCount: trackingLinks.filter(l => l.is_active !== false).length,
      localTripsCount: localTrips.length,
      localUnbilledCount: localTrips.filter(t => t.status === 'completed' && !t.invoiced).length,
    };
  }, [accessibleTrips, accessibleClients.length, accessibleVehicles.length, trackingLinks, localTrips]);

  // Safe navigation with permission check
  const handleNavigate = (viewId) => {
    if (viewId === 'dashboard') {
      setCurrentView('dashboard');
      return;
    }
    if (viewId === 'users' && !isUserAdmin) {
      alert('Access restricted to Administrators.');
      return;
    }
    const alwaysAllow = viewId === 'dashboard' || viewId === 'driver-tracking' || viewId === 'local-trips' || viewId === 'bills';
    if (
      !isUserAdmin &&
      !alwaysAllow &&
      Array.isArray(currentUser?.assigned_modules) &&
      currentUser.assigned_modules.length > 0 &&
      !currentUser.assigned_modules.includes(viewId)
    ) {
      alert('You do not have access permissions for this module. Please contact your administrator.');
      return;
    }
    setCurrentView(viewId);
  };

  // COMPANY ENTITY SWITCHING (Restricted to Admin & Staff assigned to ALL companies)
  const canUserSwitchCompany = isUserAdmin || 
    currentUser?.operating_gstin === 'ALL' || 
    currentUser?.can_switch_companies === true;

  const handleSelectCompany = (gstin) => {
    if (!canUserSwitchCompany) return;
    db.setActiveCompanyGstin(gstin);
    setActiveCompanyGstin(gstin);
    setShowCompanyModal(false);
  };

  const handleToggleCompanyDirect = () => {
    if (!canUserSwitchCompany) return;
    const nextGstin = activeCompanyGstin === '33GUPS2382N1ZF' ? '33GWYPP4027A1ZD' : '33GUPS2382N1ZF';
    handleSelectCompany(nextGstin);
  };

  // TRIP ACTIONS
  const handleSaveTrip = async (tripData) => {
    const isEdit = Boolean(tripData.id);
    const actor = currentUser?.full_name || currentUser?.username || 'Staff';
    const saved = await db.saveTrip({
      ...tripData,
      company_gstin: activeCompanyGstin,
      company_name: activeCompany.company_name
    });
    enterpriseStore.pushNotification({
      type: 'activity',
      severity: 'info',
      title: isEdit ? `LR / Trip Edited: #${tripData.lr_number || tripData.load_id}` : `New LR / Trip Added: #${saved?.lr_number || saved?.load_id || tripData.load_id}`,
      message: `${actor} ${isEdit ? 'updated' : 'created'} consignment #${saved?.load_id || tripData.load_id} (${tripData.from_location || ''} → ${tripData.to_location || ''}).`,
      module: 'LR / Trips',
      entity_type: 'trip',
      entity_id: saved?.id || tripData.id,
      actor_name: actor,
    });
    enterpriseStore.checkAndNotifyLowMargin({ ...tripData, id: saved?.id || tripData.id }, actor);
    if (saved) {
      setTrips(prev => {
        const idx = prev.findIndex(t => t.id === saved.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...next[idx], ...saved };
          return next;
        }
        return [saved, ...prev];
      });
    }
    if (tripData.id) {
      setSuccessModal({
        title: "LR Record Updated Successfully!",
        message: `Consignment #${tripData.load_id || tripData.lr_number || ''} details have been updated.`,
        actionLabel: "Go to Status Board",
        onAction: () => setCurrentView('status-board')
      });
    }
    return saved;
  };

  const handleUpdateTripStatus = async (tripId, newStatus) => {
    await db.updateTripStatus(tripId, newStatus);
    setTrips(prev => prev.map(t => (t.id === tripId ? { ...t, status: newStatus } : t)));
    const label = newStatus === 'in_transit' ? 'In Transit (Dispatched)' : newStatus === 'completed' ? 'Completed' : newStatus;
    setSuccessModal({
      title: "Trip Status Updated!",
      message: `Consignment status changed to "${label}".`,
      actionLabel: "View Status Board",
      onAction: () => setCurrentView('status-board')
    });
  };

  const handleTripCompleted = async (completedTrip) => {
    if (completedTrip?.id) {
      setTrips(prev => prev.map(t => (t.id === completedTrip.id ? { ...t, ...completedTrip, status: 'completed' } : t)));
    }
    setSuccessModal({
      title: "Consignment Completed & Signed POD Uploaded!",
      message: `Trip #${completedTrip?.load_id || completedTrip?.lr_number || ''} completed with proof of delivery.`,
      actionLabel: "Go to Payments",
      onAction: () => setCurrentView('payments')
    });
  };

  // INVOICE ACTIONS
  const handleGenerateInvoice = async (invoicePayload) => {
    const actor = currentUser?.full_name || currentUser?.username || 'Staff';
    const inv = await db.generateInvoice({
      ...invoicePayload,
      company_gstin: activeCompanyGstin,
      company_name: activeCompany.company_name
    });
    enterpriseStore.pushNotification({
      type: 'activity',
      severity: 'success',
      title: `${invoicePayload.is_revised ? 'Revised ' : ''}Invoice Generated: ${inv?.invoice_number || invoicePayload.invoiceNumber}`,
      message: `${actor} generated invoice ${inv?.invoice_number || invoicePayload.invoiceNumber} (GST ${invoicePayload.gst_percent || invoicePayload.gstPercent || 5}%${invoicePayload.tds_percent ? `, TDS ${invoicePayload.tds_percent}%` : ''}).`,
      module: 'Invoices',
      entity_type: 'invoice',
      entity_id: inv?.id,
      actor_name: actor,
    });
    if (inv) {
      setInvoices(prev => [inv, ...prev.filter(i => i.id !== inv.id)]);
      const tripIdSet = new Set(invoicePayload.tripIds || []);
      if (tripIdSet.size > 0) {
        setTrips(prev => prev.map(t => (
          tripIdSet.has(t.id)
            ? { ...t, invoiced: true, invoice_id: inv.id, direct_invoice_number: inv.invoice_number }
            : t
        )));
      }
    }
    setSuccessModal({
      title: "Tax Invoice Generated Successfully!",
      message: `Tax Invoice #${inv?.invoice_number || invoicePayload.invoice_number || ''} has been created and saved.`,
      actionLabel: "View All Invoices",
      onAction: () => setCurrentView('invoices')
    });
    return inv;
  };

  const handleDirectInvoiceGenerated = async (directPayload) => {
    const result = await db.saveDirectInvoiceEntry({
      ...directPayload,
      company_gstin: activeCompanyGstin,
      company_name: activeCompany.company_name
    });
    if (result?.invoice) {
      setInvoices(prev => [result.invoice, ...prev.filter(i => i.id !== result.invoice.id)]);
    }
    if (Array.isArray(result?.trips) && result.trips.length > 0) {
      const existingIds = new Set(result.trips.map(t => t.id));
      setTrips(prev => [...result.trips, ...prev.filter(t => !existingIds.has(t.id))]);
    }
    setSuccessModal({
      title: "Direct Entry Submitted Successfully!",
      message: `Direct Invoice #${result?.invoice?.invoice_number || directPayload.invoice_number || ''} and completed trip records created.`,
      actionLabel: "View Invoices",
      onAction: () => setCurrentView('invoices')
    });
    return result;
  };

  // CLIENT ACTIONS
  const handleSaveClient = async (clientData) => {
    const saved = await db.saveClient({
      ...clientData,
      company_gstin: clientData.company_gstin || activeCompanyGstin,
      company_name: clientData.company_name || activeCompany.company_name
    });
    if (saved) {
      setClients(prev => {
        const idx = prev.findIndex(c => c.id === saved.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...next[idx], ...saved };
          return next;
        }
        return [saved, ...prev];
      });
    }
    setSuccessModal({
      title: "Client Profile Saved!",
      message: `Client account "${clientData.name || ''}" saved successfully.`,
      actionLabel: "View Client Directory",
      onAction: () => setCurrentView('clients')
    });
    return saved;
  };

  const handleDeleteClient = async (id) => {
    await db.deleteClient(id);
    setClients(prev => prev.filter(c => c.id !== id));
  };

  // VEHICLE ACTIONS
  const handleSaveVehicle = async (vehicleData) => {
    const saved = await db.saveVehicle({
      ...vehicleData,
      company_gstin: vehicleData.company_gstin || activeCompanyGstin,
      company_name: vehicleData.company_name || activeCompany.company_name
    });
    if (saved) {
      setVehicles(prev => {
        const idx = prev.findIndex(v => v.id === saved.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...next[idx], ...saved };
          return next;
        }
        return [saved, ...prev];
      });
    }
    setSuccessModal({
      title: "Vehicle Saved Successfully!",
      message: `Lorry / Vehicle "${vehicleData.vehicle_number || vehicleData.truck_number || ''}" details saved.`,
      actionLabel: "View Vehicles",
      onAction: () => setCurrentView('vehicles')
    });
    return saved;
  };

  const handleDeleteVehicle = async (id) => {
    await db.deleteVehicle(id);
    setVehicles(prev => prev.filter(v => v.id !== id));
  };

  const handleDeleteTrip = async (id) => {
    await db.deleteTrip(id);
    setTrips(prev => prev.filter(t => t.id !== id));
  };

  const handleDeleteInvoice = async (id) => {
    await db.deleteInvoice(id);
    setInvoices(prev => prev.filter(inv => inv.id !== id));
    setTrips(prev => prev.map(t => (t.invoice_id === id ? { ...t, invoiced: false, invoice_id: null } : t)));
  };

  const handleDeletePayment = async (id) => {
    await db.deletePayment(id);
    setPayments(prev => prev.filter(p => p.id !== id));
  };

  // PAYMENT ACTIONS
  const handleNavigateToPayments = (tripOrId) => {
    const tripId = typeof tripOrId === 'object' && tripOrId !== null ? (tripOrId.id || tripOrId.load_id) : tripOrId;
    setSelectedPaymentTripId(tripId || null);
    setCurrentView('payments');
  };

  const handleSavePayment = async (paymentPayload) => {
    const actor = currentUser?.full_name || currentUser?.username || 'Staff';
    const saved = await db.savePayment(paymentPayload);
    enterpriseStore.pushNotification({
      type: 'activity',
      severity: 'success',
      title: `Payment Recorded: ₹${Number(paymentPayload.amount || 0).toLocaleString('en-IN')}`,
      message: `${actor} recorded a ${paymentPayload.payment_type || 'payment'} (${paymentPayload.payment_mode || 'cash'}) entry.`,
      module: 'Payments',
      entity_type: 'payment',
      entity_id: saved?.id,
      actor_name: actor,
    });
    if (saved) {
      setPayments(prev => [saved, ...prev.filter(p => p.id !== saved.id)]);
    }
    if (paymentPayload.trip_id) {
      const amt = parseFloat(paymentPayload.amount) || 0;
      setTrips(prev => prev.map(t => {
        if (t.id !== paymentPayload.trip_id) return t;
        const totalPaid = (parseFloat(t.total_paid_amount) || 0) + amt;
        const freight = parseFloat(t.freight_amount) || 0;
        const balance = Math.max(0, freight - totalPaid);
        const status = balance <= 0
          ? 'full_payment'
          : paymentPayload.payment_type === 'half_payment'
            ? 'half_payment'
            : 'advance';
        return {
          ...t,
          total_paid_amount: totalPaid,
          balance_amount: balance,
          payment_status: status,
          advance_paid: paymentPayload.payment_type === 'advance' ? (parseFloat(t.advance_paid) || 0) + amt : t.advance_paid,
        };
      }));
    }
    setSuccessModal({
      title: "Payment Recorded Successfully!",
      message: `Payment entry of ₹${Number(paymentPayload.amount || 0).toLocaleString('en-IN')} saved to ledger.`,
      actionLabel: "View Payments",
      onAction: () => setCurrentView('payments')
    });
    return saved;
  };

  // SETTINGS ACTIONS
  const handleSaveSettings = async (newSettings) => {
    const saved = await db.saveCompanySettings(newSettings);
    setCompanySettings(saved);
  };

  const handleResetDemoData = () => {
    db.resetToDemoData();
    loadAllData();
  };

  const handleRefreshLogs = async () => {
    const freshLogs = await db.getUserLogs();
    setUserLogs(freshLogs);
  };

  const handleClearLogs = async () => {
    await db.clearUserLogs();
    setUserLogs([]);
  };

  const handleLogout = () => {
    db.logout();
    setCurrentUser(null);
    try {
      sessionStorage.removeItem('svt_current_view');
    } catch {
      // ignore storage errors
    }
    setCurrentView('dashboard');
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-brand-bg text-brand-navy">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-brand-navy border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-bold tracking-wide font-display">Loading Sree Vasavi Transport System...</p>
        </div>
      </div>
    );
  }

  // If no user is logged in, show the Enterprise Login Page
  if (!currentUser) {
    return (
      <LoginPage 
        onLoginSuccess={(user) => {
          setCurrentUser(user);
          if (user?.role === 'admin') {
            // Admin logs in: show company selection popup so admin can pick the operating firm
            setShowCompanyModal(true);
            if (enterpriseStore.getUnreadCount() > 0) {
              setShowAdminNotifPopup(true);
            }
          } else {
            // Non-admin user logs in: DO NOT show switch GST popup! Lock strictly to assigned GST
            setShowCompanyModal(false);
            const userGstin = user?.operating_gstin && user.operating_gstin !== 'ALL'
              ? user.operating_gstin
              : '33GUPS2382N1ZF';
            db.setActiveCompanyGstin(userGstin);
            setActiveCompanyGstin(userGstin);
          }
          loadAllData();
        }} 
      />
    );
  }

  return (
    <div className="min-h-screen bg-brand-bg text-slate-800 flex flex-col font-sans w-full max-w-full overflow-x-clip min-w-0">
      <Navbar
        currentView={currentView}
        onNavigate={handleNavigate}
        companySettings={effectiveSettings}
        currentUser={currentUser}
        onLogout={handleLogout}
        onSwitchCompany={canUserSwitchCompany ? handleToggleCompanyDirect : undefined}
        onOpenCompanyModal={canUserSwitchCompany ? () => setShowCompanyModal(true) : undefined}
        canSwitchCompany={canUserSwitchCompany}
      />

      {/* Module Views Router */}
      <main className="flex-1 w-full min-w-0">
        <Suspense fallback={<ViewLoader />}>
        {currentView === 'dashboard' && (
          <Dashboard
            onNavigate={handleNavigate}
            metrics={dashboardMetrics}
            companySettings={effectiveSettings}
            currentUser={currentUser}
            onLogout={handleLogout}
            onSwitchCompany={canUserSwitchCompany ? handleToggleCompanyDirect : undefined}
            onOpenCompanyModal={canUserSwitchCompany ? () => setShowCompanyModal(true) : undefined}
          />
        )}

        {currentView === 'new-trip' && (
          <NewTripEntry
            key={editingTrip?.id || 'new-lr'}
            onBack={() => {
              const wasEditing = Boolean(editingTrip);
              setEditingTrip(null);
              setCurrentView(wasEditing ? 'status-board' : 'dashboard');
            }}
            onNavigate={(v) => {
              setEditingTrip(null);
              setCurrentView(v);
            }}
            onNavigateToStatusBoard={() => {
              setEditingTrip(null);
              setCurrentView('status-board');
            }}
            clients={accessibleClients}
            vehicles={accessibleVehicles}
            trips={accessibleTrips}
            initialTrip={editingTrip}
            onSaveTrip={async (data) => {
              const res = await handleSaveTrip(data);
              if (editingTrip) setEditingTrip(null);
              return res;
            }}
            onQuickAddVehicle={handleSaveVehicle}
            onQuickAddClient={handleSaveClient}
            companySettings={effectiveSettings}
          />
        )}

        {currentView === 'direct-invoice' && (
          <DirectInvoiceEntry
            onBack={() => setCurrentView('dashboard')}
            clients={accessibleClients}
            vehicles={accessibleVehicles}
            invoices={accessibleInvoices}
            companySettings={effectiveSettings}
            onDirectInvoiceGenerated={handleDirectInvoiceGenerated}
            onNavigateToPayments={handleNavigateToPayments}
            onNavigateToStatusBoard={() => setCurrentView('status-board')}
            onQuickAddVehicle={handleSaveVehicle}
            onQuickAddClient={handleSaveClient}
          />
        )}

        {currentView === 'status-board' && (
          <TripStatusBoard
            onBack={() => setCurrentView('dashboard')}
            trips={accessibleTrips}
            clients={accessibleClients}
            vehicles={accessibleVehicles}
            currentUser={currentUser}
            onUpdateTripStatus={handleUpdateTripStatus}
            onTripCompleted={handleTripCompleted}
            onNavigateToPayments={handleNavigateToPayments}
            onDeleteTrip={handleDeleteTrip}
            onSaveTrip={handleSaveTrip}
            onEditTrip={(trip) => {
              setEditingTrip(trip);
              setCurrentView('new-trip');
            }}
          />
        )}

        {currentView === 'driver-tracking' && (
          <DriverTrackingView
            onBack={() => {
              setTrackingLinks(localModulesDb.getTrackingLinks());
              setCurrentView('dashboard');
            }}
            trips={accessibleTrips}
            localTrips={localTrips}
            companySettings={effectiveSettings}
          />
        )}

        {currentView === 'local-trips' && (
          <LocalTripsView
            onBack={() => {
              setLocalTrips(localModulesDb.getLocalTrips());
              setTrackingLinks(localModulesDb.getTrackingLinks());
              setCurrentView('dashboard');
            }}
            clients={accessibleClients}
            vehicles={accessibleVehicles}
            companySettings={effectiveSettings}
            onNavigateToTracking={() => setCurrentView('driver-tracking')}
          />
        )}

        {currentView === 'invoices' && (
          <GenerateInvoice
            onBack={() => setCurrentView('dashboard')}
            clients={accessibleClients}
            trips={accessibleTrips}
            invoices={accessibleInvoices}
            vehicles={accessibleVehicles}
            companySettings={effectiveSettings}
            currentUser={currentUser}
            onGenerateInvoice={handleGenerateInvoice}
            onDeleteInvoice={handleDeleteInvoice}
          />
        )}

        {currentView === 'bills' && (
          <BillsView
            onBack={() => setCurrentView('dashboard')}
            invoices={accessibleInvoices}
            clients={accessibleClients}
            trips={accessibleTrips}
            vehicles={accessibleVehicles}
            companySettings={effectiveSettings}
            currentUser={currentUser}
            onDeleteInvoice={handleDeleteInvoice}
          />
        )}

        {currentView === 'clients' && (
          <ClientsView
            onBack={() => setCurrentView('dashboard')}
            clients={accessibleClients}
            trips={accessibleTrips}
            companySettings={effectiveSettings}
            onSaveClient={handleSaveClient}
            onDeleteClient={handleDeleteClient}
          />
        )}

        {currentView === 'vehicles' && (
          <VehiclesView
            onBack={() => setCurrentView('dashboard')}
            vehicles={accessibleVehicles}
            trips={accessibleTrips}
            companySettings={effectiveSettings}
            onSaveVehicle={handleSaveVehicle}
            onDeleteVehicle={handleDeleteVehicle}
          />
        )}

        {currentView === 'reports' && (
          <ReportsView
            onBack={() => setCurrentView('dashboard')}
            trips={accessibleTrips}
            clients={accessibleClients}
            vehicles={accessibleVehicles}
            invoices={accessibleInvoices}
            payments={payments}
            companySettings={effectiveSettings}
            onNavigateToPayments={handleNavigateToPayments}
          />
        )}

        {currentView === 'payments' && (
          <PaymentsView
            onBack={() => setCurrentView('dashboard')}
            trips={accessibleTrips}
            clients={accessibleClients}
            invoices={accessibleInvoices}
            payments={payments}
            companySettings={effectiveSettings}
            onSavePayment={handleSavePayment}
            onDeletePayment={handleDeletePayment}
            initialSelectedTripId={selectedPaymentTripId}
          />
        )}

        {currentView === 'settings' && (
          <SettingsView
            onBack={() => setCurrentView('dashboard')}
            settings={effectiveSettings}
            onSaveSettings={handleSaveSettings}
            onResetDemoData={handleResetDemoData}
            currentUser={currentUser}
            onNavigateToUsers={() => setCurrentView('users')}
          />
        )}

        {currentView === 'users' && (
          <UserManagementView
            onBack={() => setCurrentView('dashboard')}
            clients={firmClients}
            currentUser={currentUser}
            onUsersUpdated={() => {
              const freshUser = db.getCurrentUser();
              if (freshUser) setCurrentUser(freshUser);
              loadAllData();
            }}
            activeCompanyGstin={activeCompanyGstin}
            activeCompany={effectiveSettings}
          />
        )}

        {currentView === 'user-logs' && (
          <UserLogsView
            onBack={() => setCurrentView('dashboard')}
            logs={userLogs}
            users={db.getAvailableUsers()}
            companySettings={effectiveSettings}
            currentUser={currentUser}
            onRefreshLogs={handleRefreshLogs}
            onClearLogs={handleClearLogs}
          />
        )}

        {currentView === 'notifications' && (
          <NotificationsView
            onBack={() => setCurrentView('dashboard')}
            currentUser={currentUser}
          />
        )}
        </Suspense>
      </main>

      {/* GLOBAL SUCCESS SUBMISSION POPUP MODAL */}
      {successModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-fade-in">
          <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-md w-full shadow-2xl border border-slate-100 text-center space-y-4 animate-scale-up relative">
            <button
              onClick={() => setSuccessModal(null)}
              className="absolute right-4 top-4 text-slate-400 hover:text-slate-600 p-1.5 rounded-full hover:bg-slate-100 transition"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-inner border border-emerald-200">
              <CheckCircle2 className="w-10 h-10 stroke-[2.5]" />
            </div>

            <div className="space-y-1.5">
              <h3 className="text-lg font-black text-slate-900 font-display">
                {successModal.title || 'Submitted Successfully!'}
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                {successModal.message || 'Your data entry has been saved to database.'}
              </p>
            </div>

            <div className="pt-2 flex items-center justify-center space-x-3">
              {successModal.onAction && (
                <button
                  type="button"
                  onClick={() => {
                    const act = successModal.onAction;
                    setSuccessModal(null);
                    if (act) act();
                  }}
                  className="px-5 py-2.5 bg-brand-navy hover:bg-brand-navy-light text-white font-bold text-xs rounded-xl shadow transition cursor-pointer"
                >
                  {successModal.actionLabel || 'View Details'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setSuccessModal(null)}
                className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admin Notifications Startup Popup */}
      <AdminNotificationPopup
        isOpen={showAdminNotifPopup && !showCompanyModal && isUserAdmin}
        currentUser={currentUser}
        onClose={() => setShowAdminNotifPopup(false)}
        onViewAll={() => setCurrentView('notifications')}
      />

      {/* Interactive Company Selection Modal (Strictly Admin-Only) */}
      <CompanySelectionModal
        isOpen={showCompanyModal && isUserAdmin}
        onClose={() => setShowCompanyModal(false)}
        activeGstin={activeCompanyGstin}
        onSelectCompany={handleSelectCompany}
      />

      {/* Subtle Footer (Present only when on dashboard or scrollable bottom) */}
      <footer className="no-print py-6 text-center text-xs text-slate-500 border-t border-slate-200/70 mt-12 bg-white/70">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center space-x-3">
            <img src={logoImg} alt="Sree Vasavi Transport" className="h-6 w-auto object-contain" />
            <span className="font-black text-brand-navy tracking-wide">Sree Vasavi Transport, Hosur</span>
            <span className="text-slate-300">|</span>
            <span className="text-[11px] font-bold tracking-widest text-brand-gold-dark uppercase">TRUST • TRANSPORT • TOGETHER</span>
          </div>
          <span className="font-semibold text-slate-600"></span>
        </div>
      </footer>
    </div>
  );
}

export default App;
