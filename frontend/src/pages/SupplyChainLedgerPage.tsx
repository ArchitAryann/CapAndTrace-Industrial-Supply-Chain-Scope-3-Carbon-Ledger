import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpFromLine,
  Boxes,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Globe2,
  Link2,
  Package,
  Plus,
  Search,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { useApp, type SupplyModuleTab } from '../context/AppContext';
import { verifyLedgerIntegrity } from '../services/ledgerService';
import {
  getVisibleIncomingDeliveriesForUser,
  getVisibleInventoryForUser,
  getVisibleLedgerEventsForUser,
  getVisibleOutgoingDeliveriesForUser,
  getVisibleProcurementsForUser,
  getVisibleProductsForUser,
} from '../services/repository';
import type {
  IncomingDelivery,
  IncomingDeliveryStatus,
  IndustryType,
  InventoryStatus,
  LedgerVerificationResult,
  OutgoingDelivery,
  OutgoingDeliveryStatus,
} from '../types/domain';

type LedgerCategoryFilter = 'all' | 'procurement' | 'deliveries' | 'inventory' | 'carbon';

const INDUSTRIES: IndustryType[] = [
  'Automotive',
  'Electronics',
  'Mining',
  'Food & Agriculture',
  'Textiles',
  'Construction',
  'Chemicals',
];

const TRANSPORT_MODES: IncomingDelivery['transportMode'][] = [
  'Heavy Road Freight',
  'Electric Rail Freight',
  'Ocean + Road Container',
  'Cold-Chain Reefer',
];

const INVENTORY_STATUS_STYLES: Record<InventoryStatus, string> = {
  'In Production': 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  'Quality Check': 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
  'Ready for Dispatch': 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  Dispatched: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700',
  Depleted: 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800',
};

const INCOMING_STATUS_STYLES: Record<IncomingDeliveryStatus, string> = {
  'In Transit': 'bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-800',
  Delivered: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  Delayed: 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800',
};

const OUTGOING_STATUS_STYLES: Record<OutgoingDeliveryStatus, string> = {
  Pending: 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  'In Transit': 'bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-800',
  Delivered: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
};

