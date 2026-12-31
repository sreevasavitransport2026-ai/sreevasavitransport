import React, { useState, useRef, useEffect } from 'react';
import {
  LayoutDashboard,
  PlusCircle,
  Navigation,
  MapPin,
  Radio,
  FileCheck,
  CreditCard,
  ChevronDown,
  Menu,
  X,
  LogOut,
  Building2,
  Zap,
  Users,
  Car,
  TrendingUp,
  Settings,
  ClipboardList,
  UserCheck,
  Bell,
} from 'lucide-react';
import logoImg from '../assets/logo.png';
import { CompanySwitcher } from './CompanySwitcher';
import { InstallAppButton } from './InstallAppButton';
import { enterpriseStore } from '../services/enterpriseStore';

export function Navbar({
  currentView,
  onNavigate,
  companySettings,
  currentUser,
  onLogout,
  onSwitchCompany,
  onOpenCompanyModal,
  canSwitchCompany,
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(() => enterpriseStore.getUnreadCount());
  const moreRef = useRef(null);

  useEffect(() => {
    const syncCount = () => setUnreadCount(enterpriseStore.getUnreadCount());
    window.addEventListener('svt-enterprise-update', syncCount);
    const id = setInterval(syncCount, 15000);
    return () => {
      window.removeEventListener('svt-enterprise-update', syncCount);
      clearInterval(id);
    };
  }, []);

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

  const canAccess = (id) => {
    if (id === 'dashboard') return true;
    if (id === 'users') return isUserAdmin;
    if (isUserAdmin) return true;
    if (id === 'driver-tracking' || id === 'local-trips' || id === 'bills') return true;
    return allowedModuleIds.includes(id);
  };

  const primaryLinks = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'new-trip', label: 'New LR', icon: PlusCircle },
    { id: 'status-board', label: 'Status Board', icon: Navigation },
    { id: 'local-trips', label: 'Local Trips', icon: MapPin },
    { id: 'driver-tracking', label: 'Tracking', icon: Radio },
    { id: 'invoices', label: 'Invoices', icon: FileCheck },
    { id: 'bills', label: 'Bills', icon: ClipboardList },
    { id: 'payments', label: 'Payments', icon: CreditCard },
  ].filter((item) => canAccess(item.id));

  const moreLinks = [
    { id: 'direct-invoice', label: 'Direct Invoice Entry', icon: Zap },
    { id: 'clients', label: 'Clients Directory', icon: Users },
    { id: 'vehicles', label: 'Vehicles Fleet', icon: Car },
    { id: 'reports', label: 'Reports & P&L', icon: TrendingUp },
    { id: 'settings', label: 'Settings & Profile', icon: Settings },
    { id: 'user-logs', label: 'User Activity Logs', icon: ClipboardList },
    { id: 'users', label: 'User Management', icon: UserCheck },
  ].filter((item) => canAccess(item.id));

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (moreRef.current && !moreRef.current.contains(e.target)) {
        setMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const handleNavClick = (id) => {
    setMoreOpen(false);
    setMobileOpen(false);
    onNavigate(id);
  };

  const isMoreActive = moreLinks.some((m) => m.id === currentView);

  return (
    <header className="no-print sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-slate-200 shadow-sm">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        {/* Top Row: Brand Details + Company Switcher + User Session */}
        <div className="flex items-center justify-between gap-2 py-2.5 border-b border-slate-100">
          <button
            type="button"
            onClick={() => handleNavClick('dashboard')}
            className="flex items-center space-x-2.5 text-left min-w-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy rounded-lg"
          >
            <img
              src={logoImg}
              alt="Sree Vasavi Transport"
              className="h-8 sm:h-9 w-auto object-contain shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center space-x-2">
                <span className="relative flex h-2 w-2 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-600" />
                </span>
                <span className="text-xs sm:text-sm font-black text-brand-navy font-display truncate">
                  {companySettings?.company_name || 'Sree Vasavi Transport'}
                </span>
              </div>
              <p className="text-[10px] sm:text-[11px] text-slate-500 font-medium truncate">
                Hosur Regional Hub · GSTIN:{' '}
                <span className="font-mono font-bold text-slate-700">
                  {companySettings?.gstin || '33GUPS2382N1ZF'}
                </span>
              </p>
            </div>
          </button>

          {/* Desktop Right: Company Scope, Firm Switcher & User Profile */}
          <div className="hidden lg:flex items-center gap-2.5 shrink-0">
            {currentUser?.assigned_company_name &&
              currentUser.assigned_company_name !== 'All Companies' && (
                <div className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200 text-brand-navy text-[11px] font-bold">
                  <Building2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="max-w-[140px] truncate">{currentUser.assigned_company_name}</span>
                </div>
              )}

            <InstallAppButton />

            <CompanySwitcher
              activeGstin={companySettings?.gstin}
              onOpenModal={onOpenCompanyModal}
              onToggleDirect={onSwitchCompany}
              canSwitch={canSwitchCompany}
            />

            {isUserAdmin && (
              <button
                type="button"
                onClick={() => handleNavClick('notifications')}
                title="Admin Notifications & Edit Requests"
                aria-label="Admin Notifications"
                className={`relative inline-flex items-center justify-center p-2 rounded-xl border transition cursor-pointer ${
                  currentView === 'notifications'
                    ? 'bg-brand-navy text-white border-brand-navy'
                    : 'bg-slate-50 text-brand-navy border-slate-200 hover:bg-amber-50 hover:border-brand-gold'
                }`}
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center tabular-nums shadow">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>
            )}

            {currentUser && (
              <div className="flex items-center space-x-2 bg-slate-50 px-2.5 py-1 rounded-xl border border-slate-200">
                <div className="w-6 h-6 rounded-lg bg-brand-navy text-brand-gold text-[11px] font-black flex items-center justify-center uppercase shrink-0">
                  {currentUser.full_name ? currentUser.full_name.charAt(0) : 'U'}
                </div>
                <div className="text-left">
                  <span className="text-xs font-bold text-slate-800 block leading-tight max-w-[130px] truncate">
                    {currentUser.full_name || currentUser.username}
                  </span>
                  <span className="text-[9px] font-bold text-brand-gold-dark uppercase tracking-wider block">
                    {currentUser.role || 'Staff'}
                  </span>
                </div>
                <div className="h-4 w-[1px] bg-slate-200" />
                <button
                  type="button"
                  onClick={onLogout}
                  title="Sign Out"
                  className="inline-flex items-center space-x-1 text-xs font-bold text-rose-600 hover:text-rose-700 hover:bg-rose-50 px-2 py-1 rounded-lg transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </div>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="lg:hidden inline-flex items-center justify-center p-2 rounded-xl border border-slate-200 bg-slate-50 text-brand-navy hover:bg-slate-100 cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Desktop Navigation Links Row */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center justify-between py-1.5 gap-2"
        >
          <div className="flex items-center gap-1 flex-wrap">
            {primaryLinks.map((item) => {
              const Icon = item.icon;
              const isActive = currentView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={`inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    isActive
                      ? 'bg-brand-navy text-white shadow-sm'
                      : 'text-slate-600 hover:text-brand-navy hover:bg-slate-100'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-brand-gold' : ''}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}

            {moreLinks.length > 0 && (
              <div className="relative" ref={moreRef}>
                <button
                  type="button"
                  onClick={() => setMoreOpen((v) => !v)}
                  className={`inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    isMoreActive
                      ? 'bg-brand-navy text-white shadow-sm'
                      : 'text-slate-600 hover:text-brand-navy hover:bg-slate-100'
                  }`}
                >
                  <span>More</span>
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${moreOpen ? 'rotate-180' : ''}`} />
                </button>

                {moreOpen && (
                  <div className="absolute left-0 mt-1.5 w-56 bg-white rounded-xl border border-slate-200 shadow-lg py-1.5 z-50">
                    {moreLinks.map((item) => {
                      const Icon = item.icon;
                      const isActive = currentView === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleNavClick(item.id)}
                          className={`w-full text-left px-3.5 py-2 text-xs font-bold flex items-center space-x-2.5 transition cursor-pointer ${
                            isActive
                              ? 'bg-brand-navy text-white'
                              : 'text-slate-700 hover:bg-slate-50 hover:text-brand-navy'
                          }`}
                        >
                          <Icon className={`w-4 h-4 ${isActive ? 'text-brand-gold' : 'text-slate-400'}`} />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          <span className="text-[11px] font-semibold text-slate-400 hidden xl:inline">
            Annamalai Nagar, Hosur - 635109
          </span>
        </nav>

        {/* Mobile / Tablet Drawer */}
        {mobileOpen && (
          <div className="lg:hidden py-3 border-t border-slate-100 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <InstallAppButton compact />
              <CompanySwitcher
                activeGstin={companySettings?.gstin}
                onOpenModal={onOpenCompanyModal}
                onToggleDirect={onSwitchCompany}
                canSwitch={canSwitchCompany}
              />
              {currentUser && (
                <button
                  type="button"
                  onClick={onLogout}
                  className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out ({currentUser.username})</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {[...primaryLinks, ...moreLinks].map((item) => {
                const Icon = item.icon;
                const isActive = currentView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`flex items-center space-x-2 px-3 py-2.5 rounded-xl text-xs font-bold border text-left cursor-pointer ${
                      isActive
                        ? 'bg-brand-navy text-white border-brand-navy'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-brand-gold' : 'text-slate-500'}`} />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </header>
  );
}

export default Navbar;
