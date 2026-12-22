import React, { useState } from 'react';
import { cleanPhone } from '../utils/validation';
import {
  ArrowLeft,
  Plus,
  Search,
  Truck,
  Edit3,
  Trash2,
  X,
  Upload,
  ExternalLink,
  ShieldCheck,
  AlertTriangle,
  FileText,
  CheckCircle2,
  Cloud,
} from 'lucide-react';
import logoImg from '../assets/logo.png';
import { uploadDocumentToR2, isR2Configured } from '../services/r2Storage';

const EMPTY_FORM = {
  vehicle_number: '',
  vehicle_type: '19FT-SA-IIMT',
  ownership_type: 'own', // 'own' | 'other'
  owner_name: '',
  owner_phone: '',
  rc_number: '',
  registration_date: '',
  chassis_number: '',
  engine_number: '',
  maker_model: '',
  fuel_type: 'Diesel',
  rc_doc_url: '',
  insurance_policy_no: '',
  insurer_name: '',
  insurance_expiry: '',
  insurance_doc_url: '',
  fc_expiry: '',
  fc_doc_url: '',
  permit_type: 'National Permit',
  permit_expiry: '',
  permit_doc_url: '',
  puc_expiry: '',
  puc_doc_url: '',
  tax_expiry: '',
  tax_doc_url: '',
  compliance_notes: '',
};

