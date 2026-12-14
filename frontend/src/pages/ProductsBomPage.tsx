import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Edit3,
  Plus,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getVisibleBatchesForUser, getVisibleProductsForUser } from '../services/repository';
import type { Component, IndustryType } from '../types/domain';

const INDUSTRIES: IndustryType[] = [
  'Automotive',
  'Mining',
  'Food & Agriculture',
  'Electronics',
  'Textiles',
  'Construction',
  'Chemicals',
];

export const ProductsBomPage: React.FC = () => {
  const {
    db,
    currentUser,
    selectedProductId,
    setSelectedProductId,
    selectedBatchId,
    setSelectedBatchId,
    actions,
  } = useApp();

  const [showNewProduct, setShowNewProduct] = useState(false);
  const [showNewBatch, setShowNewBatch] = useState(false);
  const [editingComp, setEditingComp] = useState<Component | null>(null);
  const [showCompForm, setShowCompForm] = useState(false);

  // New Product form
  const [prodName, setProdName] = useState('');
  const [prodSku, setProdSku] = useState('');
  const [prodIndustry, setProdIndustry] = useState<IndustryType>('Automotive');
  const [prodMassKg, setProdMassKg] = useState('100');
  const [prodUnit, setProdUnit] = useState('unit');
  const [prodDesc, setProdDesc] = useState('');
  const [initBatchCode, setInitBatchCode] = useState('');
  const [initBatchQty, setInitBatchQty] = useState('50');
  const [initBatchDate, setInitBatchDate] = useState('2026-11-30');

  // New Batch form
  const [newBatchCode, setNewBatchCode] = useState('');
  const [newBatchQty, setNewBatchQty] = useState('100');
  const [newBatchDate, setNewBatchDate] = useState('2026-12-05');
  const [cloneFromBatchId, setCloneFromBatchId] = useState('');

  // Component form
  const [compName, setCompName] = useState('');
  const [compMaterial, setCompMaterial] = useState('');
  const [compQty, setCompQty] = useState('1');
  const [compUnit, setCompUnit] = useState('kg');
  const [compMass, setCompMass] = useState('25');
  const [compParentId, setCompParentId] = useState<string>('');
  const [compStage, setCompStage] = useState('');
  const [compSupplierId, setCompSupplierId] = useState('');
  const [compDeadline, setCompDeadline] = useState('2026-12-10');
  const [compFormError, setCompFormError] = useState('');

  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());

  const visibleProducts = useMemo(
    () => (db && currentUser ? getVisibleProductsForUser(db, currentUser) : []),
    [db, currentUser]
  );

  const visibleBatches = useMemo(
    () => (db && currentUser ? getVisibleBatchesForUser(db, currentUser) : []),
    [db, currentUser]
  );

  const activeProduct = useMemo(
    () => visibleProducts.find((p) => p.id === selectedProductId) ?? visibleProducts[0] ?? null,
    [visibleProducts, selectedProductId]
  );

  const productBatches = useMemo(
    () => (activeProduct ? visibleBatches.filter((b) => b.productId === activeProduct.id) : []),
    [visibleBatches, activeProduct]
  );

  const activeBatch = useMemo(
    () => productBatches.find((b) => b.id === selectedBatchId) ?? productBatches[0] ?? null,
    [productBatches, selectedBatchId]
  );

  const activeTemplate = useMemo(
    () =>
      db && activeProduct
        ? db.industryTemplates.find((t) => t.industry === activeProduct.industry) ?? null
        : null,
    [db, activeProduct]
  );

  const batchComponents = useMemo(
    () => (db && activeBatch ? db.components.filter((c) => c.batchId === activeBatch.id) : []),
    [db, activeBatch]
  );

  if (!db) return null;

  const canEditBom = currentUser?.role === 'manufacturer' || currentUser?.role === 'admin';
  const suppliers = db.organizations.filter((o) => o.type === 'supplier' || o.type === 'manufacturer');
  const orgMap = new Map(db.organizations.map((o) => [o.id, o]));

  const openAddComponent = (defaultParentId?: string | null) => {
    setEditingComp(null);
    setCompFormError('');
    setCompName('');
    setCompMaterial('');
    setCompQty('1');
    setCompUnit('kg');
    setCompMass('10');
    setCompParentId(defaultParentId ?? batchComponents.find((c) => !c.parentId)?.id ?? '');
    setCompStage(activeTemplate?.stages[0]?.stageName ?? 'Material Production');
    setCompSupplierId(suppliers[0]?.id ?? '');
    setCompDeadline('2026-12-10');
    setShowCompForm(true);
  };

  const openEditComponent = (comp: Component) => {
    setEditingComp(comp);
    setCompFormError('');
    setCompName(comp.name);
    setCompMaterial(comp.materialType);
    setCompQty(String(comp.quantity));
    setCompUnit(comp.unit);
    setCompMass(String(comp.massKg));
    setCompParentId(comp.parentId ?? '');
    setCompStage(comp.stage);
    setCompSupplierId(comp.assignedSupplierId ?? '');
    setCompDeadline(comp.deadline ?? '2026-12-10');
    setShowCompForm(true);
  };

  const handleSaveComponent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProduct || !activeBatch) return;
    const massVal = parseFloat(compMass);
    const qtyVal = parseFloat(compQty);
    if (!compName.trim() || Number.isNaN(massVal) || massVal < 0) {
      setCompFormError('Please provide a valid component name and non-negative mass.');
      return;
    }

    if (compParentId) {
      const parent = batchComponents.find((c) => c.id === compParentId);
      if (parent && parent.massKg > 0 && massVal > parent.massKg) {
        setCompFormError(
          `Validation error: component mass (${massVal} kg) exceeds parent "${parent.name}" mass (${parent.massKg} kg).`
        );
        return;
      }
    }

    const ok = actions.saveBomComponent({
      id: editingComp?.id,
      productId: activeProduct.id,
      batchId: activeBatch.id,
      parentId: compParentId || null,
      name: compName,
      materialType: compMaterial || 'Industrial Material',
      quantity: Number.isNaN(qtyVal) ? 1 : qtyVal,
      unit: compUnit || 'kg',
      massKg: massVal,
      stage: compStage || (activeTemplate?.stages[0]?.stageName ?? 'Processing'),
      assignedSupplierId: compSupplierId || null,
      deadline: compDeadline || null,
      isManufacturerOwnStage: compSupplierId === activeProduct.manufacturerOrgId,
    });

    if (ok) {
      setShowCompForm(false);
    }
  };

  const handleCreateProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const mass = parseFloat(prodMassKg);
    const qty = parseInt(initBatchQty, 10) || 1;
    if (!prodName.trim() || !initBatchCode.trim() || Number.isNaN(mass) || mass <= 0) return;
    const created = actions.createProductAndBatch({
      name: prodName,
      sku: prodSku || `SKU-${Date.now().toString().slice(-4)}`,
      industry: prodIndustry,
      massKg: mass,
      unit: prodUnit || 'unit',
      description: prodDesc || `${prodIndustry} product batch tracked via CapAndTrace.`,
      batchCode: initBatchCode,
      quantityUnits: qty,
      productionDate: initBatchDate,
    });
    if (created) {
      setShowNewProduct(false);
      setProdName('');
      setProdSku('');
      setInitBatchCode('');
    }
  };

  const handleCreateBatch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProduct || !newBatchCode.trim()) return;
    actions.createBatch({
      productId: activeProduct.id,
      batchCode: newBatchCode,
      quantityUnits: parseInt(newBatchQty, 10) || 100,
      productionDate: newBatchDate,
      cloneBomFromBatchId: cloneFromBatchId || undefined,
    });
    setShowNewBatch(false);
    setNewBatchCode('');
  };

  const toggleCollapse = (id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const rootComps = batchComponents.filter((c) => !c.parentId);

  const renderTree = (comp: Component, depth: number): React.ReactNode => {
    const children = batchComponents.filter((c) => c.parentId === comp.id);
    const isCollapsed = collapsedIds.has(comp.id);
    const supplier = comp.assignedSupplierId ? orgMap.get(comp.assignedSupplierId) : null;

    return (
      <div key={comp.id}>
        <div
          className="flex flex-col md:flex-row md:items-center justify-between gap-2 py-3 px-4 border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40"
          style={{ paddingLeft: `${16 + depth * 24}px` }}
        >
          <div className="flex items-start gap-2 min-w-0">
            {children.length > 0 ? (
              <button
                onClick={() => toggleCollapse(comp.id)}
                className="mt-0.5 p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500"
                aria-label="Toggle children"
              >
                {isCollapsed ? (
                  <ChevronRight className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>
            ) : (
              <span className="w-6 shrink-0" />
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-slate-900 dark:text-white">
                  {comp.name}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {comp.materialType}
                </span>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2">
                <span>Stage: {comp.stage}</span>
                <span>·</span>
                <span>Supplier: {supplier?.name ?? 'Unassigned'}</span>
                <span>·</span>
                <span className="tabular-nums">
                  Qty {comp.quantity} {comp.unit} ({comp.massKg} kg)
                </span>
                {comp.deadline && (
                  <>
                    <span>·</span>
                    <span className="tabular-nums">Due {comp.deadline}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {canEditBom && (
            <div className="flex items-center gap-1.5 pl-8 md:pl-0 shrink-0">
              <button
                onClick={() => openAddComponent(comp.id)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Child</span>
              </button>
              <button
                onClick={() => openEditComponent(comp)}
                aria-label={`Edit ${comp.name}`}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => actions.removeBomComponent(comp.id)}
                aria-label={`Delete ${comp.name}`}
                className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600 dark:text-rose-400"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
        {!isCollapsed && children.map((ch) => renderTree(ch, depth + 1))}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
            Product & Bill of Materials Architecture
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white mt-0.5">
            Products, Batches & BOM Builder
          </h1>
        </div>
        {canEditBom ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setShowNewBatch(true)}
              disabled={!activeProduct}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Batch</span>
            </button>
            <button
              onClick={() => setShowNewProduct(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Product</span>
            </button>
          </div>
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Read-only BOM view · Editing requires manufacturer role
          </p>
        )}
      </div>

      {/* Product & Batch Selector Strip */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
            Select Product
          </label>
          <select
            value={activeProduct?.id ?? ''}
            onChange={(e) => {
              const pId = e.target.value;
              setSelectedProductId(pId);
              const firstB = visibleBatches.find((b) => b.productId === pId);
              if (firstB) setSelectedBatchId(firstB.id);
            }}
            className="w-full text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white"
          >
            {visibleProducts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.industry} · {p.massKg} kg)
              </option>
            ))}
          </select>
          {activeProduct && (
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
              Template: <strong className="text-slate-800 dark:text-slate-200">{activeProduct.industry}</strong> ({activeTemplate?.stages.length ?? 0} stages) · SKU {activeProduct.sku}
            </p>
          )}
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
            Select Production Batch
          </label>
          <select
            value={activeBatch?.id ?? ''}
            onChange={(e) => setSelectedBatchId(e.target.value)}
            className="w-full text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white"
          >
            {productBatches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.batchCode} · {b.quantityUnits} units · {b.status}
              </option>
            ))}
          </select>
          {activeBatch && (
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 font-mono truncate">
              Passport Token: {activeBatch.traceabilityToken}
            </p>
          )}
        </div>
      </div>

      {/* Interactive BOM Tree */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Bill of Materials Tree ({batchComponents.length} nodes)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Assign suppliers & life-cycle stages from the {activeProduct?.industry} template. Mass constraints are validated automatically.
            </p>
          </div>
          <button
            onClick={() => openAddComponent(null)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors whitespace-nowrap"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Add Component / Invite Supplier</span>
          </button>
        </div>

        {rootComps.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No components in this batch. Add a root assembly or component to begin.
          </div>
        ) : (
          <div>{rootComps.map((c) => renderTree(c, 0))}</div>
        )}
      </section>

      {/* Industry Template Preview */}
      {activeTemplate && (
        <section className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
            {activeTemplate.industry} Template Stages & Dynamic Supplier Fields ({activeTemplate.version})
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Assigning a BOM node to any stage below dynamically configures the supplier submission form.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {activeTemplate.stages.map((st) => (
              <div
                key={st.stageName}
                className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700"
              >
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  {st.stageName}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 mb-2">
                  {st.description}
                </p>
                <ul className="space-y-1 text-[11px] text-slate-700 dark:text-slate-300">
                  {st.fields.map((f) => (
                    <li key={f.key} className="flex items-center justify-between">
                      <span>
                        {f.label} {f.required ? '*' : ''}
                      </span>
                      <span className="font-mono text-slate-500 dark:text-slate-400">{f.unit}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Modal: New Product */}
      {showNewProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handleCreateProduct}
            className="w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Create Product & Initial Batch
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Product Name *</label>
                <input
                  required
                  value={prodName}
                  onChange={(e) => setProdName(e.target.value)}
                  placeholder="e.g. Solar Inverter Housing"
                  className="w-full text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Industry Template *</label>
                <select
                  value={prodIndustry}
                  onChange={(e) => setProdIndustry(e.target.value as IndustryType)}
                  className="w-full text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                >
                  {INDUSTRIES.map((ind) => (
                    <option key={ind} value={ind}>
                      {ind}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Product Mass (kg) *</label>
                <input
                  required
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={prodMassKg}
                  onChange={(e) => setProdMassKg(e.target.value)}
                  className="w-full text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Unit *</label>
                <input
                  required
                  value={prodUnit}
                  onChange={(e) => setProdUnit(e.target.value)}
                  placeholder="unit / kg / jar"
                  className="w-full text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">SKU</label>
                <input
                  value={prodSku}
                  onChange={(e) => setProdSku(e.target.value)}
                  placeholder="APX-SOL-01"
                  className="w-full text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Initial Batch ID *</label>
                <input
                  required
                  value={initBatchCode}
                  onChange={(e) => setInitBatchCode(e.target.value)}
                  placeholder="SOL-2026-B01"
                  className="w-full text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Batch Quantity</label>
                <input
                  type="number"
                  min="1"
                  value={initBatchQty}
                  onChange={(e) => setInitBatchQty(e.target.value)}
                  className="w-full text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Production Date</label>
                <input
                  type="date"
                  value={initBatchDate}
                  onChange={(e) => setInitBatchDate(e.target.value)}
                  className="w-full text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Description</label>
              <textarea
                rows={2}
                value={prodDesc}
                onChange={(e) => setProdDesc(e.target.value)}
                className="w-full text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewProduct(false)}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                Create Product & Batch
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: New Batch */}
      {showNewBatch && activeProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handleCreateBatch}
            className="w-full max-w-md rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Create Batch for {activeProduct.name}
            </h3>
            <div>
              <label className="block text-xs font-medium mb-1">Unique Batch Code *</label>
              <input
                required
                value={newBatchCode}
                onChange={(e) => setNewBatchCode(e.target.value)}
                placeholder="EV-2026-B03"
                className="w-full text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Quantity</label>
                <input
                  type="number"
                  min="1"
                  value={newBatchQty}
                  onChange={(e) => setNewBatchQty(e.target.value)}
                  className="w-full text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Production Date</label>
                <input
                  type="date"
                  value={newBatchDate}
                  onChange={(e) => setNewBatchDate(e.target.value)}
                  className="w-full text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Clone BOM Structure From (Optional)</label>
              <select
                value={cloneFromBatchId}
                onChange={(e) => setCloneFromBatchId(e.target.value)}
                className="w-full text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
              >
                <option value="">Empty BOM</option>
                {productBatches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.batchCode}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewBatch(false)}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                Create Batch
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Add/Edit BOM Component */}
      {showCompForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handleSaveComponent}
            className="w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {editingComp ? `Edit ${editingComp.name}` : 'Add BOM Component & Assign Supplier'}
            </h3>
            {compFormError && (
              <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                {compFormError}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Component Name *</label>
                <input
                  required
                  value={compName}
                  onChange={(e) => setCompName(e.target.value)}
                  placeholder="e.g. Copper Stator Busbar"
                  className="w-full text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Material Type</label>
                <input
                  value={compMaterial}
                  onChange={(e) => setCompMaterial(e.target.value)}
                  placeholder="e.g. Electrolytic Copper"
                  className="w-full text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Parent Component</label>
                <select
                  value={compParentId}
                  onChange={(e) => setCompParentId(e.target.value)}
                  className="w-full text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                >
                  <option value="">None (Root Node)</option>
                  {batchComponents
                    .filter((c) => c.id !== editingComp?.id)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.massKg} kg)
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Mass (kg) *</label>
                <input
                  required
                  type="number"
                  step="0.01"
                  min="0"
                  value={compMass}
                  onChange={(e) => setCompMass(e.target.value)}
                  className="w-full text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Quantity</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={compQty}
                  onChange={(e) => setCompQty(e.target.value)}
                  className="w-full text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Unit</label>
                <input
                  value={compUnit}
                  onChange={(e) => setCompUnit(e.target.value)}
                  className="w-full text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Life-Cycle Stage *</label>
                <select
                  value={compStage}
                  onChange={(e) => setCompStage(e.target.value)}
                  className="w-full text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                >
                  {(activeTemplate?.stages ?? []).map((s) => (
                    <option key={s.stageName} value={s.stageName}>
                      {s.stageName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Assign Supplier (Invite)</label>
                <select
                  value={compSupplierId}
                  onChange={(e) => setCompSupplierId(e.target.value)}
                  className="w-full text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                >
                  <option value="">Unassigned</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.type})
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium mb-1">Submission Deadline</label>
                <input
                  type="date"
                  value={compDeadline}
                  onChange={(e) => setCompDeadline(e.target.value)}
                  className="w-full text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCompForm(false)}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {editingComp ? 'Save Changes' : 'Save & Invite Supplier'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