export const SupplyChainLedgerPage: React.FC = () => {
  const {
    db,
    currentUser,
    supplyLedgerTab: activeTab,
    setSupplyLedgerTab: setActiveTab,
    setActiveView,
    pushToast,
    actions,
  } = useApp();
  const [searchTerm, setSearchTerm] = useState('');

  // Modal toggles
  const [showInvModal, setShowInvModal] = useState(false);
  const [showProcModal, setShowProcModal] = useState(false);
  const [showIncModal, setShowIncModal] = useState(false);
  const [showOutModal, setShowOutModal] = useState(false);

  // Module E Ledger verification & expand state
  const [ledgerCat, setLedgerCat] = useState<LedgerCategoryFilter>('all');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [verification, setVerification] = useState<LedgerVerificationResult | null>(null);
  const [verifying, setVerifying] = useState(false);

  // Inventory form state
  const [invProdId, setInvProdId] = useState('');
  const [invCode, setInvCode] = useState('');
  const [invName, setInvName] = useState('');
  const [invCategory, setInvCategory] = useState<IndustryType>('Automotive');
  const [invProduced, setInvProduced] = useState('50');
  const [invAvail, setInvAvail] = useState('50');
  const [invUnit, setInvUnit] = useState('units');
  const [invDate, setInvDate] = useState('2026-12-08');
  const [invWarehouse, setInvWarehouse] = useState('Plant 1 Finished Goods Bay');
  const [invStatus, setInvStatus] = useState<InventoryStatus>('Ready for Dispatch');

  // Procurement form state
  const [procMaterial, setProcMaterial] = useState('');
  const [procGrade, setProcGrade] = useState('');
  const [procQty, setProcQty] = useState('500');
  const [procUnit, setProcUnit] = useState('kg');
  const [procSupplierId, setProcSupplierId] = useState('');
  const [procSupplierName, setProcSupplierName] = useState('');
  const [procOriginCountry, setProcOriginCountry] = useState('India');
  const [procOriginLoc, setProcOriginLoc] = useState('');
  const [procIsImported, setProcIsImported] = useState(false);
  const [procImportSource, setProcImportSource] = useState('');
  const [procPoRef, setProcPoRef] = useState('');
  const [procPurchaseDate, setProcPurchaseDate] = useState('2026-12-01');
  const [procArrivalDate, setProcArrivalDate] = useState('2026-12-08');
  const [procLinkedProdId, setProcLinkedProdId] = useState('');

  // Incoming Delivery form state
  const [incSupplierId, setIncSupplierId] = useState('');
  const [incSupplierName, setIncSupplierName] = useState('');
  const [incItemName, setIncItemName] = useState('');
  const [incItemCat, setIncItemCat] = useState<IncomingDelivery['itemCategory']>('Raw Material');
  const [incQty, setIncQty] = useState('250');
  const [incUnit, setIncUnit] = useState('kg');
  const [incOrigin, setIncOrigin] = useState('');
  const [incDest, setIncDest] = useState('Receiving Dock B');
  const [incDate, setIncDate] = useState('2026-12-08');
  const [incMode, setIncMode] = useState<IncomingDelivery['transportMode']>('Heavy Road Freight');
  const [incCarrier, setIncCarrier] = useState('GreenFleet Logistics');
  const [incTracking, setIncTracking] = useState('');
  const [incDist, setIncDist] = useState('320');
  const [incStatus, setIncStatus] = useState<IncomingDeliveryStatus>('In Transit');

  // Outgoing Delivery form state
  const [outInvId, setOutInvId] = useState('');
  const [outQty, setOutQty] = useState('10');
  const [outCustomer, setOutCustomer] = useState('');
  const [outCustRegion, setOutCustRegion] = useState('');
  const [outDest, setOutDest] = useState('');
  const [outDate, setOutDate] = useState('2026-12-08');
  const [outMode, setOutMode] = useState<OutgoingDelivery['transportMode']>('Heavy Road Freight');
  const [outCarrier, setOutCarrier] = useState('GreenFleet Logistics');
  const [outTracking, setOutTracking] = useState('');
  const [outDist, setOutDist] = useState('410');
  const [outStatus, setOutStatus] = useState<OutgoingDeliveryStatus>('Pending');

  const visibleProducts = useMemo(() => {
    if (!db || !currentUser) return [];
    return getVisibleProductsForUser(db, currentUser);
  }, [db, currentUser]);

  const inventory = useMemo(() => {
    if (!db || !currentUser) return [];
    return getVisibleInventoryForUser(db, currentUser);
  }, [db, currentUser]);

  const procurements = useMemo(() => {
    if (!db || !currentUser) return [];
    return getVisibleProcurementsForUser(db, currentUser);
  }, [db, currentUser]);

  const incomingDeliveries = useMemo(() => {
    if (!db || !currentUser) return [];
    return getVisibleIncomingDeliveriesForUser(db, currentUser);
  }, [db, currentUser]);

  const outgoingDeliveries = useMemo(() => {
    if (!db || !currentUser) return [];
    return getVisibleOutgoingDeliveriesForUser(db, currentUser);
  }, [db, currentUser]);

  const ledgerEvents = useMemo(() => {
    if (!db || !currentUser) return [];
    const visible = getVisibleLedgerEventsForUser(db, currentUser);
    return [...visible].sort((a, b) => b.sequence - a.sequence);
  }, [db, currentUser]);

  if (!db || !currentUser) return null;

  const org = db.organizations.find((o) => o.id === currentUser.organizationId);
  const suppliers = db.organizations.filter((o) => o.type === 'supplier');
  const prodMap = new Map(db.products.map((p) => [p.id, p]));
  const compMap = new Map(db.components.map((c) => [c.id, c]));
  const query = searchTerm.trim().toLowerCase();
  const canMutate = currentUser.role === 'manufacturer' || currentUser.role === 'admin';

  const filteredInventory = inventory.filter(
    (item) =>
      !query ||
      item.productName.toLowerCase().includes(query) ||
      item.productCode.toLowerCase().includes(query) ||
      item.category.toLowerCase().includes(query) ||
      item.status.toLowerCase().includes(query)
  );

  const filteredProcurements = procurements.filter((p) => {
    const linkedProd = prodMap.get(p.productId)?.name ?? '';
    return (
      !query ||
      p.materialName.toLowerCase().includes(query) ||
      p.supplierName.toLowerCase().includes(query) ||
      p.originCountry.toLowerCase().includes(query) ||
      linkedProd.toLowerCase().includes(query)
    );
  });

  const filteredIncoming = incomingDeliveries.filter(
    (d) =>
      !query ||
      d.itemName.toLowerCase().includes(query) ||
      d.supplierName.toLowerCase().includes(query) ||
      d.trackingRef.toLowerCase().includes(query) ||
      d.origin.toLowerCase().includes(query)
  );

  const filteredOutgoing = outgoingDeliveries.filter(
    (d) =>
      !query ||
      d.productName.toLowerCase().includes(query) ||
      d.customerName.toLowerCase().includes(query) ||
      d.deliveryDestination.toLowerCase().includes(query) ||
      d.trackingRef.toLowerCase().includes(query)
  );

  const filteredLedger = ledgerEvents.filter((evt) => {
    if (ledgerCat === 'procurement' && evt.eventType !== 'MaterialProcured' && evt.eventType !== 'MaterialImported') {
      return false;
    }
    if (
      ledgerCat === 'deliveries' &&
      evt.eventType !== 'IncomingDelivered' &&
      evt.eventType !== 'OutgoingDispatched' &&
      evt.eventType !== 'DeliveryStatusUpdated'
    ) {
      return false;
    }
    if (
      ledgerCat === 'inventory' &&
      evt.eventType !== 'ProductionRecorded' &&
      evt.eventType !== 'InventoryUpdated'
    ) {
      return false;
    }
    if (
      ledgerCat === 'carbon' &&
      (evt.eventType === 'MaterialProcured' ||
        evt.eventType === 'MaterialImported' ||
        evt.eventType === 'IncomingDelivered' ||
        evt.eventType === 'ProductionRecorded' ||
        evt.eventType === 'InventoryUpdated' ||
        evt.eventType === 'OutgoingDispatched' ||
        evt.eventType === 'DeliveryStatusUpdated')
    ) {
      return false;
    }
    if (!query) return true;
    return (
      evt.eventType.toLowerCase().includes(query) ||
      evt.actorName.toLowerCase().includes(query) ||
      JSON.stringify(evt.payload).toLowerCase().includes(query)
    );
  });

  const handleVerifyIntegrity = async () => {
    setVerifying(true);
    const res = await verifyLedgerIntegrity(db.ledgerEvents);
    setVerification(res);
    setVerifying(false);
    pushToast({
      title: res.isValid ? 'SHA-256 Chain Verified' : 'Integrity Alert',
      message: res.isValid
        ? `All ${res.totalEvents} supply chain & carbon ledger events verified.`
        : `Broken hash detected at ${res.firstBrokenEventId}.`,
      type: res.isValid ? 'success' : 'error',
    });
  };

  const handleCreateInventory = async (e: React.FormEvent) => {
    e.preventDefault();
    const selectedProd = visibleProducts.find((p) => p.id === invProdId);
    const finalName = invName.trim() || selectedProd?.name || '';
    const finalCode = invCode.trim() || selectedProd?.sku || `SKU-${Date.now().toString().slice(-4)}`;
    if (!finalName) return;
    await actions.recordInventory({
      productId: selectedProd?.id ?? (visibleProducts[0]?.id || 'prod-custom'),
      productCode: finalCode,
      productName: finalName,
      category: invCategory,
      quantityProduced: parseFloat(invProduced) || 0,
      availableStock: parseFloat(invAvail) || 0,
      unit: invUnit || 'units',
      productionDate: invDate,
      warehouseLocation: invWarehouse,
      status: invStatus,
    });
    setShowInvModal(false);
    setInvName('');
    setInvCode('');
  };

  const handleCreateProcurement = async (e: React.FormEvent) => {
    e.preventDefault();
    const sup = suppliers.find((s) => s.id === procSupplierId);
    const linkedProd = visibleProducts.find((p) => p.id === procLinkedProdId) ?? visibleProducts[0];
    if (!procMaterial.trim()) return;
    await actions.recordProcurement({
      productId: linkedProd?.id ?? 'prod-general',
      materialName: procMaterial.trim(),
      materialGrade: procGrade.trim() || 'Industrial Grade',
      quantity: parseFloat(procQty) || 0,
      unit: procUnit || 'kg',
      supplierOrgId: sup?.id ?? (suppliers[0]?.id || 'org-sup-external'),
      supplierName: procSupplierName.trim() || sup?.name || 'External Supplier',
      originCountry: procOriginCountry.trim() || 'India',
      originLocation: procOriginLoc.trim() || 'Industrial Hub',
      isImported: procIsImported,
      importSourceDetails: procIsImported
        ? procImportSource.trim() || `${procOriginCountry} Port Customs Clearance`
        : 'Domestic Direct Supply',
      purchaseOrderRef: procPoRef.trim() || `PO-${Date.now().toString().slice(-5)}`,
      purchaseDate: procPurchaseDate,
      arrivalDate: procArrivalDate,
      status: 'Received',
    });
    setShowProcModal(false);
    setProcMaterial('');
    setProcGrade('');
    setProcPoRef('');
  };

  const handleCreateIncoming = async (e: React.FormEvent) => {
    e.preventDefault();
    const sup = suppliers.find((s) => s.id === incSupplierId);
    if (!incItemName.trim()) return;
    await actions.recordIncomingDelivery({
      supplierOrgId: sup?.id ?? (suppliers[0]?.id || 'org-sup-external'),
      supplierName: incSupplierName.trim() || sup?.name || 'External Supplier',
      itemName: incItemName.trim(),
      itemCategory: incItemCat,
      quantityReceived: parseFloat(incQty) || 0,
      unit: incUnit || 'kg',
      origin: incOrigin.trim() || 'Supplier Plant',
      destination: incDest.trim() || 'Plant Receiving Dock',
      deliveryDate: incDate,
      transportMode: incMode,
      carrierName: incCarrier.trim() || 'Freight Carrier',
      trackingRef: incTracking.trim() || `TRK-IN-${Date.now().toString().slice(-4)}`,
      distanceKm: parseFloat(incDist) || 0,
      status: incStatus,
    });
    setShowIncModal(false);
    setIncItemName('');
    setIncTracking('');
  };

  const handleCreateOutgoing = async (e: React.FormEvent) => {
    e.preventDefault();
    const inv = inventory.find((i) => i.id === outInvId) ?? inventory[0];
    if (!inv || !outCustomer.trim()) return;
    const ok = await actions.recordOutgoingDelivery({
      productId: inv.productId,
      batchId: inv.batchId,
      inventoryId: inv.id,
      productName: inv.productName,
      quantity: parseFloat(outQty) || 1,
      unit: inv.unit,
      customerName: outCustomer.trim(),
      customerRegion: outCustRegion.trim() || 'India',
      deliveryDestination: outDest.trim() || outCustRegion.trim() || 'Customer Hub',
      dispatchDate: outDate,
      transportMode: outMode,
      carrierName: outCarrier.trim() || 'Logistics Partner',
      trackingRef: outTracking.trim() || `TRK-OUT-${Date.now().toString().slice(-4)}`,
      distanceKm: parseFloat(outDist) || 0,
      status: outStatus,
    });
    if (ok) {
      setShowOutModal(false);
      setOutCustomer('');
      setOutCustRegion('');
      setOutDest('');
      setOutTracking('');
    }
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const totalAvailableUnits = inventory.reduce((s, i) => s + i.availableStock, 0);
  const delayedIncoming = incomingDeliveries.filter((d) => d.status === 'Delayed').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <button
              onClick={() => setActiveView('business-home')}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-sky-700 dark:hover:text-sky-400 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Business Hub</span>
            </button>
            <span className="text-slate-300 dark:text-slate-700">/</span>
            <span className="text-xs font-medium text-sky-700 dark:text-sky-400">
              {org?.name ?? 'Business'} · Product &amp; Supply Chain Ledger
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Product &amp; Supply Chain Ledger
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Track every product, raw material procurement, import source, incoming receipt, and outgoing customer dispatch in one SHA-256 ledger.
          </p>
        </div>

        <button
          onClick={() => setActiveView('dashboard')}
          className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          Switch to Carbon Dashboard
        </button>
      </div>

      {/* Summary KPI Strip */}
      <section className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Product Inventory</p>
          <p className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {inventory.length} SKUs
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {totalAvailableUnits} units available
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Material Procurements</p>
          <p className="text-xl font-bold font-mono tabular-nums text-sky-700 dark:text-sky-400 mt-1">
            {procurements.length}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {procurements.filter((p) => p.isImported).length} international imports
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Incoming Deliveries</p>
          <p className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {incomingDeliveries.length}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {delayedIncoming > 0 ? `${delayedIncoming} delayed` : 'On schedule'}
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Outgoing Deliveries</p>
          <p className="text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
            {outgoingDeliveries.length}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {outgoingDeliveries.filter((d) => d.status === 'Delivered').length} delivered
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 col-span-2 md:col-span-1">
          <p className="text-xs text-slate-500 dark:text-slate-400">SHA-256 Ledger Events</p>
          <p className="text-xl font-bold font-mono tabular-nums text-indigo-700 dark:text-indigo-400 mt-1">
            {ledgerEvents.length}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Hash-chained records
          </p>
        </div>
      </section>

      {/* Module Selector Tabs + Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-fit">
          {(
            [
              { id: 'inventory', label: 'A. Product Inventory', icon: <Boxes className="w-3.5 h-3.5" /> },
              { id: 'procurement', label: 'B. Raw Materials', icon: <Globe2 className="w-3.5 h-3.5" /> },
              { id: 'incoming', label: 'C. Incoming Deliveries', icon: <ArrowDownToLine className="w-3.5 h-3.5" /> },
              { id: 'outgoing', label: 'D. Outgoing Deliveries', icon: <ArrowUpFromLine className="w-3.5 h-3.5" /> },
              { id: 'ledger', label: 'E. Complete Supply Ledger', icon: <Link2 className="w-3.5 h-3.5" /> },
            ] as Array<{ id: SupplyModuleTab; label: string; icon: React.ReactNode }>
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-white dark:bg-slate-800 text-sky-700 dark:text-sky-300 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search SKU, material, supplier, tracking…"
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>
      </div>

      {/* MODULE A: PRODUCT INVENTORY */}
      {activeTab === 'inventory' && (
        <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                A. Product Inventory ({filteredInventory.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Complete list of finished and in-progress products manufactured or stocked by your business
              </p>
            </div>
            {canMutate && (
              <button
                onClick={() => {
                  setInvProdId(visibleProducts[0]?.id ?? '');
                  setShowInvModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-sky-600 hover:bg-sky-700 text-white transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Record Inventory Batch</span>
              </button>
            )}
          </div>

          {filteredInventory.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              No product inventory records match your current filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-800/40">
                    <th className="py-3 px-4 font-medium">Product &amp; Unique ID</th>
                    <th className="py-3 px-4 font-medium">Category</th>
                    <th className="py-3 px-4 font-medium text-right">Qty Produced</th>
                    <th className="py-3 px-4 font-medium text-right">Available Stock</th>
                    <th className="py-3 px-4 font-medium">Production Date</th>
                    <th className="py-3 px-4 font-medium">Warehouse</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    {canMutate && <th className="py-3 px-4 font-medium text-right">Update</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredInventory.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {item.productName}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          {item.productCode}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                        {item.category}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {item.quantityProduced} {item.unit}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                        {item.availableStock} {item.unit}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {item.productionDate}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                        {item.warehouseLocation}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-medium ${INVENTORY_STATUS_STYLES[item.status]}`}
                        >
                          {item.status}
                        </span>
                      </td>
                      {canMutate && (
                        <td className="py-3 px-4 text-right">
                          <select
                            aria-label={`Status for ${item.productName}`}
                            value={item.status}
                            onChange={(e) =>
                              actions.updateInventoryStatus({
                                inventoryId: item.id,
                                status: e.target.value as InventoryStatus,
                              })
                            }
                            className="text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1"
                          >
                            <option value="In Production">In Production</option>
                            <option value="Quality Check">Quality Check</option>
                            <option value="Ready for Dispatch">Ready for Dispatch</option>
                            <option value="Dispatched">Dispatched</option>
                            <option value="Depleted">Depleted</option>
                          </select>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* MODULE B: SUPPLIER RECORDS & RAW MATERIAL PROCUREMENT */}
      {activeTab === 'procurement' && (
        <div className="space-y-4">
          {/* Registered Suppliers Overview */}
          <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Registered Supplier Partners ({suppliers.length})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Verified raw material and component suppliers linked to procurements and deliveries
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveView('supplier')}
                className="text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap self-start sm:self-auto"
              >
                Open Supplier Activity Portal →
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {suppliers.map((sup) => {
                const procCount = procurements.filter((p) => p.supplierOrgId === sup.id).length;
                const delCount = incomingDeliveries.filter((d) => d.supplierOrgId === sup.id).length;
                return (
                  <div
                    key={sup.id}
                    className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30"
                  >
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {sup.name}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      {sup.industryFocus ?? 'Industrial'} · {sup.region}
                    </p>
                    <p className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300 mt-2">
                      {procCount} procurements · {delCount} deliveries
                    </p>
                  </div>
                );
              })}
            </div>
          </section>

        <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                B. Raw Material Procurement &amp; Import Sources ({filteredProcurements.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Origin country, supplier, import channel, purchase/arrival timeline, and BOM product linkage
              </p>
            </div>
            {canMutate && (
              <button
                onClick={() => {
                  setProcSupplierId(suppliers[0]?.id ?? '');
                  setProcLinkedProdId(visibleProducts[0]?.id ?? '');
                  setShowProcModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-sky-600 hover:bg-sky-700 text-white transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Log Material Procurement</span>
              </button>
            )}
          </div>

          {filteredProcurements.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              No raw material procurement records match your search.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-800/40">
                    <th className="py-3 px-4 font-medium">Raw Material &amp; Grade</th>
                    <th className="py-3 px-4 font-medium text-right">Quantity</th>
                    <th className="py-3 px-4 font-medium">Supplier / Manufacturer</th>
                    <th className="py-3 px-4 font-medium">Origin &amp; Import Details</th>
                    <th className="py-3 px-4 font-medium">Purchase / Arrival</th>
                    <th className="py-3 px-4 font-medium">Linked Product / BOM</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredProcurements.map((p) => {
                    const linkedProduct = prodMap.get(p.productId);
                    const linkedComp = p.bomComponentId ? compMap.get(p.bomComponentId) : undefined;
                    return (
                      <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {p.materialName}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {p.materialGrade} · <span className="font-mono">{p.purchaseOrderRef}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                          {p.quantity} {p.unit}
                        </td>
                        <td className="py-3 px-4 text-slate-800 dark:text-slate-200">
                          {p.supplierName}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900 dark:text-white">
                            {p.originCountry} · {p.originLocation}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {p.isImported ? `Imported · ${p.importSourceDetails}` : p.importSourceDetails}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300">
                          <div>PO: {p.purchaseDate}</div>
                          <div>Arr: {p.arrivalDate}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900 dark:text-white">
                            {linkedProduct?.name ?? 'General Stock'}
                          </div>
                          {linkedComp && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              BOM: {linkedComp.name}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
        </div>
      )}

      {/* MODULE C: INCOMING DELIVERIES */}
      {activeTab === 'incoming' && (
        <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                C. Incoming Deliveries ({filteredIncoming.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Raw materials &amp; supplier shipments received or in transit with transport mode and freight emissions
              </p>
            </div>
            {canMutate && (
              <button
                onClick={() => {
                  setIncSupplierId(suppliers[0]?.id ?? '');
                  setShowIncModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-sky-600 hover:bg-sky-700 text-white transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Log Incoming Delivery</span>
              </button>
            )}
          </div>

          {filteredIncoming.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              No incoming deliveries match your search.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-800/40">
                    <th className="py-3 px-4 font-medium">Material / Item</th>
                    <th className="py-3 px-4 font-medium">Supplier</th>
                    <th className="py-3 px-4 font-medium text-right">Qty Received</th>
                    <th className="py-3 px-4 font-medium">Origin → Destination</th>
                    <th className="py-3 px-4 font-medium">Delivery Date</th>
                    <th className="py-3 px-4 font-medium">Transport &amp; CO2e</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredIncoming.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">{d.itemName}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {d.itemCategory} · <span className="font-mono">{d.trackingRef}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-800 dark:text-slate-200">{d.supplierName}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                        {d.quantityReceived} {d.unit}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                        <div>{d.origin}</div>
                        <div className="text-[11px] text-slate-400">→ {d.destination}</div>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {d.deliveryDate}
                      </td>
                      <td className="py-3 px-4 text-[11px] text-slate-600 dark:text-slate-300">
                        <div className="font-medium">
                          {d.transportMode} · {d.carrierName}
                        </div>
                        <div className="font-mono tabular-nums text-indigo-700 dark:text-indigo-400">
                          {d.distanceKm} km · {d.estimatedTransportCo2eKg.toFixed(1)} kg CO2e
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        {canMutate ? (
                          <select
                            aria-label={`Delivery status for ${d.itemName}`}
                            value={d.status}
                            onChange={(e) =>
                              actions.updateIncomingStatus(d.id, e.target.value as IncomingDeliveryStatus)
                            }
                            className={`text-[11px] font-medium rounded border px-2 py-1 ${INCOMING_STATUS_STYLES[d.status]}`}
                          >
                            <option value="In Transit">In Transit</option>
                            <option value="Delivered">Delivered</option>
                            <option value="Delayed">Delayed</option>
                          </select>
                        ) : (
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-medium ${INCOMING_STATUS_STYLES[d.status]}`}
                          >
                            {d.status}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* MODULE D: OUTGOING DELIVERIES */}
      {activeTab === 'outgoing' && (
        <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                D. Outgoing Deliveries ({filteredOutgoing.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Finished goods dispatched to customers with automatic stock deduction and SHA-256 ledger logging
              </p>
            </div>
            {canMutate && inventory.length > 0 && (
              <button
                onClick={() => {
                  const firstAvail = inventory.find((i) => i.availableStock > 0) ?? inventory[0];
                  setOutInvId(firstAvail?.id ?? '');
                  setShowOutModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-sky-600 hover:bg-sky-700 text-white transition-colors whitespace-nowrap"
              >
                <Truck className="w-3.5 h-3.5" />
                <span>Dispatch Product Shipment</span>
              </button>
            )}
          </div>

          {filteredOutgoing.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              No outgoing deliveries match your search.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-800/40">
                    <th className="py-3 px-4 font-medium">Product &amp; Tracking</th>
                    <th className="py-3 px-4 font-medium text-right">Qty</th>
                    <th className="py-3 px-4 font-medium">Customer / Receiving Business</th>
                    <th className="py-3 px-4 font-medium">Destination</th>
                    <th className="py-3 px-4 font-medium">Dispatch Date</th>
                    <th className="py-3 px-4 font-medium">Transport &amp; CO2e</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredOutgoing.map((d) => {
                    const prod = prodMap.get(d.productId);
                    return (
                      <tr key={d.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 dark:text-white">{d.productName}</div>
                          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                            {prod?.sku ?? d.productId} · {d.trackingRef}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                          {d.quantity} {d.unit}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900 dark:text-white">{d.customerName}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">{d.customerRegion}</div>
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                          {d.deliveryDestination}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {d.dispatchDate}
                        </td>
                        <td className="py-3 px-4 text-[11px] text-slate-600 dark:text-slate-300">
                          <div className="font-medium">
                            {d.transportMode} · {d.carrierName}
                          </div>
                          <div className="font-mono tabular-nums text-indigo-700 dark:text-indigo-400">
                            {d.distanceKm} km · {d.estimatedTransportCo2eKg.toFixed(1)} kg CO2e
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          {canMutate ? (
                            <select
                              aria-label={`Outgoing status for ${d.productName}`}
                              value={d.status}
                              onChange={(e) =>
                                actions.updateOutgoingStatus(d.id, e.target.value as OutgoingDeliveryStatus)
                              }
                              className={`text-[11px] font-medium rounded border px-2 py-1 ${OUTGOING_STATUS_STYLES[d.status]}`}
                            >
                              <option value="Pending">Pending</option>
                              <option value="In Transit">In Transit</option>
                              <option value="Delivered">Delivered</option>
                            </select>
                          ) : (
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-medium ${OUTGOING_STATUS_STYLES[d.status]}`}
                            >
                              {d.status}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* MODULE E: COMPLETE SUPPLY CHAIN LEDGER */}
      {activeTab === 'ledger' && (
        <section className="space-y-4">
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'All Activity' },
                  { id: 'procurement', label: 'Procurement & Imports' },
                  { id: 'deliveries', label: 'Incoming & Outgoing' },
                  { id: 'inventory', label: 'Production & Inventory' },
                  { id: 'carbon', label: 'Carbon & Approvals' },
                ] as Array<{ id: LedgerCategoryFilter; label: string }>
              ).map((c) => (
                <button
                  key={c.id}
                  onClick={() => setLedgerCat(c.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                    ledgerCat === c.id
                      ? 'bg-sky-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <button
              onClick={handleVerifyIntegrity}
              disabled={verifying}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors whitespace-nowrap self-start md:self-auto"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{verifying ? 'Verifying SHA-256…' : 'Verify SHA-256 Chain'}</span>
            </button>
          </div>

          {verification && (
            <div
              className={`p-4 rounded-xl border flex items-start gap-3 ${
                verification.isValid
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                  : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
              }`}
            >
              {verification.isValid ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertOctagon className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              )}
              <div className="text-xs">
                <p className="font-bold text-sm">
                  {verification.isValid
                    ? `Supply Chain & Carbon Ledger Verified (${verification.validCount}/${verification.totalEvents} hash-chained events)`
                    : `Integrity Failure (${verification.brokenCount} broken event(s))`}
                </p>
                <p className="mt-0.5 opacity-90">
                  {verification.isValid
                    ? 'Every procurement, import, delivery, inventory update, and carbon event matches its canonical SHA-256 digest and previousEventHash pointer.'
                    : `Tampering detected starting at ${verification.firstBrokenEventId}.`}
                </p>
              </div>
            </div>
          )}

          <div className="space-y-2.5">
            {filteredLedger.map((evt) => {
              const isExpanded = expandedIds.has(evt.eventId);
              const payload = evt.payload as Record<string, unknown>;
              const summaryText =
                typeof payload.materialName === 'string'
                  ? `${payload.materialName} (${payload.quantity ?? ''} ${payload.unit ?? ''}) · ${payload.supplierName ?? ''}`
                  : typeof payload.itemName === 'string'
                    ? `${payload.itemName} (${payload.quantityReceived ?? ''} ${payload.unit ?? ''}) · ${payload.status ?? ''}`
                    : typeof payload.customerName === 'string'
                      ? `${payload.productName ?? ''} → ${payload.customerName} (${payload.quantity ?? ''} ${payload.unit ?? ''})`
                      : typeof payload.productName === 'string'
                        ? `${payload.productName} (${payload.productCode ?? ''}) · ${payload.status ?? ''}`
                        : `Batch ${evt.batchId} · Component ${evt.componentId}`;

              return (
                <div
                  key={evt.eventId}
                  className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 font-mono text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-300 shrink-0">
                        #{evt.sequence}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900 dark:text-white">
                            {evt.eventType}
                          </span>
                          <span className="text-xs text-slate-600 dark:text-slate-300 truncate">
                            {summaryText}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5">
                          <Clock className="w-3 h-3" />
                          <span>
                            {evt.actorName} · {new Date(evt.createdAt).toLocaleString()}
                          </span>
                        </p>
                      </div>
                    </div>

                    <button
                      onClick={() => toggleExpand(evt.eventId)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline shrink-0 self-start md:self-center"
                    >
                      {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                      <span>{isExpanded ? 'Hide Proof' : 'Inspect SHA-256 Proof'}</span>
                    </button>
                  </div>

                  {isExpanded && (
                    <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] font-mono">
                        <div className="p-2 rounded bg-slate-50 dark:bg-slate-800/70 truncate">
                          Event Hash: {evt.eventHash}
                        </div>
                        <div className="p-2 rounded bg-slate-50 dark:bg-slate-800/70 truncate">
                          Prev Hash: {evt.previousEventHash}
                        </div>
                      </div>
                      <pre className="p-3 rounded-lg bg-slate-950 text-slate-100 text-[11px] font-mono overflow-x-auto">
                        {JSON.stringify(evt.payload, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              );
            })}
            {filteredLedger.length === 0 && (
              <div className="p-10 text-center bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                No ledger records match your filter.
              </div>
            )}
          </div>
        </section>
      )}

      {/* MODAL A: Record Inventory */}
      {showInvModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handleCreateInventory}
            className="w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center gap-2">
              <Package className="w-5 h-5 text-sky-600" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Record Product Inventory
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Link Catalog Product (Optional)</label>
                <select
                  value={invProdId}
                  onChange={(e) => {
                    const p = visibleProducts.find((x) => x.id === e.target.value);
                    setInvProdId(e.target.value);
                    if (p) {
                      setInvName(p.name);
                      setInvCode(p.sku);
                      setInvCategory(p.industry);
                    }
                  }}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                >
                  <option value="">Custom Product Entry</option>
                  {visibleProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.sku})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Product Name *</label>
                <input
                  required
                  value={invName}
                  onChange={(e) => setInvName(e.target.value)}
                  placeholder="e.g. EV Chassis Assembly"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Unique Product ID / SKU *</label>
                <input
                  required
                  value={invCode}
                  onChange={(e) => setInvCode(e.target.value)}
                  placeholder="APX-EVC-01"
                  className="w-full font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Category *</label>
                <select
                  value={invCategory}
                  onChange={(e) => setInvCategory(e.target.value as IndustryType)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                >
                  {INDUSTRIES.map((ind) => (
                    <option key={ind} value={ind}>
                      {ind}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Production Date</label>
                <input
                  type="date"
                  value={invDate}
                  onChange={(e) => setInvDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Quantity Produced</label>
                <input
                  type="number"
                  min="1"
                  value={invProduced}
                  onChange={(e) => setInvProduced(e.target.value)}
                  className="w-full font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Available Stock</label>
                <input
                  type="number"
                  min="0"
                  value={invAvail}
                  onChange={(e) => setInvAvail(e.target.value)}
                  className="w-full font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Unit</label>
                <input
                  value={invUnit}
                  onChange={(e) => setInvUnit(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Status</label>
                <select
                  value={invStatus}
                  onChange={(e) => setInvStatus(e.target.value as InventoryStatus)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                >
                  <option value="Ready for Dispatch">Ready for Dispatch</option>
                  <option value="In Production">In Production</option>
                  <option value="Quality Check">Quality Check</option>
                  <option value="Dispatched">Dispatched</option>
                  <option value="Depleted">Depleted</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Warehouse Location</label>
                <input
                  value={invWarehouse}
                  onChange={(e) => setInvWarehouse(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowInvModal(false)}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-sky-600 hover:bg-sky-700 text-white"
              >
                Save &amp; Seal to Ledger
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL B: Raw Material Procurement */}
      {showProcModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handleCreateProcurement}
            className="w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Log Raw Material Procurement / Import
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Raw Material Name *</label>
                <input
                  required
                  value={procMaterial}
                  onChange={(e) => setProcMaterial(e.target.value)}
                  placeholder="e.g. Recycled Aluminium Billet"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Specification / Grade</label>
                <input
                  value={procGrade}
                  onChange={(e) => setProcGrade(e.target.value)}
                  placeholder="e.g. AA6061-T6"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Quantity *</label>
                <input
                  required
                  type="number"
                  min="0.1"
                  step="0.1"
                  value={procQty}
                  onChange={(e) => setProcQty(e.target.value)}
                  className="w-full font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Unit</label>
                <input
                  value={procUnit}
                  onChange={(e) => setProcUnit(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Registered Supplier</label>
                <select
                  value={procSupplierId}
                  onChange={(e) => setProcSupplierId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                >
                  <option value="">External Supplier (Type Below)</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.region})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Supplier Name Override</label>
                <input
                  value={procSupplierName}
                  onChange={(e) => setProcSupplierName(e.target.value)}
                  placeholder="Optional external vendor name"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Origin Country *</label>
                <input
                  required
                  value={procOriginCountry}
                  onChange={(e) => setProcOriginCountry(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Origin City / Plant *</label>
                <input
                  required
                  value={procOriginLoc}
                  onChange={(e) => setProcOriginLoc(e.target.value)}
                  placeholder="e.g. Jamshedpur"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">PO Reference</label>
                <input
                  value={procPoRef}
                  onChange={(e) => setProcPoRef(e.target.value)}
                  placeholder="PO-2026-884"
                  className="w-full font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div className="flex items-center gap-2 pt-5">
                <input
                  id="proc-imported"
                  type="checkbox"
                  checked={procIsImported}
                  onChange={(e) => setProcIsImported(e.target.checked)}
                />
                <label htmlFor="proc-imported" className="font-medium">
                  International Import
                </label>
              </div>
              {procIsImported && (
                <div className="sm:col-span-2">
                  <label className="block font-medium mb-1">Import Source / Customs Port</label>
                  <input
                    value={procImportSource}
                    onChange={(e) => setProcImportSource(e.target.value)}
                    placeholder="e.g. Hamburg Port -> Nhava Sheva Customs"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                  />
                </div>
              )}
              <div>
                <label className="block font-medium mb-1">Purchase Date</label>
                <input
                  type="date"
                  value={procPurchaseDate}
                  onChange={(e) => setProcPurchaseDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Arrival Date</label>
                <input
                  type="date"
                  value={procArrivalDate}
                  onChange={(e) => setProcArrivalDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Associated Product</label>
                <select
                  value={procLinkedProdId}
                  onChange={(e) => setProcLinkedProdId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                >
                  {visibleProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.sku})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowProcModal(false)}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-sky-600 hover:bg-sky-700 text-white"
              >
                Record &amp; Seal to Ledger
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL C: Incoming Delivery */}
      {showIncModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handleCreateIncoming}
            className="w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Log Incoming Delivery
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Material / Item Name *</label>
                <input
                  required
                  value={incItemName}
                  onChange={(e) => setIncItemName(e.target.value)}
                  placeholder="e.g. Copper Busbar Reels"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Category</label>
                <select
                  value={incItemCat}
                  onChange={(e) =>
                    setIncItemCat(e.target.value as IncomingDelivery['itemCategory'])
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                >
                  <option value="Raw Material">Raw Material</option>
                  <option value="Sub-Assembly">Sub-Assembly</option>
                  <option value="Packaging">Packaging</option>
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Supplier</label>
                <select
                  value={incSupplierId}
                  onChange={(e) => setIncSupplierId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                >
                  <option value="">External Supplier</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Supplier Name (if external)</label>
                <input
                  value={incSupplierName}
                  onChange={(e) => setIncSupplierName(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Quantity Received *</label>
                <input
                  required
                  type="number"
                  min="0.1"
                  step="0.1"
                  value={incQty}
                  onChange={(e) => setIncQty(e.target.value)}
                  className="w-full font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Unit</label>
                <input
                  value={incUnit}
                  onChange={(e) => setIncUnit(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Origin *</label>
                <input
                  required
                  value={incOrigin}
                  onChange={(e) => setIncOrigin(e.target.value)}
                  placeholder="City / Port"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Destination *</label>
                <input
                  required
                  value={incDest}
                  onChange={(e) => setIncDest(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Delivery Date</label>
                <input
                  type="date"
                  value={incDate}
                  onChange={(e) => setIncDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Transport Mode</label>
                <select
                  value={incMode}
                  onChange={(e) => setIncMode(e.target.value as IncomingDelivery['transportMode'])}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                >
                  {TRANSPORT_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Carrier Name</label>
                <input
                  value={incCarrier}
                  onChange={(e) => setIncCarrier(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Tracking Reference</label>
                <input
                  value={incTracking}
                  onChange={(e) => setIncTracking(e.target.value)}
                  placeholder="TRK-IN-..."
                  className="w-full font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Distance (km)</label>
                <input
                  type="number"
                  min="0"
                  value={incDist}
                  onChange={(e) => setIncDist(e.target.value)}
                  className="w-full font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Status</label>
                <select
                  value={incStatus}
                  onChange={(e) => setIncStatus(e.target.value as IncomingDeliveryStatus)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                >
                  <option value="In Transit">In Transit</option>
                  <option value="Delivered">Delivered</option>
                  <option value="Delayed">Delayed</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowIncModal(false)}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-sky-600 hover:bg-sky-700 text-white"
              >
                Log &amp; Seal to Ledger
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL D: Outgoing Delivery */}
      {showOutModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handleCreateOutgoing}
            className="w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Dispatch Finished Product (Outgoing Delivery)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Select Product from Inventory *</label>
                <select
                  value={outInvId}
                  onChange={(e) => setOutInvId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                >
                  {inventory.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.productName} ({i.productCode}) — {i.availableStock} {i.unit} available
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Quantity Dispatched *</label>
                <input
                  required
                  type="number"
                  min="1"
                  value={outQty}
                  onChange={(e) => setOutQty(e.target.value)}
                  className="w-full font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Dispatch Date</label>
                <input
                  type="date"
                  value={outDate}
                  onChange={(e) => setOutDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Customer / Receiving Business *</label>
                <input
                  required
                  value={outCustomer}
                  onChange={(e) => setOutCustomer(e.target.value)}
                  placeholder="e.g. VoltDrive Mobility Pvt Ltd"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Customer Region</label>
                <input
                  value={outCustRegion}
                  onChange={(e) => setOutCustRegion(e.target.value)}
                  placeholder="e.g. South India / EU"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Delivery Destination *</label>
                <input
                  required
                  value={outDest}
                  onChange={(e) => setOutDest(e.target.value)}
                  placeholder="e.g. Hosur EV Assembly Hub, Gate 4"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Transport Mode</label>
                <select
                  value={outMode}
                  onChange={(e) => setOutMode(e.target.value as OutgoingDelivery['transportMode'])}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                >
                  {TRANSPORT_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Carrier Name</label>
                <input
                  value={outCarrier}
                  onChange={(e) => setOutCarrier(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Distance (km)</label>
                <input
                  type="number"
                  min="0"
                  value={outDist}
                  onChange={(e) => setOutDist(e.target.value)}
                  className="w-full font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Initial Status</label>
                <select
                  value={outStatus}
                  onChange={(e) => setOutStatus(e.target.value as OutgoingDeliveryStatus)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                >
                  <option value="Pending">Pending</option>
                  <option value="In Transit">In Transit</option>
                  <option value="Delivered">Delivered</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowOutModal(false)}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-sky-600 hover:bg-sky-700 text-white"
              >
                Dispatch &amp; Seal to Ledger
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
