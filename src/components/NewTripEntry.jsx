import React, { useState, useMemo } from 'react';
import { 
  ArrowLeft, 
  Save, 
  Plus, 
  TrendingUp, 
  TrendingDown, 
  Truck, 
  Calendar, 
  MapPin, 
  Building2, 
  DollarSign, 
  Package, 
  CheckCircle,
  AlertCircle,
  Trash2,
  Printer
} from 'lucide-react';
import { calculateProfit } from '../services/db';
import { INDIAN_STATES } from '../utils/indianStates';
import { 
  cleanPhone, isValidPhone, 
  cleanGSTIN, isValidGSTIN, extractPanFromGSTIN, 
  cleanPAN, isValidPAN 
} from '../utils/validation';
import logoImg from '../assets/logo.png';
import { LRPrintModal } from './LRPrintModal';
import { SearchableSelect } from './SearchableSelect';
import { localModulesDb } from '../services/localModulesDb';

const SAVED_LOCATIONS_KEY = 'svt_saved_locations_v1';

const VEHICLE_TYPE_PRESETS = [
  'PICKUP/DOST',
  '14FT-LCV-4 MT',
  '17FT',
  '19FT-SA-IIMT',
  '20FT',
  '22FT-TB-10MT',
  '24FT',
  '32FT SXL',
  '32FT MXL',
  'Taurus 16MT',
  'Trailer 40FT',
];

