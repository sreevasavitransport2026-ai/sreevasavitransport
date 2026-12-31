import React from 'react';
import {
  PlusCircle,
  Truck,
  FileCheck,
  Users,
  Car,
  TrendingUp,
  Settings,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Navigation,
  UserCheck,
  ArrowLeftRight,
  CreditCard,
  Zap,
  ClipboardList,
  MapPin,
  Radio,
  Phone,
  Mail,
} from 'lucide-react';
import logoImg from '../assets/logo.png';

export function Dashboard({
  onNavigate,
  metrics = {
    totalTrips: 0,
    bookedCount: 0,
    inTransitCount: 0,
    completedCount: 0,
    unInvoicedCount: 0,
    clientsCount: 0,
    vehiclesCount: 0,
    totalProfit: 0,
    totalFreight: 0,
    totalCollected: 0,
    pendingPaymentsCount: 0,
    trackingLinksCount: 0,
    localTripsCount: 0,
    localUnbilledCount: 0,
  },
  companySettings,
  currentUser,
  onLogout: _onLogout,
  onSwitchCompany,
  onOpenCompanyModal,
}) {
  const isUserAdmin = currentUser?.role === 'admin';
  const allowedModuleIds =
    Array.isArray(currentUser?.assigned_modules) && currentUser.assigned_modules.length > 0
      ? Array.from(new Set(['dashboard', ...currentUser.assigned_modules, 'driver-tracking', 'local-trips', 'bills']))
      : isUserAdmin
        ? [
            'new-trip',
            'direct-invoice',
            'status-board',
            'driver-tracking',
            'local-trips',
            'invoices',
            'clients',
            'vehicles',
            'reports',
            'payments',
            'settings',
            'users',
          ]
        : [
            'new-trip',
            'direct-invoice',
            'status-board',
            'driver-tracking',
            'local-trips',
            'invoices',
            'clients',
            'vehicles',
            'reports',
            'payments',
          ];

  const allModules = [
    // Group 1: Dispatch & Live Transit
    {
      id: 'new-trip',
      group: 'dispatch',
      title: 'New LR Entry',
      subtitle: 'Issue digitized LR & calculate trip profit instantly',
      icon: PlusCircle,
      badge: 'Quick Book LR',
      badgeTone: 'bg-amber-50 text-amber-900 border-amber-200',
      iconTone: 'bg-amber-50 text-brand-gold-dark',
      statLabel: 'Today Ready',
      statValue: 'Digitized LR',
    },
    {
      id: 'status-board',
      group: 'dispatch',
      title: 'Trip Status Board',
      subtitle: 'Track Booked, In Transit & LR Hard-Gated Completed loads',
      icon: Navigation,
      badge: `${metrics.inTransitCount} In Transit · ${metrics.bookedCount} Booked`,
      badgeTone: 'bg-teal-50 text-teal-900 border-teal-200',
      iconTone: 'bg-teal-50 text-brand-navy',
      statLabel: 'Active Trips',
      statValue: `${metrics.inTransitCount + metrics.bookedCount} Loads`,
    },
    {
      id: 'driver-tracking',
      group: 'dispatch',
      title: 'Driver Live Tracking',
      subtitle: 'Share transit tracking links via WhatsApp & monitor live GPS',
      icon: Radio,
      badge: `${metrics.trackingLinksCount || 0} Active Links`,
      badgeTone: 'bg-emerald-50 text-emerald-900 border-emerald-200',
      iconTone: 'bg-emerald-50 text-emerald-700',
      statLabel: 'Transit Sharing',
      statValue: 'GPS Link + Map',
    },
    {
      id: 'local-trips',
      group: 'dispatch',
      title: 'Local Trip Management',
      subtitle: 'LR-style local trip entries, status board & local tax invoices',
      icon: MapPin,
      badge: `${metrics.localTripsCount || 0} Local Trips`,
      badgeTone: 'bg-orange-50 text-orange-900 border-orange-200',
      iconTone: 'bg-orange-50 text-brand-gold-dark',
      statLabel: 'Ready to Invoice',
      statValue: `${metrics.localUnbilledCount || 0} Trips`,
    },

    // Group 2: Billing & Collections
    {
      id: 'invoices',
      group: 'billing',
      title: 'Generate Invoice',
      subtitle: 'Batch completed trips into consolidated GST reverse-charge invoice',
      icon: FileCheck,
      badge: `${metrics.unInvoicedCount} Ready to Bill`,
      badgeTone: 'bg-amber-50 text-amber-900 border-amber-200',
      iconTone: 'bg-amber-50 text-brand-gold-dark',
      statLabel: 'Completed Unbilled',
      statValue: `${metrics.unInvoicedCount} Trips`,
    },
    {
      id: 'bills',
      group: 'billing',
      title: 'All Bills & Invoices',
      subtitle: 'Browse all invoices with company, GST, RCM, TDS, date & amount filters',
      icon: ClipboardList,
      badge: 'Full Register',
      badgeTone: 'bg-teal-50 text-brand-navy border-teal-200',
      iconTone: 'bg-teal-50 text-brand-navy',
      statLabel: 'Search & Export',
      statValue: 'All Bills + LRs',
    },
    {
      id: 'direct-invoice',
      group: 'billing',
      title: 'Direct Invoice Entry',
      subtitle: 'Single-entry multi-trip batch directly into completed & payments',
      icon: Zap,
      badge: 'Multi-Trip Direct',
      badgeTone: 'bg-slate-100 text-slate-800 border-slate-200',
      iconTone: 'bg-slate-100 text-brand-navy',
      statLabel: 'Bypasses Transit',
      statValue: 'Direct to Pay',
    },
    {
      id: 'payments',
      group: 'billing',
      title: 'Payments & Settlements',
      subtitle: 'Advance, Half Payment & Full Clearance with Cash / Online UTR',
      icon: CreditCard,
      badge: `${metrics.pendingPaymentsCount || 0} Pending`,
      badgeTone: 'bg-rose-50 text-rose-800 border-rose-200',
      iconTone: 'bg-emerald-50 text-emerald-700',
      statLabel: 'Total Recovered',
      statValue: `₹${Math.round(metrics.totalCollected || 0).toLocaleString('en-IN')}`,
    },

    // Group 3: Fleet, Masters & Governance
    {
      id: 'clients',
      group: 'masters',
      title: 'Clients Directory',
      subtitle: 'Consignees, GSTIN & ledger balances',
      icon: Users,
      badge: `${metrics.clientsCount} Registered`,
      badgeTone: 'bg-slate-100 text-slate-700 border-slate-200',
      iconTone: 'bg-slate-100 text-brand-navy',
      statLabel: 'Key Accounts',
      statValue: 'Ashirvad +',
    },
    {
      id: 'vehicles',
      group: 'masters',
      title: 'Vehicles Fleet',
      subtitle: 'Lorry master, owners & hire rates',
      icon: Car,
      badge: `${metrics.vehiclesCount} Lorries`,
      badgeTone: 'bg-slate-100 text-slate-700 border-slate-200',
      iconTone: 'bg-amber-50 text-brand-gold-dark',
      statLabel: 'Fleet Size',
      statValue: `${metrics.vehiclesCount} Trucks`,
    },
    {
      id: 'reports',
      group: 'masters',
      title: 'Reports & P&L',
      subtitle: 'Profit margin & freight analytics',
      icon: TrendingUp,
      badge: `₹${Math.round(metrics.totalProfit).toLocaleString('en-IN')} Net`,
      badgeTone: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      iconTone: 'bg-emerald-50 text-emerald-700',
      statLabel: 'Total Billed',
      statValue: `₹${Math.round(metrics.totalFreight).toLocaleString('en-IN')}`,
    },
    {
      id: 'settings',
      group: 'masters',
      title: 'Settings & Profile',
      subtitle: 'GSTIN, branch info & invoice prefix',
      icon: Settings,
      badge: companySettings?.gstin || '33GUPS2382N1ZF',
      badgeTone: 'bg-slate-100 text-slate-700 border-slate-200',
      iconTone: 'bg-slate-100 text-slate-700',
      statLabel: 'Branch Office',
      statValue: 'Annamalai Nagar, Hosur',
    },
    {
      id: 'user-logs',
      group: 'masters',
      title: 'User Activity Logs',
      subtitle: 'Audit trail of logins & edits',
      icon: ClipboardList,
      badge: 'Audit Trail',
      badgeTone: 'bg-slate-100 text-slate-700 border-slate-200',
      iconTone: 'bg-teal-50 text-brand-navy',
      statLabel: 'Full History',
      statValue: 'User Actions',
    },
    ...(isUserAdmin
      ? [
          {
            id: 'users',
            group: 'masters',
            title: 'User Management & Roles',
            subtitle: 'Assign modules & firm visibility',
            icon: UserCheck,
            badge: 'Admin',
            badgeTone: 'bg-amber-50 text-brand-gold-dark border-amber-200',
            iconTone: 'bg-amber-50 text-brand-gold-dark',
            statLabel: 'Security Scope',
            statValue: 'User Manager',
          },
        ]
      : []),
  ];

  const visibleModules = isUserAdmin
    ? allModules
    : allModules.filter((m) => allowedModuleIds.includes(m.id));

  const dispatchModules = visibleModules.filter((m) => m.group === 'dispatch');
  const billingModules = visibleModules.filter((m) => m.group === 'billing');
  const masterModules = visibleModules.filter((m) => m.group === 'masters');

  return (
    <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-6 animate-fade-in">
      {/* Asymmetric Command Center Header: Brand Identity (8 cols) + Live Dispatch Pulse (4 cols) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left: Crisp Brand & Branch Panel */}
        <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200/90 shadow-soft p-5 sm:p-6 flex flex-col justify-between gap-5 border-l-4 border-l-brand-navy">
          <div className="flex flex-col sm:flex-row sm:items-start gap-4 sm:gap-5">
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/80 shrink-0 self-start">
              <img
                src={logoImg}
                alt="Sree Vasavi Transport Logo"
                className="h-14 sm:h-16 w-auto object-contain"
              />
            </div>

            <div className="space-y-2 flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-md bg-brand-navy text-white text-[10px] font-bold tracking-wider uppercase">
                  <ShieldCheck className="w-3 h-3 text-brand-gold" />
                  <span>
                    {companySettings?.branch_name ||
                      (companySettings?.id === 'SVL' ? 'Hosur Branch - Logistics' : 'Hosur Branch - Transport')}
                  </span>
                </span>
                <span className="font-mono text-[11px] font-bold text-brand-navy bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                  GSTIN: {companySettings?.gstin || '33GUPS2382N1ZF'}
                </span>
                <span className="font-mono text-[11px] font-semibold text-slate-600 bg-slate-50 px-2 py-0.5 rounded border border-slate-200">
                  PAN: {companySettings?.pan || 'GLIPS2382N'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight font-display text-brand-navy">
                  {companySettings?.company_name || 'Sree Vasavi Transport'}
                </h1>
                {isUserAdmin && (
                  <button
                    type="button"
                    onClick={onOpenCompanyModal || onSwitchCompany}
                    className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-lg bg-brand-gold hover:bg-brand-gold-light text-brand-navy font-extrabold text-xs transition cursor-pointer"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    <span>Switch Firm</span>
                  </button>
                )}
              </div>

              <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
                {companySettings?.address}
              </p>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 pt-0.5">
                <span className="inline-flex items-center space-x-1.5">
                  <Phone className="w-3.5 h-3.5 text-brand-gold-dark" />
                  <strong className="text-slate-900">{companySettings?.phone}</strong>
                </span>
                <span className="inline-flex items-center space-x-1.5">
                  <Mail className="w-3.5 h-3.5 text-brand-gold-dark" />
                  <strong className="text-slate-900">{companySettings?.email}</strong>
                </span>
              </div>
            </div>
          </div>

          {/* Quick Launch Action Strip */}
          <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">Quick Actions:</span>
            {allowedModuleIds.includes('new-trip') && (
              <button
                type="button"
                onClick={() => onNavigate('new-trip')}
                className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-lg bg-brand-navy hover:bg-brand-navy-light text-white text-xs font-bold transition cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5 text-brand-gold" />
                <span>New LR Entry</span>
              </button>
            )}
            {allowedModuleIds.includes('local-trips') && (
              <button
                type="button"
                onClick={() => onNavigate('local-trips')}
                className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-lg bg-amber-50 hover:bg-amber-100 text-brand-navy border border-amber-200 text-xs font-bold transition cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5 text-brand-gold-dark" />
                <span>Add Local Trip</span>
              </button>
            )}
            {allowedModuleIds.includes('driver-tracking') && (
              <button
                type="button"
                onClick={() => onNavigate('driver-tracking')}
                className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 text-xs font-bold transition cursor-pointer"
              >
                <Radio className="w-3.5 h-3.5 text-emerald-700" />
                <span>Share Driver Link</span>
              </button>
            )}
          </div>
        </div>

        {/* Right: Live Dispatch & Financial Pulse */}
        <div className="lg:col-span-4 bg-brand-navy rounded-xl p-5 text-white shadow-soft flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between border-b border-white/15 pb-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-brand-gold-light">Live Operations</p>
              <h2 className="text-base font-black font-display">Dispatch Snapshot</h2>
            </div>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-md bg-white/10 text-slate-200 tabular-nums">
              {metrics.totalTrips} Total Trips
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="bg-white/10 rounded-lg p-2.5 border border-white/10">
              <p className="text-[10px] font-bold uppercase text-amber-200">Booked</p>
              <p className="text-xl font-black font-display text-brand-gold-light tabular-nums mt-0.5 flex items-center justify-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                <span>{metrics.bookedCount}</span>
              </p>
            </div>
            <div className="bg-white/10 rounded-lg p-2.5 border border-white/10">
              <p className="text-[10px] font-bold uppercase text-sky-200">Transit</p>
              <p className="text-xl font-black font-display text-sky-300 tabular-nums mt-0.5 flex items-center justify-center gap-1">
                <Truck className="w-3.5 h-3.5" />
                <span>{metrics.inTransitCount}</span>
              </p>
            </div>
            <div className="bg-white/10 rounded-lg p-2.5 border border-white/10">
              <p className="text-[10px] font-bold uppercase text-emerald-200">Done</p>
              <p className="text-xl font-black font-display text-emerald-300 tabular-nums mt-0.5 flex items-center justify-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{metrics.completedCount}</span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-white/15 text-xs tabular-nums">
            <div>
              <p className="text-[10px] uppercase font-bold text-slate-300">Freight Billed</p>
              <p className="text-base font-black text-white mt-0.5">
                ₹{Math.round(metrics.totalFreight).toLocaleString('en-IN')}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[10px] uppercase font-bold text-slate-300">Net Profit</p>
              <p className="text-base font-black text-brand-gold-light mt-0.5">
                ₹{Math.round(metrics.totalProfit).toLocaleString('en-IN')}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Section 1: Dispatch & Transit Operations (2-column wide horizontal tiles) */}
      {dispatchModules.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm sm:text-base font-black text-brand-navy font-display uppercase tracking-wider">
              Dispatch & Live Transit
            </h2>
            <span className="text-[11px] font-semibold text-slate-500">{dispatchModules.length} Workflows</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {dispatchModules.map((mod) => {
              const Icon = mod.icon;
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => onNavigate(mod.id)}
                  className="group text-left bg-white rounded-xl p-4 sm:p-5 border border-slate-200/90 hover:border-brand-navy shadow-soft hover:shadow-soft-lg transition-all duration-150 flex items-center justify-between gap-4 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy"
                >
                  <div className="flex items-start space-x-3.5 min-w-0">
                    <div className={`p-3 rounded-xl ${mod.iconTone} shrink-0`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm sm:text-base font-bold text-brand-navy font-display">
                          {mod.title}
                        </h3>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${mod.badgeTone}`}>
                          {mod.badge}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 line-clamp-2">{mod.subtitle}</p>
                    </div>
                  </div>
                  <div className="w-8 h-8 rounded-lg bg-slate-50 group-hover:bg-brand-navy group-hover:text-white flex items-center justify-center text-slate-400 transition-colors shrink-0">
                    <ArrowRight className="w-4 h-4" />
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Section 2: Billing & Collections (3-column structured cards) */}
      {billingModules.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm sm:text-base font-black text-brand-navy font-display uppercase tracking-wider">
              Billing & Collections
            </h2>
            <span className="text-[11px] font-semibold text-slate-500">{billingModules.length} Modules</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {billingModules.map((mod) => {
              const Icon = mod.icon;
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => onNavigate(mod.id)}
                  className="group text-left bg-white rounded-xl p-4 sm:p-5 border border-slate-200/90 hover:border-brand-gold-dark shadow-soft hover:shadow-soft-lg transition-all duration-150 flex flex-col justify-between gap-4 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className={`p-2.5 rounded-lg ${mod.iconTone}`}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-md border ${mod.badgeTone}`}>
                        {mod.badge}
                      </span>
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-brand-navy font-display">{mod.title}</h3>
                      <p className="text-xs text-slate-500 mt-1 leading-relaxed">{mod.subtitle}</p>
                    </div>
                  </div>
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-700 tabular-nums">
                      <span className="text-[10px] uppercase text-slate-400 block font-semibold">{mod.statLabel}</span>
                      {mod.statValue}
                    </span>
                    <span className="inline-flex items-center space-x-1 text-brand-navy font-bold group-hover:text-brand-gold-dark">
                      <span>Open</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Section 3: Fleet, Masters & System Governance (compact utility strip) */}
      {masterModules.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm sm:text-base font-black text-brand-navy font-display uppercase tracking-wider">
              Fleet, Masters & Governance
            </h2>
            <span className="text-[11px] font-semibold text-slate-500">{masterModules.length} Modules</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {masterModules.map((mod) => {
              const Icon = mod.icon;
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => onNavigate(mod.id)}
                  className="group text-left bg-white rounded-xl px-4 py-3.5 border border-slate-200/90 hover:border-brand-navy transition-all duration-150 flex items-center justify-between gap-3 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy"
                >
                  <div className="flex items-center space-x-3 min-w-0">
                    <div className={`p-2 rounded-lg ${mod.iconTone} shrink-0`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-brand-navy truncate">{mod.title}</h3>
                      <p className="text-[11px] text-slate-500 truncate">{mod.subtitle}</p>
                    </div>
                  </div>
                  <div className="flex items-center space-x-2 shrink-0">
                    <span className={`hidden sm:inline-block text-[10px] font-bold px-2 py-0.5 rounded border ${mod.badgeTone}`}>
                      {mod.badge}
                    </span>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-brand-navy transition-colors" />
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

export default Dashboard;