const getExpiryState = (dateStr) => {
  if (!dateStr) return null;
  const diffDays = Math.ceil((new Date(dateStr).getTime() - Date.now()) / 86400000);
  if (diffDays < 0) return { label: `Expired (${Math.abs(diffDays)}d ago)`, cls: 'bg-rose-50 text-rose-700 border-rose-200', level: 'expired' };
  if (diffDays <= 30) return { label: `Due in ${diffDays}d`, cls: 'bg-amber-50 text-amber-800 border-amber-200', level: 'soon' };
  return { label: 'Valid', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', level: 'ok' };
};

function DocUploadRow({
  label,
  docUrl,
  isBusy,
  expiryValue,
  expiryLabel,
  hasExpiry,
  onExpiryChange,
  onFileSelect,
}) {
  return (
    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-slate-700 uppercase">{label}</span>
        {docUrl && (
          <a
            href={docUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center space-x-1 text-[10px] font-bold text-emerald-700 hover:underline"
          >
            <ExternalLink className="w-3 h-3" />
            <span>View Doc</span>
          </a>
        )}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {hasExpiry && (
          <input
            type="date"
            value={expiryValue || ''}
            onChange={(e) => onExpiryChange(e.target.value)}
            title={expiryLabel || 'Expiry Date'}
            className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs"
          />
        )}
        <label className="inline-flex items-center justify-center space-x-1.5 px-2.5 py-1.5 rounded-lg bg-white hover:bg-amber-50 border border-dashed border-slate-300 text-xs font-bold text-brand-navy cursor-pointer">
          <Upload className="w-3.5 h-3.5 text-brand-gold-dark" />
          <span>{isBusy ? 'Uploading...' : docUrl ? 'Replace File' : 'Upload Image/PDF'}</span>
          <input
            type="file"
            accept="image/*,.pdf"
            className="hidden"
            onChange={(e) => onFileSelect(e.target.files?.[0])}
          />
        </label>
      </div>
    </div>
  );
}

export function VehiclesView({ onBack, vehicles = [], trips = [], onSaveVehicle, onDeleteVehicle, companySettings }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [ownershipFilter, setOwnershipFilter] = useState('all'); // 'all' | 'own' | 'other'
  const [modalOpen, setModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [uploadingField, setUploadingField] = useState(null);
  const [uploadError, setUploadError] = useState('');

  const vehiclesWithMetrics = vehicles.map((vehicle) => {
    const vehicleTrips = trips.filter((t) => t.vehicle_id === vehicle.id);
    const totalPaid = vehicleTrips.reduce((acc, t) => acc + (parseFloat(t.vehicle_freight) || 0), 0);
    const totalProfitGenerated = vehicleTrips.reduce((acc, t) => acc + (parseFloat(t.profit) || 0), 0);
    return {
      ...vehicle,
      ownership_type: vehicle.ownership_type || 'other',
      tripCount: vehicleTrips.length,
      totalPaid,
      totalProfitGenerated,
    };
  });

  const ownCount = vehiclesWithMetrics.filter((v) => v.ownership_type === 'own').length;
  const otherCount = vehiclesWithMetrics.filter((v) => v.ownership_type !== 'own').length;

  const filteredVehicles = vehiclesWithMetrics.filter((v) => {
    const matchesOwner =
      ownershipFilter === 'all' ||
      (ownershipFilter === 'own' ? v.ownership_type === 'own' : v.ownership_type !== 'own');
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      (v.vehicle_number?.toLowerCase() || '').includes(q) ||
      (v.owner_name?.toLowerCase() || '').includes(q) ||
      (v.vehicle_type?.toLowerCase() || '').includes(q) ||
      (v.rc_number?.toLowerCase() || '').includes(q);
    return matchesOwner && matchesSearch;
  });

  const openAddModal = (defaultType = 'own') => {
    setEditingVehicle(null);
    setUploadError('');
    setFormData({ ...EMPTY_FORM, ownership_type: defaultType });
    setModalOpen(true);
  };

  const openEditModal = (vehicle) => {
    setEditingVehicle(vehicle);
    setUploadError('');
    setFormData({
      ...EMPTY_FORM,
      ...vehicle,
      ownership_type: vehicle.ownership_type || 'other',
    });
    setModalOpen(true);
  };

  const handleDocUpload = async (fieldKey, folder, file) => {
    if (!file) return;
    setUploadError('');
    setUploadingField(fieldKey);
    try {
      const result = await uploadDocumentToR2(file, folder);
      setFormData((f) => ({ ...f, [fieldKey]: result.url }));
    } catch (err) {
      setUploadError(err.message || 'Document upload failed.');
    } finally {
      setUploadingField(null);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const finalVehNo =
      formData.vehicle_number.trim().toUpperCase() || 'LORRY-' + Date.now().toString().slice(-4);
    await onSaveVehicle({
      id: editingVehicle?.id,
      ...formData,
      owner_phone: cleanPhone(formData.owner_phone),
      vehicle_number: finalVehNo,
    });
    setModalOpen(false);
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-4 sm:space-y-6 animate-fade-in">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200/70">
        <div className="flex items-center space-x-3 sm:space-x-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center space-x-2 text-xs sm:text-sm font-bold text-brand-navy hover:text-brand-navy-light px-3.5 py-2 rounded-xl bg-white border border-slate-200 shadow-sm transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-brand-gold-dark" />
            <span>Back to Dashboard</span>
          </button>

          <div className="hidden md:flex items-center space-x-2.5 pl-3 border-l border-slate-200">
            <img src={logoImg} alt="Sree Vasavi Transport" className="h-8 w-auto object-contain" />
            <div className="flex flex-col">
              <span className="text-xs font-black tracking-widest text-brand-navy uppercase">
                {companySettings?.company_name || 'Sree Vasavi Transport'}
              </span>
              <span className="text-[10px] font-mono text-slate-500 font-bold">
                GSTIN: {companySettings?.gstin || '33GUPS2382N1ZF'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[10px] font-bold border ${
              isR2Configured
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-slate-100 text-slate-600 border-slate-200'
            }`}
          >
            <Cloud className="w-3 h-3" />
            <span>{isR2Configured ? 'Cloudflare R2 Connected' : 'R2 Ready (Local Preview)'}</span>
          </span>
          <button
            type="button"
            onClick={() => openAddModal('own')}
            className="px-3.5 py-2 bg-brand-gold hover:bg-brand-gold-dark text-brand-navy rounded-xl text-xs font-black flex items-center space-x-1.5 shadow-sm transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Vehicle</span>
          </button>
        </div>
      </div>

      {/* Classification Tabs & Search */}
      <div className="bg-white rounded-2xl p-4 shadow-soft border border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'all', label: `All Vehicles (${vehiclesWithMetrics.length})` },
            { id: 'own', label: `Own Vehicles (${ownCount})` },
            { id: 'other', label: `Others / Market (${otherCount})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setOwnershipFilter(tab.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                ownershipFilter === tab.id
                  ? 'bg-brand-navy text-white border-brand-navy'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search registration #, RC #, owner, body type..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white transition"
          />
        </div>
      </div>

      {/* Vehicles Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredVehicles.map((vehicle) => {
          const isOwn = vehicle.ownership_type === 'own';
          const docChecks = [
            { key: 'INS', state: getExpiryState(vehicle.insurance_expiry) },
            { key: 'FC', state: getExpiryState(vehicle.fc_expiry) },
            { key: 'Permit', state: getExpiryState(vehicle.permit_expiry) },
            { key: 'PUC', state: getExpiryState(vehicle.puc_expiry) },
            { key: 'Tax', state: getExpiryState(vehicle.tax_expiry) },
          ].filter((d) => d.state);

          const hasAlert = docChecks.some((d) => d.state.level === 'expired' || d.state.level === 'soon');

          return (
            <div
              key={vehicle.id}
              className={`bg-white rounded-2xl p-5 shadow-soft hover:shadow-soft-lg border transition flex flex-col justify-between space-y-4 ${
                isOwn ? 'border-brand-navy/30 border-t-4 border-t-brand-navy' : 'border-slate-200/80'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center space-x-3">
                    <div className={`p-3 rounded-2xl ${isOwn ? 'bg-teal-50 text-brand-navy' : 'bg-amber-50 text-amber-700'}`}>
                      <Truck className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-black font-mono text-slate-900 tracking-tight">
                        {vehicle.vehicle_number}
                      </h3>
                      <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold border ${
                            isOwn
                              ? 'bg-brand-navy text-white border-brand-navy'
                              : 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {isOwn ? 'Own Vehicle' : 'Other / Market'}
                        </span>
                        <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                          {vehicle.vehicle_type || 'General Carrier'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center space-x-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(vehicle)}
                      className="p-1.5 text-slate-400 hover:text-brand-navy rounded-lg hover:bg-slate-100 transition cursor-pointer"
                      title="Edit Vehicle"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm(`Delete lorry "${vehicle.vehicle_number}"?`)) {
                          onDeleteVehicle(vehicle.id);
                        }
                      }}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition cursor-pointer"
                      title="Delete Vehicle"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Owner Info */}
                <div className="space-y-1 text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 text-[10px] uppercase font-semibold">Owner / Operator</span>
                    <span className="font-semibold text-slate-800">{vehicle.owner_name || (isOwn ? 'Sree Vasavi Transport' : 'Market Lorry')}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 text-[10px] uppercase font-semibold">Contact</span>
                    <span className="font-mono text-slate-700">{vehicle.owner_phone || '-'}</span>
                  </div>
                  {isOwn && vehicle.rc_number && (
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 text-[10px] uppercase font-semibold">RC No.</span>
                      <span className="font-mono font-bold text-brand-navy">{vehicle.rc_number}</span>
                    </div>
                  )}
                </div>

                {/* Own Vehicle Compliance & Docs Summary */}
                {isOwn && (
                  <div className="space-y-2 text-[11px]">
                    {docChecks.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {docChecks.map((d) => (
                          <span
                            key={d.key}
                            className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded border font-bold ${d.state.cls}`}
                          >
                            {d.state.level === 'ok' ? (
                              <CheckCircle2 className="w-3 h-3" />
                            ) : (
                              <AlertTriangle className="w-3 h-3" />
                            )}
                            <span>{d.key}: {d.state.label}</span>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-amber-700 font-semibold flex items-center gap-1">
                        <FileText className="w-3.5 h-3.5" />
                        <span>Add RC, Insurance & expiry dates in Edit.</span>
                      </p>
                    )}

                    {/* Quick Doc Links */}
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { label: 'RC', url: vehicle.rc_doc_url },
                        { label: 'Insurance', url: vehicle.insurance_doc_url },
                        { label: 'FC', url: vehicle.fc_doc_url },
                        { label: 'Permit', url: vehicle.permit_doc_url },
                        { label: 'PUC', url: vehicle.puc_doc_url },
                        { label: 'Tax', url: vehicle.tax_doc_url },
                      ]
                        .filter((x) => x.url)
                        .map((doc) => (
                          <a
                            key={doc.label}
                            href={doc.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center space-x-1 px-2 py-0.5 rounded bg-teal-50 text-brand-navy border border-teal-200 font-bold hover:underline"
                          >
                            <ExternalLink className="w-2.5 h-2.5" />
                            <span>{doc.label}</span>
                          </a>
                        ))}
                    </div>

                    {hasAlert && (
                      <p className="text-[10px] font-bold text-rose-700">
                        Action needed: Renew expiring/expired compliance documents.
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Financial Metrics */}
              <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs">
                <div className="bg-slate-50 p-2 rounded-xl">
                  <span className="text-[10px] font-semibold text-slate-400 block uppercase">Trips Completed</span>
                  <span className="text-sm font-bold text-slate-900 tabular-nums">{vehicle.tripCount} Trips</span>
                </div>
                <div className="bg-amber-50/60 p-2 rounded-xl text-right">
                  <span className="text-[10px] font-semibold text-amber-700 block uppercase">Freight Disbursed</span>
                  <span className="text-sm font-bold text-amber-900 tabular-nums">
                    ₹{Number(vehicle.totalPaid).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </div>
          );
        })}

        {filteredVehicles.length === 0 && (
          <div className="col-span-full text-center py-12 text-slate-400 text-xs bg-white rounded-2xl border border-slate-200">
            No vehicles found matching your filter.
          </div>
        )}
      </div>

      {/* CREATE / EDIT VEHICLE MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-3 sm:p-4">
          <div className="bg-white rounded-2xl p-4 sm:p-6 max-w-2xl w-full shadow-2xl border border-slate-100 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-bold text-base text-brand-navy font-display">
                {editingVehicle ? 'Edit Vehicle & Documents' : 'Register New Vehicle'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {uploadError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                {uploadError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Ownership Classification Toggle */}
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'own', label: 'Own Vehicle (Full RC & Docs)' },
                  { id: 'other', label: 'Other / Market Vehicle' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFormData((f) => ({ ...f, ownership_type: opt.id }))}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition cursor-pointer ${
                      formData.ownership_type === opt.id
                        ? 'bg-brand-navy text-white border-brand-navy'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Basic Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Vehicle Registration # *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. TN70AP3051"
                    value={formData.vehicle_number}
                    onChange={(e) =>
                      setFormData((f) => ({ ...f, vehicle_number: e.target.value.toUpperCase() }))
                    }
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Vehicle Body Type
                  </label>
                  <select
                    value={formData.vehicle_type}
                    onChange={(e) => setFormData((f) => ({ ...f, vehicle_type: e.target.value }))}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm"
                  >
                    <option value="19FT-SA-IIMT">19FT-SA-IIMT (Single Axle 11MT)</option>
                    <option value="22FT-TB-10MT">22FT-TB-10MT (Taurus Body 10MT)</option>
                    <option value="14FT-LCV-4 MT">14FT-LCV-4 MT (Light Commercial)</option>
                    <option value="32FT-MX-15MT">32FT-MX-15MT (Multi Axle)</option>
                    <option value="Open Body Truck">Open Body Truck</option>
                    <option value="Container Lorry">Container Lorry</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Owner Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Sree Vasavi Transport"
                    value={formData.owner_name}
                    onChange={(e) => setFormData((f) => ({ ...f, owner_name: e.target.value }))}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Owner Phone (10 Digits)
                  </label>
                  <input
                    type="tel"
                    maxLength={10}
                    placeholder="e.g. 9845012345"
                    value={formData.owner_phone}
                    onChange={(e) =>
                      setFormData((f) => ({ ...f, owner_phone: cleanPhone(e.target.value) }))
                    }
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm font-mono"
                  />
                </div>
              </div>

              {/* Extended Full Details & R2 Documents for OWN VEHICLES */}
              {formData.ownership_type === 'own' && (
                <div className="space-y-4 pt-3 border-t border-slate-200">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-black uppercase tracking-wider text-brand-navy flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-brand-gold-dark" />
                      <span>RC Details & Compliance Documents (Cloudflare R2 Storage)</span>
                    </h4>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">RC Number</label>
                      <input type="text" value={formData.rc_number} onChange={(e) => setFormData((f) => ({ ...f, rc_number: e.target.value.toUpperCase() }))} placeholder="RC Book #" className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono" />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Registration Date</label>
                      <input type="date" value={formData.registration_date} onChange={(e) => setFormData((f) => ({ ...f, registration_date: e.target.value }))} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Fuel Type</label>
                      <select value={formData.fuel_type} onChange={(e) => setFormData((f) => ({ ...f, fuel_type: e.target.value }))} className="w-full px-3 py-2 rounded-lg border border-slate-200">
                        <option value="Diesel">Diesel</option>
                        <option value="CNG">CNG</option>
                        <option value="Electric">Electric</option>
                        <option value="Petrol">Petrol</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Chassis Number</label>
                      <input type="text" value={formData.chassis_number} onChange={(e) => setFormData((f) => ({ ...f, chassis_number: e.target.value.toUpperCase() }))} placeholder="Chassis #" className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono" />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Engine Number</label>
                      <input type="text" value={formData.engine_number} onChange={(e) => setFormData((f) => ({ ...f, engine_number: e.target.value.toUpperCase() }))} placeholder="Engine #" className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono" />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Maker / Model</label>
                      <input type="text" value={formData.maker_model} onChange={(e) => setFormData((f) => ({ ...f, maker_model: e.target.value }))} placeholder="e.g. Ashok Leyland 1920" className="w-full px-3 py-2 rounded-lg border border-slate-200" />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Insurance Policy #</label>
                      <input type="text" value={formData.insurance_policy_no} onChange={(e) => setFormData((f) => ({ ...f, insurance_policy_no: e.target.value }))} placeholder="Policy #" className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono" />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Insurer Name</label>
                      <input type="text" value={formData.insurer_name} onChange={(e) => setFormData((f) => ({ ...f, insurer_name: e.target.value }))} placeholder="e.g. New India Assurance" className="w-full px-3 py-2 rounded-lg border border-slate-200" />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Permit Type</label>
                      <select value={formData.permit_type} onChange={(e) => setFormData((f) => ({ ...f, permit_type: e.target.value }))} className="w-full px-3 py-2 rounded-lg border border-slate-200">
                        <option value="National Permit">National Permit</option>
                        <option value="State Permit (TN)">State Permit (TN)</option>
                        <option value="All India Permit">All India Permit</option>
                      </select>
                    </div>
                  </div>

                  {/* Document Upload Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <DocUploadRow
                      label="RC Book Copy"
                      docUrl={formData.rc_doc_url}
                      isBusy={uploadingField === 'rc_doc_url'}
                      onFileSelect={(file) => handleDocUpload('rc_doc_url', 'vehicles/rc', file)}
                    />
                    <DocUploadRow
                      label="Insurance Policy & Expiry"
                      docUrl={formData.insurance_doc_url}
                      isBusy={uploadingField === 'insurance_doc_url'}
                      hasExpiry
                      expiryValue={formData.insurance_expiry}
                      expiryLabel="Insurance Expiry"
                      onExpiryChange={(v) => setFormData((f) => ({ ...f, insurance_expiry: v }))}
                      onFileSelect={(file) => handleDocUpload('insurance_doc_url', 'vehicles/insurance', file)}
                    />
                    <DocUploadRow
                      label="Fitness Certificate (FC) & Expiry"
                      docUrl={formData.fc_doc_url}
                      isBusy={uploadingField === 'fc_doc_url'}
                      hasExpiry
                      expiryValue={formData.fc_expiry}
                      expiryLabel="FC Expiry"
                      onExpiryChange={(v) => setFormData((f) => ({ ...f, fc_expiry: v }))}
                      onFileSelect={(file) => handleDocUpload('fc_doc_url', 'vehicles/fc', file)}
                    />
                    <DocUploadRow
                      label="Permit & Expiry"
                      docUrl={formData.permit_doc_url}
                      isBusy={uploadingField === 'permit_doc_url'}
                      hasExpiry
                      expiryValue={formData.permit_expiry}
                      expiryLabel="Permit Expiry"
                      onExpiryChange={(v) => setFormData((f) => ({ ...f, permit_expiry: v }))}
                      onFileSelect={(file) => handleDocUpload('permit_doc_url', 'vehicles/permit', file)}
                    />
                    <DocUploadRow
                      label="PUC Certificate & Expiry"
                      docUrl={formData.puc_doc_url}
                      isBusy={uploadingField === 'puc_doc_url'}
                      hasExpiry
                      expiryValue={formData.puc_expiry}
                      expiryLabel="PUC Expiry"
                      onExpiryChange={(v) => setFormData((f) => ({ ...f, puc_expiry: v }))}
                      onFileSelect={(file) => handleDocUpload('puc_doc_url', 'vehicles/puc', file)}
                    />
                    <DocUploadRow
                      label="Road Tax Receipt & Expiry"
                      docUrl={formData.tax_doc_url}
                      isBusy={uploadingField === 'tax_doc_url'}
                      hasExpiry
                      expiryValue={formData.tax_expiry}
                      expiryLabel="Tax Expiry"
                      onExpiryChange={(v) => setFormData((f) => ({ ...f, tax_expiry: v }))}
                      onFileSelect={(file) => handleDocUpload('tax_doc_url', 'vehicles/tax', file)}
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Compliance / Service Notes</label>
                    <textarea
                      rows={2}
                      value={formData.compliance_notes}
                      onChange={(e) => setFormData((f) => ({ ...f, compliance_notes: e.target.value }))}
                      placeholder="Any upcoming service, hypothecation, or renewal notes..."
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-brand-navy hover:bg-brand-navy-light text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  {editingVehicle ? 'Save Changes' : 'Save Vehicle'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default VehiclesView;
