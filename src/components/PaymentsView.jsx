import React, { useState, useMemo } from "react";
import { 
  ArrowLeft, Search, CreditCard, Banknote, CheckCircle2, AlertCircle, Clock, 
  Plus, Calendar, X, DollarSign, Receipt, Truck, MapPin, History, Info, ChevronRight,
  List, LayoutGrid, Download, Building2
} from "lucide-react";
import logoImg from "../assets/logo.png";
import { cleanUTR, isValidUTR } from "../utils/validation";
import { exportToCSV } from "../utils/excelExport";
import { CompanyLedgerSection } from "./CompanyLedgerSection";

export function PaymentsView({
  onBack,
  trips = [],
  clients = [],
  invoices = [],
  payments = [],
  companySettings,
  onSavePayment,
  initialSelectedTripId = null,
}) {
  const [showLedger, setShowLedger] = useState(false);
  const [viewMode, setViewMode] = useState("table"); // "table" | "cards"
  const [activeTab, setActiveTab] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [clientFilter, setClientFilter] = useState("all");
  const [companyFilter, setCompanyFilter] = useState("all");
  const [startDateFilter, setStartDateFilter] = useState("");
  const [endDateFilter, setEndDateFilter] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [selectedTrip, setSelectedTrip] = useState(null);
  const [selectedTripForHistory, setSelectedTripForHistory] = useState(null);
  const [paymentType, setPaymentType] = useState("advance");
  const [paymentMode, setPaymentMode] = useState("online");
  const [amount, setAmount] = useState("");
  const [payerName, setPayerName] = useState("");
  const [utrNumber, setUtrNumber] = useState("");
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split("T")[0]);
  const [notes, setNotes] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 30;

  // Pre-index payments, clients, and trips into O(1) Maps for fast invoice-wise payment view
  const { paymentsByTripId, paymentsByLoadId, paymentsByInvoiceId, clientMap } = useMemo(() => {
    const byTripId = new Map();
    const byLoadId = new Map();
    const byInvoiceId = new Map();
    const list = payments || [];
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (p.invoice_id) {
        if (!byInvoiceId.has(p.invoice_id)) byInvoiceId.set(p.invoice_id, []);
        byInvoiceId.get(p.invoice_id).push(p);
      }
      if (p.trip_id) {
        if (!byTripId.has(p.trip_id)) byTripId.set(p.trip_id, []);
        byTripId.get(p.trip_id).push(p);
      }
      if (p.load_id !== undefined && p.load_id !== null && p.load_id !== "") {
        const key = String(p.load_id);
        if (!byLoadId.has(key)) byLoadId.set(key, []);
        byLoadId.get(key).push(p);
      }
    }
    const cMap = new Map();
    const cList = clients || [];
    for (let i = 0; i < cList.length; i++) {
      const c = cList[i];
      if (c && c.id) cMap.set(c.id, c);
    }
    return { paymentsByTripId: byTripId, paymentsByLoadId: byLoadId, paymentsByInvoiceId: byInvoiceId, clientMap: cMap };
  }, [payments, clients]);

  const getIndexedTripPayments = (tripId, loadId, invoiceId = null, linkedTrips = []) => {
    const seen = new Set();
    const out = [];
    const pushAll = (arr) => {
      if (!arr) return;
      for (let i = 0; i < arr.length; i++) {
        const p = arr[i];
        if (!seen.has(p.id)) {
          seen.add(p.id);
          out.push(p);
        }
      }
    };
    if (invoiceId) pushAll(paymentsByInvoiceId.get(invoiceId));
    if (tripId) pushAll(paymentsByTripId.get(tripId));
    if (loadId !== undefined && loadId !== null && loadId !== "") pushAll(paymentsByLoadId.get(String(loadId)));
    if (Array.isArray(linkedTrips)) {
      for (let i = 0; i < linkedTrips.length; i++) {
        const lt = linkedTrips[i];
        if (lt.id) pushAll(paymentsByTripId.get(lt.id));
        if (lt.load_id) pushAll(paymentsByLoadId.get(String(lt.load_id)));
      }
    }
    return out;
  };

  // Helper to retrieve all payments for a specific invoice (O(1) lookup)
  const getTripPayments = (trip) => {
    if (!trip) return [];
    const matched = getIndexedTripPayments(trip.trip_id || trip.id, trip.load_id, trip.invoice_id || trip.id, trip.linkedTrips);

    if (matched.length > 0) return matched;

    if ((trip.totalPaidAmount || 0) > 0) {
      return [
        {
          id: "synth-" + trip.id,
          invoice_id: trip.invoice_id || trip.id,
          trip_id: trip.id,
          load_id: trip.load_id,
          payment_type: trip.status === "full_payment" ? "full_payment" : (trip.status === "half_payment" ? "half_payment" : "advance"),
          payment_date: trip.loading_date || new Date().toISOString().split("T")[0],
          payment_mode: trip.payment_mode || "online",
          amount: trip.totalPaidAmount,
          utr_number: trip.utr_number || "RECORDED",
          payer_name: trip.clientName || trip.consignor || "Sree Vasavi Client Desk",
          notes: "Recorded payment for Invoice #" + (trip.invoice_number || trip.load_id)
        }
      ];
    }
    return [];
  };

  // STRICTLY INVOICE-WISE: 1 row per real Invoice (> ₹0), hiding unbilled ₹0 LR spam
  const tripsWithPayments = useMemo(() => {
    const tripsByInvId = new Map();
    const tripsByInvNo = new Map();
    for (let i = 0; i < trips.length; i++) {
      const t = trips[i];
      if (t.invoice_id) {
        if (!tripsByInvId.has(t.invoice_id)) tripsByInvId.set(t.invoice_id, []);
        tripsByInvId.get(t.invoice_id).push(t);
      }
      const invKey = String(t.direct_invoice_number || t.invoice_number || "").trim().toLowerCase();
      if (invKey) {
        if (!tripsByInvNo.has(invKey)) tripsByInvNo.set(invKey, []);
        tripsByInvNo.get(invKey).push(t);
      }
    }

    const rows = [];
    const invList = invoices || [];
    for (let i = 0; i < invList.length; i++) {
      const inv = invList[i];
      const invNum = String(inv.invoice_number || "").trim();
      if (!invNum) continue;
      const billed = parseFloat(inv.net_amount ?? inv.sub_total ?? 0) || 0;
      if (billed <= 0) continue;

      const byId = tripsByInvId.get(inv.id) || [];
      const byNo = tripsByInvNo.get(invNum.toLowerCase()) || [];
      const linked = Array.isArray(inv.trips) && inv.trips.length > 0
        ? inv.trips
        : (byId.length > 0 ? byId : byNo);

      const invPayments = getIndexedTripPayments(null, null, inv.id, linked);
      let paymentsTotal = 0;
      let hasAdvRec = false;
      let hasHalfRec = false;
      for (let j = 0; j < invPayments.length; j++) {
        const p = invPayments[j];
        paymentsTotal += parseFloat(p.amount) || 0;
        if (p.payment_type === "advance") hasAdvRec = true;
        else if (p.payment_type === "half_payment") hasHalfRec = true;
      }

      const tripsPaidSum = linked.reduce((s, lt) => s + (parseFloat(lt.total_paid_amount) || 0), 0);
      const totalPaid = paymentsTotal > 0 ? paymentsTotal : tripsPaidSum;
      const balance = Math.max(0, billed - totalPaid);

      const hasAdvancePayment = hasAdvRec || (totalPaid > 0 && totalPaid < billed * 0.45);
      const hasHalfPayment = hasHalfRec || (totalPaid >= billed * 0.45 && totalPaid < billed);

      let computedStatus = "pending";
      if (totalPaid >= billed) computedStatus = "full_payment";
      else if (hasHalfPayment) computedStatus = "half_payment";
      else if (hasAdvancePayment) computedStatus = "advance";

      const firstTrip = linked[0] || {};
      const client = inv.client || clientMap.get(inv.client_id);

      rows.push({
        id: inv.id,
        invoice_id: inv.id,
        trip_id: firstTrip.id || null,
        invoice_number: invNum,
        generated_invoice_number: invNum,
        direct_invoice_number: invNum,
        load_id: firstTrip.load_id || invNum,
        lr_number: linked.map(lt => lt.lr_number || lt.load_id).filter(Boolean).join(", "),
        loading_date: inv.invoice_date || firstTrip.loading_date || "",
        client_id: inv.client_id,
        company_gstin: inv.company_gstin || "33GUPS2382N1ZF",
        from_location: firstTrip.from_location || (linked.length > 1 ? `${linked.length} LRs` : "—"),
        to_location: firstTrip.to_location || (linked.length > 1 ? "Consolidated Bill" : "—"),
        consignee: linked.length > 1 ? `${linked.length} linked LRs` : (firstTrip.consignee || ""),
        linkedTrips: linked,
        freightAmount: billed,
        freight_amount: billed,
        totalPaidAmount: totalPaid,
        total_paid_amount: totalPaid,
        balanceAmount: balance,
        balance_amount: balance,
        status: computedStatus,
        hasAdvancePayment,
        hasHalfPayment,
        clientName: client?.name || inv.client_name || firstTrip.consignor || "Unknown Client",
        consignor: client?.name || inv.client_name || "",
      });
    }

    rows.sort((a, b) => String(b.loading_date || "").localeCompare(String(a.loading_date || "")));
    return rows;
  }, [invoices, trips, paymentsByTripId, paymentsByLoadId, paymentsByInvoiceId, clientMap]);

  // Reset pagination whenever filters or search query change
  React.useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, clientFilter, companyFilter, startDateFilter, endDateFilter, searchQuery, viewMode]);

  const handleOpenPaymentModal = (trip, preferredType = null) => {
    if (!trip) return;
    const freight = parseFloat(trip.freightAmount ?? trip.freight_amount) || 0;
    const paid = parseFloat(trip.totalPaidAmount ?? trip.total_paid_amount) || 0;
    const bal = trip.balanceAmount !== undefined 
      ? parseFloat(trip.balanceAmount) 
      : (trip.balance_amount !== undefined ? parseFloat(trip.balance_amount) : Math.max(0, freight - paid));

    const normalizedTrip = {
      ...trip,
      freightAmount: freight,
      totalPaidAmount: paid,
      balanceAmount: bal,
      clientName: trip.clientName || trip.consignor || "Client",
    };

    setSelectedTrip(normalizedTrip);
    setPaymentMode("online");
    setPaymentDate(new Date().toISOString().split("T")[0]);
    setPayerName(normalizedTrip.consignor || normalizedTrip.clientName || "");
    setUtrNumber("");
    setNotes("");

    const remaining = bal;

    // Determine default payment type based on current stage
    let chosenType = preferredType;
    if (!chosenType) {
      if (normalizedTrip.hasHalfPayment || normalizedTrip.status === "half_payment") {
        chosenType = "full_payment";
      } else if (normalizedTrip.hasAdvancePayment || normalizedTrip.status === "advance" || paid > 0) {
        chosenType = "half_payment";
      } else {
        chosenType = "advance";
      }
    }

    setPaymentType(chosenType);

    if (chosenType === "full_payment") {
      setAmount(remaining.toString());
    } else if (chosenType === "half_payment") {
      const targetHalf = Math.round(freight * 0.5) - paid;
      const payVal = targetHalf > 0 ? targetHalf : Math.round(remaining / 2);
      setAmount(payVal.toString());
    } else {
      const advAmt = Math.round(freight * 0.4) || remaining;
      setAmount(advAmt.toString());
    }

    setIsModalOpen(true);
  };

  React.useEffect(() => {
    if (initialSelectedTripId) {
      const target = (tripsWithPayments || []).find(t => String(t.id) === String(initialSelectedTripId) || String(t.load_id) === String(initialSelectedTripId)) ||
                     (trips || []).find(t => String(t.id) === String(initialSelectedTripId) || String(t.load_id) === String(initialSelectedTripId));
      if (target) {
        handleOpenPaymentModal(target);
      }
    }
  }, [initialSelectedTripId, tripsWithPayments, trips]);

  const handlePaymentTypeChange = (type) => {
    setPaymentType(type);
    if (!selectedTrip) return;
    const freight = parseFloat(selectedTrip.freightAmount ?? selectedTrip.freight_amount) || 0;
    const paid = parseFloat(selectedTrip.totalPaidAmount ?? selectedTrip.total_paid_amount) || 0;
    const remaining = selectedTrip.balanceAmount !== undefined 
      ? parseFloat(selectedTrip.balanceAmount) 
      : Math.max(0, freight - paid);

    if (type === "full_payment") {
      setAmount(remaining.toString());
    } else if (type === "half_payment") {
      const targetHalf = Math.round(freight * 0.5) - paid;
      const payVal = targetHalf > 0 ? targetHalf : Math.round(remaining / 2);
      setAmount(payVal.toString());
    } else {
      setAmount((Math.round(freight * 0.4) || remaining).toString());
    }
  };

  const handleOpenHistoryModal = (trip) => {
    setSelectedTripForHistory(trip);
    setIsHistoryModalOpen(true);
  };

  const handleSubmitPayment = async (e) => {
    e.preventDefault();
    const payAmount = parseFloat(amount);
    if (isNaN(payAmount) || payAmount <= 0) {
      alert("Please enter a valid payment amount greater than 0.");
      return;
    }

    if (paymentMode === "online") {
      const cleanVal = cleanUTR(utrNumber);
      if (cleanVal.length !== 12) {
        alert("Bank Reference / UTR Number must be strictly 12 digits.\nYou entered " + cleanVal.length + " digits: " + (cleanVal || "empty") + "\nPlease enter a valid 12-digit UTR number.");
        return;
      }
    }

    setIsSaving(true);
    try {
      await onSavePayment({
        invoice_id: selectedTrip.invoice_id || selectedTrip.id,
        trip_id: selectedTrip.trip_id || null,
        load_id: selectedTrip.load_id,
        lr_number: selectedTrip.lr_number || null,
        client_id: selectedTrip.client_id || null,
        client_name: selectedTrip.clientName || selectedTrip.consignor || "",
        total_freight: selectedTrip.freightAmount,
        payment_type: paymentType,
        payment_mode: paymentMode,
        amount: payAmount,
        payer_name: payerName.trim(),
        utr_number: paymentMode === "online" ? cleanUTR(utrNumber) : null,
        payment_date: paymentDate,
        notes: notes.trim(),
      });

      setToastMessage({
        type: "success",
        text: `₹${payAmount.toLocaleString("en-IN")} ${paymentType.replace("_", " ").toUpperCase()} recorded successfully!`
      });
      setTimeout(() => setToastMessage(null), 4000);
      setIsModalOpen(false);
    } catch (err) {
      alert("Failed to save payment: " + (err.message || "Error occurred"));
    } finally {
      setIsSaving(false);
    }
  };

  // Filtered trips and KPI metrics calculation
  const { filteredTrips, totalBilled, totalCollected, totalBalance, pendingCount, advanceCount, halfCount, fullCount } = useMemo(() => {
    let billed = 0;
    let collected = 0;
    let balance = 0;
    let pendingC = 0;
    let advanceC = 0;
    let halfC = 0;
    let fullC = 0;

    const list = tripsWithPayments.filter(trip => {
      // 1. Tab filter
      if (activeTab !== "all" && trip.status !== activeTab) return false;

      // 2. Client filter
      if (clientFilter !== "all" && trip.client_id !== clientFilter) return false;

      // 3. Company filter
      if (companyFilter !== "all") {
        const cGstin = trip.company_gstin || trip.operating_gstin || '33GUPS2382N1ZF';
        if (cGstin !== companyFilter) return false;
      }

      // 4. Date Range filter
      if (startDateFilter && trip.loading_date && trip.loading_date < startDateFilter) return false;
      if (endDateFilter && trip.loading_date && trip.loading_date > endDateFilter) return false;

      // 5. Search query filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchId = (trip.load_id || "").toLowerCase().includes(q);
        const matchLr = (trip.lr_number || "").toLowerCase().includes(q);
        const matchInv = (trip.invoice_number || trip.direct_invoice_number || trip.ref_invoice_number || "").toLowerCase().includes(q);
        const matchClient = (trip.clientName || "").toLowerCase().includes(q);
        const matchFrom = (trip.from_location || "").toLowerCase().includes(q);
        const matchTo = (trip.to_location || "").toLowerCase().includes(q);
        const matchConsignee = (trip.consignee || "").toLowerCase().includes(q);
        if (!matchId && !matchLr && !matchInv && !matchClient && !matchFrom && !matchTo && !matchConsignee) {
          return false;
        }
      }

      return true;
    });

    tripsWithPayments.forEach(t => {
      billed += t.freightAmount;
      collected += t.totalPaidAmount;
      balance += t.balanceAmount;

      if (t.status === "full_payment" || t.balanceAmount <= 0) fullC++;
      else if (t.status === "half_payment") halfC++;
      else if (t.status === "advance") advanceC++;
      else pendingC++;
    });

    return {
      filteredTrips: list,
      totalBilled: billed,
      totalCollected: collected,
      totalBalance: balance,
      pendingCount: pendingC,
      advanceCount: advanceC,
      halfCount: halfC,
      fullCount: fullC
    };
  }, [tripsWithPayments, activeTab, clientFilter, companyFilter, startDateFilter, endDateFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredTrips.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedTrips = useMemo(
    () => filteredTrips.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredTrips, safePage]
  );

  const getGeneratedInvoiceNum = (trip) => {
    if (trip.generated_invoice_number) return trip.generated_invoice_number;
    if (trip.direct_invoice_number) return trip.direct_invoice_number;
    if (trip.invoice_id && trip.invoice_number) return trip.invoice_number;
    return null;
  };

  const handleExportCSV = () => {
    const rows = filteredTrips.map(t => {
      const invNum = getGeneratedInvoiceNum(t);
      return {
        'Invoice Number / LR No': invNum ? `Inv: ${invNum}` : `LR: ${t.lr_number || t.load_id}`,
        'Loading Date': t.loading_date || '',
        'Client': t.clientName || '',
        'From': t.from_location || '',
        'To': t.to_location || '',
        'Freight Billed (INR)': t.freightAmount,
        'Total Paid (INR)': t.totalPaidAmount,
        'Balance Due (INR)': t.balanceAmount,
        'Payment Status': t.status,
        'Vehicle Number': t.vehicle_number || t.vehicle?.vehicle_number || '',
        'Company GSTIN': t.company_gstin || '33GUPS2382N1ZF'
      };
    });
    exportToCSV('Payments_Summary.csv', rows);
  };

  const statusCfg = {
    pending: { label: "Pending", color: "bg-rose-50 text-rose-700 border-rose-300", icon: <Clock className="w-3 h-3" /> },
    advance: { label: "Advance Paid", color: "bg-amber-50 text-amber-800 border-amber-300", icon: <Banknote className="w-3 h-3" /> },
    half_payment: { label: "Half Paid", color: "bg-blue-50 text-blue-800 border-blue-300", icon: <CreditCard className="w-3 h-3" /> },
    full_payment: { label: "Settled", color: "bg-emerald-50 text-emerald-800 border-emerald-300", icon: <CheckCircle2 className="w-3 h-3" /> },
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-4 sm:space-y-6 animate-fade-in font-sans">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 pb-3 sm:pb-4 border-b border-slate-200/70">
        <div className="flex items-center space-x-3 sm:space-x-4">
          <button 
            type="button" 
            onClick={onBack} 
            className="inline-flex items-center space-x-2 text-xs sm:text-sm font-bold text-brand-navy hover:text-brand-navy-light px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-white border border-slate-200 shadow-sm hover:shadow transition self-start cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-brand-gold-dark" />
            <span>Dashboard</span>
          </button>
          <div className="hidden md:flex items-center space-x-2.5 pl-3 border-l border-slate-200">
            <img src={logoImg} alt="Sree Vasavi Transport Group" className="h-8 w-auto object-contain" />
            <div>
              <span className="text-xs font-black tracking-widest text-brand-navy uppercase block">
                {companySettings?.company_name || "Sree Vasavi Transport"}
              </span>
              <span className="text-[10px] font-mono text-slate-500 font-bold">
                GSTIN: {companySettings?.gstin || "33GUPS2382N1ZF"}
              </span>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 justify-between sm:justify-end">
          <button
            type="button"
            onClick={() => setShowLedger((v) => !v)}
            className={`inline-flex items-center space-x-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
              showLedger
                ? 'bg-brand-gold text-brand-navy border-brand-gold shadow-sm'
                : 'bg-brand-navy text-white border-brand-navy hover:bg-brand-navy-light'
            }`}
          >
            <Receipt className="w-4 h-4" />
            <span>{showLedger ? 'Hide Ledger Statement' : 'Company Ledger Statement & PDF'}</span>
          </button>
          <div className="text-left sm:text-right">
            <span className="text-[10px] font-black uppercase tracking-widest text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-full border border-indigo-200">
              Collections & Settlements
            </span>
            <h1 className="text-lg sm:text-xl font-black text-brand-navy font-display">Payments Module</h1>
            <p className="text-xs text-slate-500">Advance → Half Payment → Full Clearance (12-Digit UTR)</p>
          </div>
        </div>
      </div>

      {showLedger && (
        <CompanyLedgerSection
          clients={clients}
          trips={trips}
          invoices={invoices}
          payments={payments}
          companySettings={companySettings}
          onClose={() => setShowLedger(false)}
        />
      )}

      {/* Toast */}
      {toastMessage && (
        <div className="p-3 sm:p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center space-x-2 animate-scale-up shadow-sm">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl p-4 sm:p-5 shadow-soft border border-slate-200 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Total Freight Billed</span>
            <div className="p-2 rounded-xl bg-slate-100"><DollarSign className="w-4 h-4 text-slate-600" /></div>
          </div>
          <p className="text-xl sm:text-2xl font-black font-display text-slate-900">₹{totalBilled.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</p>
          <p className="text-[11px] text-slate-400">{tripsWithPayments.length} consignments</p>
        </div>

        <div className="bg-white rounded-2xl p-4 sm:p-5 shadow-soft border border-emerald-200 bg-gradient-to-br from-white to-emerald-50/30 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-600">Total Collected</span>
            <div className="p-2 rounded-xl bg-emerald-100"><CheckCircle2 className="w-4 h-4 text-emerald-600" /></div>
          </div>
          <p className="text-xl sm:text-2xl font-black font-display text-emerald-700">₹{totalCollected.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</p>
          <p className="text-[11px] text-emerald-600">{fullCount} fully settled</p>
        </div>

        <div className="bg-white rounded-2xl p-4 sm:p-5 shadow-soft border border-rose-200 bg-gradient-to-br from-white to-rose-50/30 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-rose-600">Balance Pending</span>
            <div className="p-2 rounded-xl bg-rose-100"><AlertCircle className="w-4 h-4 text-rose-600" /></div>
          </div>
          <p className="text-xl sm:text-2xl font-black font-display text-rose-700">₹{totalBalance.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</p>
          <p className="text-[11px] text-rose-600">{pendingCount} pending · {advanceCount} advance · {halfCount} partial</p>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="bg-white rounded-2xl p-3 sm:p-4 shadow-soft border border-slate-200 space-y-3">
        <div className="flex flex-wrap gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {[
            { key: "all", label: `All (${tripsWithPayments.length})`, cls: "bg-brand-navy text-white", inCls: "bg-slate-100 text-slate-600 hover:bg-slate-200" },
            { key: "pending", label: `Pending (${pendingCount})`, cls: "bg-rose-600 text-white", inCls: "bg-rose-50 text-rose-700 hover:bg-rose-100" },
            { key: "advance", label: `Advance (${advanceCount})`, cls: "bg-amber-500 text-white", inCls: "bg-amber-50 text-amber-800 hover:bg-amber-100" },
            { key: "half_payment", label: `Half Paid (${halfCount})`, cls: "bg-blue-600 text-white", inCls: "bg-blue-50 text-blue-800 hover:bg-blue-100" },
            { key: "full_payment", label: `Settled (${fullCount})`, cls: "bg-emerald-600 text-white", inCls: "bg-emerald-50 text-emerald-800 hover:bg-emerald-100" },
          ].map(tab => (
            <button 
              key={tab.key} 
              type="button" 
              onClick={() => setActiveTab(tab.key)} 
              className={"px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap " + (activeTab === tab.key ? tab.cls : tab.inCls)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            {/* Search Query */}
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input 
                type="text" 
                value={searchQuery} 
                onChange={(e) => setSearchQuery(e.target.value)} 
                placeholder="Search Invoice, LR, Client..." 
                className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy" 
              />
            </div>

            {/* Client Filter */}
            <div className="flex items-center space-x-1.5">
              <span className="text-xs font-bold text-slate-500 shrink-0">Client:</span>
              <select 
                value={clientFilter} 
                onChange={(e) => setClientFilter(e.target.value)} 
                className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:bg-white focus:border-brand-navy"
              >
                <option value="all">All Clients ({clients.length})</option>
                {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>

            {/* Company Filter */}
            <div className="flex items-center space-x-1.5">
              <span className="text-xs font-bold text-slate-500 shrink-0">Company:</span>
              <select 
                value={companyFilter} 
                onChange={(e) => setCompanyFilter(e.target.value)} 
                className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:bg-white focus:border-brand-navy"
              >
                <option value="all">All Operating Firms</option>
                <option value="33GUPS2382N1ZF">SREE VASAVI TRANSPORT</option>
                <option value="33GWYPP4027A1ZD">SREE VASAVI LOGISTICS</option>
              </select>
            </div>

            {/* Date Range Filters */}
            <div className="flex items-center space-x-1.5 text-xs font-bold text-slate-500">
              <span>From:</span>
              <input 
                type="date"
                value={startDateFilter}
                onChange={(e) => setStartDateFilter(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-2 py-1 text-xs font-medium text-slate-700"
              />
              <span>To:</span>
              <input 
                type="date"
                value={endDateFilter}
                onChange={(e) => setEndDateFilter(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-2 py-1 text-xs font-medium text-slate-700"
              />
              {(startDateFilter || endDateFilter) && (
                <button
                  type="button"
                  onClick={() => { setStartDateFilter(''); setEndDateFilter(''); }}
                  className="text-rose-600 text-[11px] font-bold hover:underline"
                >
                  Clear Date
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center space-x-2 shrink-0 self-end md:self-auto">
            {/* Export Excel / CSV Button */}
            <button
              type="button"
              onClick={handleExportCSV}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Excel</span>
            </button>

            {/* Layout View Toggle (Table / Cards) */}
            <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`flex items-center space-x-1 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  viewMode === 'table' 
                    ? 'bg-white text-brand-navy shadow-sm' 
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>Table</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`flex items-center space-x-1 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  viewMode === 'cards' 
                    ? 'bg-white text-brand-navy shadow-sm' 
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Cards</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* TRIP RECORDS */}
      {filteredTrips.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-16 text-center space-y-3">
          <Receipt className="w-10 h-10 mx-auto text-slate-300" />
          <p className="font-bold text-slate-600">No payment records found</p>
          <p className="text-xs text-slate-400">Try changing the filter tab or search query.</p>
        </div>
      ) : viewMode === 'table' ? (
        /* TABLE VIEW */
        <div className="bg-white rounded-2xl shadow-soft border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto w-full">
            <table className="w-full text-left text-xs min-w-[850px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-3.5 px-4">Invoice Number / LR No</th>
                  <th className="py-3.5 px-4">Date</th>
                  <th className="py-3.5 px-4">Client</th>
                  <th className="py-3.5 px-4">Route</th>
                  <th className="py-3.5 px-4 text-right">Freight Billed</th>
                  <th className="py-3.5 px-4 text-right">Total Paid</th>
                  <th className="py-3.5 px-4 text-right">Balance Due</th>
                  <th className="py-3.5 px-4 text-center">Status</th>
                  <th className="py-3.5 px-4 text-center">History</th>
                  <th className="py-3.5 px-4 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedTrips.map(trip => {
                  const cfg = statusCfg[trip.status] || statusCfg.pending;
                  const isSettled = trip.status === "full_payment" || trip.balanceAmount <= 0;
                  const invNum = getGeneratedInvoiceNum(trip);
                  return (
                    <tr key={trip.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-3.5 px-4 font-bold text-slate-900">
                        {invNum ? (
                          <span className="px-2 py-1 rounded-md bg-emerald-50 text-emerald-800 font-mono text-xs font-black border border-emerald-200">
                            Inv: {invNum}
                          </span>
                        ) : (
                          <span className="px-2 py-1 rounded-md bg-indigo-50 text-indigo-800 font-mono text-xs font-black border border-indigo-200">
                            LR: {trip.lr_number || trip.load_id}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">{trip.loading_date || '-'}</td>
                      <td className="py-3.5 px-4 font-bold text-slate-800">{trip.clientName}</td>
                      <td className="py-3.5 px-4 text-slate-600">{trip.from_location} → {trip.to_location}</td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900">
                        ₹{Number(trip.freightAmount).toLocaleString('en-IN')}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-emerald-700">
                        ₹{Number(trip.totalPaidAmount).toLocaleString('en-IN')}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-rose-600">
                        ₹{Number(trip.balanceAmount).toLocaleString('en-IN')}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <span className={"inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase border " + cfg.color}>
                          {cfg.icon}
                          <span>{cfg.label}</span>
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <button
                          type="button"
                          onClick={() => handleOpenHistoryModal(trip)}
                          className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg text-[10px] font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition cursor-pointer"
                        >
                          <History className="w-3 h-3 text-slate-500" />
                          <span>History</span>
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        {isSettled ? (
                          <span className="inline-flex items-center space-x-1 text-emerald-700 font-bold text-xs">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Settled</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleOpenPaymentModal(trip)}
                            className="px-3 py-1 rounded-lg bg-brand-navy hover:bg-brand-navy-light text-white text-xs font-bold transition shadow-xs cursor-pointer inline-flex items-center space-x-1"
                          >
                            <CreditCard className="w-3 h-3" />
                            <span>Record Pay</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-slate-50 border-t border-slate-200 text-xs">
              <span className="text-slate-600 font-semibold">
                Showing {((safePage - 1) * PAGE_SIZE) + 1}–{Math.min(safePage * PAGE_SIZE, filteredTrips.length)} of {filteredTrips.length} records
              </span>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                >
                  Previous
                </button>
                <span className="font-bold text-brand-navy">
                  Page {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* CARDS VIEW */
        <div className="space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {paginatedTrips.map(trip => {
            const cfg = statusCfg[trip.status] || statusCfg.pending;
            const isSettled = trip.status === "full_payment" || trip.balanceAmount <= 0;
            const paidPct = trip.freightAmount > 0 ? Math.min(100, Math.round((trip.totalPaidAmount / trip.freightAmount) * 100)) : 0;
            const cardInvNum = getGeneratedInvoiceNum(trip);
            
            // Progression state for this trip
            const hasAdvancePaid = trip.hasAdvancePayment || trip.status === "advance" || trip.status === "half_payment" || (trip.totalPaidAmount > 0);
            const hasHalfPaid = trip.hasHalfPayment || trip.status === "half_payment";

            return (
              <div 
                key={trip.id} 
                className={"bg-white rounded-3xl border shadow-soft p-5 space-y-4 transition hover:shadow-md " + (isSettled ? "border-emerald-200/80" : "border-slate-200/80")}
              >
                {/* Card Header */}
                <div className="flex items-start justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      {cardInvNum ? (
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-mono text-xs font-black">
                          Inv: {cardInvNum}
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-800 font-mono text-xs font-black">
                          LR: {trip.lr_number || trip.load_id}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center space-x-3 text-[11px] text-slate-500">
                      <span className="flex items-center space-x-1">
                        <Calendar className="w-3 h-3" />
                        <span>{trip.loading_date}</span>
                      </span>
                      <span className="flex items-center space-x-1 font-semibold text-slate-700">
                        <MapPin className="w-3 h-3 text-slate-400" />
                        <span>{trip.from_location} → {trip.to_location}</span>
                      </span>
                    </div>
                  </div>
                  
                  <div className="flex items-center space-x-2">
                    {/* View History Button */}
                    <button
                      type="button"
                      onClick={() => handleOpenHistoryModal(trip)}
                      className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[10px] font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition cursor-pointer"
                      title="View payment transactions & UTR details"
                    >
                      <History className="w-3 h-3 text-slate-500" />
                      <span>History</span>
                    </button>
                    <span className={"inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase border " + cfg.color}>
                      {cfg.icon}
                      <span>{cfg.label}</span>
                    </span>
                  </div>
                </div>

                {/* Client Section */}
                <div className="flex items-center space-x-2 pb-3 border-b border-slate-100">
                  <div className="w-8 h-8 rounded-xl bg-brand-navy/10 flex items-center justify-center">
                    <Truck className="w-4 h-4 text-brand-navy" />
                  </div>
                  <div>
                    <p className="font-bold text-sm text-slate-900">{trip.clientName}</p>
                    {trip.consignee && <p className="text-[11px] text-slate-500">Delivery: {trip.consignee}</p>}
                  </div>
                </div>

                {/* Financials Grid */}
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="bg-slate-50 rounded-xl p-2.5">
                    <p className="text-[10px] font-bold text-slate-400 uppercase mb-1">Freight</p>
                    <p className="font-black font-mono text-slate-900 text-sm">₹{trip.freightAmount.toLocaleString("en-IN")}</p>
                  </div>
                  <div className="bg-emerald-50 rounded-xl p-2.5">
                    <p className="text-[10px] font-bold text-emerald-600 uppercase mb-1">Paid</p>
                    <p className="font-black font-mono text-emerald-700 text-sm">₹{trip.totalPaidAmount.toLocaleString("en-IN")}</p>
                  </div>
                  <div className={"rounded-xl p-2.5 " + (trip.balanceAmount > 0 ? "bg-rose-50" : "bg-emerald-50")}>
                    <p className={"text-[10px] font-bold uppercase mb-1 " + (trip.balanceAmount > 0 ? "text-rose-600" : "text-emerald-600")}>Balance</p>
                    <p className={"font-black font-mono text-sm " + (trip.balanceAmount > 0 ? "text-rose-700" : "text-emerald-700")}>₹{trip.balanceAmount.toLocaleString("en-IN")}</p>
                  </div>
                </div>

                {/* Payment Progress Bar */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[10px] font-bold text-slate-500">
                    <span>Payment Progress</span>
                    <span>{paidPct}% collected</span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div 
                      className={"h-full rounded-full transition-all duration-500 " + (isSettled ? "bg-emerald-500" : paidPct >= 50 ? "bg-blue-500" : paidPct > 0 ? "bg-amber-500" : "bg-slate-300")} 
                      style={{ width: paidPct + "%" }} 
                    />
                  </div>
                </div>

                {/* Action Buttons: Progression Stage Aware */}
                {isSettled ? (
                  /* Clicking Fully Settled Banner opens all Payment History */
                  <button 
                    type="button" 
                    onClick={() => handleOpenHistoryModal(trip)}
                    className="w-full flex items-center justify-between p-3.5 bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50 hover:from-emerald-100 hover:to-teal-100 rounded-2xl border-2 border-emerald-300 text-emerald-900 transition-all cursor-pointer shadow-xs group"
                  >
                    <div className="flex items-center space-x-2.5">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 group-hover:scale-110 transition-transform" />
                      <div className="text-left">
                        <span className="text-sm font-black text-emerald-900 block">Fully Settled — No Balance Due</span>
                        <span className="text-[11px] text-emerald-700 font-semibold">Click to view paid history, dates & 12-digit UTRs</span>
                      </div>
                    </div>
                    <div className="flex items-center space-x-1 text-xs font-black bg-emerald-600 text-white px-3 py-1.5 rounded-xl shadow-xs group-hover:bg-emerald-700 shrink-0">
                      <Receipt className="w-3.5 h-3.5" />
                      <span>Audit History</span>
                    </div>
                  </button>
                ) : hasHalfPaid ? (
                  /* Half payment is already done: DO NOT SHOW Advance or Half Pay! Only Full Pay (Clear Balance) */
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-bold text-blue-700 flex items-center space-x-1">
                      <CheckCircle2 className="w-3 h-3 text-blue-600" />
                      <span>Half Payment cleared. Settle remaining balance below:</span>
                    </div>
                    <button 
                      type="button" 
                      onClick={() => handleOpenPaymentModal(trip, "full_payment")} 
                      className="w-full py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black transition cursor-pointer flex items-center justify-center space-x-2 shadow-sm"
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-200" />
                      <span>Settle Full Balance (₹{trip.balanceAmount.toLocaleString("en-IN")})</span>
                    </button>
                  </div>
                ) : hasAdvancePaid ? (
                  /* Advance is already done: DO NOT SHOW Advance anymore! Move to Half Pay or Full Pay */
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-bold text-amber-700 flex items-center space-x-1">
                      <CheckCircle2 className="w-3 h-3 text-amber-600" />
                      <span>Advance paid. Proceed with Half Payment or Full Clearance:</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button 
                        type="button" 
                        onClick={() => handleOpenPaymentModal(trip, "half_payment")} 
                        className="py-3 px-3 rounded-2xl bg-blue-50 border border-blue-300 text-blue-900 text-xs font-black hover:bg-blue-100 transition cursor-pointer flex flex-col items-center space-y-1 shadow-xs"
                      >
                        <CreditCard className="w-4 h-4 text-blue-700" />
                        <span>Half Payment</span>
                      </button>
                      <button 
                        type="button" 
                        onClick={() => handleOpenPaymentModal(trip, "full_payment")} 
                        className="py-3 px-3 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-black hover:bg-emerald-100 transition cursor-pointer flex flex-col items-center space-y-1 shadow-xs"
                      >
                        <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                        <span>Full Balance Pay</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  /* No payments yet: Show Advance, Half Pay, Full Pay */
                  <div className="grid grid-cols-3 gap-2">
                    <button 
                      type="button" 
                      onClick={() => handleOpenPaymentModal(trip, "advance")} 
                      className="py-3 px-2 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-black hover:bg-amber-100 transition cursor-pointer flex flex-col items-center space-y-1 shadow-xs"
                    >
                      <Banknote className="w-4 h-4 text-amber-700" />
                      <span>Advance</span>
                    </button>
                    <button 
                      type="button" 
                      onClick={() => handleOpenPaymentModal(trip, "half_payment")} 
                      className="py-3 px-2 rounded-2xl bg-blue-50 border border-blue-300 text-blue-900 text-xs font-black hover:bg-blue-100 transition cursor-pointer flex flex-col items-center space-y-1 shadow-xs"
                    >
                      <CreditCard className="w-4 h-4 text-blue-700" />
                      <span>Half Pay</span>
                    </button>
                    <button 
                      type="button" 
                      onClick={() => handleOpenPaymentModal(trip, "full_payment")} 
                      className="py-3 px-2 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-black hover:bg-emerald-100 transition cursor-pointer flex flex-col items-center space-y-1 shadow-xs"
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                      <span>Full Pay</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-white rounded-2xl border border-slate-200 shadow-soft text-xs">
            <span className="text-slate-600 font-semibold">
              Showing {((safePage - 1) * PAGE_SIZE) + 1}–{Math.min(safePage * PAGE_SIZE, filteredTrips.length)} of {filteredTrips.length} records
            </span>
            <div className="flex items-center space-x-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <span className="font-bold text-brand-navy">
                Page {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
        </div>
      )}

      {/* RECORD PAYMENT MODAL */}
      {isModalOpen && selectedTrip && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl max-w-xl w-full p-6 sm:p-8 border border-slate-200 space-y-6 animate-scale-up my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between pb-4 border-b border-slate-200">
              <div className="flex items-center space-x-3">
                <div className="p-3 rounded-2xl bg-brand-navy text-brand-gold">
                  <CreditCard className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-xl font-black text-brand-navy font-display">Record Payment</h3>
                  <p className="text-xs text-slate-500">
                    Load #{selectedTrip.load_id} · {selectedTrip.clientName || selectedTrip.consignor}
                  </p>
                </div>
              </div>
              <button 
                type="button" 
                onClick={() => setIsModalOpen(false)} 
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 grid grid-cols-3 gap-3 text-center">
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400">Total Billed</span>
                <p className="text-sm font-black font-mono text-slate-900 mt-0.5">₹{(selectedTrip.freightAmount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</p>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-emerald-600">Paid So Far</span>
                <p className="text-sm font-black font-mono text-emerald-700 mt-0.5">₹{(selectedTrip.totalPaidAmount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</p>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-rose-600">Balance Due</span>
                <p className="text-sm font-black font-mono text-rose-700 mt-0.5">₹{(selectedTrip.balanceAmount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</p>
              </div>
            </div>

            <form onSubmit={handleSubmitPayment} className="space-y-5">
              {/* Payment Type Selection: Hide Advance if advance is already paid! */}
              <div className="space-y-2">
                <label className="block text-xs font-black uppercase tracking-wider text-slate-700">
                  1. Payment Type *
                </label>
                
                {selectedTrip.hasHalfPayment || selectedTrip.status === "half_payment" ? (
                  // Half payment is already paid: Only Full Payment can be chosen
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center space-x-3">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    <div>
                      <p className="text-xs font-black text-emerald-900">Final Balance Settlement (Full Payment)</p>
                      <p className="text-[11px] text-emerald-700">Advance and half payment already satisfied. Clearing the full outstanding balance.</p>
                    </div>
                  </div>
                ) : (
                  <div className={"grid gap-2.5 " + (selectedTrip.hasAdvancePayment || selectedTrip.status === "advance" || selectedTrip.totalPaidAmount > 0 ? "grid-cols-2" : "grid-cols-3")}>
                    {/* Advance: Only shown if no advance has been paid yet */}
                    {!selectedTrip.hasAdvancePayment && selectedTrip.status !== "advance" && selectedTrip.totalPaidAmount === 0 && (
                      <button 
                        type="button" 
                        onClick={() => handlePaymentTypeChange("advance")} 
                        className={"p-3 rounded-2xl border text-left transition cursor-pointer flex flex-col space-y-1 " + (paymentType === "advance" ? "bg-amber-50 border-amber-400 ring-2 ring-amber-400/20" : "bg-slate-50 border-slate-200 hover:bg-white")}
                      >
                        <div className={paymentType === "advance" ? "text-amber-700" : "text-slate-400"}><Banknote className="w-4 h-4" /></div>
                        <span className="text-xs font-black text-slate-800">Advance</span>
                        <span className="text-[10px] text-slate-500 leading-tight">Booking deposit (~40%)</span>
                      </button>
                    )}

                    {/* Half Payment */}
                    <button 
                      type="button" 
                      onClick={() => handlePaymentTypeChange("half_payment")} 
                      className={"p-3 rounded-2xl border text-left transition cursor-pointer flex flex-col space-y-1 " + (paymentType === "half_payment" ? "bg-blue-50 border-blue-400 ring-2 ring-blue-400/20" : "bg-slate-50 border-slate-200 hover:bg-white")}
                    >
                      <div className={paymentType === "half_payment" ? "text-blue-700" : "text-slate-400"}><CreditCard className="w-4 h-4" /></div>
                      <span className="text-xs font-black text-slate-800">Half Payment</span>
                      <span className="text-[10px] text-slate-500 leading-tight">Mid-trip payment</span>
                    </button>

                    {/* Full Payment */}
                    <button 
                      type="button" 
                      onClick={() => handlePaymentTypeChange("full_payment")} 
                      className={"p-3 rounded-2xl border text-left transition cursor-pointer flex flex-col space-y-1 " + (paymentType === "full_payment" ? "bg-emerald-50 border-emerald-400 ring-2 ring-emerald-400/20" : "bg-slate-50 border-slate-200 hover:bg-white")}
                    >
                      <div className={paymentType === "full_payment" ? "text-emerald-700" : "text-slate-400"}><CheckCircle2 className="w-4 h-4" /></div>
                      <span className="text-xs font-black text-slate-800">Full Payment</span>
                      <span className="text-[10px] text-slate-500 leading-tight">Clear 100% balance</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Payment Mode Selection */}
              <div className="space-y-2">
                <label className="block text-xs font-black uppercase tracking-wider text-slate-700">2. Payment Mode *</label>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { key: "online", label: "Online (NEFT/IMPS/UPI)", icon: <CreditCard className="w-4 h-4" /> }, 
                    { key: "cash", label: "Cash Settlement", icon: <Banknote className="w-4 h-4" /> }
                  ].map(mode => (
                    <button 
                      key={mode.key} 
                      type="button" 
                      onClick={() => setPaymentMode(mode.key)} 
                      className={"p-3 rounded-xl border flex items-center justify-center space-x-2 text-xs font-bold transition cursor-pointer " + (paymentMode === mode.key ? "bg-brand-navy text-white border-brand-navy shadow-sm" : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-white")}
                    >
                      {mode.icon}
                      <span>{mode.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Amount Input */}
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700">Amount to Collect (₹) *</label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">₹</span>
                  <input 
                    type="number" 
                    step="0.01" 
                    required 
                    value={amount} 
                    onChange={(e) => setAmount(e.target.value)} 
                    placeholder="e.g. 5000" 
                    className="w-full pl-8 pr-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-mono font-bold text-slate-900 focus:bg-white focus:border-brand-navy" 
                  />
                </div>
              </div>

              {/* Online mode: Strict 12-Digit UTR Number */}
              {paymentMode === "online" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 animate-fade-in">
                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-slate-700">Payer / Client Name *</label>
                    <input 
                      type="text" 
                      required 
                      value={payerName} 
                      onChange={(e) => setPayerName(e.target.value)} 
                      placeholder="e.g. Ashirvad Finance Desk" 
                      className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold focus:bg-white focus:border-brand-navy" 
                    />
                  </div>
                  
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-bold text-slate-700">
                        Bank Reference / UTR No. *
                      </label>
                      <span className={"text-[10px] font-mono font-bold " + (utrNumber.length === 12 ? "text-emerald-600" : "text-slate-400")}>
                        {utrNumber.length}/12 digits
                      </span>
                    </div>
                    <input 
                      type="text" 
                      required 
                      maxLength={12}
                      value={utrNumber} 
                      onChange={(e) => setUtrNumber(cleanUTR(e.target.value))} 
                      placeholder="12 digits only (e.g. 428901847192)" 
                      className={"w-full px-3.5 py-2 rounded-xl bg-slate-50 border text-xs font-mono font-bold focus:bg-white focus:outline-none " + (utrNumber.length === 12 ? "border-emerald-400 text-emerald-800 bg-emerald-50/20" : "border-slate-200 text-slate-900 focus:border-brand-navy")} 
                    />
                    <p className={"text-[10px] mt-0.5 " + (utrNumber.length === 12 ? "text-emerald-600 font-bold" : "text-slate-400")}>
                      {utrNumber.length === 12 ? "✓ Valid 12-digit UTR Format" : "Must be strictly 12 digits (numeric only)"}
                    </p>
                  </div>
                </div>
              )}

              {paymentMode === "cash" && (
                <div className="space-y-1 animate-fade-in">
                  <label className="block text-xs font-bold text-slate-700">Collected By</label>
                  <input 
                    type="text" 
                    value={payerName} 
                    onChange={(e) => setPayerName(e.target.value)} 
                    placeholder="e.g. Received in cash at Hosur branch counter" 
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold focus:bg-white focus:border-brand-navy" 
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">Payment Date</label>
                  <input 
                    type="date" 
                    value={paymentDate} 
                    onChange={(e) => setPaymentDate(e.target.value)} 
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold focus:bg-white focus:border-brand-navy" 
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">Remarks / Notes</label>
                  <input 
                    type="text" 
                    value={notes} 
                    onChange={(e) => setNotes(e.target.value)} 
                    placeholder="Optional notes" 
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold focus:bg-white focus:border-brand-navy" 
                  />
                </div>
              </div>

              {parseFloat(amount) > 0 && (
                <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 flex items-center justify-between text-xs">
                  <span className="font-semibold text-blue-900">Remaining Balance After Payment:</span>
                  <span className="font-mono font-black text-blue-900 text-sm">
                    ₹{Math.max(0, (selectedTrip.balanceAmount || 0) - parseFloat(amount || 0)).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-end space-x-3 pt-3 border-t border-slate-200">
                <button 
                  type="button" 
                  onClick={() => setIsModalOpen(false)} 
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  disabled={isSaving} 
                  className="px-6 py-2.5 rounded-xl bg-brand-navy hover:bg-brand-navy-dark text-white text-xs font-bold shadow-md hover:shadow-lg transition cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? "Recording..." : "Confirm & Save Payment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* FULL PAYMENT HISTORY & SETTLEMENT AUDIT MODAL */}
      {isHistoryModalOpen && selectedTripForHistory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl max-w-2xl w-full p-6 sm:p-8 border border-slate-200 space-y-6 animate-scale-up my-8 max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-start justify-between pb-4 border-b border-slate-200">
              <div className="flex items-center space-x-3">
                <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700">
                  <Receipt className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center space-x-2">
                    <h3 className="text-xl font-black text-brand-navy font-display">Payment & Settlement History</h3>
                    <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase">
                      {selectedTripForHistory.status === "full_payment" ? "Fully Settled" : "Audit Trail"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Load #{selectedTripForHistory.load_id} · LR: {selectedTripForHistory.lr_number || "Direct"} · {selectedTripForHistory.clientName}
                  </p>
                </div>
              </div>
              <button 
                type="button" 
                onClick={() => setIsHistoryModalOpen(false)} 
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Trip Context Card */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Route</span>
                <p className="text-xs font-black text-slate-800 mt-0.5 truncate">{selectedTripForHistory.from_location} → {selectedTripForHistory.to_location}</p>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Total Freight</span>
                <p className="text-sm font-black font-mono text-slate-900 mt-0.5">₹{selectedTripForHistory.freightAmount.toLocaleString("en-IN")}</p>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-emerald-600 block">Total Paid</span>
                <p className="text-sm font-black font-mono text-emerald-700 mt-0.5">₹{selectedTripForHistory.totalPaidAmount.toLocaleString("en-IN")}</p>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-rose-600 block">Remaining Due</span>
                <p className="text-sm font-black font-mono text-rose-700 mt-0.5">₹{selectedTripForHistory.balanceAmount.toLocaleString("en-IN")}</p>
              </div>
            </div>

            {/* Payment Transactions Timeline / Table */}
            <div className="space-y-3">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center justify-between">
                <span>Transaction Breakdown & 12-Digit UTR Records</span>
                <span className="text-[11px] font-normal text-slate-500">
                  {getTripPayments(selectedTripForHistory).length} payment record(s)
                </span>
              </h4>

              {getTripPayments(selectedTripForHistory).length === 0 ? (
                <div className="p-8 text-center bg-slate-50 rounded-2xl border border-slate-200 text-slate-500 text-xs">
                  No payment transactions recorded for this trip yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                  {getTripPayments(selectedTripForHistory).map((pay, idx) => {
                    const typeLabels = {
                      advance: { text: "Advance Payment", cls: "bg-amber-100 text-amber-900 border-amber-300" },
                      half_payment: { text: "Half Payment", cls: "bg-blue-100 text-blue-900 border-blue-300" },
                      full_payment: { text: "Full Settlement", cls: "bg-emerald-100 text-emerald-900 border-emerald-300" },
                    };
                    const typeInfo = typeLabels[pay.payment_type] || { text: pay.payment_type || "Payment", cls: "bg-slate-100 text-slate-800 border-slate-300" };

                    return (
                      <div key={pay.id || idx} className="p-4 bg-white hover:bg-slate-50/80 transition space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-2">
                            <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center text-[10px] font-bold">
                              {idx + 1}
                            </span>
                            <span className={"px-2.5 py-0.5 rounded-full text-[10px] font-black border uppercase " + typeInfo.cls}>
                              {typeInfo.text}
                            </span>
                            <span className="text-xs font-semibold text-slate-500">
                              {pay.payment_date || "Date N/A"}
                            </span>
                          </div>
                          <span className="text-base font-black font-mono text-emerald-700">
                            ₹{parseFloat(pay.amount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs bg-slate-50/60 p-2.5 rounded-xl border border-slate-100">
                          <div>
                            <span className="text-[10px] font-bold text-slate-400 block uppercase">Payment Mode</span>
                            <span className="font-semibold text-slate-800 capitalize">
                              {pay.payment_mode === "cash" ? "Cash Collection" : "Online Bank Transfer"}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] font-bold text-slate-400 block uppercase">12-Digit UTR / Bank Ref</span>
                            <span className="font-mono font-bold text-indigo-700">
                              {pay.utr_number ? pay.utr_number : (pay.payment_mode === "cash" ? "Cash Received" : "N/A")}
                            </span>
                          </div>
                          {pay.payer_name && (
                            <div className="sm:col-span-2">
                              <span className="text-[10px] font-bold text-slate-400 block uppercase">Payer / Received By</span>
                              <span className="text-slate-700 font-medium">{pay.payer_name}</span>
                            </div>
                          )}
                          {pay.notes && (
                            <div className="sm:col-span-2">
                              <span className="text-[10px] font-bold text-slate-400 block uppercase">Notes / Remarks</span>
                              <span className="text-slate-600 italic text-[11px]">{pay.notes}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Settlement Status Banner */}
            {selectedTripForHistory.balanceAmount <= 0 ? (
              <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-2xl flex items-center justify-between text-emerald-950">
                <div className="flex items-center space-x-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  <div>
                    <p className="text-xs font-black">All Payments Cleared & Fully Reconciled</p>
                    <p className="text-[11px] text-emerald-700">Zero balance due. All UTR transactions audited.</p>
                  </div>
                </div>
                <span className="font-mono font-black text-sm text-emerald-800">
                  Balance: ₹0.00
                </span>
              </div>
            ) : (
              <div className="p-4 bg-rose-50 border border-rose-300 rounded-2xl flex items-center justify-between text-rose-950">
                <div className="flex items-center space-x-3">
                  <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
                  <div>
                    <p className="text-xs font-black">Partial Settlement</p>
                    <p className="text-[11px] text-rose-700">Pending balance remaining on this consignment.</p>
                  </div>
                </div>
                <span className="font-mono font-black text-sm text-rose-800">
                  Balance Due: ₹{selectedTripForHistory.balanceAmount.toLocaleString("en-IN")}
                </span>
              </div>
            )}

            {/* Modal Actions */}
            <div className="flex items-center justify-end space-x-3 pt-3 border-t border-slate-200">
              <button 
                type="button" 
                onClick={() => setIsHistoryModalOpen(false)} 
                className="px-5 py-2.5 rounded-xl bg-brand-navy hover:bg-brand-navy-dark text-white text-xs font-bold cursor-pointer transition shadow-sm"
              >
                Close History
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