export function NewTripEntry({ 
  onBack, 
  onNavigate,
  onNavigateToStatusBoard,
  clients = [], 
  vehicles = [], 
  trips = [],
  onSaveTrip, 
  onQuickAddVehicle, 
  onQuickAddClient,
  companySettings,
  initialMode = 'lr',
  initialTrip = null,
}) {
  const isEditMode = Boolean(initialTrip?.id);
  const [entryMode, setEntryMode] = useState(initialTrip?.trip_category === 'local' ? 'local' : initialMode); // 'lr' | 'local'
  const [savedTripRecord, setSavedTripRecord] = useState(null);
  const [duplicateLrModal, setDuplicateLrModal] = useState(null);
  const [vehicleTypeDraft, setVehicleTypeDraft] = useState(initialTrip?.vehicle_type || initialTrip?.vehicle?.vehicle_type || '');
  const [vehicleTypeSavedMsg, setVehicleTypeSavedMsg] = useState('');
  const [savedLocations, setSavedLocations] = useState(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(SAVED_LOCATIONS_KEY) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  // Searchable option arrays (rendered via SearchableSelect — caps DOM to 30 items)
  const clientSelectOptions = useMemo(
    () => clients.map(c => ({
      value: c.id,
      label: c.name || 'Unnamed Client',
      sublabel: [c.gstin, c.state].filter(Boolean).join(' • '),
    })),
    [clients]
  );

  const vehicleSelectOptions = useMemo(
    () => vehicles.map(v => ({
      value: v.id,
      label: v.vehicle_number,
      sublabel: v.vehicle_type || 'Standard',
    })),
    [vehicles]
  );

  const locationSelectOptions = useMemo(() => {
    const set = new Set(savedLocations.map(s => String(s || '').trim()).filter(Boolean));
    for (let i = 0; i < trips.length; i++) {
      const t = trips[i];
      if (t.from_location) set.add(String(t.from_location).trim());
      if (t.to_location) set.add(String(t.to_location).trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b)).map(loc => ({ value: loc, label: loc }));
  }, [savedLocations, trips]);

  const handleSaveNewLocation = (locName) => {
    const clean = String(locName || '').trim();
    if (!clean) return;
    setSavedLocations(prev => {
      if (prev.some(l => l.toLowerCase() === clean.toLowerCase())) return prev;
      const next = [clean, ...prev];
      try {
        localStorage.setItem(SAVED_LOCATIONS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };
  const [showPostSaveModal, setShowPostSaveModal] = useState(false);
  const [showLRPrintModal, setShowLRPrintModal] = useState(false);

  const [formData, setFormData] = useState(() => {
    if (initialTrip) {
      return {
        load_id: initialTrip.lr_number || initialTrip.load_id || '',
        lorry_challan_number: initialTrip.lorry_challan_number || '',
        loading_date: initialTrip.loading_date || new Date().toISOString().split('T')[0],
        client_id: initialTrip.client_id || '',
        vehicle_id: initialTrip.vehicle_id || '',
        vehicle_type: initialTrip.vehicle_type || initialTrip.vehicle?.vehicle_type || '',
        from_location: initialTrip.from_location || '',
        to_location: initialTrip.to_location || '',
        consignor: initialTrip.consignor || '',
        consignee: initialTrip.consignee || '',
        invoice_no_ref: initialTrip.invoice_no_ref || initialTrip.invoice_number || '',
        invoice_number: initialTrip.invoice_number || initialTrip.invoice_no_ref || '',
        invoice_date_ref: initialTrip.invoice_date_ref || '',
        invoice_value: initialTrip.invoice_value ?? '',
        eway_bill_number: initialTrip.eway_bill_number || '',
        credit_bill_days: initialTrip.credit_bill_days ? String(initialTrip.credit_bill_days) : '',
        packages: initialTrip.packages || '',
        description: initialTrip.remarks || initialTrip.description || '',
        unit_type: initialTrip.unit_type || 'fixed',
        custom_unit: initialTrip.custom_unit || '',
        actual_weight: initialTrip.actual_weight ?? '',
        charged_weight: initialTrip.charged_weight ?? '',
        rate: initialTrip.rate ?? '',
        vehicle_rate: initialTrip.vehicle_rate ?? '',
        has_loading_unloading: initialTrip.has_loading_unloading || 'no',
        loading_unloading_amount: initialTrip.loading_unloading_amount ?? '',
        loading_unloading_company_amount: initialTrip.loading_unloading_company_amount ?? '',
        loading_unloading_lorry_amount: initialTrip.loading_unloading_lorry_amount ?? '',
        other_charges: Array.isArray(initialTrip.other_charges) ? initialTrip.other_charges : [],
        freight_amount: initialTrip.freight_amount ?? '',
        vehicle_freight: initialTrip.vehicle_freight ?? '',
        base_vehicle_freight: initialTrip.base_vehicle_freight ?? '',
      };
    }
    return {
      load_id: '',
      lorry_challan_number: '',
      loading_date: new Date().toISOString().split('T')[0],
      client_id: '',
      vehicle_id: '',
      vehicle_type: '',
      from_location: '',
      to_location: '',
      consignor: '',
      consignee: '',
      invoice_no_ref: '',
      invoice_number: '',
      invoice_date_ref: '',
      invoice_value: '',
      eway_bill_number: '',
      credit_bill_days: '',
      packages: '',
      description: '',
      unit_type: 'fixed', // 'fixed' default per user requirement
      custom_unit: '',
      actual_weight: '',
      charged_weight: '',
      rate: '',
      vehicle_rate: '',
      has_loading_unloading: 'no', // 'no' | 'yes'
      loading_unloading_amount: '',
      loading_unloading_company_amount: '',
      loading_unloading_lorry_amount: '',
      other_charges: [], // array of { id, name, type: 'add' | 'subtract', amount: '' } — adjusts Profit directly
      freight_amount: '',
      vehicle_freight: '',
      base_vehicle_freight: '',
    };
  });

  const [showVehicleModal, setShowVehicleModal] = useState(false);
  const [newVehicle, setNewVehicle] = useState({ vehicle_number: '', vehicle_type: '19FT-SA-IIMT', owner_name: '', owner_phone: '' });

  const [showClientModal, setShowClientModal] = useState(false);
  const [newClient, setNewClient] = useState({ name: '', gstin: '', pan: '', state: 'Tamil Nadu', address: '', phone: '' });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Current Unit Label
  const getUnitLabel = () => {
    if (formData.unit_type === 'custom') {
      return formData.custom_unit?.trim() || 'Custom';
    }
    if (formData.unit_type === 'fixed') return 'fixed';
    return 'MT';
  };

  const currentUnit = getUnitLabel();

  // Live Profit calculation (Client Freight - Lorry Hire + Company L&U - Lorry L&U + Profit Additions - Profit Subtractions)
  const freightAmt = parseFloat(formData.freight_amount) || 0;
  const vehicleAmt = parseFloat(formData.vehicle_freight) || 0;
  const companyLuNum = formData.has_loading_unloading === 'yes' ? (parseFloat(formData.loading_unloading_company_amount) || 0) : 0;
  const lorryLuNum = formData.has_loading_unloading === 'yes' ? (parseFloat(formData.loading_unloading_lorry_amount) || 0) : 0;
  const loadingDeductionNum = companyLuNum + lorryLuNum;

  let othersAddTotal = 0;
  let othersSubTotal = 0;
  if (Array.isArray(formData.other_charges)) {
    formData.other_charges.forEach(item => {
      const compAmt = parseFloat(item.company_amount !== undefined ? item.company_amount : item.amount) || 0;
      const lorryAmt = parseFloat(item.lorry_amount) || 0;
      if (item.type === 'add') {
        othersAddTotal += compAmt;
        othersSubTotal += lorryAmt;
      } else if (item.type === 'subtract') {
        othersSubTotal += compAmt;
        othersAddTotal += lorryAmt;
      }
    });
  }

  const baseMarginProfit = calculateProfit(freightAmt, vehicleAmt);
  const liveProfit = Math.round((baseMarginProfit + companyLuNum - lorryLuNum + othersAddTotal - othersSubTotal) * 100) / 100;
  const marginPercent = freightAmt > 0 ? ((liveProfit / freightAmt) * 100).toFixed(1) : 0;

  // Breakdown & Calculation Numbers
  const chargedNum = parseFloat(formData.charged_weight) || 0;
  const rateNum = parseFloat(formData.rate) || 0;
  const baseFreightNum = chargedNum > 0 && rateNum > 0 ? Math.round(chargedNum * rateNum * 100) / 100 : 0;

  // Client Freight: Purely base client freight (Charged Weight × Client Rate)
  const expectedFreight = baseFreightNum > 0 ? baseFreightNum : null;
  const isAutoComputedFreight = expectedFreight !== null && Math.abs(freightAmt - expectedFreight) < 0.01;

  // Lorry Vehicle Freight: Base Lorry only (L&U split & Profit adjustments apply directly to Profit)
  const lorryRateNum = parseFloat(formData.vehicle_rate) || 0;
  const baseLorryNum = (chargedNum > 0 && lorryRateNum > 0)
    ? Math.round(chargedNum * lorryRateNum * 100) / 100
    : (parseFloat(formData.base_vehicle_freight) || parseFloat(formData.vehicle_freight) || 0);

  const expectedVehicleFreight = baseLorryNum > 0 ? Math.max(0, Math.round(baseLorryNum * 100) / 100) : null;
  const isAutoComputedVehicleFreight = expectedVehicleFreight !== null && Math.abs(vehicleAmt - expectedVehicleFreight) < 0.01;

  // Central Calculation updater helper
  const updateCalculation = (updated) => {
    const charged = parseFloat(updated.charged_weight);
    const clientRate = parseFloat(updated.rate);

    // 1. Freight Amount (Client Billed)
    if (updated.unit_type === 'MT-fixed' || updated.unit_type === 'fixed') {
      if (!isNaN(clientRate) && clientRate > 0) {
        updated.freight_amount = clientRate.toString();
      }
    } else if (!isNaN(charged) && !isNaN(clientRate) && charged > 0 && clientRate > 0) {
      const clientBase = Math.round(charged * clientRate * 100) / 100;
      updated.freight_amount = clientBase.toString();
    }

    // 2. Base Lorry Freight: from Vehicle Rate × Charged Weight or existing base
    const lorryRate = parseFloat(updated.vehicle_rate);
    let baseLorry = 0;
    if (!isNaN(charged) && !isNaN(lorryRate) && charged > 0 && lorryRate > 0) {
      baseLorry = Math.round(charged * lorryRate * 100) / 100;
      updated.base_vehicle_freight = baseLorry.toString();
      updated.vehicle_freight = Math.max(0, baseLorry).toString();
    } else if (updated.base_vehicle_freight !== undefined && updated.base_vehicle_freight !== '') {
      baseLorry = parseFloat(updated.base_vehicle_freight) || 0;
    } else if (updated.vehicle_freight !== undefined && updated.vehicle_freight !== '') {
      baseLorry = parseFloat(updated.vehicle_freight) || 0;
      updated.base_vehicle_freight = baseLorry.toString();
    }

    // 3. Keep total L&U synced for backward compatibility
    if (updated.has_loading_unloading === 'yes') {
      const cAmt = parseFloat(updated.loading_unloading_company_amount) || 0;
      const lAmt = parseFloat(updated.loading_unloading_lorry_amount) || 0;
      updated.loading_unloading_amount = (cAmt + lAmt).toString();
    } else {
      updated.loading_unloading_amount = '0';
    }

    return updated;
  };

  // General field change
  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === 'vehicle_freight') {
      let netAdj = 0;
      if (formData.has_loading_unloading === 'yes') {
        netAdj += (parseFloat(formData.loading_unloading_amount) || 0);
      }
      if (Array.isArray(formData.other_charges)) {
        formData.other_charges.forEach(item => {
          const a = parseFloat(item.amount) || 0;
          if (item.type === 'add') netAdj += a;
          else if (item.type === 'subtract') netAdj -= a;
        });
      }
      const valNum = parseFloat(value) || 0;
      const base = Math.max(0, valNum - netAdj);
      setFormData(prev => ({
        ...prev,
        vehicle_freight: value,
        base_vehicle_freight: base.toString()
      }));
    } else {
      setFormData(prev => ({ ...prev, [name]: value }));
    }
  };

  // Smart Weights & Rates handler with automatic calculation
  const handleWeightRateChange = (field, value) => {
    setFormData(prev => {
      const updated = { ...prev, [field]: value };
      if (field === 'charged_weight') {
        updated.actual_weight = value;
      }
      return updateCalculation(updated);
    });
  };

  // Loading & Unloading Toggle (Yes / No)
  const handleLoadingUnloadingToggle = (value) => {
    setFormData(prev => {
      const updated = { ...prev, has_loading_unloading: value };
      return updateCalculation(updated);
    });
  };

  // Loading & Unloading Amount change (Deduction / Subtraction)
  const handleLoadingUnloadingAmount = (value) => {
    setFormData(prev => {
      const updated = { ...prev, loading_unloading_amount: value };
      return updateCalculation(updated);
    });
  };

  // Others: Add custom adjustment row
  const handleAddOtherCharge = () => {
    setFormData(prev => {
      const newItems = [
        ...(prev.other_charges || []),
        { id: 'charge_' + Date.now(), name: '', type: 'add', amount: '', company_amount: '', lorry_amount: '' }
      ];
      return { ...prev, other_charges: newItems };
    });
  };

  // Others: Update specific adjustment field (name, type, amount)
  const handleUpdateOtherCharge = (id, field, value) => {
    setFormData(prev => {
      const newItems = (prev.other_charges || []).map(item => {
        if (item.id === id) {
          return { ...item, [field]: value };
        }
        return item;
      });
      const updated = { ...prev, other_charges: newItems };
      return updateCalculation(updated);
    });
  };

  // Others: Remove adjustment row
  const handleRemoveOtherCharge = (id) => {
    setFormData(prev => {
      const newItems = (prev.other_charges || []).filter(item => item.id !== id);
      const updated = { ...prev, other_charges: newItems };
      return updateCalculation(updated);
    });
  };

  // Force recalculate helper
  const handleRecalculateFreight = () => {
    if (expectedFreight !== null) {
      setFormData(prev => ({ ...prev, freight_amount: expectedFreight.toString() }));
    }
  };

  const handleRecalculateVehicleFreight = () => {
    if (expectedVehicleFreight !== null) {
      setFormData(prev => ({ ...prev, vehicle_freight: expectedVehicleFreight.toString() }));
    }
  };

  const handleCreateVehicle = async (e) => {
    e.preventDefault();
    if (!newVehicle.vehicle_number.trim()) return;

    if (newVehicle.owner_phone && !isValidPhone(newVehicle.owner_phone)) {
      alert("Owner Phone must be strictly 10 digits. (Currently: " + cleanPhone(newVehicle.owner_phone).length + " digits)");
      return;
    }

    try {
      const saved = await onQuickAddVehicle({
        ...newVehicle,
        owner_phone: cleanPhone(newVehicle.owner_phone),
        vehicle_number: newVehicle.vehicle_number.trim().toUpperCase()
      });
      setFormData(prev => ({ ...prev, vehicle_id: saved.id }));
      setShowVehicleModal(false);
      setNewVehicle({ vehicle_number: '', vehicle_type: '19FT-SA-IIMT', owner_name: '', owner_phone: '' });
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreateClient = async (e) => {
    e.preventDefault();
    if (!newClient.name.trim()) return;

    if (newClient.phone && !isValidPhone(newClient.phone)) {
      alert("Client Contact Phone must be strictly 10 digits. (Currently: " + cleanPhone(newClient.phone).length + " digits)");
      return;
    }

    if (newClient.gstin && !isValidGSTIN(newClient.gstin)) {
      alert("Invalid GSTIN format. GSTIN must be 15 alphanumeric characters (e.g. 29AABCA7061K1ZH).");
      return;
    }

    if (newClient.pan && !isValidPAN(newClient.pan)) {
      alert("Invalid PAN format. PAN must be 10 characters (e.g. AABCA7061K).");
      return;
    }

    try {
      const saved = await onQuickAddClient({
        ...newClient,
        phone: cleanPhone(newClient.phone),
        gstin: cleanGSTIN(newClient.gstin),
        pan: cleanPAN(newClient.pan),
      });
      if (saved && saved.id) {
        setFormData(prev => ({ 
          ...prev, 
          client_id: saved.id,
          consignor: saved.name || prev.consignor 
        }));
      }
      setShowClientModal(false);
      setNewClient({ name: '', gstin: '', pan: '', state: 'TAMIL NADU', address: '', phone: '' });
    } catch (err) {
      console.error(err);
    }
  };

  const handleResetForNewEntry = () => {
    setFormData({
      load_id: '',
      loading_date: new Date().toISOString().split('T')[0],
      client_id: '',
      vehicle_id: '',
      from_location: '',
      to_location: '',
      consignor: '',
      consignee: '',
      invoice_no_ref: '',
      invoice_number: '',
      invoice_value: '',
      packages: '',
      description: 'Commercial Heavy Cargo',
      unit_type: 'fixed',
      custom_unit: '',
      lorry_challan_number: '',
      vehicle_type: '',
      invoice_date_ref: '',
      actual_weight: '',
      charged_weight: '',
      rate: '',
      vehicle_rate: '',
      has_loading_unloading: 'no',
      loading_unloading_amount: '',
      loading_unloading_company_amount: '',
      loading_unloading_lorry_amount: '',
      other_charges: [],
      freight_amount: '',
      vehicle_freight: '',
      base_vehicle_freight: '',
    });
    setErrorMsg('');
    setSuccessMsg('');
    setShowPostSaveModal(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    // Prevent duplicate LR numbers within the active operating firm (for Standard LR Entry)
    const enteredLr = formData.load_id?.trim();
    if (enteredLr && entryMode === 'lr') {
      const normalized = enteredLr.toLowerCase();
      const dup = trips.find(t =>
        (!isEditMode || t.id !== initialTrip.id) && (
          String(t.lr_number || '').trim().toLowerCase() === normalized ||
          String(t.load_id || '').trim().toLowerCase() === normalized
        )
      );
      if (dup) {
        const msg = `LR Number "${enteredLr}" already exists for ${dup.client?.name || dup.consignor || 'another trip'} (${dup.loading_date || 'saved'}). Duplicate LR numbers are not allowed.`;
        setErrorMsg(msg);
        setDuplicateLrModal({
          lrNumber: enteredLr,
          existingTrip: dup,
        });
        return;
      }
    }

    setIsSubmitting(true);
    try {
      // Auto-assign clean LR / Load ID if left empty
      const cleanLoadId = enteredLr || `${entryMode === 'local' ? 'LOC' : 'LR'}-${Math.floor(100000 + Math.random() * 900000)}`;

      if (formData.from_location?.trim()) handleSaveNewLocation(formData.from_location.trim());
      if (formData.to_location?.trim()) handleSaveNewLocation(formData.to_location.trim());

      const finalPackages = formData.packages?.trim() 
        ? formData.packages.trim() 
        : formData.charged_weight
        ? `${formData.charged_weight} ${currentUnit}`
        : 'Commercial Cargo';

      const selectedVehicle = vehicles.find(v => v.id === formData.vehicle_id);
      const effectiveVehicleType = formData.vehicle_type?.trim() || vehicleTypeDraft?.trim() || selectedVehicle?.vehicle_type || '';

      const tripPayload = {
        ...formData,
        ...(isEditMode ? { id: initialTrip.id, invoiced: initialTrip.invoiced, invoice_id: initialTrip.invoice_id } : {}),
        load_id: cleanLoadId,
        lr_number: cleanLoadId,
        lorry_challan_number: formData.lorry_challan_number?.trim() || '',
        vehicle_type: effectiveVehicleType,
        trip_category: entryMode,
        packages: finalPackages,
        from_location: formData.from_location?.trim() || 'BANGALORE',
        to_location: formData.to_location?.trim() || 'DESTINATION',
        actual_weight: Number(formData.charged_weight) || 0,
        charged_weight: Number(formData.charged_weight) || 0,
        freight_amount: freightAmt || 0,
        vehicle_freight: vehicleAmt || 0,
        profit: liveProfit || 0,
        status: isEditMode ? (initialTrip.status || 'booked') : 'booked',
        unit_type: formData.unit_type || 'fixed',
        custom_unit: formData.custom_unit || '',
        invoice_no_ref: formData.invoice_number || formData.invoice_no_ref || '',
        invoice_number: formData.invoice_number || formData.invoice_no_ref || '',
        invoice_date_ref: formData.invoice_date_ref || null,
        invoice_value: formData.invoice_value ? parseFloat(formData.invoice_value) : 0,
        eway_bill_number: formData.eway_bill_number?.trim() || '',
        credit_bill_days: formData.credit_bill_days ? parseInt(formData.credit_bill_days, 10) || 0 : 0,
        has_loading_unloading: formData.has_loading_unloading || 'no',
        loading_unloading_company_amount: formData.has_loading_unloading === 'yes' ? (parseFloat(formData.loading_unloading_company_amount) || 0) : 0,
        loading_unloading_lorry_amount: formData.has_loading_unloading === 'yes' ? (parseFloat(formData.loading_unloading_lorry_amount) || 0) : 0,
        loading_unloading_amount: formData.has_loading_unloading === 'yes' ? ((parseFloat(formData.loading_unloading_company_amount) || 0) + (parseFloat(formData.loading_unloading_lorry_amount) || 0)) : 0,
        other_charges: (formData.other_charges || []).filter(item =>
          (parseFloat(item.company_amount) || 0) > 0 ||
          (parseFloat(item.lorry_amount) || 0) > 0 ||
          (parseFloat(item.amount) || 0) > 0
        ),
      };

      let saved;
      if (entryMode === 'local') {
        const selectedClientObj = clients.find(c => c.id === formData.client_id);
        saved = localModulesDb.saveLocalTrip({
          ...tripPayload,
          trip_no: cleanLoadId,
          trip_date: formData.loading_date,
          client_name: selectedClientObj?.name || formData.consignor || 'Local Client',
          vehicle_number: selectedVehicle?.vehicle_number || '',
          company_gstin: companySettings?.gstin || '33GUPS2382N1ZF',
        });
        setSavedTripRecord(saved || tripPayload);
        setSuccessMsg(`Local Trip #${cleanLoadId} saved to Local Trips!`);
      } else {
        saved = await onSaveTrip(tripPayload);
        setSavedTripRecord(saved || tripPayload);
        setSuccessMsg(`LR #${cleanLoadId} booked and saved successfully!`);
      }
      setShowPostSaveModal(true);
    } catch (err) {
      console.error(err);
      setErrorMsg(err.message || 'Failed to save LR entry.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4 sm:space-y-6 animate-fade-in">
      {/* Top Header with Back to Dashboard & Logo */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 pb-2 border-b border-slate-200/70">
        <div className="flex items-center space-x-3 sm:space-x-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center space-x-2 text-xs sm:text-sm font-bold text-brand-navy hover:text-brand-navy-light px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-white border border-slate-200 shadow-sm hover:shadow transition"
          >
            <ArrowLeft className="w-4 h-4 text-brand-gold-dark" />
            <span>Back to Dashboard</span>
          </button>

          <div className="hidden md:flex items-center space-x-2.5 pl-3 border-l border-slate-200">
            <img src={logoImg} alt="Sree Vasavi Transport" className="h-8 w-auto object-contain" />
            <span className="text-xs font-black tracking-widest text-brand-navy uppercase">Sree Vasavi Transport</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Simple One-Click Toggle Button: LR Entry <-> Local Trip */}
          <div className="inline-flex items-center bg-slate-100 border border-slate-200 rounded-xl p-1 shadow-inner">
            <button
              type="button"
              onClick={() => setEntryMode('lr')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-black transition cursor-pointer ${
                entryMode === 'lr'
                  ? 'bg-brand-navy text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              LR Entry
            </button>
            <button
              type="button"
              onClick={() => setEntryMode('local')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-black transition cursor-pointer ${
                entryMode === 'local'
                  ? 'bg-brand-gold text-brand-navy shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Local Trip
            </button>
          </div>

          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('local-trips')}
              className="inline-flex items-center space-x-1.5 text-xs font-bold text-brand-navy bg-amber-50 hover:bg-amber-100 border border-amber-300 px-3.5 py-2 rounded-xl transition cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5 text-brand-gold-dark" />
              <span>View Local Trips</span>
            </button>
          )}
          <div className="text-left sm:text-right">
            <span className="text-[10px] font-black uppercase tracking-widest text-brand-gold-dark bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
              {entryMode === 'local' ? 'Local Operations' : 'LR Operations'}
            </span>
            <h2 className="text-base sm:text-lg font-black text-brand-navy font-display">
              {isEditMode
                ? (entryMode === 'local' ? 'Edit Local Trip' : `Edit LR #${initialTrip.lr_number || initialTrip.load_id}`)
                : (entryMode === 'local' ? 'New Local Trip Entry' : 'New LR Entry')}
            </h2>
          </div>
        </div>
      </div>

      {successMsg && (
        <div className="bg-emerald-50 border-l-4 border-brand-green p-4 rounded-r-2xl text-emerald-800 text-sm flex items-center justify-between shadow-sm">
          <div className="flex items-center space-x-2">
            <CheckCircle className="w-5 h-5 text-brand-green" />
            <span className="font-semibold">{successMsg}</span>
          </div>
          <button
            onClick={() => onBack()}
            className="text-xs font-bold text-emerald-900 underline hover:no-underline"
          >
            View on Status Board →
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="bg-rose-50 border-l-4 border-rose-500 p-4 rounded-r-2xl text-rose-800 text-sm flex items-center space-x-2 shadow-sm">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          <span className="font-semibold">{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Main Grid: Details + Live Profit Calculator Sidebar */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left 2 Columns: Core LR Form */}
          <div className="lg:col-span-2 space-y-6">
            {/* Section 1: Trip & Logistics Identification */}
            <div className="bg-white rounded-2xl p-6 shadow-soft border border-slate-200/80 space-y-4">
              <div className="flex items-center space-x-2 pb-3 border-b border-slate-100 text-slate-800 font-bold text-sm">
                <Truck className="w-4 h-4 text-brand-navy" />
                <span>LR & Vehicle Dispatch Details</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Load ID / LR No */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    {entryMode === 'local' ? 'Local Trip No' : 'LR NO'} <span className="text-[10px] text-slate-400 font-normal">(Auto-generated if blank)</span>
                  </label>
                  <input
                    type="text"
                    name="load_id"
                    placeholder={entryMode === 'local' ? 'e.g. LOC-1042' : 'e.g. LR-99214'}
                    value={formData.load_id}
                    onChange={handleChange}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white"
                  />
                </div>

                {/* Lorry Challan Number */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Lorry Challan No.
                  </label>
                  <input
                    type="text"
                    name="lorry_challan_number"
                    placeholder="e.g. LC-2026-084"
                    value={formData.lorry_challan_number}
                    onChange={handleChange}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white"
                  />
                </div>

                {/* Loading Date */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Loading Date
                  </label>
                  <input
                    type="date"
                    name="loading_date"
                    value={formData.loading_date}
                    onChange={handleChange}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white"
                  />
                </div>

                {/* Searchable Client Selector + Quick Add */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Client (Consignee Billed)
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowClientModal(true)}
                      className="inline-flex items-center space-x-1 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 hover:text-emerald-800 px-2.5 py-0.5 rounded-lg border border-emerald-200 shadow-xs transition cursor-pointer"
                      title="Add New Client"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Client</span>
                    </button>
                  </div>
                  <SearchableSelect
                    value={formData.client_id}
                    options={clientSelectOptions}
                    placeholder="Search client name or GSTIN..."
                    addNewLabel="Add New Client"
                    onAddNew={() => setShowClientModal(true)}
                    onChange={(selectedId) => {
                      const selectedClient = clients.find(c => c.id === selectedId);
                      setFormData(prev => ({
                        ...prev,
                        client_id: selectedId,
                        consignor: selectedClient ? selectedClient.name : prev.consignor,
                      }));
                    }}
                  />
                </div>

                {/* Searchable Vehicle Selector + Quick Add */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Vehicle Lorry
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowVehicleModal(true)}
                      className="text-xs text-brand-green hover:text-brand-green-dark font-bold flex items-center space-x-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add New</span>
                    </button>
                  </div>
                  <SearchableSelect
                    value={formData.vehicle_id}
                    options={vehicleSelectOptions}
                    placeholder="Search vehicle number..."
                    addNewLabel="Add New Vehicle"
                    onAddNew={() => setShowVehicleModal(true)}
                    onChange={(selectedId) => {
                      const veh = vehicles.find(v => v.id === selectedId);
                      const vType = veh?.vehicle_type || '';
                      setVehicleTypeDraft(vType);
                      setVehicleTypeSavedMsg('');
                      setFormData(prev => ({
                        ...prev,
                        vehicle_id: selectedId,
                        vehicle_type: vType,
                      }));
                    }}
                  />
                </div>

                {/* Vehicle Type + Direct Inline Editing */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Vehicle Type
                    </label>
                    {vehicleTypeSavedMsg && (
                      <span className="text-[10px] font-bold text-emerald-700">{vehicleTypeSavedMsg}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      list="svt-vehicle-types"
                      name="vehicle_type"
                      placeholder="e.g. PICKUP/DOST, 20FT, 32FT"
                      value={formData.vehicle_type || vehicleTypeDraft}
                      onChange={(e) => {
                        const val = e.target.value;
                        setVehicleTypeDraft(val);
                        setVehicleTypeSavedMsg('');
                        setFormData(prev => ({ ...prev, vehicle_type: val }));
                      }}
                      className="flex-1 min-w-0 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white"
                    />
                    <datalist id="svt-vehicle-types">
                      {VEHICLE_TYPE_PRESETS.map(tp => (
                        <option key={tp} value={tp} />
                      ))}
                    </datalist>
                    {formData.vehicle_id && onQuickAddVehicle && (
                      <button
                        type="button"
                        onClick={async () => {
                          const veh = vehicles.find(v => v.id === formData.vehicle_id);
                          const nextType = (formData.vehicle_type || vehicleTypeDraft || '').trim();
                          if (!veh || !nextType) return;
                          await onQuickAddVehicle({ ...veh, vehicle_type: nextType });
                          setVehicleTypeSavedMsg('Type Updated ✓');
                          setTimeout(() => setVehicleTypeSavedMsg(''), 3000);
                        }}
                        className="px-3 py-2.5 rounded-xl bg-brand-navy hover:bg-brand-navy-light text-white text-xs font-bold shrink-0 cursor-pointer"
                        title="Save updated type to Vehicle master"
                      >
                        Save
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Section 2: Route & Consignment */}
            <div className="bg-white rounded-2xl p-6 shadow-soft border border-slate-200/80 space-y-4">
              <div className="flex items-center space-x-2 pb-3 border-b border-slate-100 text-slate-800 font-bold text-sm">
                <MapPin className="w-4 h-4 text-brand-navy" />
                <span>Origin, Destination & Cargo Consignment</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    From Origin (Loading Point)
                  </label>
                  <SearchableSelect
                    name="from_location"
                    value={formData.from_location}
                    options={locationSelectOptions}
                    allowCustom={true}
                    placeholder="Search or add loading point..."
                    addNewLabel="Save Location"
                    onAddNew={handleSaveNewLocation}
                    onChange={(val) => setFormData(prev => ({ ...prev, from_location: val }))}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    To Destination (Unloading Point)
                  </label>
                  <SearchableSelect
                    name="to_location"
                    value={formData.to_location}
                    options={locationSelectOptions}
                    allowCustom={true}
                    placeholder="Search or add unloading point..."
                    addNewLabel="Save Location"
                    onAddNew={handleSaveNewLocation}
                    onChange={(val) => setFormData(prev => ({ ...prev, to_location: val }))}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Consignor
                  </label>
                  <input
                    type="text"
                    name="consignor"
                    placeholder="e.g. Ashirvad Pipes Pvt Ltd"
                    value={formData.consignor}
                    onChange={handleChange}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Consignee (Delivery Party)
                  </label>
                  <input
                    type="text"
                    name="consignee"
                    placeholder="e.g. Pavan Agencies / Local Depot"
                    value={formData.consignee}
                    onChange={handleChange}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Packages Count / Units
                  </label>
                  <input
                    type="text"
                    name="packages"
                    placeholder="e.g. 42 Bundles / 30 Boxes"
                    value={formData.packages}
                    onChange={handleChange}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Invoice No
                  </label>
                  <input
                    type="text"
                    name="invoice_number"
                    placeholder="e.g. SP/281/26-27"
                    value={formData.invoice_number || formData.invoice_no_ref || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFormData(prev => ({ ...prev, invoice_number: val, invoice_no_ref: val }));
                    }}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Invoice Date
                  </label>
                  <input
                    type="date"
                    name="invoice_date_ref"
                    value={formData.invoice_date_ref || ''}
                    onChange={handleChange}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Invoice Value (₹)
                  </label>
                  <input
                    type="number"
                    step="any"
                    name="invoice_value"
                    placeholder="e.g. 150000"
                    value={formData.invoice_value}
                    onChange={handleChange}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    E-Way Bill Number
                  </label>
                  <input
                    type="text"
                    name="eway_bill_number"
                    placeholder="e.g. 123456789012"
                    value={formData.eway_bill_number}
                    onChange={handleChange}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Credit Bill Days
                  </label>
                  <select
                    name="credit_bill_days"
                    value={formData.credit_bill_days}
                    onChange={handleChange}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white"
                  >
                    <option value="">Immediate / No Credit</option>
                    <option value="15">15 Days Credit</option>
                    <option value="30">30 Days Credit</option>
                    <option value="45">45 Days Credit</option>
                    <option value="60">60 Days Credit</option>
                    <option value="90">90 Days Credit</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Cargo Description
                  </label>
                  <input
                    type="text"
                    name="description"
                    placeholder="e.g. PVC Conduit Pipes, CPVC Fittings, SWR Pipes"
                    value={formData.description}
                    onChange={handleChange}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white"
                  />
                </div>
              </div>
            </div>

            {/* Section 3: Weights, Units & Pricing Specs */}
            <div className="bg-white rounded-2xl p-6 shadow-soft border border-slate-200/80 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 gap-2">
                <div className="flex items-center space-x-2 text-slate-800 font-bold text-sm">
                  <Package className="w-4 h-4 text-brand-navy" />
                  <span>Weights & Pricing Specs</span>
                </div>
                <span className="text-[11px] font-bold text-brand-gold-dark bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                  Auto-Calculates Client Freight
                </span>
              </div>

              {/* Billing Category / Unit Selector */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Billing Category / Unit of Measurement
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'MT', label: 'Metric Ton (MT)' },
                    { id: 'MT-fixed', label: 'MT - Fixed' },
                    { id: 'fixed', label: 'Fixed' },
                    { id: 'custom', label: 'Custom Unit...' },
                  ].map((unit) => (
                    <button
                      key={unit.id}
                      type="button"
                      onClick={() => setFormData(prev => {
                        const updated = {
                          ...prev,
                          unit_type: unit.id,
                          charged_weight: unit.id === 'fixed' ? '1' : (prev.charged_weight === '1' ? '' : prev.charged_weight),
                          actual_weight: unit.id === 'fixed' ? '1' : (prev.actual_weight === '1' ? '' : prev.actual_weight),
                        };
                        return updateCalculation(updated);
                      })}
                      className={`py-2.5 px-3 rounded-xl text-xs font-bold transition-all border text-center cursor-pointer ${
                        formData.unit_type === unit.id
                          ? 'bg-brand-navy text-white border-brand-navy shadow-sm ring-2 ring-brand-gold/50'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {unit.label}
                    </button>
                  ))}
                </div>

                {/* Custom Category Input if 'custom' is selected */}
                {formData.unit_type === 'custom' && (
                  <div className="mt-3 p-3.5 bg-amber-50/70 border border-amber-200 rounded-xl space-y-1 animate-fade-in">
                    <label className="block text-xs font-bold text-amber-900 uppercase tracking-wider">
                      Enter Custom Category / Unit Name
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Bundles, Pallets, Litres, Barrels, Drums, Pieces, Bales"
                      value={formData.custom_unit}
                      onChange={(e) => setFormData(prev => ({ ...prev, custom_unit: e.target.value }))}
                      className="w-full sm:w-96 px-3.5 py-2 bg-white border border-amber-300 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-navy"
                    />
                    <p className="text-[11px] text-amber-800">
                      All weight & rate labels below will automatically adapt to your custom unit.
                    </p>
                  </div>
                )}
              </div>

              {/* Quantities & Rates Inputs */}
              {formData.unit_type === 'fixed' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-1">
                  {/* 1. Client Fixed Rate */}
                  <div className="space-y-1">
                    <label className="block text-xs sm:text-sm font-bold text-brand-navy tracking-normal whitespace-normal">
                      Rate / fixed (₹)
                    </label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-500 font-bold text-sm">₹</span>
                      <input
                        type="number"
                        step="any"
                        name="rate"
                        placeholder="e.g. 50000"
                        value={formData.rate}
                        onChange={(e) => handleWeightRateChange('rate', e.target.value)}
                        className="w-full pl-8 pr-3.5 py-2.5 bg-slate-50 border border-slate-300 focus:border-brand-navy rounded-xl text-base font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white transition shadow-xs"
                      />
                    </div>
                    <p className="text-xs text-slate-500 font-medium">Charged to client / consignee</p>
                  </div>

                  {/* 2. Vehicle Fixed Rate (Optional) */}
                  <div className="space-y-1">
                    <label className="block text-xs sm:text-sm font-bold text-slate-800 tracking-normal whitespace-normal">
                      Lorry Rate / fixed (₹) <span className="text-xs font-normal text-slate-400">(Optional)</span>
                    </label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-500 font-bold text-sm">₹</span>
                      <input
                        type="number"
                        step="any"
                        name="vehicle_rate"
                        placeholder="Optional"
                        value={formData.vehicle_rate}
                        onChange={(e) => handleWeightRateChange('vehicle_rate', e.target.value)}
                        className="w-full pl-8 pr-3.5 py-2.5 bg-slate-50 border border-slate-300 focus:border-brand-navy rounded-xl text-base font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white transition shadow-xs"
                      />
                    </div>
                    <p className="text-xs text-slate-500 font-medium">Optional rate paid to vehicle</p>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-1">
                  {/* 1. Charged Weight / Quantity */}
                  <div className="space-y-1">
                    <label className="block text-xs sm:text-sm font-bold text-brand-navy tracking-normal whitespace-normal">
                      Charged Weight ({currentUnit})
                    </label>
                    <input
                      type="number"
                      step="any"
                      name="charged_weight"
                      placeholder="e.g. 10.5"
                      value={formData.charged_weight}
                      onChange={(e) => handleWeightRateChange('charged_weight', e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 focus:border-brand-navy rounded-xl text-base font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white transition shadow-xs"
                    />
                    <p className="text-xs text-slate-500 font-medium">Basis for billing calculation</p>
                  </div>

                  {/* 2. Client Rate per Unit */}
                  <div className="space-y-1">
                    <label className="block text-xs sm:text-sm font-bold text-slate-800 tracking-normal whitespace-normal">
                      {formData.unit_type === 'MT-fixed' ? 'Rate (₹)' : `Rate per ${currentUnit} (₹)`}
                    </label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-500 font-bold text-sm">₹</span>
                      <input
                        type="number"
                        step="any"
                        name="rate"
                        placeholder="e.g. 50000"
                        value={formData.rate}
                        onChange={(e) => handleWeightRateChange('rate', e.target.value)}
                        className="w-full pl-8 pr-3.5 py-2.5 bg-slate-50 border border-slate-300 focus:border-brand-navy rounded-xl text-base font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white transition shadow-xs"
                      />
                    </div>
                    <p className="text-xs text-slate-500 font-medium">Charged to client / consignee</p>
                  </div>

                  {/* 3. Vehicle / Lorry Rate per Unit (Optional) */}
                  <div className="space-y-1">
                    <label className="block text-xs sm:text-sm font-bold text-slate-800 tracking-normal whitespace-normal">
                      {formData.unit_type === 'MT-fixed' ? 'Lorry Rate (₹)' : `Lorry Rate / ${currentUnit} (₹)`} <span className="text-xs font-normal text-slate-400">(Optional)</span>
                    </label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-500 font-bold text-sm">₹</span>
                      <input
                        type="number"
                        step="any"
                        name="vehicle_rate"
                        placeholder="Optional"
                        value={formData.vehicle_rate}
                        onChange={(e) => handleWeightRateChange('vehicle_rate', e.target.value)}
                        className="w-full pl-8 pr-3.5 py-2.5 bg-slate-50 border border-slate-300 focus:border-brand-navy rounded-xl text-base font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white transition shadow-xs"
                      />
                    </div>
                    <p className="text-xs text-slate-500 font-medium">Optional rate paid to vehicle</p>
                  </div>
                </div>
              )}

              {/* --- Loading & Unloading Charges Section (Split: Company Profit vs Lorry Share) --- */}
              <div className="pt-4 border-t border-slate-100">
                <div className="bg-slate-50/90 rounded-xl p-4 border border-slate-200 space-y-3 shadow-2xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                        Loading & Unloading Option (Split: Company vs Lorry)
                      </h4>
                      <p className="text-[11px] text-slate-500 font-normal">
                        Double-entry split: enter separately how much goes to Company Profit (+) and how much goes to Lorry Profit/Hire (&minus;).
                      </p>
                    </div>
                    {formData.has_loading_unloading === 'yes' && (
                      <span className="text-[10px] font-bold text-brand-navy bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md shrink-0">
                        Total Split: ₹{(companyLuNum + lorryLuNum).toLocaleString('en-IN')}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start pt-1">
                    {/* Yes/No Dropdown */}
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Loading & Unloading Charges?
                      </label>
                      <select
                        value={formData.has_loading_unloading}
                        onChange={(e) => handleLoadingUnloadingToggle(e.target.value)}
                        className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-bold border transition shadow-xs focus:outline-none focus:ring-2 focus:ring-brand-navy ${
                          formData.has_loading_unloading === 'yes'
                            ? 'bg-brand-navy text-white border-brand-navy'
                            : 'bg-white text-slate-800 border-slate-300 hover:border-slate-400'
                        }`}
                      >
                        <option value="no" className="bg-white text-slate-900 font-normal">No — Not Applicable</option>
                        <option value="yes" className="bg-white text-slate-900 font-bold">Yes — Split Between Company &amp; Lorry</option>
                      </select>
                    </div>

                    {formData.has_loading_unloading === 'yes' && (
                      <>
                        {/* Company Share (adds to Company Profit) */}
                        <div className="animate-fade-in">
                          <label className="block text-xs font-bold text-emerald-900 mb-1.5">
                            Company Share — Profit (+) (₹)
                          </label>
                          <div className="relative">
                            <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-emerald-600 font-bold text-xs">+ ₹</span>
                            <input
                              type="number"
                              step="any"
                              placeholder="e.g. 300"
                              value={formData.loading_unloading_company_amount}
                              onChange={(e) =>
                                setFormData(prev => updateCalculation({ ...prev, loading_unloading_company_amount: e.target.value }))
                              }
                              className="w-full pl-9 pr-3 py-2.5 bg-white border border-emerald-300 focus:border-emerald-500 rounded-xl text-sm font-bold text-emerald-950 focus:outline-none focus:ring-2 focus:ring-emerald-400 transition shadow-xs"
                            />
                          </div>
                          <p className="text-[10px] text-emerald-700 font-medium mt-1">
                            Added to Company Profit (saved separately)
                          </p>
                        </div>

                        {/* Lorry Share (deducted from Profit / goes to Lorry) */}
                        <div className="animate-fade-in">
                          <label className="block text-xs font-bold text-rose-900 mb-1.5">
                            Lorry Share — Lorry Profit (&minus;) (₹)
                          </label>
                          <div className="relative">
                            <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-rose-500 font-bold text-xs">&minus; ₹</span>
                            <input
                              type="number"
                              step="any"
                              placeholder="e.g. 200"
                              value={formData.loading_unloading_lorry_amount}
                              onChange={(e) =>
                                setFormData(prev => updateCalculation({ ...prev, loading_unloading_lorry_amount: e.target.value }))
                              }
                              className="w-full pl-9 pr-3 py-2.5 bg-white border border-rose-300 focus:border-rose-500 rounded-xl text-sm font-bold text-rose-950 focus:outline-none focus:ring-2 focus:ring-rose-400 transition shadow-xs"
                            />
                          </div>
                          <p className="text-[10px] text-rose-700 font-medium mt-1">
                            Allocated to Lorry side (saved separately)
                          </p>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* --- Others / Simple Profit Additions & Subtractions Section --- */}
              <div className="pt-2 border-t border-slate-100 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                      Profit Adjustments (Add / Subtract to Profit)
                    </h4>
                    <p className="text-[11px] text-slate-500 font-normal">
                      Simply add (+) to profit or subtract (&minus;) from profit (e.g. Commission, Halting, Toll, Mamool, Discount).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddOtherCharge}
                    className="inline-flex items-center space-x-1.5 text-xs font-bold text-brand-navy bg-amber-50 hover:bg-amber-100 border border-amber-300 px-3 py-1.5 rounded-xl transition shadow-xs self-start sm:self-auto cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-brand-navy" />
                    <span>+ Add Profit Adjustment</span>
                  </button>
                </div>

                {formData.other_charges && formData.other_charges.length > 0 ? (
                  <div className="space-y-2.5">
                    {formData.other_charges.map((item, idx) => (
                      <div key={item.id} className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex flex-col md:flex-row items-stretch md:items-center gap-3 animate-fade-in shadow-2xs">
                        {/* Item Description */}
                        <div className="flex-1">
                          <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wide mb-1">
                            Adjustment Reason #{idx + 1}
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. Commission, Halting, Toll, Mamool"
                            value={item.name}
                            onChange={(e) => handleUpdateOtherCharge(item.id, 'name', e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-navy"
                          />
                        </div>

                        {/* Action: Add (+) or Subtract (-) */}
                        <div className="w-full md:w-52">
                          <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wide mb-1">
                            Effect on Profit
                          </label>
                          <select
                            value={item.type}
                            onChange={(e) => handleUpdateOtherCharge(item.id, 'type', e.target.value)}
                            className={`w-full px-3 py-2 rounded-lg text-xs font-bold border focus:outline-none focus:ring-2 focus:ring-brand-navy ${
                              item.type === 'add'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                : 'bg-rose-50 text-rose-800 border-rose-300'
                            }`}
                          >
                            <option value="add" className="bg-white text-emerald-800 font-bold">+ Add to Profit (+)</option>
                            <option value="subtract" className="bg-white text-rose-800 font-bold">&minus; Subtract from Profit (&minus;)</option>
                          </select>
                        </div>

                        {/* Company Share Split */}
                        <div className="w-full md:w-36">
                          <label className="block text-[10px] font-bold text-emerald-800 uppercase tracking-wide mb-1">
                            Company Split (₹)
                          </label>
                          <div className="relative">
                            <span className="absolute inset-y-0 left-0 pl-2.5 flex items-center text-emerald-600 font-bold text-xs">
                              {item.type === 'add' ? '+' : '−'} ₹
                            </span>
                            <input
                              type="number"
                              step="any"
                              placeholder="0.00"
                              value={item.company_amount !== undefined ? item.company_amount : item.amount}
                              onChange={(e) => handleUpdateOtherCharge(item.id, 'company_amount', e.target.value)}
                              className="w-full pl-8 pr-3 py-2 bg-white border border-emerald-300 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                            />
                          </div>
                        </div>

                        {/* Lorry Share Split */}
                        <div className="w-full md:w-36">
                          <label className="block text-[10px] font-bold text-rose-800 uppercase tracking-wide mb-1">
                            Lorry Split (₹)
                          </label>
                          <div className="relative">
                            <span className="absolute inset-y-0 left-0 pl-2.5 flex items-center text-rose-500 font-bold text-xs">
                              ₹
                            </span>
                            <input
                              type="number"
                              step="any"
                              placeholder="0.00"
                              value={item.lorry_amount || ''}
                              onChange={(e) => handleUpdateOtherCharge(item.id, 'lorry_amount', e.target.value)}
                              className="w-full pl-7 pr-3 py-2 bg-white border border-rose-300 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-400"
                            />
                          </div>
                        </div>

                        {/* Delete button */}
                        <div className="pt-2 md:pt-4 flex justify-end">
                          <button
                            type="button"
                            title="Remove this adjustment"
                            onClick={() => handleRemoveOtherCharge(item.id)}
                            className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-3 bg-slate-50/60 border border-dashed border-slate-200 rounded-xl text-center">
                    <p className="text-xs text-slate-500">
                      No profit adjustments added. Click <strong className="text-brand-navy">+ Add Profit Adjustment</strong> to add or subtract from profit.
                    </p>
                  </div>
                )}
              </div>

              {/* Real-time Calculation Equation Preview Banner */}
              {(baseFreightNum > 0 || baseLorryNum > 0) && (
                <div className="p-3.5 bg-gradient-to-r from-emerald-50 via-teal-50 to-blue-50 border border-emerald-200 rounded-xl space-y-2 text-xs text-emerald-950 animate-fade-in shadow-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center space-x-2">
                      <span className="px-2 py-0.5 bg-brand-navy text-white rounded font-bold text-[10px] uppercase tracking-wider">
                        ⚡ Pricing Breakdown
                      </span>
                      <span className="font-semibold">
                        Client Freight: <strong className="font-mono">{chargedNum.toLocaleString('en-IN')} {currentUnit} &times; ₹{rateNum.toLocaleString('en-IN')} = ₹{baseFreightNum.toLocaleString('en-IN')}</strong>
                      </span>
                    </div>
                    <span className="text-[11px] font-bold text-emerald-800 bg-white px-2.5 py-0.5 rounded-md border border-emerald-200 shrink-0 shadow-2xs">
                      Vehicle Lorry Freight: <strong className="font-mono text-sm text-brand-navy">₹{Number(formData.vehicle_freight || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
                    </span>
                  </div>

                  {/* Itemized math if deductions or additions exist on vehicle freight */}
                  {(loadingDeductionNum > 0 || othersAddTotal > 0 || othersSubTotal > 0) && (
                    <div className="pt-2 border-t border-emerald-200/70 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-700">
                      <span className="font-bold text-slate-900">Vehicle Adjustments:</span>
                      <span className="font-mono">₹{baseLorryNum.toLocaleString('en-IN')} (Base Lorry)</span>
                      {loadingDeductionNum > 0 && (
                        <span className="font-mono text-rose-700 font-semibold">&minus; ₹{loadingDeductionNum.toLocaleString('en-IN')} (Loading/Unloading)</span>
                      )}
                      {othersAddTotal > 0 && (
                        <span className="font-mono text-emerald-700 font-semibold">+ ₹{othersAddTotal.toLocaleString('en-IN')} (Other Added)</span>
                      )}
                      {othersSubTotal > 0 && (
                        <span className="font-mono text-rose-700 font-semibold">&minus; ₹{othersSubTotal.toLocaleString('en-IN')} (Other Deductions)</span>
                      )}
                      <span className="font-bold text-brand-navy">= Total Lorry ₹{Number(formData.vehicle_freight || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Prominent Money & Live Profit Calculation Card */}
          <div className="space-y-6">
            <div className="bg-white rounded-2xl p-6 shadow-soft border border-slate-200/80 space-y-6 sticky top-6">
              <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center space-x-2 text-slate-800 font-bold text-sm">
                  <DollarSign className="w-4 h-4 text-brand-green" />
                  <span>Freight & Profit Engine</span>
                </div>
                <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-brand-navy text-white">
                  Live Computed
                </span>
              </div>

              {/* Input 1: Freight Amount (Client) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Freight Amount (Client Billed)
                  </label>
                  {baseFreightNum > 0 && (
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                      ⚡ Rate: {chargedNum} {currentUnit} &times; ₹{rateNum}
                    </span>
                  )}
                </div>

                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-500 font-bold">₹</span>
                  <input
                    type="number"
                    step="0.01"
                    name="freight_amount"
                    placeholder="0.00"
                    value={formData.freight_amount}
                    onChange={handleChange}
                    className="w-full pl-8 pr-3.5 py-3 bg-slate-50 border border-slate-200 rounded-xl text-lg font-black text-brand-navy focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white"
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-1 font-medium">Billed to client based on {currentUnit} rate.</p>
              </div>

              {/* Input 2: Vehicle Freight (Lorry Owner) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Vehicle Freight (Lorry Paid)
                  </label>
                  {isAutoComputedVehicleFreight ? (
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                      ⚡ Adjusted Synced
                    </span>
                  ) : expectedVehicleFreight !== null ? (
                    <button
                      type="button"
                      onClick={handleRecalculateVehicleFreight}
                      className="text-[10px] font-bold text-brand-navy hover:underline flex items-center space-x-1"
                    >
                      <span>&#x21bb; Sync to ₹{expectedVehicleFreight.toLocaleString('en-IN')}</span>
                    </button>
                  ) : null}
                </div>

                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-500 font-bold">₹</span>
                  <input
                    type="number"
                    step="0.01"
                    name="vehicle_freight"
                    placeholder="0.00"
                    value={formData.vehicle_freight}
                    onChange={handleChange}
                    className="w-full pl-8 pr-3.5 py-3 bg-slate-50 border border-slate-200 rounded-xl text-lg font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white"
                  />
                </div>

                {/* Overall Calculation Summary Card for Vehicle Freight */}
                {(baseLorryNum > 0 || othersAddTotal > 0 || othersSubTotal > 0 || loadingDeductionNum > 0) && (
                  <div className="mt-2.5 text-[11px] text-slate-600 space-y-1 bg-slate-50/90 p-3 rounded-xl border border-slate-200">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Base Lorry Hire:</span>
                      <span className="font-mono font-semibold">₹{baseLorryNum.toLocaleString('en-IN')}</span>
                    </div>
                    {formData.has_loading_unloading === 'yes' && loadingDeductionNum > 0 && (
                      <div className="flex justify-between text-rose-600 font-medium">
                        <span>Loading & Unloading:</span>
                        <span className="font-mono">&minus; ₹{loadingDeductionNum.toLocaleString('en-IN')}</span>
                      </div>
                    )}
                    {othersAddTotal > 0 && (
                      <div className="flex justify-between text-emerald-600 font-medium">
                        <span>Other Additions (Toll/Halting/etc):</span>
                        <span className="font-mono">+ ₹{othersAddTotal.toLocaleString('en-IN')}</span>
                      </div>
                    )}
                    {othersSubTotal > 0 && (
                      <div className="flex justify-between text-rose-600 font-medium">
                        <span>Other Deductions (Advance/etc):</span>
                        <span className="font-mono">&minus; ₹{othersSubTotal.toLocaleString('en-IN')}</span>
                      </div>
                    )}
                    <div className="flex justify-between font-bold text-brand-navy border-t border-slate-200/90 pt-1.5 mt-1">
                      <span>Total Lorry Paid:</span>
                      <span className="font-mono">₹{Number(formData.vehicle_freight || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* LIVE COMPUTED PROFIT DISPLAY CARD */}
              <div
                className={`rounded-2xl p-5 border transition-all duration-300 ${
                  liveProfit >= 0
                    ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider">
                    Computed Net Profit
                  </span>
                  {liveProfit >= 0 ? (
                    <div className="flex items-center space-x-1 text-xs font-bold text-brand-green">
                      <TrendingUp className="w-4 h-4" />
                      <span>+{marginPercent}% Margin</span>
                    </div>
                  ) : (
                    <div className="flex items-center space-x-1 text-xs font-bold text-rose-600">
                      <TrendingDown className="w-4 h-4" />
                      <span>Loss Warning</span>
                    </div>
                  )}
                </div>

                <div className="mt-2 text-3xl font-black font-display tracking-tight">
                  {liveProfit >= 0 ? '+' : ''}₹{liveProfit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </div>

                <p className="text-[11px] mt-2 opacity-80 font-medium">
                  Formula: <span className="font-mono font-bold">Client Freight (₹{freightAmt.toLocaleString('en-IN')}) &minus; Vehicle Freight (₹{vehicleAmt.toLocaleString('en-IN')}) = ₹{liveProfit.toLocaleString('en-IN')}</span>
                </p>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3.5 px-4 bg-brand-navy hover:bg-brand-navy-light text-white font-bold rounded-xl shadow-lg hover:shadow-xl transition duration-200 flex items-center justify-center space-x-2 disabled:opacity-50 cursor-pointer active:scale-98"
              >
                <Save className="w-5 h-5 text-brand-gold" />
                <span>{isSubmitting ? 'Saving LR...' : 'Confirm & Save LR'}</span>
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* QUICK ADD VEHICLE MODAL */}
      {showVehicleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl p-4 sm:p-6 max-w-md w-full shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold text-slate-900 mb-4 font-display">Add New Vehicle to Fleet</h3>
            <form onSubmit={handleCreateVehicle} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Vehicle Registration #</label>
                <input
                  type="text"
                  placeholder="e.g. KA01AB5401 or TN70AP3051"
                  value={newVehicle.vehicle_number}
                  onChange={(e) => setNewVehicle(v => ({ ...v, vehicle_number: e.target.value.toUpperCase() }))}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Vehicle Body Type</label>
                <input
                  type="text"
                  placeholder="e.g. 19FT-SA-IIMT, 22FT-TB-10MT, 14FT-LCV-4 MT"
                  value={newVehicle.vehicle_type}
                  onChange={(e) => setNewVehicle(v => ({ ...v, vehicle_type: e.target.value }))}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Owner Name</label>
                  <input
                    type="text"
                    value={newVehicle.owner_name}
                    onChange={(e) => setNewVehicle(v => ({ ...v, owner_name: e.target.value }))}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-700 uppercase">Owner Phone (10 Digits)</label>
                    <span className={"text-[10px] font-mono font-bold " + (newVehicle.owner_phone.length === 10 ? "text-emerald-600" : "text-slate-400")}>
                      {newVehicle.owner_phone.length}/10
                    </span>
                  </div>
                  <input
                    type="tel"
                    maxLength={10}
                    placeholder="e.g. 9845012345"
                    value={newVehicle.owner_phone}
                    onChange={(e) => setNewVehicle(v => ({ ...v, owner_phone: cleanPhone(e.target.value) }))}
                    className={"w-full px-3.5 py-2 border rounded-xl text-sm font-mono " + (newVehicle.owner_phone && newVehicle.owner_phone.length === 10 ? "border-emerald-400" : "border-slate-200")}
                  />
                  {newVehicle.owner_phone && (
                    <p className={"text-[10px] mt-0.5 font-medium " + (newVehicle.owner_phone.length === 10 ? "text-emerald-600 font-bold" : "text-slate-400")}>
                      {newVehicle.owner_phone.length === 10 ? "✓ 10-Digit Mobile Number" : "Must be strictly 10 digits"}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowVehicleModal(false)}
                  className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-bold bg-brand-green hover:bg-brand-green-dark text-white rounded-xl"
                >
                  Save Vehicle
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QUICK ADD CLIENT MODAL */}
      {showClientModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl p-4 sm:p-6 max-w-md w-full shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold text-slate-900 mb-4 font-display">Add New Client (Consignee Billed)</h3>
            <form onSubmit={handleCreateClient} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Company / Legal Name</label>
                <input
                  type="text"
                  placeholder="e.g. Ashirvad Pipes Pvt Ltd"
                  value={newClient.name}
                  onChange={(e) => setNewClient(c => ({ ...c, name: e.target.value }))}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm font-semibold focus:outline-none focus:border-brand-navy"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-700 uppercase">GSTIN (15 Chars)</label>
                    <span className={"text-[10px] font-mono font-bold " + (newClient.gstin.length === 15 ? (isValidGSTIN(newClient.gstin) ? "text-emerald-600" : "text-rose-500") : "text-slate-400")}>
                      {newClient.gstin.length}/15
                    </span>
                  </div>
                  <input
                    type="text"
                    maxLength={15}
                    placeholder="e.g. 29AABCA7061K1ZH"
                    value={newClient.gstin}
                    onChange={(e) => {
                      const gstin = cleanGSTIN(e.target.value);
                      const pan = gstin.length >= 12 ? extractPanFromGSTIN(gstin) : newClient.pan;
                      setNewClient(c => ({ ...c, gstin, pan }));
                    }}
                    className={"w-full px-3.5 py-2 border rounded-xl text-sm font-mono " + (newClient.gstin && !isValidGSTIN(newClient.gstin) && newClient.gstin.length === 15 ? "border-rose-400 bg-rose-50/20" : "border-slate-200")}
                  />
                  {newClient.gstin && (
                    <p className={"text-[10px] mt-0.5 font-medium " + (isValidGSTIN(newClient.gstin) ? "text-emerald-600 font-bold" : "text-slate-400")}>
                      {isValidGSTIN(newClient.gstin) ? "✓ Valid GSTIN Format" : "15-char standard GSTIN format"}
                    </p>
                  )}
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-700 uppercase">PAN (10 Chars)</label>
                    <span className={"text-[10px] font-mono font-bold " + (newClient.pan.length === 10 ? (isValidPAN(newClient.pan) ? "text-emerald-600" : "text-rose-500") : "text-slate-400")}>
                      {newClient.pan.length}/10
                    </span>
                  </div>
                  <input
                    type="text"
                    maxLength={10}
                    placeholder="e.g. AABCA7061K"
                    value={newClient.pan}
                    onChange={(e) => setNewClient(c => ({ ...c, pan: cleanPAN(e.target.value) }))}
                    className={"w-full px-3.5 py-2 border rounded-xl text-sm font-mono " + (newClient.pan && !isValidPAN(newClient.pan) && newClient.pan.length === 10 ? "border-rose-400 bg-rose-50/20" : "border-slate-200")}
                  />
                  {newClient.pan && (
                    <p className={"text-[10px] mt-0.5 font-medium " + (isValidPAN(newClient.pan) ? "text-emerald-600 font-bold" : "text-slate-400")}>
                      {isValidPAN(newClient.pan) ? "✓ Valid PAN Format" : "10-char PAN format (e.g. AABCA7061K)"}
                    </p>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-700 uppercase">Contact Phone (10 Digits)</label>
                    <span className={"text-[10px] font-mono font-bold " + (newClient.phone.length === 10 ? "text-emerald-600" : "text-slate-400")}>
                      {newClient.phone.length}/10
                    </span>
                  </div>
                  <input
                    type="tel"
                    maxLength={10}
                    placeholder="e.g. 9944121306"
                    value={newClient.phone}
                    onChange={(e) => setNewClient(c => ({ ...c, phone: cleanPhone(e.target.value) }))}
                    className={"w-full px-3.5 py-2 border rounded-xl text-sm font-mono " + (newClient.phone && newClient.phone.length === 10 ? "border-emerald-400" : "border-slate-200")}
                  />
                  {newClient.phone && (
                    <p className={"text-[10px] mt-0.5 font-medium " + (newClient.phone.length === 10 ? "text-emerald-600 font-bold" : "text-slate-400")}>
                      {newClient.phone.length === 10 ? "✓ 10-Digit Mobile Number" : "Must be strictly 10 digits"}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Registered State</label>
                  <select
                    value={newClient.state}
                    onChange={(e) => setNewClient(c => ({ ...c, state: e.target.value }))}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm bg-white"
                  >
                    <option value="">-- Select State --</option>
                    {INDIAN_STATES.map(s => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Registered Billing Address</label>
                <textarea
                  rows="2"
                  placeholder="Plot / Sy No, Industrial Area, City"
                  value={newClient.address}
                  onChange={(e) => setNewClient(c => ({ ...c, address: e.target.value }))}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm"
                />
              </div>
              <div className="flex justify-end space-x-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowClientModal(false)}
                  className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-bold bg-brand-green hover:bg-brand-green-dark text-white rounded-xl shadow-xs"
                >
                  Save & Select Client
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* POST-SAVE SUCCESS MODAL WITH 3 ACTIONS: View in Status Board, Print, New Entry */}
      {showPostSaveModal && savedTripRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-fade-in">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl border border-slate-200 text-center space-y-5 animate-scale-up">
            <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-sm">
              <CheckCircle className="w-9 h-9" />
            </div>
            
            <div className="space-y-1.5">
              <h3 className="text-xl font-black text-slate-900 font-display">
                LR Booked & Saved!
              </h3>
              <p className="text-xs text-slate-500 font-medium">
                Consignment Note <span className="font-mono font-bold text-brand-navy">#{savedTripRecord.lr_number || savedTripRecord.load_id}</span> has been registered successfully.
              </p>
            </div>

            <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200/80 text-xs text-left space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-500">Route:</span>
                <span className="font-bold text-slate-800">{savedTripRecord.from_location} ➔ {savedTripRecord.to_location}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Client Freight:</span>
                <span className="font-black text-brand-navy">₹{Number(savedTripRecord.freight_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Status:</span>
                <span className="font-bold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-md text-[10px] border border-amber-200">
                  Booked
                </span>
              </div>
            </div>

            {/* The 3 User-Requested Action Buttons */}
            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowPostSaveModal(false);
                  if (onNavigateToStatusBoard) onNavigateToStatusBoard();
                  else if (onNavigate) onNavigate('status-board');
                  else onBack();
                }}
                className="w-full py-3 px-4 rounded-xl bg-brand-navy hover:bg-brand-navy-light text-white text-xs sm:text-sm font-bold shadow-md hover:shadow-lg transition flex items-center justify-center space-x-2 cursor-pointer active:scale-98"
              >
                <span>View in Status Board</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowLRPrintModal(true);
                }}
                className="w-full py-3 px-4 rounded-xl bg-brand-gold hover:bg-brand-gold-dark text-brand-navy text-xs sm:text-sm font-black shadow-sm transition flex items-center justify-center space-x-2 cursor-pointer active:scale-98"
              >
                <Printer className="w-4 h-4" />
                <span>Print LR (Consignment Note)</span>
              </button>

              <button
                type="button"
                onClick={handleResetForNewEntry}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition flex items-center justify-center space-x-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>New LR Entry</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Duplicate LR Error Popup Modal */}
      {duplicateLrModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-fade-in">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-rose-200 space-y-4">
            <div className="flex items-center space-x-3 text-rose-700">
              <div className="p-2.5 rounded-2xl bg-rose-100">
                <AlertCircle className="w-6 h-6 text-rose-600" />
              </div>
              <div>
                <h3 className="text-base font-black text-rose-900 font-display">Duplicate LR Number Not Allowed</h3>
                <p className="text-xs text-rose-700">LR #{duplicateLrModal.lrNumber} is already registered</p>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-200 text-xs text-slate-700 space-y-1">
              <p><strong>Client:</strong> {duplicateLrModal.existingTrip?.client?.name || duplicateLrModal.existingTrip?.consignor || '—'}</p>
              <p><strong>Date:</strong> {duplicateLrModal.existingTrip?.loading_date || '—'}</p>
              <p><strong>Route:</strong> {duplicateLrModal.existingTrip?.from_location || '—'} → {duplicateLrModal.existingTrip?.to_location || '—'}</p>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setDuplicateLrModal(null)}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                OK, Change LR Number
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PRINTABLE LR MODAL */}
      {showLRPrintModal && savedTripRecord && (
        <LRPrintModal
          isOpen={showLRPrintModal}
          onClose={() => setShowLRPrintModal(false)}
          trip={savedTripRecord}
          client={clients.find(c => c.id === savedTripRecord.client_id)}
          vehicle={vehicles.find(v => v.id === savedTripRecord.vehicle_id)}
          companySettings={companySettings}
        />
      )}
    </div>
  );
}
