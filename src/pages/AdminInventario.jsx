import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Archive, Boxes, Edit3, Plus, Search, X, ShoppingCart, Layers, DollarSign,
  Trash2, CheckCircle2, ShieldAlert, Utensils, TrendingUp, AlertTriangle, AlertCircle,
  ArrowRightLeft, ArrowDownRight, ArrowUpRight, FileText, Check, HelpCircle,
  Filter, Calendar, User, Eye, Sparkles, ChevronRight, ChevronDown, RefreshCw,
  Copy, ClipboardCheck, Building2, Phone, Mail, ChefHat, Scale, Download,
  MessageSquare, PieChart, CheckSquare, BarChart3, Truck,
  LayoutGrid, List, ArrowUpDown, SlidersHorizontal, PackageX,
  Camera, Paperclip, ExternalLink, Target, Calculator, RotateCcw, Printer
} from 'lucide-react';
import { API_URL } from '../config/api';
import { formatCurrency, formatDateTime, formatDateOnly } from '../utils/formatters';
import { smartTitleCase } from '../utils/textFormat';
import { authFetch } from '../utils/http';
import ProductionFinancialPlanner from '../components/ProductionFinancialPlanner';
import PdfDocumentPreview, { isPdfSource, openPdfInNewTab } from '../components/PdfDocumentPreview';
import CopMoneyInput from '../components/CopMoneyInput';

export default function AdminInventario() {
  const fetchAuth = authFetch;
  
  const location = useLocation();

  // 9 PESTAÑAS PRINCIPALES UNIFICADAS (+ acceso opcional a vistas avanzadas)
  const [activeTab, setActiveTab] = useState('insumos');
  const [showAdvancedTabs, setShowAdvancedTabs] = useState(false);
  const [profitSubView, setProfitSubView] = useState('rentabilidad'); // 'rentabilidad' | 'valoracion'

  // Sincronizar tab desde URL query param (compatible con ?tab=estado_stock y ?tab=valoracion)
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const tabParam = params.get('tab');
    if (!tabParam) return;
    if (tabParam === 'estado_stock') {
      setActiveTab('insumos');
    } else if (tabParam === 'valoracion') {
      setActiveTab('rentabilidad');
      setProfitSubView('valoracion');
    } else if (['insumos', 'alertas', 'compras', 'recetas', 'plan_produccion', 'produccion', 'modificadores', 'conteo_fisico', 'proveedores', 'kardex', 'rentabilidad'].includes(tabParam)) {
      if (tabParam === 'produccion' || tabParam === 'modificadores') setShowAdvancedTabs(true);
      setActiveTab(tabParam);
    }
  }, [location.search]);

  const [query, setQuery] = useState('');
  
  // Data collections
  const [insumos, setInsumos] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [suppliersList, setSuppliersList] = useState([]);
  const [products, setProducts] = useState([]);
  const [recipes, setRecipes] = useState([]);
  const [movements, setMovements] = useState([]);
  const [profitability, setProfitability] = useState([]);
  
  const [busy, setBusy] = useState(false);

  // Modern Toast notification system
  const [toast, setToast] = useState(null);
  const showToast = useCallback((msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => {
      setToast((curr) => (curr?.msg === msg ? null : curr));
    }, 3800);
  }, []);

  // Filter tabs for stock status & alerts
  const [stockStatusFilter, setStockStatusFilter] = useState('ALL');
  const [alertTabFilter, setAlertTabFilter] = useState('ALL');
  const [alertViewMode, setAlertViewMode] = useState('cards'); // 'cards' | 'table'
  const [alertSortBy, setAlertSortBy] = useState('urgency'); // 'urgency' | 'deficit' | 'cost' | 'name'
  const [alertSearch, setAlertSearch] = useState('');

  // Insumo modal & form (CREACIÓN / EDICIÓN METADATOS)
  const [insumoModal, setInsumoModal] = useState(false);
  const [insumoForm, setInsumoForm] = useState({
    id: null,
    name: '',
    sku: '',
    unit: 'unidad',
    min_stock: 0,
    track_stock: true,
    category: 'General',
    status: 'Activo',
    is_prepared: false,
    purchase_unit: '',
    conversion_factor: 1
  });

  // Modal para ajuste rápido de stock mínimo
  const [minStockModal, setMinStockModal] = useState(false);
  const [minStockItem, setMinStockItem] = useState(null);
  const [minStockValue, setMinStockValue] = useState(0);

  // Modal para ajuste de stock / merma
  const [adjustModal, setAdjustModal] = useState(false);
  const [adjustForm, setAdjustForm] = useState({
    inventory_id: '',
    adjustment_type: 'MERMA',
    waste_reason_category: 'MERMA_OPERATIVA',
    quantity: '',
    reason: ''
  });

  // Modal para creación rápida de insumo desde compras
  const [quickInsumoModal, setQuickInsumoModal] = useState(false);
  const [quickInsumoForm, setQuickInsumoForm] = useState({
    name: '',
    unit: 'unidad',
    min_stock: 0,
    sku: '',
    is_prepared: false,
    purchase_unit: '',
    conversion_factor: 1
  });

  // Helper para obtener fecha actual en zona horaria Bogotá (YYYY-MM-DD)
  const getTodayColombia = () => {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date());
    } catch {
      return new Date().toISOString().slice(0, 10);
    }
  };

  // Formulario de Compra de Inventario
  const [purchaseForm, setPurchaseForm] = useState({
    inventory_id: '',
    purchase_unit: '',
    quantity: 1,
    unit_cost: '',
    total_cost: '',
    supplier: '',
    purchase_date: getTodayColombia(),
    notes: '',
    invoice_url: ''
  });

  // Proveedor Autocomplete Dropdown State
  const [supplierInputFocused, setSupplierInputFocused] = useState(false);
  const [editSupplierInputFocused, setEditSupplierInputFocused] = useState(false);

  // Modal de Edición Segura de Compras
  const [editPurchaseModal, setEditPurchaseModal] = useState(false);
  const [editPurchaseForm, setEditPurchaseForm] = useState({
    id: null,
    inventory_id: '',
    inventory_title: '',
    base_unit: '',
    original_quantity: 0,
    original_total_cost: 0,
    original_unit_cost: 0,
    quantity: 1,
    purchase_unit: '',
    unit_cost: '',
    total_cost: '',
    supplier: '',
    purchase_date: '',
    notes: '',
    edit_reason: '',
    invoice_url: ''
  });

  // Modal para ver Factura / Comprobante
  const [viewInvoicePurchase, setViewInvoicePurchase] = useState(null);

  // Filtros avanzados del Historial de Compras (Proveedor, Insumo, Rango de Fecha, Búsqueda)
  const [purchaseFilterSupplier, setPurchaseFilterSupplier] = useState('ALL');
  const [purchaseFilterInsumo, setPurchaseFilterInsumo] = useState('');
  const [purchaseDateFrom, setPurchaseDateFrom] = useState('');
  const [purchaseDateTo, setPurchaseDateTo] = useState('');
  const [purchaseSearch, setPurchaseSearch] = useState('');

  // Recetas
  const [selectedRecipeProduct, setSelectedRecipeProduct] = useState('');
  const [recipeCategoryFilter, setRecipeCategoryFilter] = useState('ALL');
  const [newRecipeInsumo, setNewRecipeInsumo] = useState('');
  const [newRecipeQty, setNewRecipeQty] = useState(1);
  const [copiedRecipe, setCopiedRecipe] = useState(null);
  const [copyModalOpen, setCopyModalOpen] = useState(false);
  const [copyTargetProductId, setCopyTargetProductId] = useState('');
  const [copyCategoryFilter, setCopyCategoryFilter] = useState('ALL');
  const [copyMode, setCopyMode] = useState('replace');
  const [copyingRecipe, setCopyingRecipe] = useState(false);

  // Sub-recetas & Producción de Cocina
  const [subrecipes, setSubrecipes] = useState([]);
  const [subrecipesGrouped, setSubrecipesGrouped] = useState([]);
  const [productionBatches, setProductionBatches] = useState([]);
  const [subrecipeModal, setSubrecipeModal] = useState(false);
  const [subrecipeForm, setSubrecipeForm] = useState({
    target_inventory_id: '',
    ingredient_inventory_id: '',
    quantity: 1,
    notes: ''
  });
  const [produceModal, setProduceModal] = useState(false);
  const [produceForm, setProduceForm] = useState({
    target_inventory_id: '',
    quantity_produced: 1,
    notes: '',
    produced_by: 'Cocina'
  });

  // Recetas de Modificadores / Adiciones
  const [modifierRecipes, setModifierRecipes] = useState([]);
  const [modifierModal, setModifierModal] = useState(false);
  const [modifierForm, setModifierForm] = useState({
    id: null,
    modifier_name: '',
    inventory_id: '',
    quantity: 1,
    is_controlled: true
  });

  // Conteo Físico & Auditoría
  const [auditsList, setAuditsList] = useState([]);
  const [auditCounts, setAuditCounts] = useState({});
  const [auditNotes, setAuditNotes] = useState('');
  const [auditAuditedBy, setAuditAuditedBy] = useState('Administrador');
  const [auditDetailModal, setAuditDetailModal] = useState(false);
  const [selectedAuditDetail, setSelectedAuditDetail] = useState(null);
  const [auditSearch, setAuditSearch] = useState('');
  const [auditCategoryFilter, setAuditCategoryFilter] = useState('ALL');
  const [auditIncludeSystemStock, setAuditIncludeSystemStock] = useState(true);

  // Directorio de Proveedores
  const [supplierModal, setSupplierModal] = useState(false);
  const [supplierForm, setSupplierForm] = useState({
    id: null,
    name: '',
    contact_name: '',
    phone: '',
    email: '',
    nit: '',
    address: '',
    category: 'General',
    payment_terms: 'Contado',
    notes: '',
    is_active: true
  });

  // Valoración & Reportes Macroeconómicos
  const [valuationData, setValuationData] = useState(null);
  const [valuationSearch, setValuationSearch] = useState('');

  // Sugerencias de Compras & WhatsApp Generator
  const [purchaseSuggestions, setPurchaseSuggestions] = useState([]);
  const [whatsappModal, setWhatsappModal] = useState(false);
  const [whatsappSupplierFilter, setWhatsappSupplierFilter] = useState('ALL');
  const [customWhatsAppNote, setCustomWhatsAppNote] = useState('');

  // Filtros avanzados de Kardex
  const [kardexFilterInsumo, setKardexFilterInsumo] = useState('');
  const [kardexFilterType, setKardexFilterType] = useState('ALL');
  const [kardexDateFrom, setKardexDateFrom] = useState('');
  const [kardexDateTo, setKardexDateTo] = useState('');
  const [kardexSearch, setKardexSearch] = useState('');

  // Modal de Detalle de Movimiento Kardex
  const [movementDetailModal, setMovementDetailModal] = useState(false);
  const [selectedMovement, setSelectedMovement] = useState(null);

  // Rentabilidad & Detalle + Simulador de Precio
  const [profitSearch, setProfitSearch] = useState('');
  const [profitFilter, setProfitFilter] = useState('ALL');
  const [expandedProfitId, setExpandedProfitId] = useState(null);
  const [simulatedPrices, setSimulatedPrices] = useState({});

  // Modo Factura Multi-Insumo (Compras)
  const [purchaseMode, setPurchaseMode] = useState('multi'); // 'multi' | 'single'
  const [batchHeader, setBatchHeader] = useState({
    supplier: '',
    purchase_date: getTodayColombia(),
    notes: '',
    invoice_url: '',
    reset_negative_stock: true,
  });
  const [batchSupplierFocused, setBatchSupplierFocused] = useState(false);
  const [batchLines, setBatchLines] = useState([
    { key: 'line_init_1', inventory_id: '', quantity: 1, purchase_unit: 'unidad', total_cost: '', notes: '' },
  ]);

  // Edición rápida de cantidades en Recetas + filtro Sin Receta
  const [recipeOnlyMissing, setRecipeOnlyMissing] = useState(false);
  const [editingRecipeQtys, setEditingRecipeQtys] = useState({});

  // Auto-guardado de borrador de Conteo Físico + filtro Solo Diferencias
  const [auditOnlyDiffs, setAuditOnlyDiffs] = useState(false);
  useEffect(() => {
    try {
      const savedDraft = localStorage.getItem('distrito_audit_draft_v1');
      if (savedDraft) {
        const parsed = JSON.parse(savedDraft);
        if (parsed?.counts && typeof parsed.counts === 'object' && Object.keys(parsed.counts).length > 0) {
          setAuditCounts(parsed.counts);
        }
        if (parsed?.notes) setAuditNotes(parsed.notes);
        if (parsed?.auditedBy) setAuditAuditedBy(parsed.auditedBy);
      }
    } catch {
      // Ignorar si localStorage no está disponible
    }
  }, []);

  useEffect(() => {
    try {
      if (Object.keys(auditCounts).length === 0 && !auditNotes) {
        localStorage.removeItem('distrito_audit_draft_v1');
      } else {
        localStorage.setItem(
          'distrito_audit_draft_v1',
          JSON.stringify({ counts: auditCounts, notes: auditNotes, auditedBy: auditAuditedBy })
        );
      }
    } catch {
      // Ignorar errores de cuota
    }
  }, [auditCounts, auditNotes, auditAuditedBy]);

  // Proveedores: expandir comparador de precios de insumos
  const [expandedSupplierId, setExpandedSupplierId] = useState(null);

  // Kardex: paginación ligera
  const [kardexPage, setKardexPage] = useState(1);
  useEffect(() => {
    setKardexPage(1);
  }, [kardexFilterInsumo, kardexFilterType, kardexDateFrom, kardexDateTo, kardexSearch]);

  // Función utilitaria para exportar a CSV
  const exportToCSV = useCallback((filename, rows) => {
    if (!rows || !rows.length) return;
    const separator = ',';
    const keys = Object.keys(rows[0]);
    const csvContent =
      keys.join(separator) +
      '\n' +
      rows.map(row => {
        return keys.map(k => {
          let cell = row[k] === null || row[k] === undefined ? '' : String(row[k]);
          cell = cell.replace(/"/g, '""');
          if (cell.search(/("|,|\n)/g) >= 0) cell = `"${cell}"`;
          return cell;
        }).join(separator);
      }).join('\n');

    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `${filename}_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, []);

  // ==========================================
  // ESTADO Y LÓGICA: PLAN DE PRODUCCIÓN & REQUERIMIENTOS (MRP)
  // ==========================================
  const [productionPlan, setProductionPlan] = useState({});
  const [planSaving, setPlanSaving] = useState(false);
  const [planLastSaved, setPlanLastSaved] = useState(null);
  const planSaveTimeoutRef = useRef(null);

  // Cargar plan de producción desde Neon (y migrar local si existía)
  const loadProductionPlan = useCallback(async () => {
    try {
      const res = await fetchAuth(`${API_URL}/admin/production/plan`);
      if (!res.ok) {
        console.warn('No se pudo cargar el plan de producción desde el servidor (HTTP ' + res.status + ')');
        return;
      }
      const data = await res.json();
      let rawPlan = data?.plan;
      if (typeof rawPlan === 'string') {
        try { rawPlan = JSON.parse(rawPlan); } catch (e) {}
      }
      let planToUse = (rawPlan && typeof rawPlan === 'object' && Object.keys(rawPlan).length > 0) ? rawPlan : null;

      // Si la BD aún no tiene metas pero había algo en localStorage, migrarlo automáticamente
      if (!planToUse) {
        try {
          const localSaved = localStorage.getItem('distrito_production_plan');
          if (localSaved) {
            const parsed = JSON.parse(localSaved);
            if (parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0) {
              planToUse = parsed;
              await fetchAuth(`${API_URL}/admin/production/plan`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ plan: planToUse })
              });
              localStorage.removeItem('distrito_production_plan');
            }
          }
        } catch (e) {
          console.warn('Error en migración inicial de plan local:', e);
        }
      } else {
        try { localStorage.removeItem('distrito_production_plan'); } catch (e) {}
      }

      setProductionPlan(planToUse || {});
      if (data && data.updated_at) setPlanLastSaved(new Date(data.updated_at));
    } catch (err) {
      console.error('Error cargando plan de producción:', err);
    }
  }, [fetchAuth]);

  // Estado Financiero / Sobres Diarios y Presupuesto Operativo Editable
  const [financialData, setFinancialData] = useState(null);
  const [loadingFinancial, setLoadingFinancial] = useState(false);
  const [savingBudget, setSavingBudget] = useState(false);
  const [financialDate, setFinancialDate] = useState(() => {
    const now = new Date();
    const col = new Date(now.toLocaleString('en-US', { timeZone: 'America/Bogota' }));
    const y = col.getFullYear();
    const m = String(col.getMonth() + 1).padStart(2, '0');
    const d = String(col.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  });

  const loadFinancialSummary = useCallback(async (dateOverride) => {
    setLoadingFinancial(true);
    try {
      const dt = dateOverride || financialDate;
      const q = dt ? `?date=${encodeURIComponent(dt)}` : '';
      const res = await fetchAuth(`${API_URL}/admin/production/financial-summary${q}`);
      if (res.ok) {
        const data = await res.json();
        setFinancialData(data);
      }
    } catch (err) {
      console.error('Error cargando resumen financiero de producción:', err);
    } finally {
      setLoadingFinancial(false);
    }
  }, [fetchAuth, financialDate]);

  const handleSaveFinancialBudget = useCallback(async (budgetPayload) => {
    setSavingBudget(true);
    try {
      const res = await fetchAuth(`${API_URL}/admin/production/financial-budget`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ budget: budgetPayload })
      });
      if (!res.ok) {
        showToast('No fue posible guardar el presupuesto operativo', 'error');
        return false;
      }
      await loadFinancialSummary();
      showToast('✓ Presupuesto guardado y reservas recalculadas automáticamente');
      return true;
    } catch (err) {
      console.error('Error guardando presupuesto:', err);
      showToast('Error de red al guardar el presupuesto', 'error');
      return false;
    } finally {
      setSavingBudget(false);
    }
  }, [fetchAuth, loadFinancialSummary, showToast]);

  const handleQuickRegisterBudgetExpense = useCallback(async (row) => {
    const suggested = Math.max(0, Math.round(Number(row.period_remaining) || Number(row.amount) || 0));
    if (suggested <= 0) return;
    const rawVal = window.prompt(
      `Registrar compra/pago de "${row.name}" en el módulo Gastos.\n\nValor pagado ($ COP):`,
      String(suggested)
    );
    if (rawVal === null) return;
    const cleanVal = Math.round(Number(String(rawVal).replace(/[^0-9.]/g, '')) || 0);
    if (cleanVal <= 0) {
      showToast('Ingresa un valor mayor a $0', 'error');
      return;
    }

    const category = row.expense_category
      || (row.group === 'VARIABLE_COCINA' ? 'Insumos Cocina (Salsas, Verduras, Ripio)' : 'Otros Gastos Operativos');
    const firstKw = String(row.expense_keywords || '').split(',')[0].trim();
    const description = firstKw && !row.name.toLowerCase().includes(firstKw.toLowerCase())
      ? `${row.name} (${firstKw})`
      : row.name;

    try {
      const res = await fetchAuth(`${API_URL}/admin/expenses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          description,
          amount: cleanVal,
          subtotal: cleanVal,
          iva: 0,
          iva_percentage: 0,
          expense_date: financialDate || undefined,
          payment_method: 'Efectivo',
          items: []
        })
      });
      if (!res.ok) {
        showToast('No fue posible registrar el gasto (verifica permisos de Gastos)', 'error');
        return;
      }
      await loadFinancialSummary();
      showToast(`✓ Gasto registrado en Gastos y descontado automáticamente (${row.period_label})`);
    } catch (err) {
      console.error('Error registrando gasto rápido:', err);
      showToast('Error de red al registrar el gasto', 'error');
    }
  }, [fetchAuth, financialDate, loadFinancialSummary, showToast]);

  // Recargar datos y plan siempre que se abra la pestaña de Plan de Producción
  useEffect(() => {
    if (activeTab === 'plan_produccion') {
      loadProductionPlan();
      loadFinancialSummary();
    }
  }, [activeTab, loadProductionPlan, loadFinancialSummary]);

  // Persistir en la base de datos Neon con debounce (400ms)
  const persistProductionPlan = useCallback((updatedPlan) => {
    setPlanSaving(true);
    if (planSaveTimeoutRef.current) clearTimeout(planSaveTimeoutRef.current);
    planSaveTimeoutRef.current = setTimeout(async () => {
      try {
        const res = await fetchAuth(`${API_URL}/admin/production/plan`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ plan: updatedPlan })
        });
        const data = await res.json();
        if (res.ok) {
          setPlanLastSaved(new Date(data.updated_at || Date.now()));
        }
      } catch (err) {
        console.error('Error guardando plan en Neon:', err);
      } finally {
        setPlanSaving(false);
      }
    }, 400);
  }, [fetchAuth]);

  const [planSearch, setPlanSearch] = useState('');
  const [planCategoryFilter, setPlanCategoryFilter] = useState('ALL');
  const [planOnlyActiveTargets, setPlanOnlyActiveTargets] = useState(false);
  const [planInsumoFilter, setPlanInsumoFilter] = useState('DEFICIT'); // 'DEFICIT' | 'ALL' | 'SUFFICIENT'
  const [planInsumoSearch, setPlanInsumoSearch] = useState('');
  const [expandSubrecipesInPlan, setExpandSubrecipesInPlan] = useState(true);

  // Actualizar meta de un producto
  const handleUpdateProductTarget = useCallback((productId, value) => {
    const num = Math.max(0, parseInt(value, 10) || 0);
    setProductionPlan((prev) => {
      const updated = { ...prev, [productId]: num };
      if (num === 0) {
        delete updated[productId];
      }
      persistProductionPlan(updated);
      return updated;
    });
  }, [persistProductionPlan]);

  const handleIncrementProductTarget = useCallback((productId, delta) => {
    setProductionPlan((prev) => {
      const current = prev[productId] || 0;
      const nextVal = Math.max(0, current + delta);
      const updated = { ...prev, [productId]: nextVal };
      if (nextVal === 0) {
        delete updated[productId];
      }
      persistProductionPlan(updated);
      return updated;
    });
  }, [persistProductionPlan]);

  const handleClearProductionPlan = useCallback(async () => {
    if (window.confirm('¿Deseas reiniciar todas las metas de producción a 0 en la base de datos?')) {
      setProductionPlan({});
      try {
        await fetchAuth(`${API_URL}/admin/production/plan`, { method: 'DELETE' });
        setPlanLastSaved(new Date());
      } catch (e) {
        console.error(e);
      }
      showToast('Plan de producción reiniciado a 0 en la base de datos');
    }
  }, [fetchAuth, showToast]);

  const handleSetCommonPreset = useCallback((qty) => {
    const updated = {};
    products.forEach((p) => {
      const hasRecipe = recipes.some((r) => String(r.product_id) === String(p.id));
      if (hasRecipe) {
        updated[p.id] = qty;
      }
    });
    setProductionPlan(updated);
    persistProductionPlan(updated);
    showToast(`Meta de ${qty} unidades guardada en la base de datos`);
  }, [products, recipes, persistProductionPlan, showToast]);

  const handleApplySuggestedTargets = useCallback(() => {
    const isDaily = (financialData?.budget?.horizon || 'SEMANAL') === 'DIARIO';
    const suggested = isDaily
      ? financialData?.history_28d?.suggested_daily_targets
      : financialData?.history_28d?.suggested_weekly_targets;

    if (!suggested || Object.keys(suggested).length === 0) {
      showToast('Aún no hay suficiente historial de ventas de los últimos 28 días', 'error');
      return;
    }

    const validProductIds = new Set(products.map((p) => String(p.id)));
    const nextPlan = {};
    Object.entries(suggested).forEach(([pid, qty]) => {
      if (validProductIds.has(String(pid)) && Number(qty) > 0) {
        nextPlan[String(pid)] = Number(qty);
      }
    });

    setProductionPlan(nextPlan);
    persistProductionPlan(nextPlan);
    showToast(`✓ Metas ${isDaily ? 'diarias' : 'semanales'} autocompletadas según tu promedio real de las últimas 4 semanas`);
  }, [financialData, products, persistProductionPlan, showToast]);

  // Mapa de componentes de combos (fallback si un combo no tiene receta directa)
  const comboComponentsMap = useMemo(() => {
    const map = {};
    const list = financialData?.combo_components || [];
    list.forEach((cc) => {
      const key = String(cc.combo_product_id);
      if (!map[key]) map[key] = [];
      map[key].push(cc);
    });
    return map;
  }, [financialData]);

  // Mapa de sub-recetas: target_inventory_id -> lista de ingredientes
  const subrecipesMap = useMemo(() => {
    const map = {};
    if (Array.isArray(subrecipes)) {
      subrecipes.forEach((sr) => {
        const key = String(sr.target_inventory_id);
        if (!map[key]) map[key] = [];
        map[key].push(sr);
      });
    }
    return map;
  }, [subrecipes]);

  // Mapa de recetas: product_id -> lista de ingredientes
  const productRecipesMap = useMemo(() => {
    const map = {};
    if (Array.isArray(recipes)) {
      recipes.forEach((r) => {
        const key = String(r.product_id);
        if (!map[key]) map[key] = [];
        map[key].push(r);
      });
    }
    return map;
  }, [recipes]);

  // Mapa rápido de insumos por id
  const insumosMap = useMemo(() => {
    const map = {};
    if (Array.isArray(insumos)) {
      insumos.forEach((i) => {
        map[String(i.id)] = i;
      });
    }
    return map;
  }, [insumos]);

  const planProductCategories = useMemo(() => {
    const cats = new Set();
    products.forEach((p) => {
      if (p.category) cats.add(p.category);
    });
    return Array.from(cats).sort();
  }, [products]);

  // Resuelve recetas efectivas de un producto (directas o expandiendo componentes de combo sin duplicar)
  const getEffectiveProductRecipes = useCallback((prodId) => {
    const direct = productRecipesMap[String(prodId)] || [];
    if (direct.length > 0) return direct;
    const comps = comboComponentsMap[String(prodId)] || [];
    if (comps.length === 0) return [];
    const combined = [];
    comps.forEach((cc) => {
      const compQty = Math.max(1, Number(cc.quantity) || 1);
      const compRcp = productRecipesMap[String(cc.component_product_id)] || [];
      compRcp.forEach((r) => {
        combined.push({
          ...r,
          quantity: (Number(r.quantity) || 0) * compQty
        });
      });
    });
    return combined;
  }, [productRecipesMap, comboComponentsMap]);

  // Análisis MRP Completo (con cobertura en días y semáforo de urgencia)
  const planAnalysis = useMemo(() => {
    const activeProducts = [];
    let totalPlannedUnits = 0;
    const requirementsMap = {}; // inventory_id -> { insumo, requiredQty, usedIn: [] }
    const isDailyPlan = (financialData?.budget?.horizon || 'SEMANAL') === 'DIARIO';
    const operatingDays = Math.max(1, Number(financialData?.schedule?.operating_days_per_week) || 5);
    const planDaysSpan = isDailyPlan ? 1 : operatingDays;

    products.forEach((prod) => {
      const target = Number(productionPlan[prod.id] || productionPlan[String(prod.id)]) || 0;
      const prodRecipes = getEffectiveProductRecipes(prod.id);
      const hasRecipe = prodRecipes.length > 0;

      let maxPossibleWithStock = null;
      let bottleneckInsumo = null;

      if (hasRecipe) {
        prodRecipes.forEach((rcp) => {
          const qtyNeeded = Number(rcp.quantity) || 0;
          if (qtyNeeded > 0) {
            const ins = insumosMap[String(rcp.inventory_id)];
            const currentStock = ins ? Math.max(0, Number(ins.stock) || 0) : 0;
            const canMake = Math.floor(currentStock / qtyNeeded);
            if (maxPossibleWithStock === null || canMake < maxPossibleWithStock) {
              maxPossibleWithStock = canMake;
              bottleneckInsumo = ins ? ins.name : rcp.inventory_title;
            }
          }
        });
      }

      if (target > 0) {
        totalPlannedUnits += target;
        const unitPrice = Number(prod.price) || 0;
        const projectedRevenue = target * unitPrice;

        let recipeUnitCost = 0;
        if (hasRecipe) {
          prodRecipes.forEach((rcp) => {
            const uq = Number(rcp.quantity) || 0;
            const ins = insumosMap[String(rcp.inventory_id)];
            const uc = ins ? (Number(ins.average_cost) || Number(ins.unit_cost) || 0) : (Number(rcp.inventory_average_cost) || 0);
            recipeUnitCost += (uq * uc);
          });
        }

        activeProducts.push({
          product: prod,
          target,
          unitPrice,
          projectedRevenue,
          recipeUnitCost,
          projectedCost: target * recipeUnitCost,
          hasRecipe,
          recipesCount: prodRecipes.length,
          maxPossibleWithStock: maxPossibleWithStock !== null ? maxPossibleWithStock : 0,
          bottleneckInsumo
        });

        prodRecipes.forEach((rcp) => {
          const unitQty = Number(rcp.quantity) || 0;
          if (unitQty <= 0) return;

          const invId = String(rcp.inventory_id);
          const ins = insumosMap[invId];
          const subList = (expandSubrecipesInPlan && subrecipesMap[invId]) || [];

          if (subList.length > 0) {
            subList.forEach((sub) => {
              const subInvId = String(sub.ingredient_inventory_id);
              const subIns = insumosMap[subInvId];
              const subUnitQty = Number(sub.quantity) || 0;
              const totalConsumed = unitQty * subUnitQty * target;

              if (!requirementsMap[subInvId]) {
                requirementsMap[subInvId] = {
                  insumo: subIns || {
                    id: subInvId,
                    name: sub.ingredient_name || 'Insumo base',
                    unit: sub.ingredient_unit || 'unidad',
                    stock: sub.ingredient_stock || 0,
                    average_cost: sub.ingredient_cost || 0
                  },
                  requiredQty: 0,
                  usedIn: [],
                  isFromSubrecipe: true,
                  parentName: ins ? ins.name : rcp.inventory_title
                };
              }

              requirementsMap[subInvId].requiredQty += totalConsumed;
              requirementsMap[subInvId].usedIn.push({
                productTitle: `${prod.title || prod.name} (vía ${ins ? ins.name : 'preparado'})`,
                target,
                unitQty: unitQty * subUnitQty,
                totalConsumed
              });
            });
          } else {
            const totalConsumed = unitQty * target;
            if (!requirementsMap[invId]) {
              requirementsMap[invId] = {
                insumo: ins || {
                  id: invId,
                  name: rcp.inventory_title || 'Insumo',
                  unit: rcp.inventory_unit || 'unidad',
                  stock: 0,
                  average_cost: rcp.inventory_average_cost || 0
                },
                requiredQty: 0,
                usedIn: [],
                isFromSubrecipe: false
              };
            }

            requirementsMap[invId].requiredQty += totalConsumed;
            requirementsMap[invId].usedIn.push({
              productTitle: prod.title || prod.name,
              target,
              unitQty,
              totalConsumed
            });
          }
        });
      }
    });

    const insumosList = Object.values(requirementsMap).map((item) => {
      const stock = Number(item.insumo.stock) || 0;
      const required = item.requiredQty;
      const balance = stock - required;
      const deficit = balance < 0 ? Math.abs(balance) : 0;
      const isDeficit = balance < 0;
      const unitCost = Number(item.insumo.average_cost) || Number(item.insumo.unit_cost) || 0;
      const estimatedCost = deficit * unitCost;

      // Ritmo diario según horizonte del plan para semáforo "Cuándo comprar"
      const dailyBurn = required / Math.max(1, planDaysSpan);
      const daysCoverage = dailyBurn > 0 ? Math.max(0, stock / dailyBurn) : 99;
      let urgency = 'OK'; // 'CRITICAL' | 'SOON' | 'OK'
      if (isDeficit) {
        urgency = (stock <= 0 || daysCoverage < 1.2) ? 'CRITICAL' : 'SOON';
      }

      let purchaseSuggested = null;
      const conv = Number(item.insumo.conversion_factor) || 1;
      const pUnit = item.insumo.purchase_unit;
      if (pUnit && conv > 1 && deficit > 0) {
        const pUnitsCount = Math.ceil(deficit / conv);
        purchaseSuggested = `${pUnitsCount} ${pUnit} (${(pUnitsCount * conv).toLocaleString('es-CO')} ${item.insumo.unit})`;
      }

      return {
        ...item,
        currentStock: stock,
        requiredQty: required,
        balance,
        deficit,
        isDeficit,
        unitCost,
        estimatedCost,
        purchaseSuggested,
        dailyBurn,
        daysCoverage: Math.round(daysCoverage * 10) / 10,
        urgency
      };
    });

    insumosList.sort((a, b) => {
      const rank = { CRITICAL: 0, SOON: 1, OK: 2 };
      if (rank[a.urgency] !== rank[b.urgency]) return rank[a.urgency] - rank[b.urgency];
      return b.estimatedCost - a.estimatedCost;
    });

    const deficitItems = insumosList.filter((i) => i.isDeficit);
    const urgentItems = insumosList.filter((i) => i.urgency === 'CRITICAL');
    const sufficientItems = insumosList.filter((i) => !i.isDeficit);
    const totalEstimatedCost = deficitItems.reduce((acc, curr) => acc + curr.estimatedCost, 0);
    const urgentEstimatedCost = urgentItems.reduce((acc, curr) => acc + curr.estimatedCost, 0);
    const coveragePct = insumosList.length > 0
      ? Math.round((sufficientItems.length / insumosList.length) * 100)
      : 100;

    const totalProjectedRevenue = activeProducts.reduce((sum, item) => sum + item.projectedRevenue, 0);
    const totalMaterialsCost = insumosList.reduce((acc, curr) => acc + (curr.requiredQty * curr.unitCost), 0);
    const projectedGrossProfit = totalProjectedRevenue - totalMaterialsCost;
    const projectedMarginPct = totalProjectedRevenue > 0
      ? Math.round((projectedGrossProfit / totalProjectedRevenue) * 100)
      : 0;

    return {
      activeProducts,
      totalPlannedUnits,
      insumosList,
      deficitItems,
      urgentItems,
      sufficientItems,
      totalEstimatedCost,
      urgentEstimatedCost,
      totalProjectedRevenue,
      totalMaterialsCost,
      projectedGrossProfit,
      projectedMarginPct,
      coveragePct,
      planDaysSpan,
      isDailyPlan,
      missingRecipesCount: activeProducts.filter((p) => !p.hasRecipe).length
    };
  }, [products, productionPlan, getEffectiveProductRecipes, insumosMap, expandSubrecipesInPlan, subrecipesMap, financialData]);

  const filteredPlanProducts = useMemo(() => {
    return products.filter((p) => {
      const title = (p.title || p.product_title || p.name || '').toLowerCase();
      const matchesSearch = !planSearch.trim() || title.includes(planSearch.trim().toLowerCase());
      const matchesCat = planCategoryFilter === 'ALL' || p.category === planCategoryFilter;
      const target = Number(productionPlan[p.id] || productionPlan[String(p.id)]) || 0;
      const matchesActive = !planOnlyActiveTargets || target > 0;
      return matchesSearch && matchesCat && matchesActive;
    });
  }, [products, planSearch, planCategoryFilter, planOnlyActiveTargets, productionPlan]);

  const filteredPlanInsumos = useMemo(() => {
    return planAnalysis.insumosList.filter((it) => {
      if (planInsumoFilter === 'URGENT' && it.urgency !== 'CRITICAL') return false;
      if (planInsumoFilter === 'DEFICIT' && !it.isDeficit) return false;
      if (planInsumoFilter === 'SUFFICIENT' && it.isDeficit) return false;
      if (planInsumoSearch.trim()) {
        const q = planInsumoSearch.trim().toLowerCase();
        const name = (it.insumo.name || '').toLowerCase();
        const cat = (it.insumo.category || '').toLowerCase();
        return name.includes(q) || cat.includes(q);
      }
      return true;
    });
  }, [planAnalysis.insumosList, planInsumoFilter, planInsumoSearch]);

  const handleCopyPlanWhatsApp = useCallback(() => {
    if (planAnalysis.deficitItems.length === 0) {
      showToast('¡No hay insumos faltantes! Tu inventario actual cubre el 100% de la meta.');
      return;
    }

    const dateStr = new Date().toLocaleDateString('es-CO');
    let text = `🛒 *LISTA DE COMPRAS SUGERIDA - DISTRIC HOUSE*\n`;
    text += `📅 *Fecha:* ${dateStr}\n\n`;
    text += `🎯 *METAS DE PRODUCCIÓN:*\n`;
    planAnalysis.activeProducts.forEach((p) => {
      text += `• ${p.target}x ${p.product.title || p.product.name} (Venta est.: ${formatCurrency(p.projectedRevenue)})\n`;
    });
    text += `💵 *VENTA TOTAL PROYECTADA:* ${formatCurrency(planAnalysis.totalProjectedRevenue)}\n`;
    text += `📊 *Margen Bruto Estimado:* ${formatCurrency(planAnalysis.projectedGrossProfit)} (${planAnalysis.projectedMarginPct}%)\n`;
    text += `\n🚨 *INSUMOS A COMPRAR (${planAnalysis.deficitItems.length}):*\n`;
    planAnalysis.deficitItems.forEach((it, idx) => {
      const qtyFormatted = it.deficit % 1 === 0 ? it.deficit : it.deficit.toFixed(2);
      const stockFormatted = it.currentStock % 1 === 0 ? it.currentStock : it.currentStock.toFixed(2);
      const reqFormatted = it.requiredQty % 1 === 0 ? it.requiredQty : it.requiredQty.toFixed(2);
      text += `${idx + 1}. *${it.insumo.name}*: Comprar *${qtyFormatted} ${it.insumo.unit}*`;
      if (it.purchaseSuggested) {
        text += ` [${it.purchaseSuggested}]`;
      }
      text += ` (Stock: ${stockFormatted} | Requerido: ${reqFormatted}) ~ ${formatCurrency(it.estimatedCost)}\n`;
    });

    text += `\n💰 *PRESUPUESTO TOTAL ESTIMADO:* ${formatCurrency(planAnalysis.totalEstimatedCost)}\n`;
    text += `\n_Generado automáticamente desde el Panel de Inventario de Distric House._`;

    navigator.clipboard.writeText(text);
    showToast('✓ Lista de compras copiada al portapapeles para WhatsApp');
  }, [planAnalysis, showToast]);

  const handlePrintPlanShoppingList = useCallback(() => {
    if (planAnalysis.insumosList.length === 0) {
      showToast('Configura primero las metas de producción para imprimir', 'error');
      return;
    }

    const printWin = window.open('', '_blank');
    if (!printWin) {
      alert('Por favor habilite las ventanas emergentes (pop-ups) para imprimir.');
      return;
    }

    const dateStr = new Date().toLocaleDateString('es-CO', {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit'
    });

    const productsRows = planAnalysis.activeProducts.map((p) => `
      <tr>
        <td style="padding: 6px 10px; border-bottom: 1px solid #e5e7eb; font-weight: bold;">${p.product.title || p.product.name}</td>
        <td style="padding: 6px 10px; border-bottom: 1px solid #e5e7eb; text-align: center;">${p.product.category || '-'}</td>
        <td style="padding: 6px 10px; border-bottom: 1px solid #e5e7eb; text-align: right; font-weight: bold; color: #4338ca;">${p.target} uds</td>
        <td style="padding: 6px 10px; border-bottom: 1px solid #e5e7eb; text-align: right;">${p.maxPossibleWithStock} uds</td>
        <td style="padding: 6px 10px; border-bottom: 1px solid #e5e7eb; text-align: right; font-weight: bold; color: #059669;">${formatCurrency(p.projectedRevenue)}</td>
      </tr>
    `).join('');

    const deficitRows = planAnalysis.deficitItems.map((it) => {
      const deficitFmt = it.deficit % 1 === 0 ? it.deficit : it.deficit.toFixed(2);
      const stockFmt = it.currentStock % 1 === 0 ? it.currentStock : it.currentStock.toFixed(2);
      const reqFmt = it.requiredQty % 1 === 0 ? it.requiredQty : it.requiredQty.toFixed(2);
      return `
        <tr>
          <td style="padding: 8px 10px; border-bottom: 1px solid #e5e7eb; text-align: center;">
            <div style="width: 16px; height: 16px; border: 1.5px solid #374151; border-radius: 3px; margin: 0 auto;"></div>
          </td>
          <td style="padding: 8px 10px; border-bottom: 1px solid #e5e7eb; font-weight: bold;">
            ${it.insumo.name}
            ${it.purchaseSuggested ? `<div style="font-size: 11px; color: #4b5563;">Empaque sugerido: <b>${it.purchaseSuggested}</b></div>` : ''}
          </td>
          <td style="padding: 8px 10px; border-bottom: 1px solid #e5e7eb; text-align: center;">${it.insumo.category || 'General'}</td>
          <td style="padding: 8px 10px; border-bottom: 1px solid #e5e7eb; text-align: right;">${stockFmt} ${it.insumo.unit}</td>
          <td style="padding: 8px 10px; border-bottom: 1px solid #e5e7eb; text-align: right;">${reqFmt} ${it.insumo.unit}</td>
          <td style="padding: 8px 10px; border-bottom: 1px solid #e5e7eb; text-align: right; font-weight: bold; color: #dc2626; font-size: 13px;">${deficitFmt} ${it.insumo.unit}</td>
          <td style="padding: 8px 10px; border-bottom: 1px solid #e5e7eb; text-align: right; font-weight: bold;">${formatCurrency(it.estimatedCost)}</td>
        </tr>
      `;
    }).join('');

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8" />
        <title>Lista de Compras para Producción - Distric House</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; padding: 24px; color: #111827; }
          .header { text-align: center; margin-bottom: 20px; border-bottom: 2px solid #111827; padding-bottom: 14px; }
          .logo { max-height: 60px; margin-bottom: 6px; }
          .title { font-size: 20px; font-weight: 800; text-transform: uppercase; margin: 0; }
          .subtitle { font-size: 13px; color: #4b5563; margin-top: 4px; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 12px; }
          th { background: #f3f4f6; padding: 8px 10px; text-align: left; border-bottom: 1.5px solid #d1d5db; font-size: 11px; text-transform: uppercase; }
          .footer { margin-top: 30px; display: flex; justify-content: space-between; font-size: 12px; }
          .sign-box { border-top: 1px solid #374151; width: 220px; text-align: center; padding-top: 6px; margin-top: 40px; }
          @media print {
            body { padding: 0; }
            button { display: none; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <img src="${window.location.origin}/logo.png" class="logo" onerror="this.style.display='none'" alt="Logo" />
          <h1 class="title">DISTRIC HOUSE</h1>
          <div style="font-weight: bold; font-size: 14px; margin-top: 2px;">REQUERIMIENTOS DE COMPRA PARA PLAN DE PRODUCCIÓN</div>
          <div class="subtitle">Fecha de generación: ${dateStr}</div>
        </div>

        <h3 style="font-size: 13px; text-transform: uppercase; margin-bottom: 6px; color: #374151;">1. Metas de Producción Configurada</h3>
        <table>
          <thead>
            <tr>
              <th>Producto de Carta</th>
              <th style="text-align: center;">Categoría</th>
              <th style="text-align: right;">Meta Programada</th>
              <th style="text-align: right;">Capacidad con Stock</th>
              <th style="text-align: right;">Venta Proyectada</th>
            </tr>
          </thead>
          <tbody>
            ${productsRows}
          </tbody>
          <tfoot>
            <tr style="background: #f9fafb; font-weight: bold; font-size: 13px;">
              <td colspan="4" style="padding: 10px; text-align: right;">VENTA TOTAL PROYECTADA:</td>
              <td style="padding: 10px; text-align: right; color: #059669; font-size: 14px;">${formatCurrency(planAnalysis.totalProjectedRevenue)}</td>
            </tr>
          </tfoot>
        </table>

        <h3 style="font-size: 13px; text-transform: uppercase; margin-bottom: 6px; color: #dc2626;">
          2. Insumos Faltantes a Comprar (${planAnalysis.deficitItems.length} ítems en déficit)
        </h3>
        <table>
          <thead>
            <tr>
              <th style="text-align: center; width: 30px;">[✓]</th>
              <th>Insumo / Detalle</th>
              <th style="text-align: center;">Categoría</th>
              <th style="text-align: right;">Stock Actual</th>
              <th style="text-align: right;">Requerido</th>
              <th style="text-align: right;">Cantidad a Comprar</th>
              <th style="text-align: right;">Costo Aprox.</th>
            </tr>
          </thead>
          <tbody>
            ${deficitRows || '<tr><td colspan="7" style="padding: 16px; text-align: center;">¡No hay insumos faltantes! Tu stock actual cubre el 100% de la producción.</td></tr>'}
          </tbody>
          <tfoot>
            <tr style="background: #f9fafb; font-weight: bold; font-size: 13px;">
              <td colspan="6" style="padding: 10px; text-align: right;">PRESUPUESTO TOTAL ESTIMADO EN COMPRAS:</td>
              <td style="padding: 10px; text-align: right; color: #059669; font-size: 14px;">${formatCurrency(planAnalysis.totalEstimatedCost)}</td>
            </tr>
          </tfoot>
        </table>

        <div class="footer">
          <div class="sign-box">Responsable de Producción / Cocina</div>
          <div class="sign-box">Encargado de Compras / Proveedores</div>
        </div>

        <script>
          window.onload = function() {
            setTimeout(function() {
              window.print();
            }, 500);
          };
        </script>
      </body>
      </html>
    `;

    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
  }, [planAnalysis, showToast]);

  // ==========================================
  // DATA LOADERS
  // ==========================================
  const loadInsumos = useCallback(async () => {
    try {
      const res = await fetchAuth(`${API_URL}/admin/inventory`);
      const data = await res.json();
      if (res.ok) {
        const list = data.inventory || data.items || data.data || [];
        setInsumos(Array.isArray(list) ? list : []);
      }
    } catch (err) {
      console.error('Error cargando insumos:', err);
    }
  }, [fetchAuth]);

  const loadSuppliers = useCallback(async () => {
    try {
      const res = await fetchAuth(`${API_URL}/admin/suppliers`);
      const data = await res.json();
      if (res.ok && data.suppliers) {
        setSuppliersList(data.suppliers);
      } else {
        const fallbackRes = await fetchAuth(`${API_URL}/admin/inventory-suppliers`);
        const fallbackData = await fallbackRes.json();
        if (fallbackRes.ok) setSuppliersList(fallbackData.suppliers || []);
      }
    } catch (err) {
      console.error('Error cargando proveedores:', err);
    }
  }, [fetchAuth]);

  const loadPurchases = useCallback(async () => {
    try {
      const res = await fetchAuth(`${API_URL}/admin/inventory-purchases`);
      const data = await res.json();
      if (res.ok) setPurchases(data.data || data.purchases || []);
    } catch (err) {
      console.error(err);
    }
  }, [fetchAuth]);

  const loadProducts = useCallback(async () => {
    try {
      const res = await fetchAuth(`${API_URL}/admin/products`);
      const data = await res.json();
      if (res.ok) setProducts(data.data || data.products || []);
    } catch (err) {
      console.error(err);
    }
  }, [fetchAuth]);

  const loadRecipes = useCallback(async () => {
    try {
      const res = await fetchAuth(`${API_URL}/admin/recipes`);
      const data = await res.json();
      if (res.ok) setRecipes(data.data || data.recipes || []);
    } catch (err) {
      console.error(err);
    }
  }, [fetchAuth]);

  const loadSubrecipes = useCallback(async () => {
    try {
      const res = await fetchAuth(`${API_URL}/admin/subrecipes`);
      const data = await res.json();
      if (res.ok) {
        setSubrecipes(data.subrecipes || []);
        setSubrecipesGrouped(data.grouped || []);
      }
    } catch (err) {
      console.error('Error cargando subrecetas:', err);
    }
  }, [fetchAuth]);

  const loadBatches = useCallback(async () => {
    try {
      const res = await fetchAuth(`${API_URL}/admin/production/batches`);
      const data = await res.json();
      if (res.ok) setProductionBatches(data.batches || []);
    } catch (err) {
      console.error('Error cargando lotes:', err);
    }
  }, [fetchAuth]);

  const loadModifierRecipes = useCallback(async () => {
    try {
      const res = await fetchAuth(`${API_URL}/admin/modifier-recipes`);
      const data = await res.json();
      if (res.ok) setModifierRecipes(data.modifiers || []);
    } catch (err) {
      console.error('Error cargando modificadores:', err);
    }
  }, [fetchAuth]);

  const loadAudits = useCallback(async () => {
    try {
      const res = await fetchAuth(`${API_URL}/admin/inventory/audits`);
      const data = await res.json();
      if (res.ok) setAuditsList(data.audits || []);
    } catch (err) {
      console.error('Error cargando auditorías:', err);
    }
  }, [fetchAuth]);

  const loadValuation = useCallback(async () => {
    try {
      const res = await fetchAuth(`${API_URL}/admin/inventory/valuation`);
      const data = await res.json();
      if (res.ok) setValuationData(data);
    } catch (err) {
      console.error('Error cargando valoración:', err);
    }
  }, [fetchAuth]);

  const loadPurchaseSuggestions = useCallback(async () => {
    try {
      const res = await fetchAuth(`${API_URL}/admin/inventory/purchase-suggestions`);
      const data = await res.json();
      if (res.ok) setPurchaseSuggestions(data.suggestions || []);
    } catch (err) {
      console.error('Error cargando sugerencias de compras:', err);
    }
  }, [fetchAuth]);

  const loadMovements = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (kardexFilterInsumo) params.append('inventory_id', kardexFilterInsumo);
      if (kardexFilterType && kardexFilterType !== 'ALL') params.append('movement_type', kardexFilterType);
      if (kardexDateFrom) params.append('date_from', kardexDateFrom);
      if (kardexDateTo) params.append('date_to', kardexDateTo);
      if (kardexSearch.trim()) params.append('search', kardexSearch.trim());
      params.append('limit', '200');

      const res = await fetchAuth(`${API_URL}/admin/stock-movements?${params.toString()}`);
      const data = await res.json();
      if (res.ok) setMovements(data.data || data.movements || []);
    } catch (err) {
      console.error(err);
    }
  }, [fetchAuth, kardexFilterInsumo, kardexFilterType, kardexDateFrom, kardexDateTo, kardexSearch]);

  const loadProfitability = useCallback(async () => {
    try {
      const res = await fetchAuth(`${API_URL}/admin/profitability`);
      const data = await res.json();
      if (res.ok) setProfitability(data.data || []);
    } catch (err) {
      console.error(err);
    }
  }, [fetchAuth]);

  const reloadAll = useCallback(async () => {
    setBusy(true);
    await Promise.all([
      loadInsumos(),
      loadSuppliers(),
      loadPurchases(),
      loadProducts(),
      loadRecipes(),
      loadSubrecipes(),
      loadBatches(),
      loadModifierRecipes(),
      loadAudits(),
      loadValuation(),
      loadPurchaseSuggestions(),
      loadMovements(),
      loadProfitability(),
      loadProductionPlan()
    ]);
    setBusy(false);
  }, [
    loadInsumos, loadSuppliers, loadPurchases, loadProducts,
    loadRecipes, loadSubrecipes, loadBatches, loadModifierRecipes,
    loadAudits, loadValuation, loadPurchaseSuggestions, loadMovements, loadProfitability,
    loadProductionPlan
  ]);

  useEffect(() => {
    reloadAll();
  }, [reloadAll]);

  // Recargar kardex cuando cambian los filtros
  useEffect(() => {
    loadMovements();
  }, [loadMovements]);

  // ==========================================
  // LÓGICA DE SEMÁFORO Y ESTADO DE STOCK
  // ==========================================
  const getStockStatus = useCallback((item) => {
    const stock = Number(item.stock) || 0;
    const minStock = Number(item.min_stock) || 0;

    if (stock <= 0) {
      return {
        key: 'agotado',
        label: 'Agotado',
        symbol: '⚫',
        badgeClass: 'ds-badge-neutral',
        actionBadge: '🚨 AGOTADO',
        description: 'Sin existencia disponible'
      };
    }
    if (minStock > 0 && stock <= minStock) {
      return {
        key: 'critico',
        label: 'Crítico',
        symbol: '🔴',
        badgeClass: 'ds-badge-danger',
        actionBadge: '⚠️ NECESITA COMPRA',
        description: `Por debajo o igual al mínimo (${minStock})`
      };
    }
    if (minStock > 0 && stock <= minStock * 1.4) {
      return {
        key: 'bajo',
        label: 'Stock Bajo',
        symbol: '🟡',
        badgeClass: 'ds-badge-warning',
        actionBadge: '⚠️ COMPRAR PRONTO',
        description: 'Próximo a llegar al mínimo (margen 40%)'
      };
    }
    return {
      key: 'saludable',
      label: minStock > 0 ? 'Saludable' : 'Sin alerta',
      symbol: '🟢',
      badgeClass: 'ds-badge-success',
      actionBadge: '✓ ÓPTIMO',
      description: minStock > 0 ? `Por encima de ${Math.round(minStock * 1.4)}` : 'Sin stock mínimo configurado'
    };
  }, []);

  // Insumos con estado calculado
  const insumosWithStatus = useMemo(() => {
    return insumos.map((i) => ({
      ...i,
      statusMeta: getStockStatus(i)
    }));
  }, [insumos, getStockStatus]);

  // Resumen del inventario para tarjetas superiores
  const inventorySummary = useMemo(() => {
    let total = insumosWithStatus.length;
    let saludable = 0;
    let bajo = 0;
    let critico = 0;
    let agotado = 0;

    for (const item of insumosWithStatus) {
      if (item.statusMeta.key === 'agotado') agotado++;
      else if (item.statusMeta.key === 'critico') critico++;
      else if (item.statusMeta.key === 'bajo') bajo++;
      else saludable++;
    }

    return { total, saludable, bajo, critico, agotado };
  }, [insumosWithStatus]);

  // Sincronizar unidad de compra cuando se selecciona un insumo
  const selectedPurchaseInsumo = useMemo(() => {
    return insumos.find((i) => String(i.id) === String(purchaseForm.inventory_id));
  }, [insumos, purchaseForm.inventory_id]);

  useEffect(() => {
    if (selectedPurchaseInsumo) {
      const baseUnit = (selectedPurchaseInsumo.unit || 'unidad').toLowerCase();
      if (['gramos', 'g'].includes(baseUnit)) {
        setPurchaseForm((prev) => ({ ...prev, purchase_unit: prev.purchase_unit || 'kg' }));
      } else if (['mililitros', 'ml'].includes(baseUnit)) {
        setPurchaseForm((prev) => ({ ...prev, purchase_unit: prev.purchase_unit || 'l' }));
      } else {
        setPurchaseForm((prev) => ({ ...prev, purchase_unit: baseUnit }));
      }
    }
  }, [selectedPurchaseInsumo]);

  // Calculadora de conversión en compras
  const purchaseConversionInfo = useMemo(() => {
    if (!selectedPurchaseInsumo) return null;
    const baseUnit = (selectedPurchaseInsumo.unit || 'unidad').toLowerCase();
    const pUnit = (purchaseForm.purchase_unit || baseUnit).toLowerCase();
    const qty = Number(purchaseForm.quantity) || 0;
    const totalCost = Number(purchaseForm.total_cost) || 0;

    let multiplier = 1;
    if (['gramos', 'g'].includes(baseUnit)) {
      if (['kg', 'kilogramos', 'kilos'].includes(pUnit)) multiplier = 1000;
      else if (['lb', 'libras'].includes(pUnit)) multiplier = 500;
    } else if (['mililitros', 'ml'].includes(baseUnit)) {
      if (['l', 'litros'].includes(pUnit)) multiplier = 1000;
    } else if (['unidad', 'unidades'].includes(baseUnit)) {
      if (['docena', 'docenas'].includes(pUnit)) multiplier = 12;
    }

    const convertedQty = qty * multiplier;
    const costPerBaseUnit = convertedQty > 0 && totalCost > 0 ? totalCost / convertedQty : 0;
    const costPerPurchaseUnit = qty > 0 && totalCost > 0 ? totalCost / qty : 0;

    return {
      multiplier,
      convertedQty,
      baseUnit,
      pUnit,
      costPerBaseUnit,
      costPerPurchaseUnit,
      isConverted: multiplier !== 1
    };
  }, [selectedPurchaseInsumo, purchaseForm.purchase_unit, purchaseForm.quantity, purchaseForm.total_cost]);

  // Calculadora para el modal de edición de compras
  const editPurchaseConversionInfo = useMemo(() => {
    if (!editPurchaseForm.id) return null;
    const baseUnit = (editPurchaseForm.base_unit || 'unidad').toLowerCase();
    const pUnit = (editPurchaseForm.purchase_unit || baseUnit).toLowerCase();
    const rawQty = Number(editPurchaseForm.quantity) || 0;
    const totalCost = Number(editPurchaseForm.total_cost) || 0;

    let multiplier = 1;
    if (['gramos', 'g'].includes(baseUnit)) {
      if (['kg', 'kilogramos', 'kilos'].includes(pUnit)) multiplier = 1000;
      else if (['lb', 'libras'].includes(pUnit)) multiplier = 500;
    } else if (['mililitros', 'ml'].includes(baseUnit)) {
      if (['l', 'litros'].includes(pUnit)) multiplier = 1000;
    } else if (['unidad', 'unidades'].includes(baseUnit)) {
      if (['docena', 'docenas'].includes(pUnit)) multiplier = 12;
    }

    const newConvertedQty = rawQty * multiplier;
    const oldQty = Number(editPurchaseForm.original_quantity) || 0;
    const deltaQty = newConvertedQty - oldQty;
    const currentStock = Number(insumos.find((i) => String(i.id) === String(editPurchaseForm.inventory_id))?.stock) || 0;
    const resultingStock = currentStock + deltaQty;
    const costPerBaseUnit = newConvertedQty > 0 && totalCost > 0 ? totalCost / newConvertedQty : 0;

    return {
      multiplier,
      newConvertedQty,
      deltaQty,
      resultingStock,
      isNegative: resultingStock < 0,
      costPerBaseUnit
    };
  }, [editPurchaseForm, insumos]);

  // Proveedores sugeridos filtrados
  const filteredSuppliers = useMemo(() => {
    const input = (typeof purchaseForm.supplier === 'string' ? purchaseForm.supplier : purchaseForm.supplier?.name || '').trim().toLowerCase();
    const names = suppliersList.map((s) => (typeof s === 'string' ? s : s?.name || '')).filter(Boolean);
    if (!input) return names.slice(0, 6);
    return names.filter((s) => s.toLowerCase().includes(input)).slice(0, 6);
  }, [purchaseForm.supplier, suppliersList]);

  const editFilteredSuppliers = useMemo(() => {
    const input = (typeof editPurchaseForm.supplier === 'string' ? editPurchaseForm.supplier : editPurchaseForm.supplier?.name || '').trim().toLowerCase();
    const names = suppliersList.map((s) => (typeof s === 'string' ? s : s?.name || '')).filter(Boolean);
    if (!input) return names.slice(0, 6);
  }, [editPurchaseForm.supplier, suppliersList]);

  // Proveedores únicos para el filtro de historial de compras
  const uniquePurchaseSuppliers = useMemo(() => {
    const set = new Set();
    suppliersList.forEach((s) => {
      const name = typeof s === 'object' ? s?.name : s;
      if (name && typeof name === 'string' && name.trim()) set.add(name.trim());
    });
    purchases.forEach((p) => {
      const name = typeof p.supplier === 'object' ? p.supplier?.name : p.supplier;
      if (name && typeof name === 'string' && name.trim()) set.add(name.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [suppliersList, purchases]);

  // Compras filtradas por proveedor, insumo, rango de fechas y buscador
  const filteredPurchases = useMemo(() => {
    return purchases.filter((p) => {
      if (purchaseFilterInsumo && String(p.inventory_id) !== String(purchaseFilterInsumo)) {
        return false;
      }
      if (purchaseFilterSupplier && purchaseFilterSupplier !== 'ALL') {
        const suppName = typeof p.supplier === 'object' ? (p.supplier?.name || '') : String(p.supplier || '');
        if (suppName.trim().toLowerCase() !== purchaseFilterSupplier.trim().toLowerCase()) {
          return false;
        }
      }
      if (purchaseDateFrom) {
        const pDate = (p.purchase_date || '').slice(0, 10);
        if (pDate && pDate < purchaseDateFrom) return false;
      }
      if (purchaseDateTo) {
        const pDate = (p.purchase_date || '').slice(0, 10);
        if (pDate && pDate > purchaseDateTo) return false;
      }
      if (purchaseSearch.trim()) {
        const q = purchaseSearch.trim().toLowerCase();
        const suppName = typeof p.supplier === 'object' ? (p.supplier?.name || '') : String(p.supplier || '');
        const matchInsumo = (p.inventory_title || '').toLowerCase().includes(q);
        const matchSupplier = suppName.toLowerCase().includes(q);
        const matchNotes = (p.notes || '').toLowerCase().includes(q);
        const matchId = String(p.id).includes(q);
        if (!matchInsumo && !matchSupplier && !matchNotes && !matchId) return false;
      }
      return true;
    });
  }, [purchases, purchaseFilterInsumo, purchaseFilterSupplier, purchaseDateFrom, purchaseDateTo, purchaseSearch]);

  const purchaseMetrics = useMemo(() => {
    const totalCost = filteredPurchases.reduce((acc, curr) => acc + (Number(curr.total_cost) || 0), 0);
    const count = filteredPurchases.length;
    return { totalCost, count };
  }, [filteredPurchases]);

  // ==========================================
  // HANDLERS: INSUMOS Y STOCK MÍNIMO
  // ==========================================
  const handleOpenInsumo = (insumo = null) => {
    if (insumo) {
      setInsumoForm({
        id: insumo.id,
        name: insumo.name || '',
        sku: insumo.sku || '',
        unit: insumo.unit || 'unidad',
        min_stock: Number(insumo.min_stock) || 0,
        track_stock: insumo.track_stock !== false,
        category: insumo.category || 'General',
        status: insumo.status || 'Activo',
        is_prepared: Boolean(insumo.is_prepared),
        purchase_unit: insumo.purchase_unit || '',
        conversion_factor: Number(insumo.conversion_factor) || 1
      });
    } else {
      setInsumoForm({
        id: null,
        name: '',
        sku: '',
        unit: 'unidad',
        min_stock: 0,
        track_stock: true,
        category: 'General',
        status: 'Activo',
        is_prepared: false,
        purchase_unit: '',
        conversion_factor: 1
      });
    }
    setInsumoModal(true);
  };

  // ==========================================
  // HANDLERS: PROVEEDORES
  // ==========================================
  const handleOpenSupplierModal = (sup = null) => {
    if (sup) {
      setSupplierForm({
        id: sup.id,
        name: sup.name,
        contact_name: sup.contact_name || '',
        phone: sup.phone || '',
        email: sup.email || '',
        nit: sup.nit || '',
        address: sup.address || '',
        category: sup.category || 'General',
        payment_terms: sup.payment_terms || 'Contado',
        notes: sup.notes || '',
        is_active: sup.is_active !== false
      });
    } else {
      setSupplierForm({
        id: null,
        name: '',
        contact_name: '',
        phone: '',
        email: '',
        nit: '',
        address: '',
        category: 'General',
        payment_terms: 'Contado',
        notes: '',
        is_active: true
      });
    }
    setSupplierModal(true);
  };

  const handleSaveSupplier = async (e) => {
    e.preventDefault();
    if (!supplierForm.name.trim()) return showToast('El nombre del proveedor es obligatorio', 'error');

    setBusy(true);
    try {
      const url = supplierForm.id
        ? `${API_URL}/admin/suppliers/${supplierForm.id}`
        : `${API_URL}/admin/suppliers`;
      const method = supplierForm.id ? 'PUT' : 'POST';

      const res = await fetchAuth(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...supplierForm,
          name: smartTitleCase(supplierForm.name),
          contact_name: supplierForm.contact_name ? smartTitleCase(supplierForm.contact_name) : supplierForm.contact_name,
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al guardar proveedor');

      showToast(supplierForm.id ? '✓ Proveedor actualizado' : '✓ Proveedor registrado');
      setSupplierModal(false);
      await loadSuppliers();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSupplier = async (id, name) => {
    if (!window.confirm(`¿Deseas eliminar o desactivar al proveedor "${name}"?`)) return;
    setBusy(true);
    try {
      const res = await fetchAuth(`${API_URL}/admin/suppliers/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al eliminar proveedor');
      showToast(data.message || '✓ Proveedor actualizado');
      await loadSuppliers();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  // ==========================================
  // HANDLERS: SUB-RECETAS Y PRODUCCIÓN DE COCINA
  // ==========================================
  const handleOpenSubrecipeModal = (targetInsumo) => {
    setSubrecipeForm({
      target_inventory_id: targetInsumo.id || targetInsumo.target_inventory_id,
      ingredient_inventory_id: insumos.find(i => i.id !== (targetInsumo.id || targetInsumo.target_inventory_id))?.id || '',
      quantity: 1,
      notes: ''
    });
    setSubrecipeModal(true);
  };

  const handleSaveSubrecipe = async (e) => {
    e.preventDefault();
    if (!subrecipeForm.target_inventory_id || !subrecipeForm.ingredient_inventory_id) {
      return showToast('Selecciona el insumo elaborado y el ingrediente', 'error');
    }
    if (Number(subrecipeForm.quantity) <= 0) return showToast('La cantidad debe ser mayor a 0', 'error');

    setBusy(true);
    try {
      const res = await fetchAuth(`${API_URL}/admin/subrecipes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(subrecipeForm)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al guardar ingrediente en sub-receta');

      showToast('✓ Ingrediente agregado a la sub-receta');
      setSubrecipeModal(false);
      await Promise.all([loadSubrecipes(), loadInsumos()]);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSubrecipe = async (id) => {
    if (!window.confirm('¿Deseas retirar este ingrediente de la sub-receta?')) return;
    setBusy(true);
    try {
      const res = await fetchAuth(`${API_URL}/admin/subrecipes/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Error al retirar ingrediente');
      showToast('✓ Ingrediente retirado');
      await loadSubrecipes();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenProduceModal = (targetInsumo) => {
    setProduceForm({
      target_inventory_id: targetInsumo.id || targetInsumo.target_inventory_id,
      quantity_produced: 1,
      notes: '',
      produced_by: 'Cocina'
    });
    setProduceModal(true);
  };

  const handleProduceBatch = async (e) => {
    e.preventDefault();
    const qty = Number(produceForm.quantity_produced);
    if (!produceForm.target_inventory_id) return showToast('Selecciona el producto a elaborar', 'error');
    if (!qty || qty <= 0) return showToast('Indica una cantidad producida válida', 'error');

    setBusy(true);
    try {
      const res = await fetchAuth(`${API_URL}/admin/production/produce`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(produceForm)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al registrar producción');

      showToast(`✓ Lote de ${data.quantity_produced} ${data.unit} producido y stock transferido`);
      setProduceModal(false);
      await Promise.all([loadInsumos(), loadBatches(), loadMovements(), loadSubrecipes()]);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  // ==========================================
  // HANDLERS: RECETAS DE MODIFICADORES
  // ==========================================
  const handleOpenModifierModal = (mod = null) => {
    if (mod) {
      setModifierForm({
        id: mod.id,
        modifier_name: mod.modifier_name,
        inventory_id: mod.inventory_id,
        quantity: Number(mod.quantity) || 1,
        is_controlled: mod.is_controlled !== false
      });
    } else {
      setModifierForm({
        id: null,
        modifier_name: '',
        inventory_id: insumos[0]?.id || '',
        quantity: 1,
        is_controlled: true
      });
    }
    setModifierModal(true);
  };

  const handleSaveModifierRecipe = async (e) => {
    e.preventDefault();
    if (!modifierForm.modifier_name.trim() || !modifierForm.inventory_id) {
      return showToast('Nombre de la adición e insumo requeridos', 'error');
    }
    if (Number(modifierForm.quantity) <= 0) return showToast('Cantidad debe ser mayor a 0', 'error');

    setBusy(true);
    try {
      const res = await fetchAuth(`${API_URL}/admin/modifier-recipes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(modifierForm)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al guardar receta de modificador');

      showToast('✓ Modificador/adición configurado correctamente');
      setModifierModal(false);
      await loadModifierRecipes();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteModifierRecipe = async (id) => {
    if (!window.confirm('¿Deseas eliminar este modificador?')) return;
    setBusy(true);
    try {
      const res = await fetchAuth(`${API_URL}/admin/modifier-recipes/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Error al eliminar modificador');
      showToast('✓ Modificador eliminado');
      await loadModifierRecipes();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  // ==========================================
  // HANDLERS: CONTEO FÍSICO Y AUDITORÍA
  // ==========================================
  const handleAuditCountChange = (inventoryId, value) => {
    setAuditCounts(prev => ({
      ...prev,
      [inventoryId]: value
    }));
  };

  const handleAuditReconcile = async () => {
    const items = Object.entries(auditCounts)
      .filter(([_, val]) => val !== '' && !isNaN(Number(val)))
      .map(([id, val]) => ({
        inventory_id: id,
        counted_stock: Number(val)
      }));

    if (!items.length) {
      return showToast('Ingresa al menos un conteo físico para auditar', 'error');
    }

    if (!window.confirm(`¿Confirmas la conciliación de ${items.length} insumos? El stock del sistema se actualizará para igualar los conteos físicos reales.`)) {
      return;
    }

    setBusy(true);
    try {
      const res = await fetchAuth(`${API_URL}/admin/inventory/audit-reconcile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audited_by: auditAuditedBy,
          notes: auditNotes,
          items
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al conciliar inventario');

      showToast(`✓ Auditoría #${data.audit_id} completada: ${data.items_audited} insumos conciliados`);
      setAuditCounts({});
      setAuditNotes('');
      await Promise.all([loadInsumos(), loadAudits(), loadMovements(), loadValuation()]);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const auditCategories = useMemo(() => {
    const cats = new Set();
    insumos.forEach((i) => {
      if (i.category) cats.add(i.category);
    });
    return Array.from(cats).sort();
  }, [insumos]);

  const filteredAuditInsumos = useMemo(() => {
    return insumos.filter((item) => {
      if (String(item.status || 'Activo') === 'Inactivo') return false;
      const name = (item.name || '').toLowerCase();
      const sku = (item.sku || '').toLowerCase();
      const matchesSearch = !auditSearch.trim() || name.includes(auditSearch.trim().toLowerCase()) || sku.includes(auditSearch.trim().toLowerCase());
      const matchesCat = auditCategoryFilter === 'ALL' || item.category === auditCategoryFilter;
      if (!matchesSearch || !matchesCat) return false;
      if (auditOnlyDiffs) {
        const val = auditCounts[item.id];
        if (val === undefined || val === '') return (Number(item.stock) || 0) < 0;
        return Number(val) !== (Number(item.stock) || 0);
      }
      return true;
    });
  }, [insumos, auditSearch, auditCategoryFilter, auditOnlyDiffs, auditCounts]);

  const handleResetAllAuditNegativesToZero = () => {
    const negatives = insumos.filter((i) => (Number(i.stock) || 0) < 0);
    if (!negatives.length) {
      return showToast('No tienes ningún insumo con saldo negativo actualmente');
    }
    setAuditCounts((prev) => {
      const next = { ...prev };
      negatives.forEach((n) => {
        next[n.id] = '0';
      });
      return next;
    });
    showToast(`✓ Se pusieron ${negatives.length} insumos negativos en 0 en la planilla. Revisa y presiona "Conciliar y Ajustar"`);
  };

  const handleFillRemainingAuditAsSystem = () => {
    setAuditCounts((prev) => {
      const next = { ...prev };
      filteredAuditInsumos.forEach((i) => {
        if (next[i.id] === undefined || next[i.id] === '') {
          next[i.id] = String(Math.max(0, Number(i.stock) || 0));
        }
      });
      return next;
    });
    showToast('✓ Insumos sin conteo rellenados con el stock del sistema (negativos llevados a 0)');
  };

  const handlePrintAuditSheet = useCallback(() => {
    if (!insumos || insumos.length === 0) {
      showToast('No hay insumos en el inventario para generar la planilla', 'error');
      return;
    }

    const printWin = window.open('', '_blank');
    if (!printWin) {
      alert('Por favor habilita las ventanas emergentes (pop-ups) en tu navegador para imprimir la planilla.');
      return;
    }

    const itemsToPrint = filteredAuditInsumos.length > 0 ? filteredAuditInsumos : insumos;

    const dateStr = new Date().toLocaleDateString('es-CO', {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit'
    });

    const rowsHtml = itemsToPrint.map((item, idx) => {
      const systemStock = Number(item.stock) || 0;
      const stockDisplay = auditIncludeSystemStock
        ? `${systemStock % 1 === 0 ? systemStock : systemStock.toFixed(2)} ${item.unit}`
        : '—';

      return `
        <tr>
          <td style="padding: 7px 8px; border-bottom: 1px solid #d1d5db; text-align: center; color: #6b7280; font-size: 11px;">${idx + 1}</td>
          <td style="padding: 7px 8px; border-bottom: 1px solid #d1d5db;">
            <div style="font-weight: 700; color: #111827; font-size: 12.5px;">${item.name}</div>
            ${item.sku ? `<div style="font-size: 10px; color: #6b7280;">SKU: ${item.sku}</div>` : ''}
            ${item.is_prepared ? `<span style="font-size: 9.5px; background: #e0e7ff; color: #3730a3; padding: 1px 4px; border-radius: 3px; font-weight: 600;">Elaboración Cocina</span>` : ''}
          </td>
          <td style="padding: 7px 8px; border-bottom: 1px solid #d1d5db; text-align: center; color: #4b5563; font-size: 11px;">${item.category || 'General'}</td>
          <td style="padding: 7px 8px; border-bottom: 1px solid #d1d5db; text-align: center; font-weight: 700; color: #1f2937; font-size: 11.5px;">${item.unit}</td>
          <td style="padding: 7px 8px; border-bottom: 1px solid #d1d5db; text-align: right; font-family: monospace; font-size: 12px; color: #374151;">
            ${stockDisplay}
          </td>
          <td style="padding: 5px 8px; border-bottom: 1px solid #d1d5db; background: #fafafa; border-left: 2px dashed #9ca3af; border-right: 2px dashed #9ca3af; text-align: center;">
            <div style="min-height: 24px; border-bottom: 1px dotted #6b7280; margin: 4px 6px;"></div>
          </td>
          <td style="padding: 5px 8px; border-bottom: 1px solid #d1d5db;">
            <div style="min-height: 24px; border-bottom: 1px dotted #e5e7eb; margin: 4px 0;"></div>
          </td>
        </tr>
      `;
    }).join('');

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8" />
        <title>Planilla de Toma de Inventario Físico - Distric House</title>
        <style>
          @page {
            size: letter portrait;
            margin: 12mm 10mm;
          }
          body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
            color: #111827;
            margin: 0;
            padding: 10px;
            font-size: 11.5px;
            background: #fff;
          }
          .header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            border-bottom: 2px solid #111827;
            padding-bottom: 10px;
            margin-bottom: 12px;
          }
          .brand {
            display: flex;
            align-items: center;
            gap: 12px;
          }
          .logo {
            max-height: 48px;
            max-width: 48px;
            object-fit: contain;
          }
          .title-area h1 {
            margin: 0;
            font-size: 18px;
            font-weight: 800;
            letter-spacing: 0.5px;
            color: #111827;
            text-transform: uppercase;
          }
          .title-area h2 {
            margin: 2px 0 0 0;
            font-size: 13px;
            font-weight: 700;
            color: #4b5563;
            text-transform: uppercase;
          }
          .meta-box {
            display: grid;
            grid-template-columns: repeat(4, 1fr);
            gap: 10px;
            background: #f9fafb;
            border: 1px solid #e5e7eb;
            border-radius: 6px;
            padding: 8px 12px;
            margin-bottom: 12px;
            font-size: 11px;
          }
          .meta-item label {
            display: block;
            font-size: 9.5px;
            text-transform: uppercase;
            font-weight: 700;
            color: #6b7280;
            margin-bottom: 2px;
          }
          .meta-item .val {
            font-weight: 600;
            color: #111827;
          }
          .instructions {
            background: #fef3c7;
            border: 1px solid #fde68a;
            border-radius: 6px;
            padding: 6px 10px;
            font-size: 10.5px;
            color: #92400e;
            margin-bottom: 12px;
            display: flex;
            align-items: center;
            gap: 6px;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 16px;
          }
          th {
            background: #f3f4f6;
            color: #374151;
            font-size: 10px;
            font-weight: 800;
            text-transform: uppercase;
            padding: 7px 8px;
            border-bottom: 1.5px solid #9ca3af;
            border-top: 1px solid #d1d5db;
          }
          tr {
            page-break-inside: avoid;
          }
          .signatures {
            margin-top: 28px;
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 30px;
            page-break-inside: avoid;
          }
          .sign-col {
            text-align: center;
          }
          .sign-line {
            border-top: 1px solid #374151;
            margin-top: 36px;
            padding-top: 4px;
            font-size: 10.5px;
            font-weight: 700;
            color: #1f2937;
          }
          .sign-role {
            font-size: 9.5px;
            color: #6b7280;
            margin-top: 1px;
          }
          @media print {
            body { padding: 0; }
            button { display: none; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="brand">
            <img src="${window.location.origin}/logo.png" class="logo" onerror="this.style.display='none'" alt="Logo" />
            <div class="title-area">
              <h1>DISTRIC HOUSE</h1>
              <h2>Planilla de Toma de Inventario Físico</h2>
            </div>
          </div>
          <div style="text-align: right; font-size: 10.5px; color: #4b5563;">
            <div><b>Fecha de Emisión:</b> ${dateStr}</div>
            <div><b>Total Insumos a Contar:</b> ${itemsToPrint.length}</div>
            ${auditCategoryFilter !== 'ALL' ? `<div><b>Filtro Categoría:</b> ${auditCategoryFilter}</div>` : ''}
          </div>
        </div>

        <div class="meta-box">
          <div class="meta-item">
            <label>Auditor / Responsable</label>
            <div class="val">${auditAuditedBy || '________________________'}</div>
          </div>
          <div class="meta-item">
            <label>Área / Ubicación</label>
            <div class="val">Cocina / Bodega Principal</div>
          </div>
          <div class="meta-item">
            <label>Fecha de Ejecución</label>
            <div class="val">____ / ____ / ________</div>
          </div>
          <div class="meta-item">
            <label>Notas / Turno</label>
            <div class="val">${auditNotes || '________________________'}</div>
          </div>
        </div>

        <div class="instructions">
          <span>✍️</span>
          <span><strong>Instrucciones para el encargado:</strong> Cuente detalladamente en físico las existencias según la <strong>Unidad de Medida</strong>. Anote el valor exacto en la columna <strong>"Conteo Físico Real"</strong> y cualquier novedad (daños, caducidad) en <strong>"Observaciones"</strong>. Al finalizar, firme y devuelva esta hoja para digitación en el sistema.</span>
        </div>

        <table>
          <thead>
            <tr>
              <th style="width: 28px; text-align: center;">#</th>
              <th style="text-align: left;">Insumo / Materia Prima</th>
              <th style="width: 100px; text-align: center;">Categoría</th>
              <th style="width: 70px; text-align: center;">Unidad</th>
              <th style="width: 90px; text-align: right;">Stock Sistema</th>
              <th style="width: 130px; text-align: center; background: #e5e7eb; color: #111827;">CONTEO FÍSICO REAL</th>
              <th style="width: 160px; text-align: left;">Observaciones / Novedades</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>

        <div class="signatures">
          <div class="sign-col">
            <div class="sign-line">Encargado del Conteo Físico</div>
            <div class="sign-role">Nombre, firma y cédula</div>
          </div>
          <div class="sign-col">
            <div class="sign-line">Administrador / Digitador</div>
            <div class="sign-role">Revisado e ingresado al sistema</div>
          </div>
          <div class="sign-col">
            <div class="sign-line">Gerencia / Auditoría</div>
            <div class="sign-role">Visto bueno conciliación Kardex</div>
          </div>
        </div>

        <script>
          window.onload = function() {
            setTimeout(function() {
              window.print();
            }, 450);
          };
        </script>
      </body>
      </html>
    `;

    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
  }, [insumos, filteredAuditInsumos, auditIncludeSystemStock, auditAuditedBy, auditNotes, auditCategoryFilter, showToast]);

  const handleOpenAuditDetail = async (auditId) => {
    setBusy(true);
    try {
      const res = await fetchAuth(`${API_URL}/admin/inventory/audits/${auditId}`);
      const data = await res.json();
      if (res.ok) {
        setSelectedAuditDetail(data);
        setAuditDetailModal(true);
      }
    } catch (err) {
      showToast('Error al cargar detalle de auditoría', 'error');
    } finally {
      setBusy(false);
    }
  };

  // ==========================================
  // HANDLERS: PEDIDO INTELIGENTE POR WHATSAPP
  // ==========================================
  const handleOpenWhatsAppModal = (supplier = null) => {
    setWhatsappSupplierFilter(supplier ? supplier.name : 'ALL');
    setCustomWhatsAppNote('');
    setWhatsappModal(true);
  };

  const handleSendWhatsAppOrder = (supplierObj, itemsToOrder) => {
    const phone = (supplierObj?.phone || '').replace(/\D/g, '');
    const supplierName = supplierObj?.name || 'Proveedor';
    const dateStr = new Date().toLocaleDateString('es-CO');

    let text = `*PEDIDO DISTRITO BURGER GRILL* 🍔\n`;
    text += `📅 Fecha: ${dateStr}\n`;
    text += `🏢 Proveedor: *${supplierName}*\n\n`;
    text += `Hola! Deseamos solicitar el siguiente pedido:\n`;

    itemsToOrder.forEach((it, idx) => {
      text += ` ${idx + 1}. *${it.suggested_purchase_units} ${it.purchase_unit_display}* de *${it.name}*\n`;
    });

    if (customWhatsAppNote.trim()) {
      text += `\n📝 *Nota:* ${customWhatsAppNote.trim()}\n`;
    }

    text += `\nFavor confirmarnos disponibilidad y hora estimada de despacho. Muchas gracias! 🙌`;

    const encoded = encodeURIComponent(text);
    if (phone) {
      const targetPhone = phone.startsWith('57') ? phone : `57${phone}`;
      window.open(`https://wa.me/${targetPhone}?text=${encoded}`, '_blank');
    } else {
      navigator.clipboard.writeText(text);
      showToast('✓ Texto del pedido copiado al portapapeles (este proveedor no tiene teléfono)');
    }
  };

  const handleSaveInsumo = async (e) => {
    e.preventDefault();
    if (!insumoForm.name.trim()) return showToast('El nombre del insumo es requerido', 'error');

    setBusy(true);
    try {
      const url = insumoForm.id
        ? `${API_URL}/admin/inventory/${insumoForm.id}`
        : `${API_URL}/admin/inventory`;
      const method = insumoForm.id ? 'PUT' : 'POST';

      const res = await fetchAuth(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...insumoForm,
          name: smartTitleCase(insumoForm.name),
          category: insumoForm.category ? smartTitleCase(insumoForm.category) : insumoForm.category,
        })
      });
      const data = await res.json();

      if (!res.ok) throw new Error(data.error || 'Error al guardar insumo');

      showToast(insumoForm.id ? '✓ Insumo actualizado' : '✓ Insumo creado correctamente');
      setInsumoModal(false);
      await loadInsumos();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenMinStockModal = (item) => {
    setMinStockItem(item);
    setMinStockValue(Number(item.min_stock) || 0);
    setMinStockModal(true);
  };

  const handleSaveMinStock = async (e) => {
    e.preventDefault();
    if (!minStockItem) return;

    setBusy(true);
    try {
      const res = await fetchAuth(`${API_URL}/admin/inventory/${minStockItem.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ min_stock: Number(minStockValue) || 0 })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al actualizar stock mínimo');

      showToast(`✓ Stock mínimo de "${minStockItem.name}" actualizado a ${minStockValue} ${minStockItem.unit}`);
      setMinStockModal(false);
      await loadInsumos();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  // Creación rápida de insumo desde compras
  const handleQuickSaveInsumo = async (e) => {
    e.preventDefault();
    if (!quickInsumoForm.name.trim()) return showToast('El nombre es requerido', 'error');

    setBusy(true);
    try {
      const res = await fetchAuth(`${API_URL}/admin/inventory`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...quickInsumoForm,
          name: smartTitleCase(quickInsumoForm.name),
          category: quickInsumoForm.category ? smartTitleCase(quickInsumoForm.category) : quickInsumoForm.category,
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al crear insumo');

      showToast('✓ Insumo registrado y seleccionado');
      setQuickInsumoModal(false);
      await loadInsumos();

      const created = data.item || data.inventory;
      if (created) {
        setPurchaseForm((prev) => ({
          ...prev,
          inventory_id: created.id,
          purchase_unit: created.unit
        }));
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  // ==========================================
  // HANDLERS: COMPRAS (INDIVIDUAL + FACTURA MULTI-INSUMO + ANULACIÓN)
  // ==========================================
  const handleInvoiceFileUpload = (e, targetMode = 'single') => {
    const file = e.target.files?.[0];
    if (!file) return;

    const assignUrl = (dataUrl) => {
      if (targetMode === true || targetMode === 'edit') {
        setEditPurchaseForm((prev) => ({ ...prev, invoice_url: dataUrl }));
      } else if (targetMode === 'batch') {
        setBatchHeader((prev) => ({ ...prev, invoice_url: dataUrl }));
      } else {
        setPurchaseForm((prev) => ({ ...prev, invoice_url: dataUrl }));
      }
    };

    if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '')) {
      if (file.size > 5 * 1024 * 1024) {
        showToast('El archivo PDF supera los 5MB. Sube un archivo más liviano.', 'error');
        e.target.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = (event) => {
        let dataUrl = String(event.target.result || '');
        if (dataUrl.startsWith('data:') && !dataUrl.startsWith('data:application/pdf')) {
          const commaIdx = dataUrl.indexOf(',');
          if (commaIdx !== -1) dataUrl = `data:application/pdf;base64,${dataUrl.slice(commaIdx + 1)}`;
        }
        assignUrl(dataUrl);
        showToast('✓ Factura en PDF adjuntada correctamente');
      };
      reader.readAsDataURL(file);
    } else if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new window.Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const MAX_WIDTH = 1200;
          let width = img.width;
          let height = img.height;
          if (width > MAX_WIDTH) {
            height = Math.round((height * MAX_WIDTH) / width);
            width = MAX_WIDTH;
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.75);
          assignUrl(dataUrl);
          showToast('✓ Foto de factura adjuntada y optimizada');
        };
        img.src = event.target.result;
      };
      reader.readAsDataURL(file);
    } else {
      showToast('Formato no compatible. Por favor sube una imagen o un archivo PDF.', 'error');
      e.target.value = '';
    }
  };

  const getDefaultPurchaseUnitForInsumo = useCallback((ins) => {
    if (!ins) return 'unidad';
    const base = (ins.unit || 'unidad').toLowerCase();
    if (['gramos', 'g'].includes(base)) return 'kg';
    if (['mililitros', 'ml'].includes(base)) return 'l';
    return base;
  }, []);

  const openPurchaseForItems = useCallback((itemsToBuy = []) => {
    if (!Array.isArray(itemsToBuy) || itemsToBuy.length === 0) {
      setActiveTab('compras');
      return;
    }
    const lines = itemsToBuy.map((entry, idx) => {
      const inv = insumos.find((i) => String(i.id) === String(entry.inventory_id || entry.id)) || entry;
      const baseUnit = (inv.unit || 'unidad').toLowerCase();
      let pUnit = getDefaultPurchaseUnitForInsumo(inv);
      let rawQty = Number(entry.quantity) || 1;
      if (['gramos', 'g'].includes(baseUnit) && pUnit === 'kg' && rawQty >= 250) {
        rawQty = Math.round((rawQty / 1000) * 100) / 100;
      }
      const avgBaseCost = Number(inv.average_cost) || Number(inv.unit_cost) || 0;
      const baseUnitsQty = ['gramos', 'g'].includes(baseUnit) && pUnit === 'kg' ? rawQty * 1000 : rawQty;
      const estTotal = avgBaseCost > 0 ? Math.round(baseUnitsQty * avgBaseCost) : '';

      return {
        key: `line_${Date.now()}_${idx}`,
        inventory_id: String(inv.id),
        quantity: rawQty > 0 ? rawQty : 1,
        purchase_unit: pUnit,
        total_cost: estTotal,
        notes: '',
      };
    });

    const firstSupplier = insumos.find((i) => String(i.id) === String(lines[0]?.inventory_id))?.supplier || '';
    const sameSupplier = lines.every((ln) => {
      const sup = insumos.find((i) => String(i.id) === String(ln.inventory_id))?.supplier || '';
      return !sup || sup === firstSupplier;
    });

    setPurchaseMode('multi');
    setBatchHeader((prev) => ({
      ...prev,
      supplier: sameSupplier && firstSupplier ? firstSupplier : prev.supplier,
      purchase_date: getTodayColombia(),
    }));
    setBatchLines(lines);
    setActiveTab('compras');
  }, [insumos, getDefaultPurchaseUnitForInsumo]);

  const handleAddBatchLine = () => {
    setBatchLines((prev) => [
      ...prev,
      { key: `line_${Date.now()}_${prev.length}`, inventory_id: '', quantity: 1, purchase_unit: 'unidad', total_cost: '', notes: '' },
    ]);
  };

  const handleUpdateBatchLine = (lineKey, field, value) => {
    setBatchLines((prev) => prev.map((ln) => {
      if (ln.key !== lineKey) return ln;
      if (field === 'inventory_id') {
        const inv = insumos.find((i) => String(i.id) === String(value));
        const nextUnit = getDefaultPurchaseUnitForInsumo(inv);
        if (inv?.supplier && !batchHeader.supplier) {
          setBatchHeader((h) => (h.supplier ? h : { ...h, supplier: inv.supplier }));
        }
        return { ...ln, inventory_id: value, purchase_unit: nextUnit };
      }
      return { ...ln, [field]: value };
    }));
  };

  const handleRemoveBatchLine = (lineKey) => {
    setBatchLines((prev) => (prev.length <= 1 ? prev : prev.filter((ln) => ln.key !== lineKey)));
  };

  const handleSaveBatchPurchase = async (e) => {
    e.preventDefault();
    const validLines = batchLines.filter((ln) => ln.inventory_id && Number(ln.quantity) > 0);
    if (validLines.length === 0) {
      return showToast('Agrega al menos 1 insumo válido con cantidad mayor a 0', 'error');
    }
    const missingCost = validLines.find((ln) => ln.total_cost === '' || Number(ln.total_cost) <= 0);
    if (missingCost) {
      const invName = insumos.find((i) => String(i.id) === String(missingCost.inventory_id))?.name || 'un insumo';
      return showToast(`Indica el costo total pagado para "${invName}"`, 'error');
    }

    setBusy(true);
    try {
      const res = await fetchAuth(`${API_URL}/admin/inventory-purchases/batch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supplier: batchHeader.supplier,
          purchase_date: batchHeader.purchase_date,
          notes: batchHeader.notes,
          invoice_url: batchHeader.invoice_url,
          reset_negative_stock: Boolean(batchHeader.reset_negative_stock),
          items: validLines,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al registrar la factura');

      showToast(`✓ Factura registrada con éxito (${data.count || validLines.length} insumos sumados al inventario)`);
      setBatchHeader({
        supplier: '',
        purchase_date: getTodayColombia(),
        notes: '',
        invoice_url: '',
        reset_negative_stock: true,
      });
      setBatchLines([
        { key: `line_${Date.now()}_0`, inventory_id: '', quantity: 1, purchase_unit: 'unidad', total_cost: '', notes: '' },
      ]);
      await Promise.all([loadPurchases(), loadInsumos(), loadMovements(), loadSuppliers(), loadValuation(), loadProfitability()]);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleVoidPurchase = async (purchase) => {
    const reason = window.prompt(
      `¿Anular la Compra #${purchase.id} de "${purchase.inventory_title}" (${formatCurrency(purchase.total_cost)})?\n\nEsto descontará la entrada del stock y dejará constancia en Kardex.\nEscribe el motivo:`,
      'Compra duplicada o error de digitación'
    );
    if (reason === null) return;

    setBusy(true);
    try {
      const res = await fetchAuth(`${API_URL}/admin/inventory-purchases/${purchase.id}?reason=${encodeURIComponent(reason)}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'No fue posible anular la compra');
      showToast('✓ Compra anulada y stock revertido en Kardex');
      await Promise.all([loadPurchases(), loadInsumos(), loadMovements(), loadValuation()]);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteInsumo = async (item) => {
    if (!window.confirm(`¿Eliminar el insumo "${item.name}" del catálogo de inventario?`)) return;
    setBusy(true);
    try {
      const res = await fetchAuth(`${API_URL}/admin/inventory/${item.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'No se pudo eliminar el insumo');
      showToast(data.message || `✓ Insumo "${item.name}" eliminado`);
      await Promise.all([loadInsumos(), loadValuation()]);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickResetNegativeToZero = async (item) => {
    const cur = Number(item.stock) || 0;
    if (cur >= 0) return;
    if (!window.confirm(`"${item.name}" tiene un saldo negativo de ${cur} ${item.unit}.\n¿Deseas corregirlo a 0 ahora mismo dejando registro en Kardex?`)) return;
    setBusy(true);
    try {
      const res = await fetchAuth(`${API_URL}/admin/inventory-adjustments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inventory_id: item.id,
          adjustment_type: 'CORRECCION',
          direction: 'ADD',
          quantity: Math.abs(cur),
          reason: `Saneamiento de saldo negativo (${cur} -> 0 ${item.unit})`,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'No se pudo corregir el saldo');
      showToast(`✓ "${item.name}" corregido a 0 ${item.unit}`);
      await Promise.all([loadInsumos(), loadMovements(), loadValuation()]);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateRecipeItemQty = async (recipeItemId) => {
    const nextQty = Number(editingRecipeQtys[recipeItemId]);
    if (!Number.isFinite(nextQty) || nextQty <= 0) {
      return showToast('Ingresa una cantidad mayor a 0', 'error');
    }
    setBusy(true);
    try {
      const res = await fetchAuth(`${API_URL}/admin/recipes/${recipeItemId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantity: nextQty }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'No se pudo actualizar la cantidad');
      setEditingRecipeQtys((prev) => {
        const copy = { ...prev };
        delete copy[recipeItemId];
        return copy;
      });
      showToast('✓ Dosificación actualizada en la receta');
      await Promise.all([loadRecipes(), loadProfitability()]);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSavePurchase = async (e) => {
    e.preventDefault();
    if (!purchaseForm.inventory_id) return showToast('Selecciona un insumo para la compra', 'error');
    if (!purchaseForm.quantity || Number(purchaseForm.quantity) <= 0) return showToast('Indica una cantidad válida', 'error');
    if (!purchaseForm.total_cost && !purchaseForm.unit_cost) {
      return showToast('Indica el costo total o el costo unitario', 'error');
    }

    setBusy(true);
    try {
      const res = await fetchAuth(`${API_URL}/admin/inventory-purchases`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(purchaseForm)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al registrar compra');

      showToast('✓ Compra registrada correctamente y stock actualizado');
      setPurchaseForm({
        inventory_id: '',
        purchase_unit: '',
        quantity: 1,
        unit_cost: '',
        total_cost: '',
        supplier: '',
        purchase_date: getTodayColombia(),
        notes: '',
        invoice_url: ''
      });
      await Promise.all([loadPurchases(), loadInsumos(), loadMovements(), loadSuppliers()]);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenEditPurchase = (purchase) => {
    const inv = insumos.find((i) => String(i.id) === String(purchase.inventory_id));
    setEditPurchaseForm({
      id: purchase.id,
      inventory_id: purchase.inventory_id,
      inventory_title: purchase.inventory_title || inv?.name || 'Insumo',
      base_unit: purchase.inventory_unit || inv?.unit || 'unidad',
      original_quantity: Number(purchase.quantity) || 0,
      original_total_cost: Number(purchase.total_cost) || 0,
      original_unit_cost: Number(purchase.unit_cost) || 0,
      quantity: Number(purchase.quantity) || 0,
      purchase_unit: purchase.inventory_unit || inv?.unit || 'unidad',
      unit_cost: purchase.unit_cost || '',
      total_cost: purchase.total_cost || '',
      supplier: purchase.supplier || '',
      purchase_date: purchase.purchase_date ? String(purchase.purchase_date).slice(0, 10) : '',
      notes: purchase.notes || '',
      edit_reason: '',
      invoice_url: purchase.invoice_url || ''
    });
    setEditPurchaseModal(true);
  };

  const handleSaveEditPurchase = async (e) => {
    e.preventDefault();
    if (!editPurchaseForm.id) return;
    if (editPurchaseConversionInfo?.isNegative) {
      return showToast('No es posible guardar: el stock resultante quedaría en negativo', 'error');
    }

    setBusy(true);
    try {
      const res = await fetchAuth(`${API_URL}/admin/inventory-purchases/${editPurchaseForm.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editPurchaseForm)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al actualizar compra');

      showToast('✓ Compra actualizada y Kardex recalculado');
      setEditPurchaseModal(false);
      await Promise.all([loadPurchases(), loadInsumos(), loadMovements(), loadSuppliers()]);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  // ==========================================
  // HANDLERS: AJUSTES Y MERMAS
  // ==========================================
  const handleOpenAdjust = (insumo = null) => {
    setAdjustForm({
      inventory_id: insumo ? insumo.id : insumos[0]?.id || '',
      adjustment_type: 'MERMA',
      waste_reason_category: 'MERMA_OPERATIVA',
      quantity: '',
      reason: ''
    });
    setAdjustModal(true);
  };

  const handleSaveAdjust = async (e) => {
    e.preventDefault();
    if (!adjustForm.inventory_id) return showToast('Selecciona un insumo', 'error');
    if (!adjustForm.quantity || Number(adjustForm.quantity) <= 0) return showToast('La cantidad debe ser mayor a cero', 'error');

    setBusy(true);
    try {
      const fullReason = [
        adjustForm.waste_reason_category ? `[${adjustForm.waste_reason_category}]` : null,
        adjustForm.reason?.trim()
      ].filter(Boolean).join(' ');

      const res = await fetchAuth(`${API_URL}/admin/inventory-adjustments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...adjustForm,
          direction: 'SUBTRACT',
          reason: fullReason
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al registrar ajuste');

      showToast(`✓ Ajuste (${adjustForm.adjustment_type}) aplicado y registrado en Kardex`);
      setAdjustModal(false);
      await Promise.all([loadInsumos(), loadMovements(), loadValuation()]);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  // ==========================================
  // HANDLERS: RECETAS
  // ==========================================
  const handleAddRecipeItem = async (e) => {
    e.preventDefault();
    if (!selectedRecipeProduct) return showToast('Selecciona un producto de venta', 'error');
    if (!newRecipeInsumo) return showToast('Selecciona un insumo', 'error');
    if (!newRecipeQty || Number(newRecipeQty) <= 0) return showToast('La cantidad debe ser mayor a cero', 'error');

    setBusy(true);
    try {
      const res = await fetchAuth(`${API_URL}/admin/recipes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_id: selectedRecipeProduct,
          inventory_id: newRecipeInsumo,
          quantity: Number(newRecipeQty),
          is_controlled: true
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al asociar insumo');

      showToast('✓ Insumo agregado a la receta del producto');
      setNewRecipeInsumo('');
      setNewRecipeQty(1);
      await Promise.all([loadRecipes(), loadProfitability()]);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteRecipeItem = async (id) => {
    if (!window.confirm('¿Seguro que deseas retirar este insumo de la receta?')) return;
    setBusy(true);
    try {
      const res = await fetchAuth(`${API_URL}/admin/recipes/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Error al eliminar ingrediente');
      showToast('✓ Insumo retirado de la receta');
      await Promise.all([loadRecipes(), loadProfitability()]);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyRecipe = (productToCopy = activeSelectedProduct, itemsToCopy = activeRecipeItems, costToCopy = activeRecipeCost) => {
    if (!productToCopy || !itemsToCopy.length) {
      return showToast('Este producto no tiene insumos en su receta para copiar', 'error');
    }
    setCopiedRecipe({
      productId: productToCopy.id,
      productTitle: productToCopy.title,
      itemsCount: itemsToCopy.length,
      cost: costToCopy
    });
    showToast(`✓ Receta de "${productToCopy.title}" copiada (${itemsToCopy.length} insumos). Selecciona otro producto y haz clic en "Pegar Receta"`);
  };

  const handlePasteRecipe = async (targetId = selectedRecipeProduct, mode = 'replace') => {
    if (!copiedRecipe) return showToast('No hay ninguna receta copiada', 'error');
    if (!targetId) return showToast('Selecciona un producto de venta destino', 'error');
    if (String(copiedRecipe.productId) === String(targetId)) {
      return showToast('El producto destino no puede ser el mismo producto origen', 'error');
    }

    const targetProduct = products.find((p) => String(p.id) === String(targetId));
    const targetTitle = targetProduct?.title || 'el producto destino';

    const confirmMsg = mode === 'replace'
      ? `¿Reemplazar la receta de "${targetTitle}" con los ${copiedRecipe.itemsCount} insumos de "${copiedRecipe.productTitle}"?`
      : `¿Agregar los insumos de "${copiedRecipe.productTitle}" a la receta de "${targetTitle}"?`;

    if (!window.confirm(confirmMsg)) return;

    setBusy(true);
    setCopyingRecipe(true);
    try {
      const res = await fetchAuth(`${API_URL}/admin/recipes/copy`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source_product_id: copiedRecipe.productId,
          target_product_id: targetId,
          mode: mode
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al copiar receta');

      showToast(`✓ Receta copiada con éxito a "${targetTitle}" (${data.copied_count || copiedRecipe.itemsCount} insumos)`);
      if (copyModalOpen) setCopyModalOpen(false);
      setSelectedRecipeProduct(targetId);
      await Promise.all([loadRecipes(), loadProfitability()]);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
      setCopyingRecipe(false);
    }
  };

  const handleOpenDuplicateModal = (sourceProduct = activeSelectedProduct) => {
    if (!sourceProduct || !activeRecipeItems.length) {
      return showToast('Este producto no tiene insumos en su receta para duplicar', 'error');
    }
    setCopiedRecipe({
      productId: sourceProduct.id,
      productTitle: sourceProduct.title,
      itemsCount: activeRecipeItems.length,
      cost: activeRecipeCost
    });
    setCopyTargetProductId('');
    setCopyCategoryFilter('ALL');
    setCopyMode('replace');
    setCopyModalOpen(true);
  };


  // ==========================================
  // FILTRADOS DE VISTA
  // ==========================================
  const filteredStockInsumos = useMemo(() => {
    return insumosWithStatus.filter((item) => {
      if (stockStatusFilter === 'negativo') {
        if ((Number(item.stock) || 0) >= 0) return false;
      } else if (stockStatusFilter === 'costo_cero') {
        if ((Number(item.average_cost) || Number(item.unit_cost) || 0) > 0) return false;
      } else if (stockStatusFilter !== 'ALL' && item.statusMeta.key !== stockStatusFilter) {
        return false;
      }
      if (query.trim()) {
        const q = query.toLowerCase();
        const matchName = item.name.toLowerCase().includes(q);
        const matchSku = (item.sku || '').toLowerCase().includes(q);
        const matchCat = (item.category || '').toLowerCase().includes(q);
        const matchSup = (item.supplier || '').toLowerCase().includes(q);
        return matchName || matchSku || matchCat || matchSup;
      }
      return true;
    });
  }, [insumosWithStatus, stockStatusFilter, query]);

  const negativeStockCount = useMemo(
    () => insumos.filter((i) => (Number(i.stock) || 0) < 0 && String(i.status || 'Activo') !== 'Inactivo').length,
    [insumos]
  );

  const zeroCostInsumosCount = useMemo(
    () => insumos.filter((i) => (Number(i.average_cost) || Number(i.unit_cost) || 0) <= 0 && String(i.status || 'Activo') !== 'Inactivo').length,
    [insumos]
  );

  // Totales ejecutivos y KPIs para la pestaña de Alertas (usando 0 como piso para no inflar compras con negativos viejos)
  const alertTotals = useMemo(() => {
    let criticoCount = 0;
    let bajoCount = 0;
    let agotadoCount = 0;
    let totalDeficitUnits = 0;
    let totalReplenishCost = 0;

    insumosWithStatus.forEach((item) => {
      const key = item.statusMeta.key;
      if (!['critico', 'bajo', 'agotado'].includes(key)) return;
      if (key === 'agotado') agotadoCount++;
      else if (key === 'critico') criticoCount++;
      else if (key === 'bajo') bajoCount++;

      const effectiveStock = Math.max(0, Number(item.stock) || 0);
      const minStockNum = Number(item.min_stock) || 0;
      const deficit = Math.max(0, minStockNum - effectiveStock);
      const unitCost = Number(item.average_cost) || Number(item.cost) || Number(item.unit_cost) || 0;
      totalDeficitUnits += deficit;
      totalReplenishCost += deficit * unitCost;
    });

    const totalAlerts = criticoCount + bajoCount + agotadoCount;
    return {
      totalAlerts,
      criticoCount,
      bajoCount,
      agotadoCount,
      totalDeficitUnits,
      totalReplenishCost
    };
  }, [insumosWithStatus]);

  const alertInsumos = useMemo(() => {
    const list = insumosWithStatus.filter((item) => {
      const key = item.statusMeta.key;
      if (!['critico', 'bajo', 'agotado'].includes(key)) return false;
      if (alertTabFilter !== 'ALL' && key !== alertTabFilter) return false;
      const q = (alertSearch.trim() || query.trim()).toLowerCase();
      if (q) {
        const matchName = item.name.toLowerCase().includes(q);
        const matchSku = (item.sku || '').toLowerCase().includes(q);
        const matchCat = (item.category || '').toLowerCase().includes(q);
        const matchSup = (item.supplier || '').toLowerCase().includes(q);
        return matchName || matchSku || matchCat || matchSup;
      }
      return true;
    }).map((item) => {
      const stockNum = Number(item.stock) || 0;
      const effectiveStock = Math.max(0, stockNum);
      const minStockNum = Number(item.min_stock) || 0;
      const deficit = Math.max(0, minStockNum - effectiveStock);
      const unitCost = Number(item.average_cost) || Number(item.cost) || Number(item.unit_cost) || 0;
      const replenishCost = deficit * unitCost;
      const healthPct = minStockNum > 0 ? Math.min(100, Math.round((effectiveStock / minStockNum) * 100)) : (effectiveStock > 0 ? 100 : 0);

      let commercialHint = '';
      const factor = Number(item.conversion_factor) || 1;
      if (deficit > 0 && factor > 1 && item.purchase_unit) {
        commercialHint = `${Math.ceil(deficit / factor)} ${item.purchase_unit}`;
      } else if (deficit > 0 && ['gramos', 'g'].includes((item.unit || '').toLowerCase())) {
        commercialHint = `${(deficit / 1000).toFixed(2)} kg`;
      }

      return {
        ...item,
        stockNum,
        effectiveStock,
        minStockNum,
        deficit,
        commercialHint,
        unitCost,
        replenishCost,
        healthPct
      };
    });

    return list.sort((a, b) => {
      if (alertSortBy === 'urgency') {
        const order = { agotado: 0, critico: 1, bajo: 2 };
        const diff = (order[a.statusMeta.key] ?? 99) - (order[b.statusMeta.key] ?? 99);
        if (diff !== 0) return diff;
        return a.healthPct - b.healthPct;
      }
      if (alertSortBy === 'deficit') return b.deficit - a.deficit;
      if (alertSortBy === 'cost') return b.replenishCost - a.replenishCost;
      if (alertSortBy === 'name') return a.name.localeCompare(b.name, 'es', { sensitivity: 'base' });
      return 0;
    });
  }, [insumosWithStatus, alertTabFilter, alertSearch, query, alertSortBy]);

  const activeRecipeItems = useMemo(() => {
    if (!selectedRecipeProduct) return [];
    return recipes.filter((r) => String(r.product_id) === String(selectedRecipeProduct));
  }, [recipes, selectedRecipeProduct]);

  const activeRecipeCost = useMemo(() => {
    return activeRecipeItems.reduce((sum, item) => {
      const unitCost = Number(item.inventory_average_cost) || 0;
      const qty = Number(item.quantity) || 0;
      return sum + unitCost * qty;
    }, 0);
  }, [activeRecipeItems]);

  const activeSelectedProduct = useMemo(() => {
    return products.find((p) => String(p.id) === String(selectedRecipeProduct));
  }, [products, selectedRecipeProduct]);

  const recipeCountByProduct = useMemo(() => {
    const map = new Map();
    recipes.forEach((r) => {
      const k = String(r.product_id);
      map.set(k, (map.get(k) || 0) + 1);
    });
    return map;
  }, [recipes]);

  const productsMissingRecipeCount = useMemo(() => {
    return products.filter((p) => {
      if (String(p.status || 'Activo') !== 'Activo') return false;
      const isSalsaExtra = String(p.category || '').toLowerCase() === 'adicionales' && /salsa/i.test(p.title || '');
      if (isSalsaExtra) return false;
      return (recipeCountByProduct.get(String(p.id)) || 0) === 0;
    }).length;
  }, [products, recipeCountByProduct]);

  const recipeProductCategories = useMemo(() => {
    const cats = new Set();
    products.forEach((p) => {
      if (p.category) cats.add(p.category);
    });
    return Array.from(cats).sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
  }, [products]);

  const recipeFilteredProducts = useMemo(() => {
    let list = products;
    if (recipeCategoryFilter && recipeCategoryFilter !== 'ALL') {
      list = list.filter((p) => p.category === recipeCategoryFilter);
    }
    if (recipeOnlyMissing) {
      list = list.filter((p) => (recipeCountByProduct.get(String(p.id)) || 0) === 0);
    }
    return list;
  }, [products, recipeCategoryFilter, recipeOnlyMissing, recipeCountByProduct]);

  const copyFilteredProducts = useMemo(() => {
    let list = products.filter((p) => String(p.id) !== String(copiedRecipe?.productId));
    if (copyCategoryFilter && copyCategoryFilter !== 'ALL') {
      list = list.filter((p) => p.category === copyCategoryFilter);
    }
    return list;
  }, [products, copiedRecipe, copyCategoryFilter]);

  const batchFilteredSuppliers = useMemo(() => {
    const input = (batchHeader.supplier || '').trim().toLowerCase();
    const names = suppliersList.map((s) => (typeof s === 'string' ? s : s?.name || '')).filter(Boolean);
    if (!input) return names.slice(0, 8);
    return names.filter((s) => s.toLowerCase().includes(input)).slice(0, 8);
  }, [batchHeader.supplier, suppliersList]);

  const batchInvoiceTotal = useMemo(
    () => batchLines.reduce((acc, ln) => acc + (Number(ln.total_cost) || 0), 0),
    [batchLines]
  );

  // Resumen ejecutivo y paginación ligera de Kardex
  const kardexSummary = useMemo(() => {
    let comprasCount = 0;
    let comprasCost = 0;
    let ventasCount = 0;
    let mermasCount = 0;
    let mermasCost = 0;
    let correccionesCount = 0;

    movements.forEach((m) => {
      const t = String(m.movement_type || '').toUpperCase();
      const cost = Math.abs(Number(m.total_cost) || ((Number(m.quantity) || 0) * (Number(m.unit_cost) || 0)) || 0);
      if (t === 'COMPRA') {
        comprasCount++;
        comprasCost += Number(m.purchase_total_cost) || cost;
      } else if (t === 'VENTA') {
        ventasCount++;
      } else if (['MERMA', 'VENCIDO', 'DAÑO', 'PERDIDA', 'FALTANTE_AUDITORIA'].includes(t)) {
        mermasCount++;
        mermasCost += cost;
      } else {
        correccionesCount++;
      }
    });

    return { comprasCount, comprasCost, ventasCount, mermasCount, mermasCost, correccionesCount };
  }, [movements]);

  const KARDEX_PAGE_SIZE = 50;
  const totalKardexPages = Math.max(1, Math.ceil(movements.length / KARDEX_PAGE_SIZE));
  const paginatedMovements = useMemo(() => {
    const start = (kardexPage - 1) * KARDEX_PAGE_SIZE;
    return movements.slice(start, start + KARDEX_PAGE_SIZE);
  }, [movements, kardexPage]);

  // Rentabilidad filtrada y KPIs (incluyendo Promo y alerta de insumos $0)
  const filteredProfitability = useMemo(() => {
    return profitability.filter((p) => {
      const title = (p.title || p.product_title || '').toLowerCase();
      const cat = (p.category || '').toLowerCase();
      const q = profitSearch.trim().toLowerCase();
      if (q && !title.includes(q) && !cat.includes(q)) return false;

      const hasRec = Boolean(p.has_recipe || (p.ingredients_count > 0) || (p.ingredients && p.ingredients.length > 0));
      const margin = Number(p.margin ?? p.margin_percent ?? 0);

      if (profitFilter === 'WITH_RECIPE' && !hasRec) return false;
      if (profitFilter === 'WITHOUT_RECIPE' && hasRec) return false;
      if (profitFilter === 'HIGH_MARGIN' && margin < 50) return false;
      if (profitFilter === 'LOW_MARGIN' && margin >= 30) return false;
      if (profitFilter === 'HAS_PROMO' && !p.has_discount) return false;
      if (profitFilter === 'ZERO_COST_ING' && !(Number(p.zero_cost_ingredients_count) > 0)) return false;

      return true;
    });
  }, [profitability, profitSearch, profitFilter]);

  const profitStats = useMemo(() => {
    const total = profitability.length;
    const withRecipe = profitability.filter((p) => p.has_recipe || (p.ingredients_count > 0) || (p.ingredients && p.ingredients.length > 0)).length;
    const withPromo = profitability.filter((p) => p.has_discount).length;
    const withZeroCostIng = profitability.filter((p) => Number(p.zero_cost_ingredients_count) > 0).length;
    const totalMargin = profitability.reduce((acc, p) => acc + Number(p.margin ?? p.margin_percent ?? 0), 0);
    const avgMargin = total > 0 ? (totalMargin / total).toFixed(1) : '0.0';
    const totalCost = profitability.reduce((acc, p) => acc + Number(p.cost ?? p.recipe_cost ?? 0), 0);
    const avgCost = withRecipe > 0 ? Math.round(totalCost / withRecipe) : 0;
    return { total, withRecipe, withPromo, withZeroCostIng, avgMargin, avgCost };
  }, [profitability]);

  const filteredTopValued = useMemo(() => {
    const list = valuationData?.top_valued || [];
    if (!valuationSearch.trim()) return list;
    const q = valuationSearch.trim().toLowerCase();
    return list.filter((t) => (t.name || '').toLowerCase().includes(q));
  }, [valuationData, valuationSearch]);

  const filteredCategoriesValued = useMemo(() => {
    const list = valuationData?.by_category || [];
    if (!valuationSearch.trim()) return list;
    const q = valuationSearch.trim().toLowerCase();
    return list.filter((c) => (c.category || '').toLowerCase().includes(q));
  }, [valuationData, valuationSearch]);

  const filteredPriceVariations = useMemo(() => {
    const list = valuationData?.price_variations || [];
    if (!valuationSearch.trim()) return list;
    const q = valuationSearch.trim().toLowerCase();
    return list.filter((v) => (v.name || '').toLowerCase().includes(q) || (v.last_supplier || '').toLowerCase().includes(q));
  }, [valuationData, valuationSearch]);

  // ==========================================
  // RENDER PRINCIPAL
  // ==========================================
  return (
    <div className="ds-page inventory-page">
      {/* Toast Notification Moderno */}
      {toast && (
        <div className={`ds-inline-alert ds-inline-alert-${toast.type === 'error' ? 'danger' : toast.type === 'warning' ? 'warning' : 'success'}`} style={{ marginBottom: '20px' }}>
          {toast.type === 'error' ? <AlertCircle size={18} /> : toast.type === 'warning' ? <AlertTriangle size={18} /> : <CheckCircle2 size={18} />}
          <span>{toast.msg}</span>
          <button onClick={() => setToast(null)} style={{ background: 'none', border: 'none', color: 'inherit', marginLeft: 'auto', cursor: 'pointer', display: 'flex', alignItems: 'center' }}><X size={16} /></button>
        </div>
      )}
      {/* HEADER PRINCIPAL */}
      <header className="ds-page-header">
        <div>
          <div style={{ color: 'var(--ds-text-secondary)', fontSize: '14px', marginBottom: '8px', fontWeight: '500' }}>
            Dashboard <span style={{ margin: '0 8px' }}>/</span> <span style={{ color: 'var(--ds-text-primary)' }}>Inventario</span>
          </div>
          <h1 className="ds-page-title">Inventario & Rentabilidad</h1>
          <p style={{ color: 'var(--ds-text-secondary)', fontSize: '16px', margin: 0 }}>
            Control selectivo por producto, compras de insumos, recetas y trazabilidad.
          </p>
        </div>
        <div className="ds-page-actions">
          <button onClick={() => reloadAll()} disabled={busy} className="ds-btn ds-btn-secondary" title="Recargar datos">
            <RefreshCw size={17} className={busy ? 'animate-spin' : ''} />
            <span>Actualizar</span>
          </button>
          <button onClick={() => setActiveTab('compras')} className="ds-btn ds-btn-primary">
            <ShoppingCart size={17} />
            <span>Nueva Compra</span>
          </button>
        </div>
      </header>
      {/* TARJETAS RESUMEN INTERACTIVAS (CLICK FILTRA O CAMBIA VISTA) */}
      <section className="product-kpi-grid" style={{ marginBottom: '16px' }}>
        <article onClick={() => { setActiveTab('insumos'); setStockStatusFilter('ALL'); }} style={{ cursor: 'pointer' }}>
          <Boxes size={22} />
          <div>
            <strong>{inventorySummary.total}</strong>
            <span>Total Insumos</span>
          </div>
        </article>
        <article onClick={() => { setActiveTab('insumos'); setStockStatusFilter('saludable'); }} style={{ cursor: 'pointer' }}>
          <CheckCircle2 size={22} style={{ color: 'var(--ds-success)' }} />
          <div>
            <strong style={{ color: 'var(--ds-success)' }}>{inventorySummary.saludable}</strong>
            <span>Saludable</span>
          </div>
        </article>
        <article className={inventorySummary.bajo ? 'warning' : ''} onClick={() => { setActiveTab('alertas'); setAlertTabFilter('bajo'); }} style={{ cursor: 'pointer' }}>
          <AlertTriangle size={22} />
          <div>
            <strong>{inventorySummary.bajo}</strong>
            <span>Stock Bajo</span>
          </div>
        </article>
        <article className={inventorySummary.critico ? 'danger' : ''} onClick={() => { setActiveTab('alertas'); setAlertTabFilter('critico'); }} style={{ cursor: 'pointer' }}>
          <ShieldAlert size={22} />
          <div>
            <strong>{inventorySummary.critico}</strong>
            <span>Crítico</span>
          </div>
        </article>
        <article className={inventorySummary.agotado ? 'danger' : ''} onClick={() => { setActiveTab('alertas'); setAlertTabFilter('agotado'); }} style={{ cursor: 'pointer' }}>
          <Archive size={22} />
          <div>
            <strong>{inventorySummary.agotado}</strong>
            <span>Agotados</span>
          </div>
        </article>
      </section>

      {/* ALERTAS RÁPIDAS DE CALIDAD DE DATOS (SALDOS NEGATIVOS O INSUMOS EN $0) */}
      {(negativeStockCount > 0 || zeroCostInsumosCount > 0 || productsMissingRecipeCount > 0) && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginBottom: '18px' }}>
          {negativeStockCount > 0 && (
            <div style={{ flex: '1 1 280px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '10px 14px', borderRadius: '10px', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.35)', fontSize: '12.5px' }}>
              <span>
                <strong style={{ color: '#ef4444' }}>⚠️ {negativeStockCount} insumo(s) en negativo:</strong> corrígelos a 0 o haz conteo físico para no distorsionar nuevas compras.
              </span>
              <button
                type="button"
                className="ds-btn ds-btn-xs ds-btn-secondary"
                onClick={() => { setActiveTab('insumos'); setStockStatusFilter('negativo'); }}
              >
                Ver negativos
              </button>
            </div>
          )}
          {zeroCostInsumosCount > 0 && (
            <div style={{ flex: '1 1 280px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '10px 14px', borderRadius: '10px', background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.35)', fontSize: '12.5px' }}>
              <span>
                <strong style={{ color: '#f59e0b' }}>💲 {zeroCostInsumosCount} insumo(s) con costo $0:</strong> regístrale compra para calcular el margen real de tus recetas.
              </span>
              <button
                type="button"
                className="ds-btn ds-btn-xs ds-btn-secondary"
                onClick={() => { setActiveTab('insumos'); setStockStatusFilter('costo_cero'); }}
              >
                Ver costo $0
              </button>
            </div>
          )}
          {productsMissingRecipeCount > 0 && (
            <div style={{ flex: '1 1 260px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '10px 14px', borderRadius: '10px', background: 'rgba(59, 130, 246, 0.1)', border: '1px solid rgba(59, 130, 246, 0.35)', fontSize: '12.5px' }}>
              <span>
                <strong style={{ color: '#3b82f6' }}>🍴 {productsMissingRecipeCount} producto(s) sin receta</strong> activa en la carta.
              </span>
              <button
                type="button"
                className="ds-btn ds-btn-xs ds-btn-secondary"
                onClick={() => { setActiveTab('recetas'); setRecipeOnlyMissing(true); }}
              >
                Configurar
              </button>
            </div>
          )}
        </div>
      )}

      {/* NAVEGACIÓN SIMPLIFICADA A 9 PESTAÑAS PRINCIPALES */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '24px', flexWrap: 'wrap', alignItems: 'center' }}>
        <button className={`ds-btn ds-btn-sm ${activeTab === 'insumos' ? 'ds-btn-primary' : 'ds-btn-secondary'}`} onClick={() => setActiveTab('insumos')}>
          📦 Insumos & Stock ({insumos.length})
        </button>
        <button className={`ds-btn ds-btn-sm ${activeTab === 'alertas' ? 'ds-btn-primary' : 'ds-btn-secondary'}`} onClick={() => setActiveTab('alertas')}>
          🚨 Alertas {alertTotals.totalAlerts > 0 ? `(${alertTotals.totalAlerts})` : ''}
        </button>
        <button className={`ds-btn ds-btn-sm ${activeTab === 'compras' ? 'ds-btn-primary' : 'ds-btn-secondary'}`} onClick={() => setActiveTab('compras')}>
          <ShoppingCart size={15} /> Compras ({purchases.length})
        </button>
        <button className={`ds-btn ds-btn-sm ${activeTab === 'recetas' ? 'ds-btn-primary' : 'ds-btn-secondary'}`} onClick={() => setActiveTab('recetas')}>
          <Utensils size={15} /> Recetas ({products.length})
        </button>
        <button
          className={`ds-btn ds-btn-sm ${activeTab === 'plan_produccion' ? 'ds-btn-primary' : 'ds-btn-secondary'}`}
          onClick={() => {
            setActiveTab('plan_produccion');
            loadProductionPlan();
          }}
          style={activeTab === 'plan_produccion' ? { background: '#7c3aed', borderColor: '#7c3aed', color: '#fff', fontWeight: 'bold' } : {}}
          title="Planificar metas de venta, sobres financieros e insumos requeridos"
        >
          <Target size={15} /> Plan de Producción {planAnalysis.totalPlannedUnits > 0 ? `(${planAnalysis.totalPlannedUnits} uds)` : ''}
        </button>
        <button className={`ds-btn ds-btn-sm ${activeTab === 'conteo_fisico' ? 'ds-btn-primary' : 'ds-btn-secondary'}`} onClick={() => setActiveTab('conteo_fisico')}>
          <CheckSquare size={15} /> Conteo Físico {Object.keys(auditCounts).length > 0 ? `(${Object.keys(auditCounts).length})` : ''}
        </button>
        <button className={`ds-btn ds-btn-sm ${activeTab === 'proveedores' ? 'ds-btn-primary' : 'ds-btn-secondary'}`} onClick={() => setActiveTab('proveedores')}>
          <Building2 size={15} /> Proveedores ({suppliersList.length})
        </button>
        <button className={`ds-btn ds-btn-sm ${activeTab === 'kardex' ? 'ds-btn-primary' : 'ds-btn-secondary'}`} onClick={() => setActiveTab('kardex')}>
          <Archive size={15} /> Kardex ({movements.length})
        </button>
        <button
          className={`ds-btn ds-btn-sm ${activeTab === 'rentabilidad' ? 'ds-btn-primary' : 'ds-btn-secondary'}`}
          onClick={() => setActiveTab('rentabilidad')}
        >
          <TrendingUp size={15} /> Rentabilidad & Valoración
        </button>

        <button
          type="button"
          className="ds-btn ds-btn-ghost ds-btn-sm"
          style={{ marginLeft: 'auto', fontSize: '11.5px', color: 'var(--ds-text-muted)' }}
          onClick={() => setShowAdvancedTabs((v) => !v)}
          title="Mostrar u ocultar sub-recetas de cocina y reglas manuales de adiciones"
        >
          <SlidersHorizontal size={13} /> {showAdvancedTabs ? 'Ocultar Avanzado' : 'Avanzado'}
        </button>
        {showAdvancedTabs && (
          <>
            <button className={`ds-btn ds-btn-sm ${activeTab === 'produccion' ? 'ds-btn-primary' : 'ds-btn-secondary'}`} onClick={() => setActiveTab('produccion')}>
              <ChefHat size={14} /> Sub-recetas ({subrecipesGrouped.length})
            </button>
            <button className={`ds-btn ds-btn-sm ${activeTab === 'modificadores' ? 'ds-btn-primary' : 'ds-btn-secondary'}`} onClick={() => setActiveTab('modificadores')}>
              <Layers size={14} /> Adiciones Manuales ({modifierRecipes.length})
            </button>
          </>
        )}
      </div>

      {/* ========================================================================= */}
      {/* PESTAÑA 1 UNIFICADA: INSUMOS & ESTADO DE STOCK 📦 */}
      {/* ========================================================================= */}
      {activeTab === 'insumos' && (
        <div className="space-y-4">
          <div className="inventory-toolbar" style={{ flexWrap: 'wrap', gap: '12px' }}>
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <Search size={18} className="ds-text-muted" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar insumo, proveedor, categoría o SKU…"
                className="ds-input ds-search"
              />
              {query && (
                <button onClick={() => setQuery('')} className="ds-text-muted hover:ds-text-secondary">
                  <X size={16} />
                </button>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <button
                onClick={() => setStockStatusFilter('ALL')}
                className={`ds-btn ds-btn-sm ${stockStatusFilter === 'ALL' ? 'ds-btn-primary' : 'ds-btn-secondary'}`}
              >
                Todos ({insumosWithStatus.length})
              </button>
              <button
                onClick={() => setStockStatusFilter('saludable')}
                className={`ds-btn ds-btn-sm ${stockStatusFilter === 'saludable' ? 'ds-btn-primary' : 'ds-btn-secondary'}`}
                style={stockStatusFilter !== 'saludable' ? { color: 'var(--ds-success)' } : {}}
              >
                🟢 Saludable ({inventorySummary.saludable})
              </button>
              <button
                onClick={() => setStockStatusFilter('bajo')}
                className={`ds-btn ds-btn-sm ${stockStatusFilter === 'bajo' ? 'ds-btn-primary' : 'ds-btn-secondary'}`}
                style={stockStatusFilter !== 'bajo' ? { color: 'var(--ds-warning)' } : {}}
              >
                🟡 Bajo ({inventorySummary.bajo})
              </button>
              <button
                onClick={() => setStockStatusFilter('critico')}
                className={`ds-btn ds-btn-sm ${stockStatusFilter === 'critico' ? 'ds-btn-primary' : 'ds-btn-secondary'}`}
                style={stockStatusFilter !== 'critico' ? { color: 'var(--ds-danger)' } : {}}
              >
                🔴 Crítico ({inventorySummary.critico})
              </button>
              <button
                onClick={() => setStockStatusFilter('agotado')}
                className={`ds-btn ds-btn-sm ${stockStatusFilter === 'agotado' ? 'ds-btn-primary' : 'ds-btn-secondary'}`}
              >
                ⚫ Agotado ({inventorySummary.agotado})
              </button>
              {negativeStockCount > 0 && (
                <button
                  onClick={() => setStockStatusFilter('negativo')}
                  className={`ds-btn ds-btn-sm ${stockStatusFilter === 'negativo' ? 'ds-btn-primary' : 'ds-btn-secondary'}`}
                  style={stockStatusFilter !== 'negativo' ? { color: '#ef4444', borderColor: 'rgba(239,68,68,0.4)' } : {}}
                >
                  ⚠️ Negativos ({negativeStockCount})
                </button>
              )}
              <button onClick={() => handleOpenAdjust()} className="ds-btn ds-btn-secondary ds-btn-sm">
                <AlertTriangle size={14} />
                <span>Merma / Ajuste</span>
              </button>
              <button onClick={() => handleOpenInsumo()} className="ds-btn ds-btn-primary ds-btn-sm">
                <Plus size={15} />
                <span>Nuevo Insumo</span>
              </button>
            </div>
          </div>

          <div className="ds-card">
            <div className="overflow-x-auto">
              <table className="ds-table">
                <thead className="ds-text-secondary font-bold uppercase text-xs tracking-wider border-b">
                  <tr>
                    <th className="py-3.5 px-3">Estado</th>
                    <th className="py-3.5 px-3">Insumo & Proveedor</th>
                    <th className="py-3.5 px-3 text-right">Stock Actual</th>
                    <th className="py-3.5 px-3 text-right">Stock Mínimo</th>
                    <th className="py-3.5 px-3 text-right">Autonomía Est.</th>
                    <th className="py-3.5 px-3 text-right">Costo Promedio</th>
                    <th className="py-3.5 px-3 text-center">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 font-medium">
                  {filteredStockInsumos.map((item) => {
                    const status = item.statusMeta;
                    const stockNum = Number(item.stock) || 0;
                    const minStockNum = Number(item.min_stock) || 0;
                    const avgCost = Number(item.average_cost) || Number(item.unit_cost) || 0;
                    const daysLeft = item.estimated_days_left !== null && item.estimated_days_left !== undefined
                      ? Number(item.estimated_days_left)
                      : null;
                    const isInactive = String(item.status || 'Activo') === 'Inactivo';

                    return (
                      <tr key={item.id} style={isInactive ? { opacity: 0.55 } : undefined}>
                        <td className="py-3 px-3 whitespace-nowrap">
                          {isInactive ? (
                            <span className="ds-badge ds-badge-neutral" style={{ fontSize: '11.5px' }}>Inactivo</span>
                          ) : (
                            <span className={`ds-badge ${status.badgeClass}`} style={{ fontSize: '12px', padding: '4px 10px', gap: '6px' }}>
                              <span>{status.symbol}</span>
                              <span>{stockNum < 0 ? 'Negativo' : status.label}</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-bold">{item.name}</div>
                          <div className="text-xs ds-text-muted" style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '2px' }}>
                            <span>{item.category || 'General'}</span>
                            {item.sku ? <span>· {item.sku}</span> : null}
                            {item.supplier ? (
                              <span style={{ color: 'var(--ds-primary)', fontWeight: 600 }}>· {item.supplier}</span>
                            ) : null}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-black" style={stockNum < 0 ? { color: '#ef4444' } : undefined}>
                          <div>{stockNum.toLocaleString('es-CO')} <span className="text-xs font-normal ds-text-secondary">{item.unit || 'unidad'}</span></div>
                          {stockNum < 0 && (
                            <button
                              type="button"
                              onClick={() => handleQuickResetNegativeToZero(item)}
                              style={{ marginTop: '3px', fontSize: '10.5px', padding: '1px 6px', borderRadius: '5px', border: '1px solid rgba(239,68,68,0.4)', background: 'rgba(239,68,68,0.12)', color: '#ef4444', fontWeight: 700, cursor: 'pointer' }}
                              title="Llevar saldo negativo a 0 dejando registro en Kardex"
                            >
                              Corregir a 0
                            </button>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleOpenMinStockModal(item)}
                            className="ds-btn ds-btn-ghost ds-btn-xs"
                            title="Clic para ajustar stock mínimo"
                            style={{ fontWeight: 700 }}
                          >
                            {minStockNum > 0 ? `${minStockNum.toLocaleString('es-CO')} ${item.unit}` : 'Configurar'}
                          </button>
                        </td>
                        <td className="py-3 px-3 text-right text-xs">
                          {daysLeft !== null ? (
                            <span className={`ds-badge ${daysLeft <= 2 ? 'ds-badge-danger' : daysLeft <= 5 ? 'ds-badge-warning' : 'ds-badge-success'}`}>
                              ~{daysLeft} días
                            </span>
                          ) : (
                            <span className="ds-text-muted">—</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-bold">
                          {avgCost > 0 ? (
                            <span className="ds-text-warning">{formatCurrency(avgCost)} / {item.unit}</span>
                          ) : (
                            <span className="ds-badge ds-badge-warning" title="Registra una compra para establecer su costo real">
                              ⚠️ Costo $0
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              onClick={() => openPurchaseForItems([{ id: item.id, quantity: Math.max(1, minStockNum - Math.max(0, stockNum)) }])}
                              className="ds-btn ds-btn-primary ds-btn-xs"
                              title="Comprar este insumo"
                            >
                              <ShoppingCart size={12} /> Comprar
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenInsumo(item)}
                              className="ds-btn ds-btn-secondary ds-btn-xs"
                              title="Editar insumo"
                            >
                              <Edit3 size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenAdjust(item)}
                              className="ds-btn ds-btn-secondary ds-btn-xs"
                              style={{ color: 'var(--ds-warning)' }}
                              title="Registrar merma o ajuste"
                            >
                              <AlertTriangle size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteInsumo(item)}
                              className="ds-btn ds-btn-secondary ds-btn-xs hover:ds-btn-danger"
                              style={{ color: '#ef4444' }}
                              title="Eliminar o archivar insumo"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                  {!filteredStockInsumos.length && (
                    <tr>
                      <td colSpan={7} className="py-12 text-center ds-text-muted">
                        No se encontraron insumos con los filtros seleccionados.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* PESTAÑA 2: ALERTAS DE INVENTARIO 🚨 */}
      {/* ========================================================================= */}
      {activeTab === 'alertas' && (
        <div className="space-y-4">
          <div className="inventory-toolbar" style={{ flexWrap: 'wrap', gap: '10px' }}>
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <Search size={18} className="ds-text-muted" />
              <input
                type="text"
                value={alertSearch}
                onChange={(e) => setAlertSearch(e.target.value)}
                placeholder="Buscar alerta por insumo, proveedor o SKU…"
                className="ds-input ds-search"
              />
              {alertSearch && (
                <button onClick={() => setAlertSearch('')} className="ds-text-muted hover:ds-text-secondary">
                  <X size={16} />
                </button>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <button
                onClick={() => setAlertTabFilter('ALL')}
                className={`ds-btn ds-btn-sm ${alertTabFilter === 'ALL' ? 'ds-btn-primary' : 'ds-btn-secondary'}`}
              >
                Todas ({alertTotals.totalAlerts})
              </button>
              <button
                onClick={() => setAlertTabFilter('critico')}
                className={`ds-btn ds-btn-sm ${alertTabFilter === 'critico' ? 'ds-btn-primary' : 'ds-btn-secondary'}`}
                style={alertTabFilter !== 'critico' ? { color: 'var(--ds-danger)' } : {}}
              >
                🔴 Críticos ({alertTotals.criticoCount})
              </button>
              <button
                onClick={() => setAlertTabFilter('bajo')}
                className={`ds-btn ds-btn-sm ${alertTabFilter === 'bajo' ? 'ds-btn-primary' : 'ds-btn-secondary'}`}
                style={alertTabFilter !== 'bajo' ? { color: 'var(--ds-warning)' } : {}}
              >
                🟡 Stock Bajo ({alertTotals.bajoCount})
              </button>
              <button
                onClick={() => setAlertTabFilter('agotado')}
                className={`ds-btn ds-btn-sm ${alertTabFilter === 'agotado' ? 'ds-btn-primary' : 'ds-btn-secondary'}`}
              >
                ⚫ Agotados ({alertTotals.agotadoCount})
              </button>
              {alertInsumos.length > 0 && (
                <button
                  type="button"
                  onClick={() => openPurchaseForItems(alertInsumos.map((it) => ({ id: it.id, quantity: it.deficit > 0 ? it.deficit : (it.minStockNum || 1) })))}
                  className="ds-btn ds-btn-primary ds-btn-sm"
                  title="Cargar todos los insumos en alerta en una sola factura multi-insumo"
                >
                  <ShoppingCart size={14} />
                  <span>Cargar en Factura ({alertInsumos.length})</span>
                </button>
              )}
              <button
                onClick={() => handleOpenWhatsAppModal()}
                className="ds-btn ds-btn-sm"
                style={{ background: '#16a34a', color: '#fff', borderColor: '#16a34a', display: 'flex', alignItems: 'center', gap: '6px' }}
                title="Generar pedido a proveedores agrupado por WhatsApp"
              >
                <MessageSquare size={15} />
                <span>📲 Pedido WhatsApp</span>
              </button>
            </div>
          </div>

          <div className="ds-card">
            <div className="overflow-x-auto">
              <table className="ds-table">
                <thead className="ds-text-secondary font-bold uppercase text-xs tracking-wider border-b">
                  <tr>
                    <th className="py-3.5 px-4">Estado</th>
                    <th className="py-3.5 px-4">Insumo & Proveedor</th>
                    <th className="py-3.5 px-4 text-right">Stock Actual</th>
                    <th className="py-3.5 px-4 text-right">Stock Mínimo</th>
                    <th className="py-3.5 px-4 text-right">Faltante Real (Piso 0)</th>
                    <th className="py-3.5 px-4 text-right">Inversión Estimada</th>
                    <th className="py-3.5 px-4 text-center">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 font-medium">
                  {alertInsumos.map((item) => {
                    const status = item.statusMeta;
                    return (
                      <tr key={item.id}>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className={`ds-badge ${status.badgeClass}`} style={{ fontSize: '12px', padding: '4px 10px', gap: '6px' }}>
                            <span>{status.symbol}</span>
                            <span>{status.actionBadge || status.label}</span>
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-bold">{item.name}</div>
                          <div className="text-xs ds-text-muted">
                            {item.supplier ? <strong style={{ color: 'var(--ds-primary)' }}>{item.supplier}</strong> : (item.category || 'General')}
                            {item.sku ? ` · ${item.sku}` : ''}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right font-black" style={{ color: item.stockNum < 0 ? '#ef4444' : status.key === 'agotado' ? 'var(--ds-text-muted)' : status.key === 'critico' ? 'var(--ds-danger)' : 'var(--ds-warning)' }}>
                          {item.stockNum.toLocaleString('es-CO')} {item.unit}
                        </td>
                        <td className="py-3.5 px-4 text-right font-semibold text-neutral-300">
                          {item.minStockNum > 0 ? `${item.minStockNum.toLocaleString('es-CO')} ${item.unit}` : '—'}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          {item.deficit > 0 ? (
                            <div>
                              <span className="ds-badge ds-badge-danger" style={{ fontSize: '11px', fontWeight: 800 }}>
                                Comprar {item.deficit.toLocaleString('es-CO')} {item.unit}
                              </span>
                              {item.commercialHint && (
                                <div className="text-xs ds-text-muted" style={{ marginTop: '2px' }}>
                                  ≈ {item.commercialHint}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs ds-text-muted">Reponer stock</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right font-bold ds-text-warning">
                          {item.replenishCost > 0 ? formatCurrency(item.replenishCost) : '—'}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              onClick={() => handleOpenMinStockModal(item)}
                              className="ds-btn ds-btn-secondary ds-btn-sm"
                              title="Configurar stock mínimo"
                            >
                              Mínimo
                            </button>
                            <button
                              onClick={() => openPurchaseForItems([{ id: item.id, quantity: item.deficit > 0 ? item.deficit : 1 }])}
                              className="ds-btn ds-btn-primary ds-btn-sm"
                              title="Comprar este insumo"
                            >
                              <ShoppingCart size={14} />
                              <span>Comprar</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                  {!alertInsumos.length && (
                    <tr>
                      <td colSpan={7} className="py-12 text-center ds-text-muted">
                        No se encontraron insumos con alertas según el filtro seleccionado.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* PESTAÑA 3: COMPRAS DE INVENTARIO (FACTURA MULTI-INSUMO + EDICIÓN + ANULACIÓN) */}
      {/* ========================================================================= */}
      {activeTab === 'compras' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* 1. Formulario de Registro (Modo Factura Multi-Insumo o Individual) */}
          <section className="ds-card">
            <div className="ds-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <h2 className="ds-card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
                <ShoppingCart size={20} color="var(--ds-primary)" /> Registrar Compra de Inventario
              </h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <div style={{ display: 'inline-flex', background: 'var(--ds-bg-elevated)', padding: '3px', borderRadius: '8px', border: '1px solid var(--ds-border)' }}>
                  <button
                    type="button"
                    onClick={() => setPurchaseMode('multi')}
                    className="ds-btn ds-btn-xs"
                    style={{
                      background: purchaseMode === 'multi' ? 'var(--ds-primary)' : 'transparent',
                      color: purchaseMode === 'multi' ? '#fff' : 'var(--ds-text-secondary)',
                      border: 'none',
                      fontWeight: 700,
                    }}
                  >
                    🧾 Factura Multi-Insumo ({batchLines.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPurchaseMode('single')}
                    className="ds-btn ds-btn-xs"
                    style={{
                      background: purchaseMode === 'single' ? 'var(--ds-primary)' : 'transparent',
                      color: purchaseMode === 'single' ? '#fff' : 'var(--ds-text-secondary)',
                      border: 'none',
                      fontWeight: 700,
                    }}
                  >
                    1 Solo Insumo
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setQuickInsumoModal(true)}
                  className="ds-btn ds-btn-secondary ds-btn-xs"
                >
                  <Plus size={13} /> Crear Insumo Nuevo
                </button>
              </div>
            </div>

            {purchaseMode === 'multi' ? (
              <form onSubmit={handleSaveBatchPurchase} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {/* Cabecera de la Factura */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
                  <div className="ds-form-group" style={{ position: 'relative' }}>
                    <label className="ds-form-label">Proveedor de la Factura</label>
                    <input
                      type="text"
                      className="ds-input"
                      placeholder="Escribe o selecciona proveedor…"
                      value={batchHeader.supplier}
                      onFocus={() => setBatchSupplierFocused(true)}
                      onBlur={() => setTimeout(() => setBatchSupplierFocused(false), 220)}
                      onChange={(e) => setBatchHeader((prev) => ({ ...prev, supplier: e.target.value }))}
                    />
                    {batchSupplierFocused && batchFilteredSuppliers.length > 0 && (
                      <div className="ds-card" style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 30, maxHeight: '180px', overflowY: 'auto', marginTop: '4px', boxShadow: 'var(--ds-shadow-lg)' }}>
                        {batchFilteredSuppliers.map((supName, idx) => (
                          <div
                            key={idx}
                            onMouseDown={() => {
                              setBatchHeader((prev) => ({ ...prev, supplier: supName }));
                              setBatchSupplierFocused(false);
                            }}
                            style={{ padding: '8px 12px', fontSize: '13px', cursor: 'pointer', borderBottom: '1px solid var(--ds-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                          >
                            <span>{supName}</span>
                            <Check size={14} color="var(--ds-primary)" />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="ds-form-group">
                    <label className="ds-form-label">Fecha de Factura *</label>
                    <input
                      type="date"
                      className="ds-input"
                      value={batchHeader.purchase_date}
                      onChange={(e) => setBatchHeader((prev) => ({ ...prev, purchase_date: e.target.value }))}
                      required
                    />
                  </div>

                  <div className="ds-form-group">
                    <label className="ds-form-label">N° Factura / Observación General</label>
                    <input
                      type="text"
                      className="ds-input"
                      placeholder="Ej: Factura #FE-4520"
                      value={batchHeader.notes}
                      onChange={(e) => setBatchHeader((prev) => ({ ...prev, notes: e.target.value }))}
                    />
                  </div>

                  <div className="ds-form-group">
                    <label className="ds-form-label" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Paperclip size={14} color="var(--ds-primary)" />
                      <span>Factura Única (PDF o Foto)</span>
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <label className="ds-btn ds-btn-secondary ds-btn-sm" style={{ cursor: 'pointer', height: '38px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <Camera size={15} />
                        <span>{batchHeader.invoice_url ? 'Cambiar' : 'Adjuntar'}</span>
                        <input
                          type="file"
                          accept="image/*,application/pdf"
                          onChange={(e) => handleInvoiceFileUpload(e, 'batch')}
                          style={{ display: 'none' }}
                        />
                      </label>
                      {batchHeader.invoice_url && (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 10px', borderRadius: '8px', background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.35)', fontSize: '12px', color: '#10b981', fontWeight: 700 }}>
                          <span>{batchHeader.invoice_url.startsWith('data:application/pdf') ? 'PDF listo' : 'Foto lista'}</span>
                          <button
                            type="button"
                            onClick={() => setViewInvoicePurchase({ id: 'Nueva Factura', supplier: batchHeader.supplier, inventory_title: `${batchLines.length} insumos`, invoice_url: batchHeader.invoice_url })}
                            style={{ background: 'none', border: 'none', color: 'var(--ds-primary)', cursor: 'pointer' }}
                            title="Previsualizar factura"
                          >
                            <Eye size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setBatchHeader((prev) => ({ ...prev, invoice_url: '' }))}
                            style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer' }}
                          >
                            <X size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Tabla dinámica de líneas de compra */}
                <div style={{ border: '1px solid var(--ds-border)', borderRadius: '10px', overflowX: 'auto' }}>
                  <table className="ds-table" style={{ margin: 0 }}>
                    <thead>
                      <tr>
                        <th style={{ minWidth: '250px' }}>Insumo *</th>
                        <th style={{ width: '120px' }}>Cantidad *</th>
                        <th style={{ width: '150px' }}>Unidad Compra</th>
                        <th style={{ width: '160px' }}>Total Pagado ($) *</th>
                        <th style={{ minWidth: '150px' }}>Ingreso a Stock</th>
                        <th style={{ width: '50px', textAlign: 'center' }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {batchLines.map((ln) => {
                        const inv = insumos.find((i) => String(i.id) === String(ln.inventory_id));
                        const baseUnit = (inv?.unit || 'unidad').toLowerCase();
                        const pUnit = (ln.purchase_unit || baseUnit).toLowerCase();
                        let mult = 1;
                        if (['gramos', 'g'].includes(baseUnit)) {
                          if (['kg', 'kilogramos', 'kilos'].includes(pUnit)) mult = 1000;
                          else if (['lb', 'libras'].includes(pUnit)) mult = 500;
                        } else if (['mililitros', 'ml'].includes(baseUnit)) {
                          if (['l', 'litros'].includes(pUnit)) mult = 1000;
                        } else if (['unidad', 'unidades'].includes(baseUnit)) {
                          if (['docena', 'docenas'].includes(pUnit)) mult = 12;
                        }
                        const convQty = (Number(ln.quantity) || 0) * mult;
                        const curStk = Number(inv?.stock) || 0;

                        return (
                          <tr key={ln.key}>
                            <td style={{ padding: '8px 10px' }}>
                              <select
                                className="ds-select ds-select-sm"
                                value={ln.inventory_id}
                                onChange={(e) => handleUpdateBatchLine(ln.key, 'inventory_id', e.target.value)}
                                required
                              >
                                <option value="">Seleccionar insumo…</option>
                                {insumos.filter((i) => String(i.status || 'Activo') !== 'Inactivo').map((i) => (
                                  <option key={i.id} value={i.id}>
                                    {i.name} (Stock: {Number(i.stock).toLocaleString('es-CO')} {i.unit})
                                  </option>
                                ))}
                              </select>
                              {inv && curStk < 0 && (
                                <div style={{ fontSize: '11px', color: '#ef4444', marginTop: '3px', fontWeight: 600 }}>
                                  Saldo actual negativo ({curStk} {inv.unit}) {batchHeader.reset_negative_stock ? '→ partirá desde 0' : ''}
                                </div>
                              )}
                            </td>
                            <td style={{ padding: '8px 10px' }}>
                              <input
                                type="number"
                                step="0.001"
                                min="0.001"
                                className="ds-input ds-input-sm"
                                value={ln.quantity}
                                onChange={(e) => handleUpdateBatchLine(ln.key, 'quantity', e.target.value)}
                                required
                              />
                            </td>
                            <td style={{ padding: '8px 10px' }}>
                              <select
                                className="ds-select ds-select-sm"
                                value={ln.purchase_unit}
                                onChange={(e) => handleUpdateBatchLine(ln.key, 'purchase_unit', e.target.value)}
                              >
                                {baseUnit === 'gramos' ? (
                                  <>
                                    <option value="kg">Kilogramos (Kg)</option>
                                    <option value="lb">Libras (Lb)</option>
                                    <option value="gramos">Gramos (g)</option>
                                  </>
                                ) : baseUnit === 'mililitros' ? (
                                  <>
                                    <option value="l">Litros (L)</option>
                                    <option value="mililitros">Mililitros (ml)</option>
                                  </>
                                ) : (
                                  <>
                                    <option value={inv?.unit || 'unidad'}>{inv?.unit || 'Unidad'}</option>
                                    <option value="docena">Docena (12)</option>
                                  </>
                                )}
                              </select>
                            </td>
                            <td style={{ padding: '8px 10px' }}>
                              <CopMoneyInput
                                placeholder="Ej: 85.000"
                                className="ds-input ds-input-sm"
                                value={ln.total_cost}
                                allowZero={false}
                                onValueChange={(raw) => handleUpdateBatchLine(ln.key, 'total_cost', raw)}
                                required
                              />
                            </td>
                            <td style={{ padding: '8px 10px', fontSize: '12px' }}>
                              {inv && convQty > 0 ? (
                                <span className="ds-badge ds-badge-success">
                                  +{convQty.toLocaleString('es-CO')} {inv.unit}
                                </span>
                              ) : (
                                <span className="ds-text-muted">—</span>
                              )}
                            </td>
                            <td style={{ padding: '8px 6px', textAlign: 'center' }}>
                              {batchLines.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveBatchLine(ln.key)}
                                  className="ds-btn ds-btn-ghost ds-btn-xs"
                                  style={{ color: '#ef4444' }}
                                  title="Quitar fila"
                                >
                                  <Trash2 size={14} />
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={handleAddBatchLine}
                      className="ds-btn ds-btn-secondary ds-btn-sm"
                    >
                      <Plus size={15} /> Agregar otro insumo a esta factura
                    </button>

                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', cursor: 'pointer', color: 'var(--ds-text-secondary)' }}>
                      <input
                        type="checkbox"
                        checked={batchHeader.reset_negative_stock}
                        onChange={(e) => setBatchHeader((prev) => ({ ...prev, reset_negative_stock: e.target.checked }))}
                      />
                      <span>Si un insumo estaba en negativo, reiniciar en <strong>0</strong> antes de sumar esta compra</span>
                    </label>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ fontSize: '11px', color: 'var(--ds-text-muted)', textTransform: 'uppercase', fontWeight: 700, display: 'block' }}>
                        Total Factura ({batchLines.filter((l) => l.inventory_id).length} ítems)
                      </span>
                      <strong style={{ fontSize: '20px', fontWeight: 900, color: 'var(--ds-warning)' }}>
                        {formatCurrency(batchInvoiceTotal)}
                      </strong>
                    </div>

                    <button
                      type="submit"
                      disabled={busy}
                      className="ds-btn ds-btn-primary"
                      style={{ minWidth: '220px', height: '42px', justifyContent: 'center' }}
                    >
                      <CheckCircle2 size={18} />
                      <span>Guardar Factura Completa</span>
                    </button>
                  </div>
                </div>
              </form>
            ) : (
            <form onSubmit={handleSavePurchase} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
                {/* Insumo */}
                <div className="ds-form-group">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <label className="ds-form-label" style={{ margin: 0 }}>Insumo a Comprar *</label>
                    <button
                      type="button"
                      onClick={() => setQuickInsumoModal(true)}
                      className="ds-btn ds-btn-ghost ds-btn-sm"
                      style={{ fontSize: '12px', color: 'var(--ds-primary)', padding: '2px 8px', height: 'auto' }}
                    >
                      + Crear Insumo
                    </button>
                  </div>
                  <select
                    className="ds-select"
                    value={purchaseForm.inventory_id}
                    onChange={(e) => setPurchaseForm({ ...purchaseForm, inventory_id: e.target.value })}
                    required
                  >
                    <option value="">Selecciona un insumo del catálogo…</option>
                    {insumos.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name} ({i.unit}) — Stock Actual: {Number(i.stock).toLocaleString('es-CO')}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Proveedor Inteligente Autocompletable */}
                <div className="ds-form-group" style={{ position: 'relative' }}>
                  <label className="ds-form-label">
                    Proveedor (Sugerencias Inteligentes)
                  </label>
                  <input
                    type="text"
                    className="ds-input"
                    placeholder="Escribe o selecciona proveedor…"
                    value={typeof purchaseForm.supplier === 'string' ? purchaseForm.supplier : (purchaseForm.supplier?.name || '')}
                    onFocus={() => setSupplierInputFocused(true)}
                    onBlur={() => setTimeout(() => setSupplierInputFocused(false), 250)}
                    onChange={(e) => setPurchaseForm({ ...purchaseForm, supplier: e.target.value })}
                  />

                  {supplierInputFocused && filteredSuppliers.length > 0 && (
                    <div className="ds-card" style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 30, maxHeight: '180px', overflowY: 'auto', marginTop: '4px', boxShadow: 'var(--ds-shadow-lg)' }}>
                      <div style={{ padding: '6px 12px', fontSize: '11px', color: 'var(--ds-text-muted)', fontWeight: '700', textTransform: 'uppercase', borderBottom: '1px solid var(--ds-border)' }}>
                        Proveedores sugeridos
                      </div>
                      {filteredSuppliers.map((sup, idx) => {
                        const supName = typeof sup === 'string' ? sup : (sup?.name || '');
                        return (
                          <div
                            key={idx}
                            onMouseDown={() => {
                              setPurchaseForm((prev) => ({ ...prev, supplier: supName }));
                              setSupplierInputFocused(false);
                            }}
                            style={{ padding: '8px 12px', fontSize: '13px', cursor: 'pointer', borderBottom: '1px solid var(--ds-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                          >
                            <span>{supName}</span>
                            <Check size={14} color="var(--ds-primary)" />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Fila Cantidades y Costos */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '16px' }}>
                <div className="ds-form-group">
                  <label className="ds-form-label">Cantidad Comprada *</label>
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    className="ds-input"
                    placeholder="Ej: 5"
                    value={purchaseForm.quantity}
                    onChange={(e) => setPurchaseForm({ ...purchaseForm, quantity: e.target.value })}
                    required
                  />
                </div>

                <div className="ds-form-group">
                  <label className="ds-form-label">Unidad de Compra *</label>
                  <select
                    className="ds-select capitalize"
                    value={purchaseForm.purchase_unit}
                    onChange={(e) => setPurchaseForm({ ...purchaseForm, purchase_unit: e.target.value })}
                    required
                  >
                    {selectedPurchaseInsumo?.unit === 'gramos' ? (
                      <>
                        <option value="kg">Kilogramos (Kg)</option>
                        <option value="lb">Libras (Lb = 500g)</option>
                        <option value="gramos">Gramos (g)</option>
                      </>
                    ) : selectedPurchaseInsumo?.unit === 'mililitros' ? (
                      <>
                        <option value="l">Litros (L)</option>
                        <option value="mililitros">Mililitros (ml)</option>
                      </>
                    ) : selectedPurchaseInsumo?.unit === 'unidad' ? (
                      <>
                        <option value="unidad">Unidad (und)</option>
                        <option value="docena">Docena (12 und)</option>
                      </>
                    ) : (
                      <option value={selectedPurchaseInsumo?.unit || 'unidad'}>
                        {selectedPurchaseInsumo?.unit || 'Unidad'}
                      </option>
                    )}
                  </select>
                </div>

                <div className="ds-form-group">
                  <label className="ds-form-label">Costo Total Pagado ($) *</label>
                  <CopMoneyInput
                    placeholder="Ej: 75.000"
                    value={purchaseForm.total_cost}
                    allowZero={false}
                    onValueChange={(raw) => setPurchaseForm({ ...purchaseForm, total_cost: raw })}
                    required
                  />
                </div>

                <div className="ds-form-group">
                  <label className="ds-form-label">Costo Unit. Factura ($)</label>
                  <CopMoneyInput
                    placeholder="Calculado auto"
                    value={
                      purchaseConversionInfo?.costPerPurchaseUnit
                        ? Math.round(purchaseConversionInfo.costPerPurchaseUnit)
                        : ''
                    }
                    readOnly
                  />
                </div>
              </div>

              {/* Conversión matemática */}
              {purchaseConversionInfo && (
                <div style={{ background: 'rgba(212, 160, 23, 0.08)', border: '1px solid rgba(212, 160, 23, 0.25)', borderRadius: '10px', padding: '14px', fontSize: '13px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <span style={{ color: 'var(--ds-text-secondary)', fontWeight: '600' }}>Conversión a Unidad Base del Inventario:</span>
                    <strong style={{ color: 'var(--ds-primary)', fontSize: '15px' }}>
                      +{purchaseConversionInfo.convertedQty.toLocaleString('es-CO')} {purchaseConversionInfo.baseUnit}
                    </strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'var(--ds-text-secondary)', fontSize: '12px' }}>
                    <span>Costo unitario resultante por unidad base:</span>
                    <span style={{ color: 'var(--ds-text-primary)', fontWeight: '700' }}>
                      ${purchaseConversionInfo.costPerBaseUnit.toFixed(2)} / {purchaseConversionInfo.baseUnit}
                    </span>
                  </div>
                </div>
              )}

              {/* Fila Fecha, Notas y Factura Adjunta */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px' }}>
                <div className="ds-form-group">
                  <label className="ds-form-label">Fecha de Compra *</label>
                  <input
                    type="date"
                    className="ds-input"
                    value={purchaseForm.purchase_date}
                    onChange={(e) => setPurchaseForm({ ...purchaseForm, purchase_date: e.target.value })}
                    required
                  />
                </div>
                <div className="ds-form-group">
                  <label className="ds-form-label">Notas u Observaciones del Insumo</label>
                  <input
                    type="text"
                    className="ds-input"
                    placeholder="Ej: Factura #1042, Proveedor Don Pedro, etc."
                    value={purchaseForm.notes}
                    onChange={(e) => setPurchaseForm({ ...purchaseForm, notes: e.target.value })}
                  />
                </div>
                <div className="ds-form-group">
                  <label className="ds-form-label" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Paperclip size={14} color="var(--ds-primary)" />
                    <span>Factura / Comprobante (PDF o Foto)</span>
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minHeight: '38px', flexWrap: 'wrap' }}>
                    <label
                      className="ds-btn ds-btn-secondary ds-btn-sm"
                      style={{ cursor: 'pointer', height: '38px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      <Camera size={15} />
                      <span>{purchaseForm.invoice_url ? 'Cambiar Factura' : 'Adjuntar Factura'}</span>
                      <input
                        type="file"
                        accept="image/*,application/pdf"
                        onChange={(e) => handleInvoiceFileUpload(e, false)}
                        style={{ display: 'none' }}
                      />
                    </label>

                    {purchaseForm.invoice_url && (
                      <div style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '8px',
                        background: 'rgba(16, 185, 129, 0.12)',
                        border: '1px solid rgba(16, 185, 129, 0.35)',
                        borderRadius: '8px',
                        padding: '4px 10px',
                        height: '38px'
                      }}>
                        {purchaseForm.invoice_url.startsWith('data:application/pdf') ? (
                          <span style={{ fontSize: '12px', color: '#10B981', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '5px' }}>
                            <FileText size={16} /> PDF Adjunto
                          </span>
                        ) : (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <img
                              src={purchaseForm.invoice_url}
                              alt="Factura"
                              style={{ width: '28px', height: '28px', objectFit: 'cover', borderRadius: '4px' }}
                            />
                            <span style={{ fontSize: '12px', color: '#10B981', fontWeight: '700' }}>Foto Adjunta</span>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => setViewInvoicePurchase({
                            id: 'Nueva',
                            supplier: purchaseForm.supplier,
                            inventory_title: selectedPurchaseInsumo?.name || 'Insumo',
                            invoice_url: purchaseForm.invoice_url
                          })}
                          className="ds-btn ds-btn-ghost ds-btn-sm"
                          style={{ padding: '0 6px', height: '26px', fontSize: '11px', color: 'var(--ds-primary)' }}
                          title="Ver factura"
                        >
                          <Eye size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPurchaseForm(prev => ({ ...prev, invoice_url: '' }))}
                          style={{ background: 'transparent', border: 'none', color: '#EF4444', cursor: 'pointer', padding: '2px', display: 'flex' }}
                          title="Eliminar archivo adjunto"
                        >
                          <X size={15} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '8px' }}>
                <button
                  type="submit"
                  disabled={busy || !purchaseForm.inventory_id}
                  className="ds-btn ds-btn-primary"
                  style={{ minWidth: '220px', height: '42px', justifyContent: 'center' }}
                >
                  <CheckCircle2 size={18} />
                  <span>Registrar Entrada de Stock</span>
                </button>
              </div>
            </form>
            )}
          </section>

          {/* 2. Historial de Compras (Con Filtros por Proveedor, Insumo, Rango de Fecha y Buscador) */}
          <section className="ds-card">
            <div className="ds-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <h2 className="ds-card-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <ShoppingCart size={20} color="var(--ds-primary)" />
                  <span>Historial de Compras</span>
                </h2>
                <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: 'var(--ds-text-secondary)' }}>
                  Registro de compras y facturación con trazabilidad y filtros avanzados
                </p>
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                <span className="ds-badge ds-badge-neutral">
                  {filteredPurchases.length} de {purchases.length} compras
                </span>
                <span className="ds-badge ds-badge-warning" style={{ fontWeight: '700', fontSize: '12px' }}>
                  Total filtrado: {formatCurrency(purchaseMetrics.totalCost)}
                </span>
              </div>
            </div>

            {/* Barra de Filtros de Compras */}
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--ds-border)', background: 'var(--ds-surface-secondary)' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px', alignItems: 'flex-end' }}>
                
                {/* 1. Filtro por Proveedor */}
                <div className="ds-form-group">
                  <label className="ds-form-label" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Building2 size={14} color="var(--ds-primary)" />
                    <span>Proveedor</span>
                  </label>
                  <select
                    className="ds-select"
                    value={purchaseFilterSupplier}
                    onChange={(e) => setPurchaseFilterSupplier(e.target.value)}
                  >
                    <option value="ALL">Todos los proveedores ({uniquePurchaseSuppliers.length})</option>
                    {uniquePurchaseSuppliers.map((sup) => (
                      <option key={sup} value={sup}>
                        {sup}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 2. Filtro por Insumo */}
                <div className="ds-form-group">
                  <label className="ds-form-label" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Boxes size={14} color="var(--ds-primary)" />
                    <span>Insumo</span>
                  </label>
                  <select
                    className="ds-select"
                    value={purchaseFilterInsumo}
                    onChange={(e) => setPurchaseFilterInsumo(e.target.value)}
                  >
                    <option value="">Todos los insumos ({insumos.length})</option>
                    {insumos.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 3. Fecha Desde */}
                <div className="ds-form-group">
                  <label className="ds-form-label" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Calendar size={14} />
                    <span>Fecha Desde</span>
                  </label>
                  <input
                    type="date"
                    className="ds-input"
                    value={purchaseDateFrom}
                    onChange={(e) => setPurchaseDateFrom(e.target.value)}
                  />
                </div>

                {/* 4. Fecha Hasta */}
                <div className="ds-form-group">
                  <label className="ds-form-label" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Calendar size={14} />
                    <span>Fecha Hasta</span>
                  </label>
                  <input
                    type="date"
                    className="ds-input"
                    value={purchaseDateTo}
                    onChange={(e) => setPurchaseDateTo(e.target.value)}
                  />
                </div>

                {/* 5. Buscador de texto libre */}
                <div className="ds-form-group">
                  <label className="ds-form-label" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Search size={14} />
                    <span>Buscar por texto</span>
                  </label>
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                    <input
                      type="text"
                      className="ds-input"
                      placeholder="Factura, nota, etc..."
                      value={purchaseSearch}
                      onChange={(e) => setPurchaseSearch(e.target.value)}
                    />
                    {purchaseSearch && (
                      <button
                        type="button"
                        onClick={() => setPurchaseSearch('')}
                        style={{ position: 'absolute', right: '8px', background: 'none', border: 'none', color: 'var(--ds-text-muted)', cursor: 'pointer', padding: '2px' }}
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Barra de acción: Limpiar Filtros cuando alguno esté activo */}
              {(purchaseFilterSupplier !== 'ALL' || purchaseFilterInsumo || purchaseDateFrom || purchaseDateTo || purchaseSearch) && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px', paddingTop: '10px', borderTop: '1px dashed var(--ds-border)', flexWrap: 'wrap', gap: '8px' }}>
                  <span style={{ fontSize: '12px', color: 'var(--ds-text-muted)' }}>
                    Filtros activos: Mostrando <strong>{filteredPurchases.length}</strong> de <strong>{purchases.length}</strong> compras · Total: <strong>{formatCurrency(purchaseMetrics.totalCost)}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setPurchaseFilterSupplier('ALL');
                      setPurchaseFilterInsumo('');
                      setPurchaseDateFrom('');
                      setPurchaseDateTo('');
                      setPurchaseSearch('');
                    }}
                    className="ds-btn ds-btn-secondary ds-btn-sm"
                  >
                    <X size={14} /> Limpiar Filtros
                  </button>
                </div>
              )}
            </div>

            <div className="ds-table-container">
              <table className="ds-table">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Insumo</th>
                    <th>Cant. Factura</th>
                    <th>Ingreso a Stock Base</th>
                    <th>Costo Total</th>
                    <th>Proveedor</th>
                    <th style={{ textAlign: 'center' }}>Factura</th>
                    <th>Notas / Observaciones</th>
                    <th style={{ textAlign: 'center' }}>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPurchases.map((p) => (
                    <tr key={p.id}>
                      <td className="font-mono ds-text-muted" style={{ fontSize: '12px', whiteSpace: 'nowrap' }}>
                        {formatDateOnly(p.purchase_date)}
                      </td>
                      <td>
                        <strong>{p.inventory_title}</strong>
                        <div style={{ fontSize: '11px', color: 'var(--ds-text-muted)' }}>Compra #{p.id}</div>
                      </td>
                      <td>
                        <span style={{ fontWeight: '600' }}>
                          {Number(p.quantity).toLocaleString('es-CO')} {p.purchase_unit || p.inventory_unit}
                        </span>
                      </td>
                      <td>
                        <span className="ds-badge ds-badge-success" style={{ fontSize: '12px' }}>
                          +{Number(p.converted_quantity || p.quantity).toLocaleString('es-CO')} {p.inventory_unit}
                        </span>
                      </td>
                      <td style={{ fontWeight: '700', color: 'var(--ds-warning)', whiteSpace: 'nowrap' }}>
                        {formatCurrency(p.total_cost)}
                      </td>
                      <td>
                        <span className="ds-badge ds-badge-neutral">{typeof p.supplier === 'object' ? (p.supplier?.name || 'General') : (p.supplier || 'General')}</span>
                      </td>
                      <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                        {p.invoice_url ? (
                          <button
                            type="button"
                            onClick={() => setViewInvoicePurchase(p)}
                            className="ds-btn ds-btn-sm"
                            style={{
                              fontSize: '11px',
                              padding: '3px 8px',
                              height: '28px',
                              gap: '4px',
                              background: p.invoice_url.startsWith('data:application/pdf') ? 'rgba(239, 68, 68, 0.12)' : 'rgba(59, 130, 246, 0.12)',
                              color: p.invoice_url.startsWith('data:application/pdf') ? '#EF4444' : '#3B82F6',
                              border: `1px solid ${p.invoice_url.startsWith('data:application/pdf') ? 'rgba(239, 68, 68, 0.35)' : 'rgba(59, 130, 246, 0.35)'}`
                            }}
                            title="Ver factura o comprobante adjunto"
                          >
                            {p.invoice_url.startsWith('data:application/pdf') ? <FileText size={13} /> : <Eye size={13} />}
                            <span>{p.invoice_url.startsWith('data:application/pdf') ? 'Ver PDF' : 'Ver Foto'}</span>
                          </button>
                        ) : (
                          <span style={{ fontSize: '11px', color: 'var(--ds-text-muted)', fontStyle: 'italic' }}>
                            Sin factura
                          </span>
                        )}
                      </td>
                      <td style={{ maxWidth: '240px', fontSize: '12px' }}>
                        {p.notes ? (
                          <span style={{ color: 'var(--ds-text-primary)' }}>{p.notes}</span>
                        ) : (
                          <span style={{ color: 'var(--ds-text-muted)', fontStyle: 'italic' }}>Sin notas</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <div style={{ display: 'inline-flex', gap: '6px' }}>
                          <button
                            onClick={() => handleOpenEditPurchase(p)}
                            className="ds-btn ds-btn-secondary ds-btn-xs"
                            title="Editar compra de forma segura"
                          >
                            <Edit3 size={12} /> Editar
                          </button>
                          <button
                            onClick={() => handleVoidPurchase(p)}
                            className="ds-btn ds-btn-secondary ds-btn-xs hover:ds-btn-danger"
                            style={{ color: '#ef4444' }}
                            title="Anular compra y revertir stock en Kardex"
                          >
                            <Trash2 size={12} /> Anular
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!filteredPurchases.length && (
                    <tr>
                      <td colSpan={9} className="ds-empty-state" style={{ textAlign: 'center', padding: '36px' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                          <ShoppingCart size={32} color="var(--ds-text-muted)" style={{ opacity: 0.6 }} />
                          <strong style={{ fontSize: '14px' }}>
                            {purchases.length > 0 
                              ? 'No se encontraron compras con los filtros seleccionados.' 
                              : 'No hay compras registradas aún.'}
                          </strong>
                          {purchases.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setPurchaseFilterSupplier('ALL');
                                setPurchaseFilterInsumo('');
                                setPurchaseDateFrom('');
                                setPurchaseDateTo('');
                                setPurchaseSearch('');
                              }}
                              className="ds-btn ds-btn-secondary ds-btn-sm"
                              style={{ marginTop: '6px' }}
                            >
                              <X size={14} /> Restablecer Filtros
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ========================================================================= */}
      {/* PESTAÑA 4: RECETAS (+ ADICIONALES AUTO-SINCRONIZADOS Y EDICIÓN EN LÍNEA) */}
      {/* ========================================================================= */}
      {activeTab === 'recetas' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Aviso de sincronización automática con Adicionales */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', padding: '10px 16px', borderRadius: '10px', background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.3)', fontSize: '12.5px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <CheckCircle2 size={17} color="#10b981" />
              <span>
                <strong>Adicionales sincronizados automáticamente:</strong> las recetas configuradas aquí en productos de la categoría <strong>Adicionales</strong> (ej. Carne artesanal 120g, Porción de papas) se descuentan solas tanto al venderse sueltas como al añadirse de adición dentro de otro plato.
              </span>
            </div>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontWeight: 700, color: recipeOnlyMissing ? '#f59e0b' : 'var(--ds-text-secondary)' }}>
              <input
                type="checkbox"
                checked={recipeOnlyMissing}
                onChange={(e) => setRecipeOnlyMissing(e.target.checked)}
              />
              <span>⚠️ Mostrar solo productos sin receta</span>
            </label>
          </div>

          {/* Banner de Receta en Portapapeles */}
          {copiedRecipe && (
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
              background: 'rgba(59, 130, 246, 0.1)',
              border: '1px solid rgba(59, 130, 246, 0.35)',
              borderRadius: '12px',
              padding: '12px 18px',
              fontSize: '13px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <ClipboardCheck size={20} color="#3b82f6" />
                <div>
                  <span style={{ color: 'var(--ds-text-secondary)' }}>Receta en Portapapeles: </span>
                  <strong style={{ color: 'var(--ds-text-primary)' }}>{copiedRecipe.productTitle}</strong>
                  <span style={{ color: 'var(--ds-text-muted)', marginLeft: '6px' }}>
                    ({copiedRecipe.itemsCount} {copiedRecipe.itemsCount === 1 ? 'insumo' : 'insumos'} · {formatCurrency(copiedRecipe.cost)})
                  </span>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                {selectedRecipeProduct && String(selectedRecipeProduct) !== String(copiedRecipe.productId) && (
                  <button
                    type="button"
                    onClick={() => handlePasteRecipe(selectedRecipeProduct, 'replace')}
                    disabled={busy}
                    className="ds-btn ds-btn-primary ds-btn-sm"
                    style={{ background: '#2563eb', borderColor: '#2563eb' }}
                  >
                    <ClipboardCheck size={14} />
                    <span>Pegar en "{activeSelectedProduct?.title || 'Producto Actual'}"</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleOpenDuplicateModal()}
                  className="ds-btn ds-btn-secondary ds-btn-sm"
                >
                  <Layers size={14} />
                  <span>Elegir otro producto destino...</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCopiedRecipe(null)}
                  className="ds-btn ds-btn-ghost ds-btn-sm"
                  style={{ color: 'var(--ds-text-muted)', padding: '4px 8px' }}
                  title="Descartar copia"
                >
                  <X size={16} />
                </button>
              </div>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(320px, 380px) 1fr', gap: '20px', alignItems: 'start' }}>
            {/* Columna Izquierda: Selección y Adición */}
            <section className="ds-card">
              <div className="ds-card-header">
                <h2 className="ds-card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
                  <Utensils size={18} color="var(--ds-primary)" /> Configurar Receta
                </h2>
              </div>

              <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div className="ds-form-group">
                  <label className="ds-form-label">Categoría del Producto</label>
                  <select
                    className="ds-select"
                    value={recipeCategoryFilter}
                    onChange={(e) => {
                      const newCat = e.target.value;
                      setRecipeCategoryFilter(newCat);
                      if (newCat && newCat !== 'ALL') {
                        const curProd = products.find((p) => String(p.id) === String(selectedRecipeProduct));
                        if (curProd && curProd.category !== newCat) {
                          setSelectedRecipeProduct('');
                        }
                      }
                    }}
                  >
                    <option value="ALL">Todas las categorías ({products.length})</option>
                    {recipeProductCategories.map((cat) => {
                      const count = products.filter((p) => p.category === cat).length;
                      return (
                        <option key={cat} value={cat}>
                          {cat} ({count})
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div className="ds-form-group">
                  <label className="ds-form-label">Producto de Venta (Carta) *</label>
                  <select
                    className="ds-select"
                    value={selectedRecipeProduct}
                    onChange={(e) => {
                      const prodId = e.target.value;
                      setSelectedRecipeProduct(prodId);
                      if (prodId) {
                        const prod = products.find((p) => String(p.id) === String(prodId));
                        if (prod?.category && recipeCategoryFilter !== 'ALL' && recipeCategoryFilter !== prod.category) {
                          setRecipeCategoryFilter(prod.category);
                        }
                      }
                    }}
                  >
                    <option value="">
                      {recipeFilteredProducts.length === 0
                        ? 'No hay productos en esta categoría'
                        : 'Selecciona un producto…'}
                    </option>
                    {recipeFilteredProducts.map((p) => {
                      const cnt = recipeCountByProduct.get(String(p.id)) || 0;
                      return (
                        <option key={p.id} value={p.id}>
                          {cnt > 0 ? '✓ ' : '⚠️ '}{p.title} ({formatCurrency(p.price)}){cnt > 0 ? ` · ${cnt} ing.` : ' · SIN RECETA'}
                        </option>
                      );
                    })}
                  </select>
                </div>

                {activeSelectedProduct && (
                  <form onSubmit={handleAddRecipeItem} style={{ background: 'var(--ds-bg-elevated)', border: '1px solid var(--ds-border)', borderRadius: '12px', padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <h3 style={{ fontSize: '13px', fontWeight: '700', color: 'var(--ds-primary)', margin: 0, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      + Agregar Insumo a la Receta
                    </h3>
                    <div className="ds-form-group">
                      <label className="ds-form-label">Insumo Físico *</label>
                      <select
                        className="ds-select"
                        value={newRecipeInsumo}
                        onChange={(e) => setNewRecipeInsumo(e.target.value)}
                        required
                      >
                        <option value="">Seleccionar insumo…</option>
                        {insumos.map((i) => (
                          <option key={i.id} value={i.id}>
                            {i.name} (en {i.unit})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="ds-form-group">
                      <label className="ds-form-label">
                        Cantidad por Venta (en unidad base) *
                      </label>
                      <input
                        type="number"
                        step="0.001"
                        min="0.001"
                        className="ds-input"
                        placeholder="Ej: 120 (g) o 1 (und)"
                        value={newRecipeQty}
                        onChange={(e) => setNewRecipeQty(e.target.value)}
                        required
                      />
                    </div>
                    <button type="submit" disabled={busy} className="ds-btn ds-btn-primary ds-w-full" style={{ justifyContent: 'center' }}>
                      <Plus size={16} />
                      <span>Vincular Ingrediente</span>
                    </button>
                  </form>
                )}
              </div>
            </section>

            {/* Columna Derecha: Ficha Técnica */}
            <section className="ds-card">
              <div className="ds-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  <h2 className="ds-card-title" style={{ margin: 0 }}>
                    {activeSelectedProduct ? `Ficha Técnica: ${activeSelectedProduct.title}` : 'Ficha Técnica de Insumos'}
                  </h2>
                  <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: 'var(--ds-text-secondary)' }}>
                    Insumos físicos que se descuentan automáticamente con cada venta
                  </p>
                </div>
                {activeSelectedProduct && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {activeRecipeItems.length > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleCopyRecipe()}
                            className="ds-btn ds-btn-secondary ds-btn-sm"
                            title="Copiar los insumos y dosis de esta receta al portapapeles"
                          >
                            <Copy size={14} />
                            <span>Copiar Receta</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenDuplicateModal()}
                            className="ds-btn ds-btn-secondary ds-btn-sm"
                            title="Duplicar esta receta directamente a otro producto"
                          >
                            <Layers size={14} />
                            <span>Duplicar a...</span>
                          </button>
                        </>
                      )}
                      {copiedRecipe && String(copiedRecipe.productId) !== String(activeSelectedProduct.id) && (
                        <button
                          type="button"
                          onClick={() => handlePasteRecipe()}
                          disabled={busy}
                          className="ds-btn ds-btn-primary ds-btn-sm"
                          style={{ background: '#16a34a', borderColor: '#16a34a' }}
                          title={`Pegar receta de "${copiedRecipe.productTitle}" (${copiedRecipe.itemsCount} insumos)`}
                        >
                          <ClipboardCheck size={14} />
                          <span>Pegar Receta ({copiedRecipe.itemsCount})</span>
                        </button>
                      )}
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ fontSize: '11px', color: 'var(--ds-text-muted)', textTransform: 'uppercase', fontWeight: '700' }}>Costo Receta</span>
                      <div style={{ fontSize: '20px', fontWeight: '800', color: 'var(--ds-warning)' }}>{formatCurrency(activeRecipeCost)}</div>
                    </div>
                  </div>
                )}
              </div>

              {selectedRecipeProduct ? (
                <div>
                  <div className="ds-table-container">
                    <table className="ds-table">
                      <thead>
                        <tr>
                          <th>Insumo</th>
                          <th style={{ textAlign: 'right' }}>Dosificación</th>
                          <th style={{ textAlign: 'right' }}>Costo Promedio</th>
                          <th style={{ textAlign: 'right' }}>Costo en Porción</th>
                          <th style={{ textAlign: 'center' }}>Acción</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activeRecipeItems.map((item) => {
                          const unitCost = Number(item.inventory_average_cost) || 0;
                          const qty = Number(item.quantity) || 0;
                          const draftQty = editingRecipeQtys[item.id];
                          const isEditingQty = draftQty !== undefined && Number(draftQty) !== qty;
                          const effectiveQty = draftQty !== undefined && draftQty !== '' ? Number(draftQty) : qty;
                          const portionCost = unitCost * (Number.isFinite(effectiveQty) ? effectiveQty : qty);

                          return (
                            <tr key={item.id}>
                              <td>
                                <strong>{item.inventory_title}</strong>
                                {unitCost <= 0 && (
                                  <span className="ds-badge ds-badge-warning" style={{ marginLeft: '8px', fontSize: '10.5px' }} title="Este insumo tiene costo $0 en inventario">
                                    ⚠️ Costo $0
                                  </span>
                                )}
                              </td>
                              <td style={{ textAlign: 'right', fontWeight: '700' }}>
                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                  <input
                                    type="number"
                                    step="0.001"
                                    min="0.001"
                                    className="ds-input ds-input-sm"
                                    style={{ width: '90px', textAlign: 'right', fontWeight: 800 }}
                                    value={draftQty !== undefined ? draftQty : qty}
                                    onChange={(e) => setEditingRecipeQtys((prev) => ({ ...prev, [item.id]: e.target.value }))}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleUpdateRecipeItemQty(item.id);
                                      }
                                    }}
                                  />
                                  <span style={{ fontSize: '12px', color: 'var(--ds-text-secondary)', minWidth: '48px', textAlign: 'left' }}>
                                    {item.inventory_unit}
                                  </span>
                                  {isEditingQty && (
                                    <button
                                      type="button"
                                      onClick={() => handleUpdateRecipeItemQty(item.id)}
                                      className="ds-btn ds-btn-primary ds-btn-xs"
                                      style={{ background: '#16a34a', borderColor: '#16a34a' }}
                                      title="Guardar nueva cantidad"
                                    >
                                      <Check size={13} />
                                    </button>
                                  )}
                                </div>
                              </td>
                              <td style={{ textAlign: 'right', color: 'var(--ds-text-muted)' }}>
                                {formatCurrency(unitCost)} / {item.inventory_unit}
                              </td>
                              <td style={{ textAlign: 'right', fontWeight: '700', color: 'var(--ds-warning)' }}>
                                {formatCurrency(portionCost)}
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <button
                                  onClick={() => handleDeleteRecipeItem(item.id)}
                                  className="ds-btn ds-btn-danger ds-btn-sm"
                                  title="Eliminar insumo de receta"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                        {!activeRecipeItems.length && (
                          <tr>
                            <td colSpan={5} className="ds-empty-state" style={{ textAlign: 'center', padding: '36px 16px' }}>
                              <p style={{ margin: '0 0 14px 0', color: 'var(--ds-text-muted)', fontSize: '14px' }}>
                                Este producto aún no tiene insumos vinculados en su receta.
                              </p>
                              {copiedRecipe && String(copiedRecipe.productId) !== String(activeSelectedProduct?.id) && (
                                <button
                                  type="button"
                                  onClick={() => handlePasteRecipe(selectedRecipeProduct, 'replace')}
                                  disabled={busy}
                                  className="ds-btn ds-btn-primary ds-btn-sm"
                                  style={{ margin: '0 auto', display: 'inline-flex', alignItems: 'center', gap: '8px', background: '#16a34a', borderColor: '#16a34a', padding: '8px 16px' }}
                                >
                                  <ClipboardCheck size={16} />
                                  <span>Pegar Receta Copiada de "{copiedRecipe.productTitle}" ({copiedRecipe.itemsCount} insumos)</span>
                                </button>
                              )}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  {activeSelectedProduct && activeRecipeItems.length > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', padding: '16px', background: 'var(--ds-bg-elevated)', borderTop: '1px solid var(--ds-border)', fontSize: '13px' }}>
                      <div>
                        <span style={{ color: 'var(--ds-text-secondary)' }}>Precio Venta: </span>
                        <strong style={{ color: 'var(--ds-text-primary)' }}>{formatCurrency(activeSelectedProduct.price)}</strong>
                      </div>
                      <div>
                        <span style={{ color: 'var(--ds-text-secondary)' }}>Ganancia Bruta: </span>
                        <strong style={{ color: 'var(--ds-success)' }}>
                          {formatCurrency(activeSelectedProduct.price - activeRecipeCost)}
                        </strong>
                      </div>
                      <div>
                        <span style={{ color: 'var(--ds-text-secondary)' }}>Margen Teórico: </span>
                        <span className="ds-badge ds-badge-success" style={{ fontSize: '12px' }}>
                          {(
                            ((activeSelectedProduct.price - activeRecipeCost) / (activeSelectedProduct.price || 1)) *
                            100
                          ).toFixed(1)}%
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="ds-empty-state" style={{ textAlign: 'center', padding: '48px', color: 'var(--ds-text-muted)' }}>
                  Selecciona un producto en la columna izquierda para gestionar o crear su receta técnica.
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* PESTAÑA 8: KARDEX / MOVIMIENTOS POTENCIADO (RESUMEN VENTAS VS PÉRDIDAS + PAGINACIÓN) */}
      {/* ========================================================================= */}
      {activeTab === 'kardex' && (
        <div className="space-y-4">
          {/* Tarjetas Resumen de Kardex */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '12px' }}>
            <div className="ds-card" style={{ padding: '14px 16px', borderLeft: '4px solid #10b981' }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--ds-text-muted)', textTransform: 'uppercase' }}>Entradas por Compras</span>
              <div style={{ fontSize: '19px', fontWeight: 900, color: '#10b981', marginTop: '3px' }}>{kardexSummary.comprasCount} mov.</div>
              <div style={{ fontSize: '12px', color: 'var(--ds-text-secondary)' }}>{formatCurrency(kardexSummary.comprasCost)} ingresados</div>
            </div>
            <div className="ds-card" style={{ padding: '14px 16px', borderLeft: '4px solid #3b82f6' }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--ds-text-muted)', textTransform: 'uppercase' }}>Salidas por Ventas</span>
              <div style={{ fontSize: '19px', fontWeight: 900, color: '#3b82f6', marginTop: '3px' }}>{kardexSummary.ventasCount} descargas</div>
              <div style={{ fontSize: '12px', color: 'var(--ds-text-secondary)' }}>Consumo automático por recetas</div>
            </div>
            <div className="ds-card" style={{ padding: '14px 16px', borderLeft: '4px solid #ef4444' }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--ds-text-muted)', textTransform: 'uppercase' }}>Mermas & Faltantes Conteo</span>
              <div style={{ fontSize: '19px', fontWeight: 900, color: '#ef4444', marginTop: '3px' }}>{kardexSummary.mermasCount} eventos</div>
              <div style={{ fontSize: '12px', color: '#ef4444', fontWeight: 600 }}>Impacto: {formatCurrency(kardexSummary.mermasCost)}</div>
            </div>
            <div className="ds-card" style={{ padding: '14px 16px', borderLeft: '4px solid #f59e0b' }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--ds-text-muted)', textTransform: 'uppercase' }}>Correcciones & Ajustes</span>
              <div style={{ fontSize: '19px', fontWeight: 900, color: '#f59e0b', marginTop: '3px' }}>{kardexSummary.correccionesCount} ajustes</div>
              <div style={{ fontSize: '12px', color: 'var(--ds-text-secondary)' }}>Saneamientos y devoluciones</div>
            </div>
          </div>

          {/* Filtros avanzados del Kardex */}
          <section className="ds-card" style={{ padding: '16px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', alignItems: 'end' }}>
              {/* Buscador */}
              <div className="ds-form-group">
                <label className="ds-form-label">Buscar en Movimientos</label>
                <div className="ds-search">
                  <Search size={16} className="ds-search-icon" />
                  <input
                    type="text"
                    value={kardexSearch}
                    onChange={(e) => setKardexSearch(e.target.value)}
                    placeholder="Insumo, pedido, proveedor…"
                    className="ds-search-input ds-input"
                  />
                  {kardexSearch && (
                    <button onClick={() => setKardexSearch('')} style={{ background: 'none', border: 'none', color: 'var(--ds-text-muted)', cursor: 'pointer', padding: '4px' }}>
                      <X size={14} />
                    </button>
                  )}
                </div>
              </div>

              {/* Insumo */}
              <div className="ds-form-group">
                <label className="ds-form-label">Insumo</label>
                <select
                  className="ds-select"
                  value={kardexFilterInsumo}
                  onChange={(e) => setKardexFilterInsumo(e.target.value)}
                >
                  <option value="">Todos los insumos</option>
                  {insumos.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Tipo */}
              <div className="ds-form-group">
                <label className="ds-form-label">Tipo de Movimiento</label>
                <select
                  className="ds-select"
                  value={kardexFilterType}
                  onChange={(e) => setKardexFilterType(e.target.value)}
                >
                  <option value="ALL">Todos los tipos</option>
                  <option value="COMPRA">COMPRA</option>
                  <option value="VENTA">VENTA</option>
                  <option value="CANCELACION">CANCELACIÓN</option>
                  <option value="MERMA">MERMA</option>
                  <option value="CORRECCION">CORRECCIÓN</option>
                  <option value="CONTEO_FISICO">CONTEO FÍSICO</option>
                  <option value="AJUSTE">AJUSTE</option>
                </select>
              </div>

              {/* Fecha Desde */}
              <div className="ds-form-group">
                <label className="ds-form-label">Fecha Desde</label>
                <input
                  type="date"
                  className="ds-input"
                  value={kardexDateFrom}
                  onChange={(e) => setKardexDateFrom(e.target.value)}
                />
              </div>

              {/* Fecha Hasta */}
              <div className="ds-form-group">
                <label className="ds-form-label">Fecha Hasta</label>
                <input
                  type="date"
                  className="ds-input"
                  value={kardexDateTo}
                  onChange={(e) => setKardexDateTo(e.target.value)}
                />
              </div>
            </div>

            {(kardexFilterInsumo || kardexFilterType !== 'ALL' || kardexDateFrom || kardexDateTo || kardexSearch) && (
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '12px' }}>
                <button
                  onClick={() => {
                    setKardexFilterInsumo('');
                    setKardexFilterType('ALL');
                    setKardexDateFrom('');
                    setKardexDateTo('');
                    setKardexSearch('');
                  }}
                  className="ds-btn ds-btn-secondary ds-btn-sm"
                >
                  <X size={14} /> Limpiar Filtros
                </button>
              </div>
            )}
          </section>

          <div className="ds-card">
            <div className="p-4 border-b flex items-center justify-between text-xs ds-text-muted font-bold" style={{ flexWrap: 'wrap', gap: '10px' }}>
              <span>{movements.length} movimientos encontrados (Página {kardexPage} de {totalKardexPages})</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  disabled={kardexPage <= 1}
                  onClick={() => setKardexPage((p) => Math.max(1, p - 1))}
                  className="ds-btn ds-btn-secondary ds-btn-xs"
                >
                  ← Anterior
                </button>
                <button
                  type="button"
                  disabled={kardexPage >= totalKardexPages}
                  onClick={() => setKardexPage((p) => Math.min(totalKardexPages, p + 1))}
                  className="ds-btn ds-btn-secondary ds-btn-xs"
                >
                  Siguiente →
                </button>
              </div>
            </div>

            <div className="ds-table-container">
              <table className="ds-table">
                <thead>
                  <tr>
                    <th>Fecha y Hora</th>
                    <th>Insumo</th>
                    <th>Tipo</th>
                    <th style={{ textAlign: 'right' }}>Entrada</th>
                    <th style={{ textAlign: 'right' }}>Salida</th>
                    <th style={{ textAlign: 'right' }}>Stock Resultante</th>
                    <th>Origen del Movimiento</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 font-medium">
                  {paginatedMovements.map((m) => {
                    const qty = Number(m.quantity) || 0;
                    const isPositive = qty > 0;
                    const isNegative = qty < 0;

                    // Formatear origen
                    let origenTexto = 'Operación directa';
                    if (m.order_id) {
                      origenTexto = `Pedido #${m.order_id}${m.sold_product_title ? ` · ${m.sold_product_title}` : ''}`;
                    } else if (m.purchase_id) {
                      const supStr = typeof m.purchase_supplier === 'object' ? (m.purchase_supplier?.name || '') : (m.purchase_supplier || '');
                      origenTexto = `Compra #${m.purchase_id}${supStr ? ` · ${supStr}` : ''}`;
                    } else if (m.reason) {
                      origenTexto = m.reason;
                    }

                    return (
                      <tr
                        key={m.id}
                        onClick={() => {
                          setSelectedMovement(m);
                          setMovementDetailModal(true);
                        }}
                        className="hover: cursor-pointer transition-colors text-xs"
                      >
                        <td className="py-3 px-3 whitespace-nowrap ds-text-muted font-mono">
                          {formatDateTime(m.created_at)}
                        </td>
                        <td className="py-3 px-3 font-bold ">{m.inventory_title}</td>
                        <td className="py-3 px-3">
                          <span
                            className={`ds-badge ${
    m.movement_type === 'COMPRA'
      ? 'ds-badge-success'
      : m.movement_type === 'VENTA'
      ? 'ds-badge-info'
      : m.movement_type === 'CANCELACION'
      ? 'ds-badge-warning'
      : m.movement_type === 'CORRECCION'
      ? 'ds-badge-primary'
      : 'ds-badge-danger'
  }`}
                          >
                            {m.movement_type}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-black ds-text-success">
                          {isPositive ? `+${qty.toLocaleString('es-CO')}` : '—'}
                        </td>
                        <td className="py-3 px-3 text-right font-black ds-text-danger">
                          {isNegative ? `${qty.toLocaleString('es-CO')}` : '—'}
                        </td>
                        <td className="py-3 px-3 text-right font-bold ">
                          {Number(m.balance_after).toLocaleString('es-CO')} {m.inventory_unit}
                        </td>
                        <td className="py-3 px-3 ds-text-secondary max-w-xs truncate" title={origenTexto}>
                          {origenTexto}
                        </td>
                      </tr>
                    );
                  })}
                  {!movements.length && (
                    <tr>
                      <td colSpan={7} className="py-12 text-center ds-text-muted">
                        No hay movimientos de stock que coincidan con los filtros.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SELECTOR DE SUB-VISTA DENTRO DE RENTABILIDAD & VALORACIÓN */}
      {/* ========================================================================= */}
      {activeTab === 'rentabilidad' && (
        <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setProfitSubView('rentabilidad')}
            className={`ds-btn ds-btn-sm ${profitSubView === 'rentabilidad' ? 'ds-btn-primary' : 'ds-btn-secondary'}`}
          >
            <TrendingUp size={15} /> Rentabilidad de la Carta & Promos ({profitability.length})
          </button>
          <button
            type="button"
            onClick={() => setProfitSubView('valoracion')}
            className={`ds-btn ds-btn-sm ${profitSubView === 'valoracion' ? 'ds-btn-primary' : 'ds-btn-secondary'}`}
          >
            <BarChart3 size={15} /> Valoración en Bodega & Inflación de Insumos
            {filteredPriceVariations.length > 0 ? ` (${filteredPriceVariations.length} cambios)` : ''}
          </button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-VISTA A: RENTABILIDAD DE PRODUCTOS (CON PROMOS Y SIMULADOR) */}
      {/* ========================================================================= */}
      {activeTab === 'rentabilidad' && profitSubView === 'rentabilidad' && (
        <div className="ds-form-stack" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Header & Subtítulo */}
          <div className="ds-card" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <h2 className="ds-card-title" style={{ fontSize: '18px', display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
                  <TrendingUp size={20} style={{ color: 'var(--ds-primary)' }} />
                  <span>Rentabilidad de la Carta (Precio Normal vs. Descuento/Promo)</span>
                </h2>
                <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: 'var(--ds-text-secondary)' }}>
                  Comparativa real entre precio normal, precio en promoción activa, costo de receta y simulador rápido de precios
                </p>
              </div>
              <button 
                onClick={() => reloadAll()} 
                disabled={busy} 
                className="ds-btn ds-btn-sm ds-btn-secondary"
                title="Recargar datos de rentabilidad"
              >
                <RefreshCw size={14} className={busy ? 'animate-spin' : ''} />
                <span>Actualizar Datos</span>
              </button>
            </div>

            {/* Micro-KPIs de Rentabilidad */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '12px', marginTop: '16px' }}>
              <div style={{ padding: '12px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '8px', border: '1px solid var(--ds-border-subtle)' }}>
                <span style={{ fontSize: '11px', color: 'var(--ds-text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>Total Productos</span>
                <div style={{ fontSize: '18px', fontWeight: 800, color: 'var(--ds-text-primary)', marginTop: '2px' }}>{profitStats.total}</div>
              </div>
              <div style={{ padding: '12px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '8px', border: '1px solid var(--ds-border-subtle)' }}>
                <span style={{ fontSize: '11px', color: 'var(--ds-text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>Con Receta Técnica</span>
                <div style={{ fontSize: '18px', fontWeight: 800, color: 'var(--ds-success)', marginTop: '2px' }}>{profitStats.withRecipe} / {profitStats.total}</div>
              </div>
              <div style={{ padding: '12px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '8px', border: '1px solid var(--ds-border-subtle)' }}>
                <span style={{ fontSize: '11px', color: 'var(--ds-text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>En Promo Activa</span>
                <div style={{ fontSize: '18px', fontWeight: 800, color: '#8b5cf6', marginTop: '2px' }}>{profitStats.withPromo}</div>
              </div>
              <div style={{ padding: '12px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '8px', border: '1px solid var(--ds-border-subtle)' }}>
                <span style={{ fontSize: '11px', color: 'var(--ds-text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>Costo Promedio Receta</span>
                <div style={{ fontSize: '18px', fontWeight: 800, color: 'var(--ds-warning)', marginTop: '2px' }}>{formatCurrency(profitStats.avgCost)}</div>
              </div>
              <div style={{ padding: '12px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '8px', border: '1px solid var(--ds-border-subtle)' }}>
                <span style={{ fontSize: '11px', color: 'var(--ds-text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>Margen Promedio</span>
                <div style={{ fontSize: '18px', fontWeight: 800, color: 'var(--ds-primary)', marginTop: '2px' }}>{profitStats.avgMargin}%</div>
              </div>
            </div>
          </div>

          {/* Filtros y Buscador */}
          <div className="ds-card" style={{ padding: '16px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', alignItems: 'end' }}>
              <div className="ds-form-group">
                <label className="ds-form-label">Buscar Producto o Categoría</label>
                <div className="ds-search">
                  <Search size={16} className="ds-search-icon" />
                  <input
                    type="text"
                    value={profitSearch}
                    onChange={(e) => setProfitSearch(e.target.value)}
                    placeholder="Ej: Combo 1, Hamburguesa, Salchipapa…"
                    className="ds-search-input ds-input"
                  />
                  {profitSearch && (
                    <button onClick={() => setProfitSearch('')} style={{ background: 'none', border: 'none', color: 'var(--ds-text-muted)', cursor: 'pointer', padding: '4px' }}>
                      <X size={14} />
                    </button>
                  )}
                </div>
              </div>

              <div className="ds-form-group">
                <label className="ds-form-label">Filtrar por Estado, Promo o Margen</label>
                <select
                  className="ds-select"
                  value={profitFilter}
                  onChange={(e) => setProfitFilter(e.target.value)}
                >
                  <option value="ALL">Todos los productos ({profitability.length})</option>
                  <option value="HAS_PROMO">🏷️ Con Descuento / Promo Activa ({profitStats.withPromo})</option>
                  <option value="ZERO_COST_ING">⚠️ Con Insumo en $0 en su receta ({profitStats.withZeroCostIng})</option>
                  <option value="WITH_RECIPE">Con Receta Técnica Configurada</option>
                  <option value="WITHOUT_RECIPE">Sin Receta (Costo $0)</option>
                  <option value="HIGH_MARGIN">Margen Alto (≥ 50%)</option>
                  <option value="LOW_MARGIN">Margen Bajo (&lt; 30%)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Tabla de Rentabilidad con Detalle */}
          <div className="ds-card" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="p-4 border-b flex items-center justify-between text-xs ds-text-muted font-bold" style={{ padding: '14px 20px' }}>
              <span>{filteredProfitability.length} productos analizados</span>
              <span style={{ color: 'var(--ds-text-secondary)', fontSize: '12px' }}>
                💡 Haz clic en cualquier fila o en "Detalle" para ver los insumos y costos de cada receta
              </span>
            </div>

            <div className="ds-table-container">
              <table className="ds-table">
                <thead>
                  <tr>
                    <th>Producto</th>
                    <th>Categoría</th>
                    <th>Receta Técnica</th>
                    <th style={{ textAlign: 'right' }}>Precio Venta</th>
                    <th style={{ textAlign: 'right' }}>Costo Receta</th>
                    <th style={{ textAlign: 'right' }}>Ganancia Bruta</th>
                    <th style={{ textAlign: 'right' }}>Margen (%)</th>
                    <th style={{ textAlign: 'center', width: '130px' }}>Detalle</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProfitability.length === 0 ? (
                    <tr>
                      <td colSpan={8} style={{ textAlign: 'center', padding: '48px 20px', color: 'var(--ds-text-muted)' }}>
                        <Utensils size={32} style={{ margin: '0 auto 12px', opacity: 0.4 }} />
                        <div style={{ fontWeight: 600, fontSize: '15px' }}>No se encontraron productos</div>
                        <div style={{ fontSize: '13px', marginTop: '4px' }}>
                          {profitSearch ? 'Prueba con otro término de búsqueda.' : 'No hay productos disponibles en la carta.'}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredProfitability.map((p) => {
                      const id = p.id || p.product_id;
                      const title = p.title || p.product_title || 'Sin Nombre';
                      const category = p.category || 'General';
                      const price = Number(p.price ?? p.sale_price ?? 0);
                      const cost = Number(p.cost ?? p.recipe_cost ?? 0);
                      const profit = Number(p.profit ?? p.gross_profit ?? (price - cost));
                      const margin = Number(p.margin ?? p.margin_percent ?? (price > 0 ? ((profit / price) * 100) : 0));
                      const ingredients = p.ingredients || [];
                      const hasRecipe = Boolean(p.has_recipe || p.ingredients_count > 0 || ingredients.length > 0);
                      const isExpanded = expandedProfitId === id;

                      return (
                        <React.Fragment key={id}>
                          <tr 
                            style={{ 
                              cursor: 'pointer', 
                              backgroundColor: isExpanded ? 'rgba(212, 160, 23, 0.05)' : 'transparent',
                              transition: 'background-color 0.15s ease'
                            }}
                            onClick={() => setExpandedProfitId(isExpanded ? null : id)}
                          >
                            <td>
                              <strong style={{ color: 'var(--ds-text-primary)', fontSize: '13px' }}>{title}</strong>
                              {p.has_discount && (
                                <span className="ds-badge" style={{ marginLeft: '6px', background: 'rgba(139,92,246,0.16)', color: '#a78bfa', fontSize: '10px', fontWeight: 800 }}>
                                  -{p.discount_percent}% PROMO
                                </span>
                              )}
                            </td>
                            <td>
                              <span style={{ color: 'var(--ds-text-secondary)', fontSize: '13px' }}>{category}</span>
                            </td>
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                                {hasRecipe ? (
                                  <span className="ds-badge ds-badge-success" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                    <Check size={11} /> {p.ingredients_count || ingredients.length} insumo{(p.ingredients_count || ingredients.length) !== 1 ? 's' : ''}
                                  </span>
                                ) : (
                                  <span className="ds-badge ds-badge-neutral" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                    <AlertCircle size={11} /> Sin receta
                                  </span>
                                )}
                                {Number(p.zero_cost_ingredients_count) > 0 && (
                                  <span className="ds-badge ds-badge-warning" style={{ fontSize: '10px' }} title="Contiene insumos cuyo costo aún está en $0">
                                    ⚠️ {p.zero_cost_ingredients_count} en $0
                                  </span>
                                )}
                              </div>
                            </td>
                            <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--ds-text-primary)' }}>
                              {p.has_discount && p.original_price ? (
                                <div>
                                  <span style={{ textDecoration: 'line-through', color: 'var(--ds-text-muted)', fontSize: '11px', marginRight: '5px' }}>
                                    {formatCurrency(p.original_price)}
                                  </span>
                                  <span style={{ color: '#a78bfa' }}>{formatCurrency(price)}</span>
                                </div>
                              ) : (
                                formatCurrency(price)
                              )}
                            </td>
                            <td style={{ textAlign: 'right', fontWeight: 700, color: cost > 0 ? 'var(--ds-warning)' : 'var(--ds-text-muted)' }}>
                              {formatCurrency(cost)}
                            </td>
                            <td style={{ textAlign: 'right', fontWeight: 800, color: profit > 0 ? 'var(--ds-success)' : 'var(--ds-danger)' }}>
                              {formatCurrency(profit)}
                              {p.has_discount && p.regular_profit !== undefined && (
                                <div style={{ fontSize: '10.5px', color: 'var(--ds-text-muted)', fontWeight: 500 }}>
                                  Normal: {formatCurrency(p.regular_profit)}
                                </div>
                              )}
                            </td>
                            <td style={{ textAlign: 'right' }}>
                              <span
                                className={`ds-badge ${
                                  margin >= 50
                                    ? 'ds-badge-success'
                                    : margin >= 30
                                    ? 'ds-badge-warning'
                                    : 'ds-badge-danger'
                                }`}
                                style={{ fontWeight: 700 }}
                              >
                                {margin.toFixed(1)}%
                              </span>
                              {p.has_discount && p.regular_margin !== undefined && (
                                <div style={{ fontSize: '10px', color: 'var(--ds-text-muted)', marginTop: '2px' }}>
                                  Sin promo: {Number(p.regular_margin).toFixed(1)}%
                                </div>
                              )}
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <button
                                type="button"
                                className={`ds-btn ds-btn-xs ${isExpanded ? 'ds-btn-primary' : 'ds-btn-secondary'}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setExpandedProfitId(isExpanded ? null : id);
                                }}
                                title="Ver desglose de insumos y costos"
                              >
                                {isExpanded ? <ChevronDown size={13} /> : <Eye size={13} />}
                                <span>{isExpanded ? 'Ocultar' : 'Detalle'}</span>
                              </button>
                            </td>
                          </tr>

                          {/* FILA EXPANDIBLE: DESGLOSE DE RECETA / INSUMOS */}
                          {isExpanded && (
                            <tr style={{ backgroundColor: 'rgba(0, 0, 0, 0.35)' }}>
                              <td colSpan={8} style={{ padding: '16px 20px', borderLeft: '3px solid var(--ds-primary)' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <Utensils size={16} style={{ color: 'var(--ds-primary)' }} />
                                    <strong style={{ fontSize: '14px', color: 'var(--ds-text-primary)' }}>
                                      Ficha de Insumos & Costos: {title}
                                    </strong>
                                    <span style={{ fontSize: '12px', color: 'var(--ds-text-muted)' }}>
                                      ({ingredients.length} componentes vinculados)
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    className="ds-btn ds-btn-xs ds-btn-secondary"
                                    onClick={() => {
                                      setSelectedRecipeProduct(id);
                                      setActiveTab('recetas');
                                    }}
                                  >
                                    <Edit3 size={13} />
                                    <span>Editar Receta en Gestión</span>
                                  </button>
                                </div>

                                {ingredients.length === 0 ? (
                                  <div style={{ padding: '16px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '6px', textAlign: 'center', color: 'var(--ds-text-secondary)', fontSize: '13px' }}>
                                    Este producto aún no tiene insumos asignados a su receta. Su costo se asume en $0.{' '}
                                    <button
                                      type="button"
                                      className="ds-btn ds-btn-xs ds-btn-primary"
                                      style={{ marginLeft: '10px' }}
                                      onClick={() => {
                                        setSelectedRecipeProduct(id);
                                        setActiveTab('recetas');
                                      }}
                                    >
                                      + Configurar Receta Ahora
                                    </button>
                                  </div>
                                ) : (
                                  <div style={{ background: 'var(--ds-surface)', borderRadius: '6px', overflow: 'hidden', border: '1px solid var(--ds-border-subtle)' }}>
                                    <table className="ds-table" style={{ margin: 0, fontSize: '12px' }}>
                                      <thead>
                                        <tr style={{ background: 'rgba(255, 255, 255, 0.02)' }}>
                                          <th style={{ padding: '8px 12px' }}>Insumo</th>
                                          <th style={{ padding: '8px 12px', textAlign: 'right' }}>Cantidad Dosificada</th>
                                          <th style={{ padding: '8px 12px', textAlign: 'right' }}>Costo Unitario Prom.</th>
                                          <th style={{ padding: '8px 12px', textAlign: 'right' }}>Costo en la Porción</th>
                                          <th style={{ padding: '8px 12px', textAlign: 'right' }}>% del Costo</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {ingredients.map((ing) => {
                                          const subtotal = Number(ing.subtotal_cost) || 0;
                                          const pct = cost > 0 ? ((subtotal / cost) * 100).toFixed(1) : '0.0';
                                          return (
                                            <tr key={ing.id || ing.inventory_id}>
                                              <td style={{ padding: '8px 12px', fontWeight: 600, color: 'var(--ds-text-primary)' }}>
                                                {ing.name}
                                              </td>
                                              <td style={{ padding: '8px 12px', textAlign: 'right', color: 'var(--ds-text-secondary)' }}>
                                                {Number(ing.quantity).toLocaleString('es-CO')} {ing.unit}
                                              </td>
                                              <td style={{ padding: '8px 12px', textAlign: 'right', color: 'var(--ds-text-muted)' }}>
                                                {formatCurrency(ing.average_cost)} / {ing.unit}
                                              </td>
                                              <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 700, color: 'var(--ds-warning)' }}>
                                                {formatCurrency(subtotal)}
                                              </td>
                                              <td style={{ padding: '8px 12px', textAlign: 'right', color: 'var(--ds-text-secondary)' }}>
                                                {pct}%
                                              </td>
                                            </tr>
                                          );
                                        })}
                                      </tbody>
                                      <tfoot>
                                        <tr style={{ background: 'rgba(255, 255, 255, 0.04)', fontWeight: 700, borderTop: '1px solid var(--ds-border-subtle)' }}>
                                          <td style={{ padding: '10px 12px', color: 'var(--ds-text-primary)' }}>
                                            Total Costo Receta:
                                          </td>
                                          <td colSpan={2} style={{ padding: '10px 12px', textAlign: 'right', color: 'var(--ds-text-secondary)' }}>
                                            Precio Venta: <strong>{formatCurrency(price)}</strong> · Ganancia: <strong style={{ color: 'var(--ds-success)' }}>{formatCurrency(profit)}</strong>
                                          </td>
                                          <td style={{ padding: '10px 12px', textAlign: 'right', color: 'var(--ds-warning)', fontSize: '13px' }}>
                                            {formatCurrency(cost)}
                                          </td>
                                          <td style={{ padding: '10px 12px', textAlign: 'right' }}>
                                            <span className={`ds-badge ${margin >= 50 ? 'ds-badge-success' : margin >= 30 ? 'ds-badge-warning' : 'ds-badge-danger'}`}>
                                              {margin.toFixed(1)}% Margen
                                            </span>
                                          </td>
                                        </tr>
                                      </tfoot>
                                    </table>
                                    {(() => {
                                      const simVal = simulatedPrices[id] !== undefined ? Number(simulatedPrices[id]) : price;
                                      const simProfit = simVal - cost;
                                      const simMargin = simVal > 0 ? ((simProfit / simVal) * 100).toFixed(1) : '0.0';
                                      return (
                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', padding: '10px 14px', background: 'rgba(124, 58, 237, 0.08)', borderTop: '1px solid var(--ds-border-subtle)', fontSize: '12px' }}>
                                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                            <Calculator size={15} color="#a78bfa" />
                                            <strong>Simulador de Precio / Promo:</strong>
                                            <CopMoneyInput
                                              className="ds-input ds-input-sm"
                                              wrapperStyle={{ width: '132px' }}
                                              style={{ fontWeight: 800 }}
                                              value={simulatedPrices[id] !== undefined ? simulatedPrices[id] : price}
                                              onValueChange={(raw) => setSimulatedPrices((prev) => ({ ...prev, [id]: raw }))}
                                            />
                                            <button
                                              type="button"
                                              className="ds-btn ds-btn-xs ds-btn-secondary"
                                              onClick={() => setSimulatedPrices((prev) => ({ ...prev, [id]: Math.round(price * 0.9) }))}
                                            >
                                              -10%
                                            </button>
                                            <button
                                              type="button"
                                              className="ds-btn ds-btn-xs ds-btn-secondary"
                                              onClick={() => setSimulatedPrices((prev) => ({ ...prev, [id]: price + 2000 }))}
                                            >
                                              +$2.000
                                            </button>
                                          </div>
                                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                            <span>Ganancia simulada: <strong style={{ color: simProfit >= 0 ? '#10b981' : '#ef4444' }}>{formatCurrency(simProfit)}</strong></span>
                                            <span className={`ds-badge ${Number(simMargin) >= 50 ? 'ds-badge-success' : Number(simMargin) >= 30 ? 'ds-badge-warning' : 'ds-badge-danger'}`}>
                                              {simMargin}% Margen
                                            </span>
                                          </div>
                                        </div>
                                      );
                                    })()}
                                  </div>
                                )}
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* PESTAÑA 8: PRODUCCIÓN INTERNA & SUB-RECETAS 🍳 */}
      {/* ========================================================================= */}
      {activeTab === 'produccion' && (
        <div className="space-y-6">
          <div className="inventory-toolbar">
            <div>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '700', color: 'var(--ds-text-primary)' }}>
                🍳 Sub-recetas & Producción de Cocina
              </h3>
              <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: 'var(--ds-text-secondary)' }}>
                Fórmulas de preparaciones internas (salsas, carnes de hamburguesa, aderezos). Al producir un lote, se descuentan las materias primas y se recalcula el costo promedio.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                onClick={() => {
                  const prep = insumos.find(i => i.is_prepared) || insumos[0];
                  if (prep) handleOpenSubrecipeModal(prep);
                  else showToast('Crea primero un insumo marcado como elaboración interna', 'error');
                }}
                className="ds-btn ds-btn-secondary"
              >
                <Plus size={16} /> Configurar Sub-receta
              </button>
              <button
                type="button"
                onClick={() => {
                  const prep = insumos.find(i => i.is_prepared) || insumos[0];
                  if (prep) handleOpenProduceModal(prep);
                  else showToast('Crea primero un insumo marcado como elaboración interna', 'error');
                }}
                className="ds-btn ds-btn-primary"
                style={{ background: 'var(--ds-primary)', borderColor: 'var(--ds-primary)', color: '#FFFFFF', fontWeight: '800' }}
              >
                <ChefHat size={16} /> Producir Lote de Cocina
              </button>
            </div>
          </div>

          {/* Tarjetas de Insumos Elaborados */}
          <div>
            <h4 style={{ fontSize: '14px', fontWeight: '700', color: 'var(--ds-text-primary)', marginBottom: '12px' }}>
              Fichas Técnicas de Preparados ({subrecipesGrouped.length})
            </h4>

            {subrecipesGrouped.length === 0 ? (
              <div className="ds-card" style={{ padding: '32px', textAlign: 'center', color: 'var(--ds-text-secondary)' }}>
                <ChefHat size={36} style={{ margin: '0 auto 12px auto', opacity: 0.4 }} />
                <p style={{ fontWeight: '600', fontSize: '15px' }}>No hay sub-recetas configuradas aún</p>
                <p style={{ fontSize: '13px', color: 'var(--ds-text-muted)', maxWidth: '480px', margin: '0 auto 16px auto' }}>
                  Crea un insumo (ej: "Salsa de la Casa" o "Carne Molida Burguer 150g"), márcalo como elaboración interna y añade sus ingredientes base.
                </p>
                <button
                  type="button"
                  onClick={() => handleOpenInsumo()}
                  className="ds-btn ds-btn-primary ds-btn-sm"
                >
                  <Plus size={14} /> Crear Insumo Preparado
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {subrecipesGrouped.map((group) => (
                  <div key={group.target_inventory_id} className="ds-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '16px' }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                        <div>
                          <span className="ds-badge ds-badge-info" style={{ fontSize: '10px', textTransform: 'uppercase', marginBottom: '4px', display: 'inline-block' }}>
                            🍳 Elaboración Propia
                          </span>
                          <h4 style={{ fontSize: '16px', fontWeight: '800', margin: 0, color: 'var(--ds-text-primary)' }}>
                            {group.target_name}
                          </h4>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <span style={{ fontSize: '11px', color: 'var(--ds-text-muted)', display: 'block' }}>Stock Actual</span>
                          <strong style={{ fontSize: '15px', color: 'var(--ds-text-primary)' }}>
                            {Number(group.target_stock).toLocaleString('es-CO')} {group.target_unit}
                          </strong>
                        </div>
                      </div>

                      <div style={{ background: 'var(--ds-bg-elevated)', borderRadius: '8px', padding: '8px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                        <span style={{ fontSize: '12px', color: 'var(--ds-text-secondary)' }}>Costo Unitario Teórico:</span>
                        <strong style={{ fontSize: '14px', color: 'var(--ds-primary)' }}>
                          {formatCurrency(group.theoretical_unit_cost)} / {group.target_unit}
                        </strong>
                      </div>

                      <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--ds-text-muted)', textTransform: 'uppercase', marginBottom: '6px' }}>
                        Ingredientes requeridos por 1 {group.target_unit}:
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '16px' }}>
                        {group.ingredients.map((ing) => (
                          <div key={ing.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 8px', background: 'rgba(255,255,255,0.02)', borderRadius: '6px', fontSize: '12px' }}>
                            <div>
                              <strong style={{ color: 'var(--ds-text-primary)' }}>{ing.ingredient_name}</strong>
                              <span style={{ color: 'var(--ds-text-muted)', marginLeft: '6px' }}>
                                ({ing.quantity} {ing.ingredient_unit})
                              </span>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span style={{ color: 'var(--ds-text-secondary)' }}>{formatCurrency(ing.ingredient_subtotal)}</span>
                              <button
                                type="button"
                                onClick={() => handleDeleteSubrecipe(ing.id)}
                                className="ds-text-muted hover:ds-text-danger"
                                style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '2px' }}
                                title="Retirar ingrediente"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '8px', borderTop: '1px solid var(--ds-border)', paddingTop: '12px' }}>
                      <button
                        type="button"
                        onClick={() => handleOpenSubrecipeModal({ id: group.target_inventory_id, name: group.target_name })}
                        className="ds-btn ds-btn-secondary ds-btn-sm"
                        style={{ flex: 1 }}
                      >
                        <Plus size={14} /> + Ingrediente
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenProduceModal({ id: group.target_inventory_id, name: group.target_name, unit: group.target_unit })}
                        className="ds-btn ds-btn-primary ds-btn-sm"
                        style={{ flex: 1.2, background: '#16a34a', borderColor: '#16a34a' }}
                      >
                        <ChefHat size={14} /> Producir Lote
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Historial de Lotes Producidos */}
          <div className="ds-card" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h4 style={{ fontSize: '15px', fontWeight: '700', margin: 0, color: 'var(--ds-text-primary)' }}>
                📜 Historial de Lotes Elaborados en Cocina ({productionBatches.length})
              </h4>
              <button
                type="button"
                onClick={() => exportToCSV('Lotes_Produccion_DistritoBG', productionBatches)}
                className="ds-btn ds-btn-secondary ds-btn-sm"
              >
                <Download size={14} /> Exportar CSV
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="ds-table w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-neutral-700/50 text-xs uppercase ds-text-muted">
                    <th className="py-2.5 px-3">Lote #</th>
                    <th className="py-2.5 px-3">Fecha y Hora</th>
                    <th className="py-2.5 px-3">Preparación</th>
                    <th className="py-2.5 px-3 text-right">Cantidad Producida</th>
                    <th className="py-2.5 px-3 text-right">Costo Unitario</th>
                    <th className="py-2.5 px-3 text-right">Costo Total Lote</th>
                    <th className="py-2.5 px-3">Responsable</th>
                    <th className="py-2.5 px-3">Notas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800 text-sm">
                  {productionBatches.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center ds-text-muted">
                        No hay registros de lotes producidos aún.
                      </td>
                    </tr>
                  ) : (
                    productionBatches.map((b) => (
                      <tr key={b.id} className="hover:bg-neutral-800/40">
                        <td className="py-2.5 px-3 font-mono font-bold text-neutral-400">#{b.id}</td>
                        <td className="py-2.5 px-3 text-xs ds-text-muted">{formatDateTime(b.created_at)}</td>
                        <td className="py-2.5 px-3 font-bold text-neutral-200">{b.target_name}</td>
                        <td className="py-2.5 px-3 text-right font-black" style={{ color: 'var(--ds-success)' }}>
                          +{Number(b.quantity_produced).toLocaleString('es-CO')} {b.target_unit}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-neutral-300">
                          {formatCurrency(b.unit_cost)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold" style={{ color: 'var(--ds-warning)' }}>
                          {formatCurrency(b.total_cost)}
                        </td>
                        <td className="py-2.5 px-3 text-xs ds-text-secondary">{b.produced_by || 'Cocina'}</td>
                        <td className="py-2.5 px-3 text-xs ds-text-muted">{b.notes || '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* PESTAÑA: PLANIFICADOR DE PRODUCCIÓN & REQUERIMIENTOS DE COMPRAS (MRP) 🎯 */}
      {/* ========================================================================= */}
      {activeTab === 'plan_produccion' && (
        <div className="space-y-6">
          {/* TOOLBAR SUPERIOR */}
          <div className="inventory-toolbar" style={{ flexWrap: 'wrap', gap: '16px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '20px' }}>🎯</span>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: 'var(--ds-text-primary)' }}>
                  Planificador de Producción & Requerimientos de Insumos
                </h3>
                {planSaving ? (
                  <span className="ds-badge" style={{ background: 'rgba(234, 179, 8, 0.15)', color: '#ca8a04', border: '1px solid rgba(234, 179, 8, 0.3)', display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '11px', fontWeight: '700' }}>
                    <RefreshCw size={11} className="animate-spin" /> Guardando en Neon...
                  </span>
                ) : (
                  <span className="ds-badge" style={{ background: 'rgba(22, 163, 74, 0.1)', color: '#16a34a', border: '1px solid rgba(22, 163, 74, 0.25)', display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '11px', fontWeight: '700' }}>
                    <CheckCircle2 size={12} /> Guardado 100% en Base de Datos {planLastSaved ? `(${planLastSaved.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })})` : ''}
                  </span>
                )}
              </div>
              <p style={{ margin: '6px 0 0 0', fontSize: '13px', color: 'var(--ds-text-secondary)', maxWidth: '850px' }}>
                Configura cuánta producción deseas mantener lista (ej: 100 salchipapas, 100 hamburguesas, 50 perros). El sistema analiza las recetas técnicas y tu inventario actual en tiempo real para decirte con precisión quirúrgica qué insumos debes comprar, las cantidades faltantes y el presupuesto estimado.
              </p>
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                type="button"
                onClick={() => {
                  loadInsumos();
                  loadRecipes();
                  loadSubrecipes();
                  loadProductionPlan();
                  loadFinancialSummary();
                  showToast('Stock, plan y sobres financieros actualizados desde Neon');
                }}
                className="ds-btn ds-btn-secondary ds-btn-sm"
                title="Sincronizar stock actual, metas y resumen financiero con la base de datos"
              >
                <RefreshCw size={14} /> Recargar Stock y Plan
              </button>

              <button
                type="button"
                onClick={handlePrintPlanShoppingList}
                disabled={planAnalysis.insumosList.length === 0}
                className="ds-btn ds-btn-secondary ds-btn-sm"
                title="Imprimir u obtener PDF de la lista de compras"
              >
                <Printer size={14} /> Imprimir / PDF
              </button>

              {planAnalysis.deficitItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => openPurchaseForItems(planAnalysis.deficitItems.map((it) => ({ id: it.insumo.id, quantity: it.deficit })))}
                  className="ds-btn ds-btn-primary ds-btn-sm"
                  title="Cargar todos los insumos faltantes del plan en una factura multi-insumo"
                >
                  <ShoppingCart size={14} /> Pasar Faltantes a Compra ({planAnalysis.deficitItems.length})
                </button>
              )}

              <button
                type="button"
                onClick={handleCopyPlanWhatsApp}
                disabled={planAnalysis.insumosList.length === 0}
                className="ds-btn ds-btn-primary ds-btn-sm"
                style={{ background: '#16a34a', borderColor: '#16a34a', color: '#fff', fontWeight: '700' }}
                title="Copiar lista de compras formateada para WhatsApp"
              >
                <MessageSquare size={14} /> Copiar para WhatsApp
              </button>

              {planAnalysis.totalPlannedUnits > 0 && (
                <button
                  type="button"
                  onClick={handleClearProductionPlan}
                  className="ds-btn ds-btn-ghost ds-btn-sm"
                  style={{ color: '#ef4444' }}
                  title="Reiniciar todas las metas a 0"
                >
                  <RotateCcw size={14} /> Reiniciar
                </button>
              )}
            </div>
          </div>

          {/* TABLERO FINANCIERO DE SOBRES DIARIOS / SEMANALES & PRESUPUESTO EDITABLE */}
          <ProductionFinancialPlanner
            financialData={financialData}
            loadingFinancial={loadingFinancial}
            selectedDate={financialDate}
            onDateChange={(nextDate) => {
              setFinancialDate(nextDate);
              loadFinancialSummary(nextDate);
            }}
            onReloadFinancial={() => loadFinancialSummary()}
            onSaveBudget={handleSaveFinancialBudget}
            onQuickRegisterExpense={handleQuickRegisterBudgetExpense}
            savingBudget={savingBudget}
            planAnalysis={planAnalysis}
            onApplySuggestedTargets={handleApplySuggestedTargets}
          />

          {/* TARJETAS KPI DE RESUMEN EJECUTIVO */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '14px' }}>
            {/* Meta Total */}
            <div className="ds-card" style={{ padding: '16px', borderLeft: '4px solid #7c3aed' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--ds-text-secondary)' }}>
                  Meta de Producción
                </span>
                <Target size={18} color="#7c3aed" />
              </div>
              <div style={{ fontSize: '24px', fontWeight: '900', color: 'var(--ds-text-primary)' }}>
                {planAnalysis.totalPlannedUnits.toLocaleString('es-CO')} <span style={{ fontSize: '13px', fontWeight: '500' }}>unidades</span>
              </div>
              <div style={{ fontSize: '12px', color: 'var(--ds-text-muted)', marginTop: '4px' }}>
                Distribuido en {planAnalysis.activeProducts.length} {planAnalysis.activeProducts.length === 1 ? 'producto' : 'productos'}
              </div>
            </div>

            {/* Venta Total Proyectada */}
            <div className="ds-card" style={{ padding: '16px', borderLeft: '4px solid #10b981', background: 'rgba(16, 185, 129, 0.04)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--ds-text-secondary)' }}>
                  Venta Total Proyectada
                </span>
                <DollarSign size={18} color="#10b981" />
              </div>
              <div style={{ fontSize: '24px', fontWeight: '900', color: '#10b981' }}>
                {formatCurrency(planAnalysis.totalProjectedRevenue)}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--ds-text-muted)', marginTop: '4px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span>Ganancia bruta est.:</span>
                <strong style={{ color: planAnalysis.projectedGrossProfit >= 0 ? '#10b981' : '#ef4444' }}>
                  {formatCurrency(planAnalysis.projectedGrossProfit)} ({planAnalysis.projectedMarginPct}%)
                </strong>
              </div>
            </div>

            {/* Insumos Involucrados */}
            <div className="ds-card" style={{ padding: '16px', borderLeft: '4px solid #3b82f6' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--ds-text-secondary)' }}>
                  Insumos Necesarios
                </span>
                <Boxes size={18} color="#3b82f6" />
              </div>
              <div style={{ fontSize: '24px', fontWeight: '900', color: 'var(--ds-text-primary)' }}>
                {planAnalysis.insumosList.length} <span style={{ fontSize: '13px', fontWeight: '500' }}>materias primas</span>
              </div>
              <div style={{ fontSize: '12px', color: '#10b981', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <CheckCircle2 size={13} /> {planAnalysis.sufficientItems.length} con stock suficiente ({planAnalysis.coveragePct}%)
              </div>
            </div>

            {/* Insumos Faltantes (Déficit) */}
            <div className="ds-card" style={{
              padding: '16px',
              borderLeft: planAnalysis.deficitItems.length > 0 ? '4px solid #ef4444' : '4px solid #10b981',
              background: planAnalysis.deficitItems.length > 0 ? 'rgba(239, 68, 68, 0.04)' : undefined
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--ds-text-secondary)' }}>
                  Insumos a Comprar
                </span>
                <AlertTriangle size={18} color={planAnalysis.deficitItems.length > 0 ? '#ef4444' : '#10b981'} />
              </div>
              <div style={{ fontSize: '24px', fontWeight: '900', color: planAnalysis.deficitItems.length > 0 ? '#ef4444' : '#10b981' }}>
                {planAnalysis.deficitItems.length} <span style={{ fontSize: '13px', fontWeight: '500' }}>ítems en déficit</span>
              </div>
              <div style={{ fontSize: '12px', color: planAnalysis.deficitItems.length > 0 ? '#ef4444' : '#10b981', marginTop: '4px' }}>
                {planAnalysis.deficitItems.length > 0
                  ? `${planAnalysis.urgentItems.length} urgentes HOY (${formatCurrency(planAnalysis.urgentEstimatedCost)})`
                  : '✓ Stock 100% garantizado'}
              </div>
            </div>

            {/* Presupuesto de Compras */}
            <div className="ds-card" style={{ padding: '16px', borderLeft: '4px solid #f59e0b' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--ds-text-secondary)' }}>
                  Inversión en Compras
                </span>
                <ShoppingCart size={18} color="#f59e0b" />
              </div>
              <div style={{ fontSize: '24px', fontWeight: '900', color: '#f59e0b' }}>
                {formatCurrency(planAnalysis.totalEstimatedCost)}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--ds-text-muted)', marginTop: '4px' }}>
                Presupuesto estimado de reposición
              </div>
            </div>
          </div>

          {/* ALERTA DE PRODUCTOS SIN RECETA SI LOS HAY */}
          {planAnalysis.missingRecipesCount > 0 && (
            <div style={{
              background: 'rgba(245, 158, 11, 0.1)',
              border: '1px solid rgba(245, 158, 11, 0.4)',
              borderRadius: '10px',
              padding: '12px 16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              fontSize: '13px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <AlertCircle size={20} color="#f59e0b" />
                <div>
                  <strong style={{ color: '#d97706' }}>Atención:</strong> Tienes <strong>{planAnalysis.missingRecipesCount}</strong> producto(s) en la meta sin receta técnica configurada.
                  <span style={{ color: 'var(--ds-text-secondary)', marginLeft: '6px' }}>
                    Para que el sistema sepa qué insumos consumen, debes definir sus ingredientes en la pestaña Recetas.
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('recetas')}
                className="ds-btn ds-btn-sm ds-btn-secondary"
                style={{ borderColor: '#f59e0b', color: '#b45309' }}
              >
                <Utensils size={14} /> Ir a Recetas
              </button>
            </div>
          )}

          {/* CONTENEDOR EN 2 COLUMNAS */}
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(330px, 420px) 1fr', gap: '20px', alignItems: 'start' }}>
            
            {/* COLUMNA IZQUIERDA: CONFIGURADOR DE METAS */}
            <div className="ds-card" style={{ padding: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <h4 style={{ margin: 0, fontSize: '15px', fontWeight: '800', color: 'var(--ds-text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <ChefHat size={16} color="var(--ds-primary)" /> 1. Metas por Producto
                  </h4>
                  {financialData?.budget && (
                    <div style={{ display: 'inline-flex', background: 'var(--ds-surface-secondary, rgba(255,255,255,0.05))', padding: '2px', borderRadius: '7px', border: '1px solid var(--ds-border-color)' }}>
                      <button
                        type="button"
                        disabled={savingBudget}
                        onClick={() => !planAnalysis.isDailyPlan && handleSaveFinancialBudget({ ...financialData.budget, horizon: 'DIARIO' })}
                        className="ds-btn ds-btn-sm"
                        style={{
                          background: planAnalysis.isDailyPlan ? '#7c3aed' : 'transparent',
                          color: planAnalysis.isDailyPlan ? '#fff' : 'var(--ds-text-secondary)',
                          border: 'none',
                          fontSize: '11px',
                          fontWeight: '700',
                          padding: '2px 8px'
                        }}
                        title="Planear ventas e insumos para 1 día abierto (compara contra 1 día de gastos prorrateados)"
                      >
                        Diario
                      </button>
                      <button
                        type="button"
                        disabled={savingBudget}
                        onClick={() => planAnalysis.isDailyPlan && handleSaveFinancialBudget({ ...financialData.budget, horizon: 'SEMANAL' })}
                        className="ds-btn ds-btn-sm"
                        style={{
                          background: !planAnalysis.isDailyPlan ? '#7c3aed' : 'transparent',
                          color: !planAnalysis.isDailyPlan ? '#fff' : 'var(--ds-text-secondary)',
                          border: 'none',
                          fontSize: '11px',
                          fontWeight: '700',
                          padding: '2px 8px'
                        }}
                        title="Planear ventas e insumos para toda la semana operativa"
                      >
                        Semanal
                      </button>
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={handleApplySuggestedTargets}
                    className="ds-btn ds-btn-secondary ds-btn-sm"
                    style={{ fontSize: '11px', padding: '3px 8px', borderColor: '#7c3aed', color: '#7c3aed', fontWeight: '700' }}
                    title="Autocompletar metas según el promedio real vendido en las últimas 4 semanas"
                  >
                    <Sparkles size={12} /> Sugerir (4 sem.)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetCommonPreset(50)}
                    className="ds-btn ds-btn-ghost ds-btn-sm"
                    style={{ fontSize: '11px', padding: '3px 6px' }}
                    title="Poner meta de 50 a productos con receta"
                  >
                    +50 a c/u
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetCommonPreset(100)}
                    className="ds-btn ds-btn-ghost ds-btn-sm"
                    style={{ fontSize: '11px', padding: '3px 6px' }}
                    title="Poner meta de 100 a productos con receta"
                  >
                    +100 a c/u
                  </button>
                </div>
              </div>

              {/* Filtros de Productos */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '14px' }}>
                <div style={{ position: 'relative' }}>
                  <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--ds-text-muted)' }} />
                  <input
                    type="text"
                    className="ds-input ds-input-sm"
                    style={{ paddingLeft: '32px' }}
                    placeholder="Buscar producto (ej: salchipapa, burguer)..."
                    value={planSearch}
                    onChange={(e) => setPlanSearch(e.target.value)}
                  />
                  {planSearch && (
                    <button
                      type="button"
                      onClick={() => setPlanSearch('')}
                      style={{ position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--ds-text-muted)' }}
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <select
                    className="ds-select ds-select-sm"
                    value={planCategoryFilter}
                    onChange={(e) => setPlanCategoryFilter(e.target.value)}
                    style={{ flex: 1 }}
                  >
                    <option value="ALL">Todas las categorías ({products.length})</option>
                    {planProductCategories.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>

                  <label style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '12px', cursor: 'pointer', color: 'var(--ds-text-secondary)', userSelect: 'none', whiteSpace: 'nowrap' }}>
                    <input
                      type="checkbox"
                      checked={planOnlyActiveTargets}
                      onChange={(e) => setPlanOnlyActiveTargets(e.target.checked)}
                      style={{ cursor: 'pointer' }}
                    />
                    Solo activos ({planAnalysis.activeProducts.length})
                  </label>
                </div>
              </div>

              {/* Lista de Productos con inputs */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '680px', overflowY: 'auto', paddingRight: '4px' }}>
                {filteredPlanProducts.length === 0 ? (
                  <div style={{ padding: '24px', textAlign: 'center', color: 'var(--ds-text-muted)', fontSize: '13px' }}>
                    No se encontraron productos con los filtros aplicados.
                  </div>
                ) : (
                  filteredPlanProducts.map((p) => {
                    const target = Number(productionPlan[p.id] || productionPlan[String(p.id)]) || 0;
                    const prodRecipes = getEffectiveProductRecipes(p.id);
                    const hasRecipe = prodRecipes.length > 0;
                    const isConfigured = target > 0;
                    const soldInPeriod = planAnalysis.isDailyPlan
                      ? Number(financialData?.envelopes?.day?.sold_by_product?.[String(p.id)] || 0)
                      : Number(financialData?.envelopes?.week?.sold_by_product?.[String(p.id)] || 0);
                    const remainingToSell = Math.max(0, target - soldInPeriod);

                    // Cuánto alcanza con stock actual
                    let maxWithStock = 0;
                    let bottleNeck = null;
                    if (hasRecipe) {
                      let minVal = null;
                      prodRecipes.forEach((r) => {
                        const q = Number(r.quantity) || 0;
                        if (q > 0) {
                          const ins = insumosMap[String(r.inventory_id)];
                          const stk = ins ? Math.max(0, Number(ins.stock) || 0) : 0;
                          const possible = Math.floor(stk / q);
                          if (minVal === null || possible < minVal) {
                            minVal = possible;
                            bottleNeck = ins ? ins.name : r.inventory_title;
                          }
                        }
                      });
                      maxWithStock = minVal !== null ? minVal : 0;
                    }

                    return (
                      <div
                        key={p.id}
                        style={{
                          border: isConfigured ? '1.5px solid #7c3aed' : '1px solid var(--ds-border-color)',
                          borderRadius: '10px',
                          padding: '12px',
                          background: isConfigured ? 'rgba(124, 58, 237, 0.04)' : 'var(--ds-surface-secondary, rgba(255,255,255,0.02))',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                              <strong style={{ fontSize: '14px', color: 'var(--ds-text-primary)' }}>
                                {p.title || p.name}
                              </strong>
                              {p.category && (
                                <span style={{
                                  fontSize: '10px',
                                  padding: '1px 6px',
                                  borderRadius: '6px',
                                  background: 'var(--ds-surface-tertiary, rgba(255,255,255,0.08))',
                                  color: 'var(--ds-text-secondary)',
                                  fontWeight: '600'
                                }}>
                                  {p.category}
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: '12px', color: 'var(--ds-text-muted)', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              <span>Precio venta: <span style={{ color: 'var(--ds-text-secondary)', fontWeight: '600' }}>{formatCurrency(p.price)}</span></span>
                              {target > 0 && (
                                <span style={{ color: '#10b981', fontWeight: '800', background: 'rgba(16, 185, 129, 0.1)', padding: '1px 6px', borderRadius: '4px' }}>
                                  • Venta est.: {formatCurrency(target * (Number(p.price) || 0))}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Badge de Receta */}
                          {hasRecipe ? (
                            <span style={{ fontSize: '11px', color: '#10b981', background: 'rgba(16, 185, 129, 0.1)', padding: '2px 6px', borderRadius: '4px', fontWeight: '600', whiteSpace: 'nowrap' }} title={`${prodRecipes.length} ingredientes en ficha técnica`}>
                              ✓ {prodRecipes.length} ingr.
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedRecipeProduct(p.id);
                                setActiveTab('recetas');
                              }}
                              className="ds-btn ds-btn-ghost ds-btn-sm"
                              style={{ color: '#f59e0b', fontSize: '11px', padding: '2px 6px' }}
                              title="Configurar ingredientes en Recetas"
                            >
                              ⚠️ Sin receta
                            </button>
                          )}
                        </div>

                        {/* Capacidad con stock actual + Progreso vendido */}
                        {hasRecipe && (
                          <div style={{ fontSize: '11.5px', marginTop: '6px', color: maxWithStock >= (target || 1) ? '#10b981' : '#f59e0b', display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                            <span>Stock actual rinde para: <strong>{maxWithStock} uds</strong></span>
                            {bottleNeck && maxWithStock < 100 && (
                              <span style={{ color: 'var(--ds-text-muted)' }}> (Limitante: {bottleNeck})</span>
                            )}
                          </div>
                        )}
                        {(isConfigured || soldInPeriod > 0) && (
                          <div style={{ fontSize: '11px', marginTop: '4px', color: 'var(--ds-text-secondary)', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <span>
                              Vendidas {planAnalysis.isDailyPlan ? 'hoy' : 'esta sem.'}:{' '}
                              <strong style={{ color: '#3b82f6' }}>{soldInPeriod} uds</strong>
                            </span>
                            {isConfigured && (
                              <span>
                                • Por vender: <strong>{remainingToSell} uds</strong>
                              </span>
                            )}
                          </div>
                        )}

                        {/* Input y botones de Meta */}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '10px', gap: '8px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '12px', fontWeight: '700', color: isConfigured ? '#7c3aed' : 'var(--ds-text-secondary)' }}>
                            Meta a producir:
                          </span>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <button
                              type="button"
                              onClick={() => handleIncrementProductTarget(p.id, -10)}
                              className="ds-btn ds-btn-secondary ds-btn-sm"
                              style={{ padding: '2px 6px', minWidth: '28px', height: '28px', fontSize: '11px' }}
                              title="Restar 10"
                            >
                              -10
                            </button>
                            <button
                              type="button"
                              onClick={() => handleIncrementProductTarget(p.id, -1)}
                              className="ds-btn ds-btn-secondary ds-btn-sm"
                              style={{ padding: '2px 6px', minWidth: '26px', height: '28px' }}
                              title="Restar 1"
                            >
                              -1
                            </button>

                            <input
                              type="number"
                              min="0"
                              value={target === 0 ? '' : target}
                              placeholder="0"
                              onChange={(e) => handleUpdateProductTarget(p.id, e.target.value)}
                              className="ds-input ds-input-sm"
                              style={{ width: '64px', textAlign: 'center', fontWeight: '800', height: '28px', padding: '2px 4px' }}
                            />

                            <button
                              type="button"
                              onClick={() => handleIncrementProductTarget(p.id, 1)}
                              className="ds-btn ds-btn-secondary ds-btn-sm"
                              style={{ padding: '2px 6px', minWidth: '26px', height: '28px' }}
                              title="Sumar 1"
                            >
                              +1
                            </button>
                            <button
                              type="button"
                              onClick={() => handleIncrementProductTarget(p.id, 10)}
                              className="ds-btn ds-btn-secondary ds-btn-sm"
                              style={{ padding: '2px 6px', minWidth: '28px', height: '28px', fontSize: '11px' }}
                              title="Sumar 10"
                            >
                              +10
                            </button>

                            <button
                              type="button"
                              onClick={() => handleUpdateProductTarget(p.id, target === 100 ? 50 : 100)}
                              className="ds-btn ds-btn-ghost ds-btn-sm"
                              style={{ padding: '2px 6px', fontSize: '11px', height: '28px', fontWeight: '700', color: 'var(--ds-primary)' }}
                              title="Meta rápida 100"
                            >
                              {target === 100 ? '50' : '100'}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* COLUMNA DERECHA: RESULTADOS DEL PLAN Y LISTA DE COMPRAS */}
            <div className="ds-card" style={{ padding: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
                <div>
                  <h4 style={{ margin: 0, fontSize: '15px', fontWeight: '800', color: 'var(--ds-text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <ShoppingCart size={16} color="#10b981" /> 2. Insumos Requeridos & Lista de Compras
                  </h4>
                  <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: 'var(--ds-text-muted)' }}>
                    Explosión de materias primas según las recetas de los productos configurados.
                  </p>
                </div>

                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', cursor: 'pointer', color: 'var(--ds-text-secondary)', userSelect: 'none' }} title="Si está activo, desglosa salsas y carnes preparadas en sus ingredientes crudos">
                  <input
                    type="checkbox"
                    checked={expandSubrecipesInPlan}
                    onChange={(e) => setExpandSubrecipesInPlan(e.target.checked)}
                    style={{ cursor: 'pointer' }}
                  />
                  <span>Desglosar sub-recetas (carnes/salsas)</span>
                </label>
              </div>

              {/* Pestañas de Filtrado de Insumos & Buscador */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '14px' }}>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => setPlanInsumoFilter('URGENT')}
                    className={`ds-btn ds-btn-sm ${planInsumoFilter === 'URGENT' ? 'ds-btn-primary' : 'ds-btn-secondary'}`}
                    style={planInsumoFilter === 'URGENT' ? { background: '#dc2626', borderColor: '#dc2626', color: '#fff' } : {}}
                    title="Insumos que se agotan en menos de 1 día de operación o están en 0"
                  >
                    🔴 Comprar HOY ({planAnalysis.urgentItems.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlanInsumoFilter('DEFICIT')}
                    className={`ds-btn ds-btn-sm ${planInsumoFilter === 'DEFICIT' ? 'ds-btn-primary' : 'ds-btn-secondary'}`}
                    style={planInsumoFilter === 'DEFICIT' ? { background: '#ef4444', borderColor: '#ef4444', color: '#fff' } : {}}
                  >
                    <AlertTriangle size={13} /> Faltantes Semana ({planAnalysis.deficitItems.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlanInsumoFilter('SUFFICIENT')}
                    className={`ds-btn ds-btn-sm ${planInsumoFilter === 'SUFFICIENT' ? 'ds-btn-primary' : 'ds-btn-secondary'}`}
                  >
                    <CheckCircle2 size={13} /> Con Stock ({planAnalysis.sufficientItems.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlanInsumoFilter('ALL')}
                    className={`ds-btn ds-btn-sm ${planInsumoFilter === 'ALL' ? 'ds-btn-primary' : 'ds-btn-secondary'}`}
                  >
                    Todos ({planAnalysis.insumosList.length})
                  </button>
                </div>

                <div style={{ position: 'relative', minWidth: '200px' }}>
                  <Search size={14} style={{ position: 'absolute', left: '8px', top: '50%', transform: 'translateY(-50%)', color: 'var(--ds-text-muted)' }} />
                  <input
                    type="text"
                    className="ds-input ds-input-sm"
                    style={{ paddingLeft: '28px' }}
                    placeholder="Filtrar insumo..."
                    value={planInsumoSearch}
                    onChange={(e) => setPlanInsumoSearch(e.target.value)}
                  />
                </div>
              </div>

              {/* Tabla de Insumos */}
              {planAnalysis.insumosList.length === 0 ? (
                <div style={{ padding: '48px 24px', textAlign: 'center', color: 'var(--ds-text-secondary)' }}>
                  <Calculator size={42} style={{ margin: '0 auto 12px auto', opacity: 0.35 }} />
                  <h5 style={{ margin: '0 0 6px 0', fontSize: '16px', fontWeight: '700', color: 'var(--ds-text-primary)' }}>
                    Configura tu meta de producción a la izquierda
                  </h5>
                  <p style={{ margin: '0 auto', fontSize: '13px', color: 'var(--ds-text-muted)', maxWidth: '420px' }}>
                    Ingresa cuántas hamburguesas, salchipapas o perros quieres tener listos (ej: 100, 100, 50). Aquí verás al instante la lista de compras exacta con cantidades y costos.
                  </p>
                </div>
              ) : filteredPlanInsumos.length === 0 ? (
                <div style={{ padding: '36px', textAlign: 'center', color: 'var(--ds-text-muted)', fontSize: '13px' }}>
                  {planInsumoFilter === 'DEFICIT'
                    ? '🎉 ¡Excelente! No tienes insumos en déficit en este filtro. Tu inventario actual cubre la producción requerida.'
                    : 'No hay insumos que coincidan con la búsqueda.'}
                </div>
              ) : (
                <div style={{ overflowX: 'auto', border: '1px solid var(--ds-border-color)', borderRadius: '8px' }}>
                  <table className="ds-table" style={{ width: '100%', fontSize: '12.5px', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ background: 'var(--ds-surface-secondary, rgba(255,255,255,0.03))', borderBottom: '1px solid var(--ds-border-color)' }}>
                        <th style={{ padding: '10px 12px', textAlign: 'left' }}>Insumo / Materia Prima</th>
                        <th style={{ padding: '10px 12px', textAlign: 'right' }}>Stock Actual</th>
                        <th style={{ padding: '10px 12px', textAlign: 'right' }}>Requerido</th>
                        <th style={{ padding: '10px 12px', textAlign: 'right' }}>Balance</th>
                        <th style={{ padding: '10px 12px', textAlign: 'right' }}>A Comprar</th>
                        <th style={{ padding: '10px 12px', textAlign: 'right' }}>Costo Est.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredPlanInsumos.map((it) => {
                        const stockFmt = it.currentStock % 1 === 0 ? it.currentStock : it.currentStock.toFixed(2);
                        const reqFmt = it.requiredQty % 1 === 0 ? it.requiredQty : it.requiredQty.toFixed(2);
                        const deficitFmt = it.deficit % 1 === 0 ? it.deficit : it.deficit.toFixed(2);

                        return (
                          <tr
                            key={it.insumo.id || it.insumo.name}
                            style={{
                              borderBottom: '1px solid var(--ds-border-color)',
                              background: it.isDeficit ? 'rgba(239, 68, 68, 0.03)' : undefined
                            }}
                          >
                            <td style={{ padding: '10px 12px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                <span style={{ fontWeight: '700', color: 'var(--ds-text-primary)' }}>
                                  {it.insumo.name}
                                </span>
                                {it.urgency === 'CRITICAL' ? (
                                  <span style={{ fontSize: '10px', fontWeight: '800', padding: '1px 6px', borderRadius: '999px', background: 'rgba(220, 38, 38, 0.14)', color: '#dc2626', border: '1px solid rgba(220, 38, 38, 0.35)' }}>
                                    🔴 Comprar HOY ({it.currentStock <= 0 ? 'Agotado' : `${it.daysCoverage}d`})
                                  </span>
                                ) : it.urgency === 'SOON' ? (
                                  <span style={{ fontSize: '10px', fontWeight: '800', padding: '1px 6px', borderRadius: '999px', background: 'rgba(245, 158, 11, 0.14)', color: '#d97706', border: '1px solid rgba(245, 158, 11, 0.35)' }}>
                                    🟡 Rinde {it.daysCoverage}d (reponer pronto)
                                  </span>
                                ) : (
                                  <span style={{ fontSize: '10px', fontWeight: '700', padding: '1px 6px', borderRadius: '999px', background: 'rgba(16, 185, 129, 0.12)', color: '#059669' }}>
                                    🟢 Cubre todo el plan ({it.daysCoverage}d+)
                                  </span>
                                )}
                              </div>
                              <div style={{ fontSize: '11px', color: 'var(--ds-text-muted)', marginTop: '2px' }}>
                                {it.insumo.category || 'General'}
                                {it.isFromSubrecipe && (
                                  <span style={{ marginLeft: '6px', color: '#8b5cf6', fontWeight: '600' }}>
                                    (de sub-receta: {it.parentName})
                                  </span>
                                )}
                              </div>
                              {/* Desglose de dónde se consume */}
                              <div style={{ fontSize: '10.5px', color: 'var(--ds-text-secondary)', marginTop: '3px' }}>
                                Usado en: {it.usedIn.map((u) => `${u.productTitle} (${u.totalConsumed.toFixed(1)} ${it.insumo.unit})`).join(', ')}
                              </div>
                            </td>

                            <td style={{ padding: '10px 12px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                              <span style={{ fontWeight: '600', color: it.currentStock > 0 ? 'var(--ds-text-primary)' : '#ef4444' }}>
                                {stockFmt} {it.insumo.unit}
                              </span>
                            </td>

                            <td style={{ padding: '10px 12px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                              <span style={{ fontWeight: '700', color: 'var(--ds-text-primary)' }}>
                                {reqFmt} {it.insumo.unit}
                              </span>
                            </td>

                            <td style={{ padding: '10px 12px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                              {it.isDeficit ? (
                                <span style={{ color: '#ef4444', fontWeight: '800', background: 'rgba(239, 68, 68, 0.1)', padding: '2px 6px', borderRadius: '4px' }}>
                                  -{deficitFmt} {it.insumo.unit}
                                </span>
                              ) : (
                                <span style={{ color: '#10b981', fontWeight: '600' }}>
                                  +{((it.currentStock - it.requiredQty) % 1 === 0 ? (it.currentStock - it.requiredQty) : (it.currentStock - it.requiredQty).toFixed(2))} {it.insumo.unit}
                                </span>
                              )}
                            </td>

                            <td style={{ padding: '10px 12px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                              {it.isDeficit ? (
                                <div>
                                  <strong style={{ color: '#ef4444', fontSize: '13px' }}>
                                    {deficitFmt} {it.insumo.unit}
                                  </strong>
                                  {it.purchaseSuggested && (
                                    <div style={{ fontSize: '10.5px', color: 'var(--ds-text-secondary)', fontWeight: '600' }}>
                                      📦 {it.purchaseSuggested}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span style={{ color: '#10b981', fontSize: '11.5px', fontWeight: '600' }}>
                                  ✓ Suficiente
                                </span>
                              )}
                            </td>

                            <td style={{ padding: '10px 12px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                              {it.isDeficit ? (
                                <div>
                                  <strong style={{ color: 'var(--ds-text-primary)' }}>
                                    {formatCurrency(it.estimatedCost)}
                                  </strong>
                                  <div style={{ fontSize: '10.5px', color: 'var(--ds-text-muted)' }}>
                                    {formatCurrency(it.unitCost)} / {it.insumo.unit}
                                  </div>
                                </div>
                              ) : (
                                <span style={{ color: 'var(--ds-text-muted)' }}>$ 0</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr style={{ background: 'var(--ds-surface-secondary, rgba(255,255,255,0.05))', fontWeight: '800', borderTop: '2px solid var(--ds-border-color)' }}>
                        <td colSpan={4} style={{ padding: '12px', textAlign: 'right', color: 'var(--ds-text-primary)' }}>
                          TOTAL ESTIMADO EN COMPRAS FALTANTES:
                        </td>
                        <td colSpan={2} style={{ padding: '12px', textAlign: 'right', color: '#10b981', fontSize: '15px' }}>
                          {formatCurrency(planAnalysis.totalEstimatedCost)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* PESTAÑA 9: RECETAS DE MODIFICADORES & ADICIONES 🥓 */}
      {/* ========================================================================= */}
      {activeTab === 'modificadores' && (
        <div className="space-y-6">
          <div className="inventory-toolbar">
            <div>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '700', color: 'var(--ds-text-primary)' }}>
                🥓 Recetas de Adiciones y Toppings
              </h3>
              <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: 'var(--ds-text-secondary)' }}>
                Vincula adiciones (ej: Tocineta Extra, Doble Queso, Salsa Tártara Extra) a los insumos del inventario para descontar automáticamente el consumo en cada orden.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleOpenModifierModal()}
              className="ds-btn ds-btn-primary"
            >
              <Plus size={16} /> Nueva Adición / Modificador
            </button>
          </div>

          <div className="ds-card" style={{ padding: '20px' }}>
            <div className="overflow-x-auto">
              <table className="ds-table w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-neutral-700/50 text-xs uppercase ds-text-muted">
                    <th className="py-3 px-4">Nombre de la Adición</th>
                    <th className="py-3 px-4">Insumo que Descuenta</th>
                    <th className="py-3 px-4 text-right">Cantidad Descontada</th>
                    <th className="py-3 px-4 text-right">Costo Unit. Insumo</th>
                    <th className="py-3 px-4 text-right">Costo de la Adición</th>
                    <th className="py-3 px-4 text-center">Control de Stock</th>
                    <th className="py-3 px-4 text-center">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800 text-sm">
                  {modifierRecipes.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center ds-text-muted">
                        No hay adiciones configuradas. Haz clic en "+ Nueva Adición" para mapear tus toppings de hamburguesa.
                      </td>
                    </tr>
                  ) : (
                    modifierRecipes.map((mod) => (
                      <tr key={mod.id} className="hover:bg-neutral-800/40">
                        <td className="py-3 px-4 font-bold text-neutral-100">
                          {mod.modifier_name}
                        </td>
                        <td className="py-3 px-4 text-neutral-300">
                          {mod.inventory_name}
                        </td>
                        <td className="py-3 px-4 text-right font-black" style={{ color: 'var(--ds-danger)' }}>
                          -{Number(mod.quantity).toLocaleString('es-CO')} {mod.inventory_unit}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-neutral-400">
                          {formatCurrency(mod.unit_cost)}
                        </td>
                        <td className="py-3 px-4 text-right font-bold" style={{ color: 'var(--ds-warning)' }}>
                          {formatCurrency(mod.modifier_cost)}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className={`ds-badge ${mod.is_controlled ? 'ds-badge-success' : 'ds-badge-neutral'}`}>
                            {mod.is_controlled ? 'Activo' : 'Pausado'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenModifierModal(mod)}
                              className="ds-btn ds-btn-xs ds-btn-secondary"
                              title="Editar adición"
                            >
                              <Edit3 size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteModifierRecipe(mod.id)}
                              className="ds-btn ds-btn-xs ds-btn-secondary hover:ds-btn-danger"
                              title="Eliminar adición"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* PESTAÑA 10: CONTEO FÍSICO RÁPIDO & AUDITORÍA 📋 */}
      {/* ========================================================================= */}
      {activeTab === 'conteo_fisico' && (
        <div className="space-y-6">
          <div className="inventory-toolbar">
            <div>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '700', color: 'var(--ds-text-primary)' }}>
                📋 Toma de Inventario Físico & Conciliación
              </h3>
              <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: 'var(--ds-text-secondary)' }}>
                Ingresa el conteo físico real de cada insumo. El sistema calculará automáticamente las diferencias y el impacto económico para ajustar el Kardex en un solo clic.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              {Object.keys(auditCounts).length > 0 && (
                <span className="ds-badge ds-badge-success" style={{ fontSize: '11px' }} title="Tu borrador se guarda automáticamente en este navegador aunque recargues la página">
                  💾 Borrador auto-guardado ({Object.keys(auditCounts).length})
                </span>
              )}
              {negativeStockCount > 0 && (
                <button
                  type="button"
                  onClick={handleResetAllAuditNegativesToZero}
                  className="ds-btn ds-btn-secondary ds-btn-sm"
                  style={{ color: '#ef4444', borderColor: 'rgba(239,68,68,0.4)' }}
                  title="Poner todos los insumos con stock negativo en 0 para sanearlos"
                >
                  🧹 Negativos a 0 ({negativeStockCount})
                </button>
              )}
              <button
                type="button"
                onClick={handleFillRemainingAuditAsSystem}
                className="ds-btn ds-btn-secondary ds-btn-sm"
                title="Rellenar los insumos que dejaste vacíos con el stock actual del sistema"
              >
                ✓ Rellenar vacíos = sistema
              </button>
              <button
                type="button"
                onClick={handlePrintAuditSheet}
                className="ds-btn ds-btn-secondary"
                title="Generar e imprimir planilla en blanco para que el encargado haga el conteo manual con lápiz"
                style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '700', borderColor: '#7c3aed', color: '#7c3aed' }}
              >
                <Printer size={16} /> Imprimir Planilla (PDF)
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuditCounts({});
                  setAuditNotes('');
                }}
                className="ds-btn ds-btn-secondary"
                disabled={Object.keys(auditCounts).length === 0}
              >
                Limpiar Conteo
              </button>
              <button
                type="button"
                onClick={handleAuditReconcile}
                disabled={busy || Object.keys(auditCounts).length === 0}
                className="ds-btn ds-btn-primary"
                style={{ background: '#16a34a', borderColor: '#16a34a', color: '#fff', fontWeight: '700' }}
              >
                <CheckCircle2 size={16} /> Conciliar y Ajustar Inventario ({Object.keys(auditCounts).length})
              </button>
            </div>
          </div>

          {/* Planilla de Conteo Rápido */}
          <div className="ds-card" style={{ padding: '20px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px', marginBottom: '16px', background: 'var(--ds-bg-elevated)', padding: '12px 16px', borderRadius: '10px' }}>
              <div>
                <span style={{ fontSize: '11px', color: 'var(--ds-text-muted)', textTransform: 'uppercase', fontWeight: '700' }}>Insumos Totales</span>
                <div style={{ fontSize: '18px', fontWeight: '800', color: 'var(--ds-text-primary)' }}>{insumos.length}</div>
              </div>
              <div>
                <span style={{ fontSize: '11px', color: 'var(--ds-text-muted)', textTransform: 'uppercase', fontWeight: '700' }}>Insumos Contados</span>
                <div style={{ fontSize: '18px', fontWeight: '800', color: 'var(--ds-primary)' }}>{Object.keys(auditCounts).length}</div>
              </div>
              <div>
                <span style={{ fontSize: '11px', color: 'var(--ds-text-muted)', textTransform: 'uppercase', fontWeight: '700' }}>Auditor Responsable</span>
                <input
                  type="text"
                  className="ds-input ds-input-sm"
                  style={{ marginTop: '4px' }}
                  value={auditAuditedBy}
                  onChange={(e) => setAuditAuditedBy(e.target.value)}
                  placeholder="Nombre del auditor"
                />
              </div>
              <div>
                <span style={{ fontSize: '11px', color: 'var(--ds-text-muted)', textTransform: 'uppercase', fontWeight: '700' }}>Notas de la Auditoría</span>
                <input
                  type="text"
                  className="ds-input ds-input-sm"
                  style={{ marginTop: '4px' }}
                  value={auditNotes}
                  onChange={(e) => setAuditNotes(e.target.value)}
                  placeholder="Ej: Cierre fin de semana domingo"
                />
              </div>
            </div>

            {/* Barra de Filtros y Búsqueda para Conteo Físico */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '14px', paddingBottom: '12px', borderBottom: '1px solid var(--ds-border-color)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', flex: 1 }}>
                <div style={{ position: 'relative', minWidth: '220px', flex: 1, maxWidth: '340px' }}>
                  <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--ds-text-muted)' }} />
                  <input
                    type="text"
                    className="ds-input ds-input-sm"
                    style={{ paddingLeft: '32px' }}
                    placeholder="Buscar insumo por nombre o SKU..."
                    value={auditSearch}
                    onChange={(e) => setAuditSearch(e.target.value)}
                  />
                  {auditSearch && (
                    <button
                      type="button"
                      onClick={() => setAuditSearch('')}
                      style={{ position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--ds-text-muted)' }}
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                <select
                  className="ds-select ds-select-sm"
                  style={{ width: '180px' }}
                  value={auditCategoryFilter}
                  onChange={(e) => setAuditCategoryFilter(e.target.value)}
                >
                  <option value="ALL">Todas las categorías ({insumos.length})</option>
                  {auditCategories.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>

                <span style={{ fontSize: '12px', color: 'var(--ds-text-muted)' }}>
                  Mostrando {filteredAuditInsumos.length} de {insumos.length} insumos
                </span>

                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px', cursor: 'pointer', fontWeight: 700, color: auditOnlyDiffs ? '#f59e0b' : 'var(--ds-text-secondary)' }}>
                  <input
                    type="checkbox"
                    checked={auditOnlyDiffs}
                    onChange={(e) => setAuditOnlyDiffs(e.target.checked)}
                  />
                  <span>Solo con diferencias / negativos</span>
                </label>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', cursor: 'pointer', color: 'var(--ds-text-secondary)', userSelect: 'none' }} title="Si se desmarca, la planilla impresa saldrá sin el stock del sistema para un conteo 100% a ciegas">
                <input
                  type="checkbox"
                  checked={auditIncludeSystemStock}
                  onChange={(e) => setAuditIncludeSystemStock(e.target.checked)}
                  style={{ cursor: 'pointer' }}
                />
                <span>Incluir stock de sistema en la hoja impresa</span>
              </label>
            </div>

            <div className="overflow-x-auto">
              <table className="ds-table w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-neutral-700/50 text-xs uppercase ds-text-muted">
                    <th className="py-3 px-4">Insumo</th>
                    <th className="py-3 px-4">Categoría</th>
                    <th className="py-3 px-4 text-right">Stock Sistema</th>
                    <th className="py-3 px-4 text-right" style={{ width: '160px' }}>Conteo Físico Real</th>
                    <th className="py-3 px-4 text-right">Diferencia</th>
                    <th className="py-3 px-4 text-right">Costo Unit.</th>
                    <th className="py-3 px-4 text-right">Impacto en $</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800 text-sm">
                  {filteredAuditInsumos.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ padding: '32px', textAlign: 'center', color: 'var(--ds-text-muted)', fontSize: '13px' }}>
                        No se encontraron insumos con los filtros de búsqueda aplicados.
                      </td>
                    </tr>
                  ) : (
                    filteredAuditInsumos.map((item) => {
                    const systemStock = Number(item.stock) || 0;
                    const countVal = auditCounts[item.id];
                    const hasCount = countVal !== undefined && countVal !== '';
                    const countedNum = hasCount ? Number(countVal) : null;
                    const diff = hasCount ? (countedNum - systemStock) : 0;
                    const unitCost = Number(item.average_cost) || Number(item.unit_cost) || 0;
                    const costDiff = diff * unitCost;

                    return (
                      <tr key={item.id} className="hover:bg-neutral-800/40">
                        <td className="py-3 px-4">
                          <strong className="text-neutral-100">{item.name}</strong>
                          {item.is_prepared && (
                            <span className="ds-badge ds-badge-info ml-2" style={{ fontSize: '10px' }}>Cocina</span>
                          )}
                        </td>
                        <td className="py-3 px-4 ds-text-secondary text-xs">{item.category || 'General'}</td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-neutral-300">
                          {systemStock.toLocaleString('es-CO')} {item.unit}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            placeholder={String(systemStock)}
                            className="ds-input ds-input-sm text-right font-black"
                            style={{ width: '120px', display: 'inline-block', background: hasCount ? 'var(--ds-bg-base)' : 'transparent' }}
                            value={countVal ?? ''}
                            onChange={(e) => handleAuditCountChange(item.id, e.target.value)}
                          />
                        </td>
                        <td className="py-3 px-4 text-right font-bold">
                          {!hasCount ? (
                            <span className="text-neutral-500">—</span>
                          ) : diff === 0 ? (
                            <span style={{ color: 'var(--ds-success)' }}>0 (Exacto)</span>
                          ) : (
                            <span style={{ color: diff > 0 ? 'var(--ds-success)' : 'var(--ds-danger)' }}>
                              {diff > 0 ? `+${diff.toLocaleString('es-CO')}` : diff.toLocaleString('es-CO')} {item.unit}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-neutral-400 text-xs">
                          {formatCurrency(unitCost)}
                        </td>
                        <td className="py-3 px-4 text-right font-bold">
                          {!hasCount || diff === 0 ? (
                            <span className="text-neutral-500">—</span>
                          ) : (
                            <span style={{ color: costDiff > 0 ? 'var(--ds-success)' : 'var(--ds-danger)' }}>
                              {costDiff > 0 ? `+${formatCurrency(costDiff)}` : `-${formatCurrency(Math.abs(costDiff))}`}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Historial de Auditorías Anteriores */}
          <div className="ds-card" style={{ padding: '20px' }}>
            <h4 style={{ fontSize: '15px', fontWeight: '700', margin: '0 0 14px 0', color: 'var(--ds-text-primary)' }}>
              📜 Historial de Auditorías y Conciliaciones Anteriores ({auditsList.length})
            </h4>

            <div className="overflow-x-auto">
              <table className="ds-table w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-neutral-700/50 text-xs uppercase ds-text-muted">
                    <th className="py-2.5 px-3">Auditoría #</th>
                    <th className="py-2.5 px-3">Fecha</th>
                    <th className="py-2.5 px-3">Auditor</th>
                    <th className="py-2.5 px-3 text-right">Insumos Auditados</th>
                    <th className="py-2.5 px-3 text-right">Discrepancia Total ($)</th>
                    <th className="py-2.5 px-3">Notas</th>
                    <th className="py-2.5 px-3 text-center">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800 text-sm">
                  {auditsList.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center ds-text-muted">
                        No hay auditorías registradas en el historial.
                      </td>
                    </tr>
                  ) : (
                    auditsList.map((a) => (
                      <tr key={a.id} className="hover:bg-neutral-800/40">
                        <td className="py-2.5 px-3 font-mono font-bold text-neutral-300">#{a.id}</td>
                        <td className="py-2.5 px-3 text-xs ds-text-muted">{formatDateTime(a.audit_date || a.created_at)}</td>
                        <td className="py-2.5 px-3 text-xs font-semibold text-neutral-200">{a.audited_by || 'Admin'}</td>
                        <td className="py-2.5 px-3 text-right font-bold text-neutral-300">{a.items_count}</td>
                        <td className="py-2.5 px-3 text-right font-black" style={{ color: Number(a.total_discrepancy_cost) > 0 ? 'var(--ds-warning)' : 'var(--ds-success)' }}>
                          {formatCurrency(a.total_discrepancy_cost)}
                        </td>
                        <td className="py-2.5 px-3 text-xs ds-text-muted">{a.notes || '—'}</td>
                        <td className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleOpenAuditDetail(a.id)}
                            className="ds-btn ds-btn-xs ds-btn-secondary"
                          >
                            <Eye size={13} /> Ver Detalle
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* PESTAÑA 11: DIRECTORIO DE PROVEEDORES 🏢 */}
      {/* ========================================================================= */}
      {activeTab === 'proveedores' && (
        <div className="space-y-6">
          <div className="inventory-toolbar">
            <div>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '700', color: 'var(--ds-text-primary)' }}>
                🏢 Directorio de Proveedores
              </h3>
              <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: 'var(--ds-text-secondary)' }}>
                Información de contacto, condiciones comerciales, historial de abastecimiento y comunicación directa por WhatsApp.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                onClick={() => exportToCSV('Proveedores_DistritoBG', suppliersList)}
                className="ds-btn ds-btn-secondary"
              >
                <Download size={15} /> Exportar CSV
              </button>
              <button
                type="button"
                onClick={() => handleOpenSupplierModal()}
                className="ds-btn ds-btn-primary"
              >
                <Plus size={16} /> Nuevo Proveedor
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {suppliersList.map((sup) => {
              const phoneClean = (sup.phone || '').replace(/\D/g, '');
              const waLink = phoneClean ? (phoneClean.startsWith('57') ? `https://wa.me/${phoneClean}` : `https://wa.me/57${phoneClean}`) : null;

              return (
                <div key={sup.id || sup.name} className="ds-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '16px' }}>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                      <div>
                        <h4 style={{ fontSize: '16px', fontWeight: '800', margin: 0, color: 'var(--ds-text-primary)' }}>
                          {sup.name}
                        </h4>
                        {sup.category && (
                          <span className="ds-badge ds-badge-neutral" style={{ fontSize: '11px', marginTop: '4px', display: 'inline-block' }}>
                            {sup.category}
                          </span>
                        )}
                      </div>
                      <span className={`ds-badge ${sup.is_active !== false ? 'ds-badge-success' : 'ds-badge-neutral'}`} style={{ fontSize: '10px' }}>
                        {sup.is_active !== false ? 'Activo' : 'Inactivo'}
                      </span>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '13px', color: 'var(--ds-text-secondary)', margin: '12px 0' }}>
                      {sup.contact_name && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <User size={14} color="var(--ds-text-muted)" />
                          <span>Contacto: <strong style={{ color: 'var(--ds-text-primary)' }}>{sup.contact_name}</strong></span>
                        </div>
                      )}
                      {sup.phone && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <Phone size={14} color="var(--ds-text-muted)" />
                          <span>{sup.phone}</span>
                        </div>
                      )}
                      {sup.email && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <Mail size={14} color="var(--ds-text-muted)" />
                          <span>{sup.email}</span>
                        </div>
                      )}
                      {sup.nit && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <FileText size={14} color="var(--ds-text-muted)" />
                          <span>NIT: {sup.nit}</span>
                        </div>
                      )}
                      {sup.payment_terms && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <DollarSign size={14} color="var(--ds-primary)" />
                          <span>Condición: <strong>{sup.payment_terms}</strong></span>
                        </div>
                      )}
                    </div>

                    {/* Estadísticas de Compras */}
                    <div style={{ background: 'var(--ds-bg-elevated)', borderRadius: '8px', padding: '10px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', textAlign: 'center', marginBottom: '14px' }}>
                      <div>
                        <span style={{ fontSize: '10px', textTransform: 'uppercase', color: 'var(--ds-text-muted)', fontWeight: '700' }}>Compras</span>
                        <div style={{ fontSize: '14px', fontWeight: '800', color: 'var(--ds-text-primary)', marginTop: '2px' }}>
                          {sup.purchases_count || 0}
                        </div>
                      </div>
                      <div style={{ borderLeft: '1px solid var(--ds-border)' }}>
                        <span style={{ fontSize: '10px', textTransform: 'uppercase', color: 'var(--ds-text-muted)', fontWeight: '700' }}>Total Comprado</span>
                        <div style={{ fontSize: '14px', fontWeight: '800', color: 'var(--ds-warning)', marginTop: '2px' }}>
                          {formatCurrency(sup.total_spent || 0)}
                        </div>
                      </div>
                    </div>

                    {/* Insumos que suministra + Comparador de Precios */}
                    {Array.isArray(sup.supplied_items) && sup.supplied_items.length > 0 && (
                      <div style={{ marginBottom: '12px' }}>
                        <button
                          type="button"
                          onClick={() => setExpandedSupplierId(expandedSupplierId === sup.id ? null : sup.id)}
                          className="ds-btn ds-btn-secondary ds-btn-xs ds-w-full"
                          style={{ justifyContent: 'space-between', width: '100%', fontSize: '11.5px' }}
                        >
                          <span>📊 Insumos & Precios ({sup.supplied_items.length})</span>
                          <span>{expandedSupplierId === sup.id ? '▲' : '▼'}</span>
                        </button>
                        {expandedSupplierId === sup.id && (
                          <div style={{ marginTop: '8px', border: '1px solid var(--ds-border)', borderRadius: '8px', padding: '8px', display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '210px', overflowY: 'auto', background: 'rgba(0,0,0,0.15)' }}>
                            {sup.supplied_items.map((si) => (
                              <div key={si.inventory_id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11.5px', gap: '8px', borderBottom: '1px dashed var(--ds-border)', paddingBottom: '4px' }}>
                                <div style={{ minWidth: 0 }}>
                                  <strong style={{ display: 'block', color: 'var(--ds-text-primary)' }}>{si.name}</strong>
                                  <span style={{ fontSize: '10.5px', color: 'var(--ds-text-muted)' }}>Últ: {si.last_purchase_date}</span>
                                </div>
                                <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                                  <div style={{ fontWeight: 700, color: 'var(--ds-warning)' }}>
                                    {formatCurrency(si.last_unit_cost)}/{si.unit}
                                  </div>
                                  {si.pct_change !== null && si.pct_change !== 0 && (
                                    <span style={{ fontSize: '10px', fontWeight: 800, color: si.pct_change > 0 ? '#ef4444' : '#10b981' }}>
                                      {si.pct_change > 0 ? `▲ +${si.pct_change}%` : `▼ ${si.pct_change}%`} vs ant.
                                    </span>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '8px', borderTop: '1px solid var(--ds-border)', paddingTop: '12px' }}>
                    {waLink && (
                      <a
                        href={waLink}
                        target="_blank"
                        rel="noreferrer"
                        className="ds-btn ds-btn-sm"
                        style={{ flex: 1, background: '#16a34a', borderColor: '#16a34a', color: '#fff', textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                      >
                        <MessageSquare size={14} /> WhatsApp
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => handleOpenSupplierModal(sup)}
                      className="ds-btn ds-btn-secondary ds-btn-sm"
                      style={{ flex: 1 }}
                    >
                      <Edit3 size={14} /> Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSupplier(sup.id, sup.name)}
                      className="ds-btn ds-btn-secondary ds-btn-sm hover:ds-btn-danger"
                      title="Eliminar o desactivar proveedor"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-VISTA B: VALORACIÓN TOTAL, KPIS MACRO & VARIACIÓN DE PRECIOS 📊 */}
      {/* ========================================================================= */}
      {(activeTab === 'valoracion' || (activeTab === 'rentabilidad' && profitSubView === 'valoracion')) && (
        <div className="space-y-4">
          {/* TARJETAS RESUMEN / KPIS FINANCIEROS */}
          <section className="product-kpi-grid">
            <article>
              <DollarSign size={22} />
              <div>
                <strong>{formatCurrency(valuationData?.summary?.total_valuation || 0)}</strong>
                <span>Valor Total en Bodega</span>
              </div>
            </article>

            <article className={(valuationData?.waste_this_month?.total_waste_cost || 0) > 0 ? 'danger' : ''}>
              <Trash2 size={22} />
              <div>
                <strong>{formatCurrency(valuationData?.waste_this_month?.total_waste_cost || 0)}</strong>
                <span>Mermas / Desperdicios Mes ({Number(valuationData?.waste_this_month?.total_waste_units || 0).toLocaleString('es-CO')} unid)</span>
              </div>
            </article>

            <article className={(valuationData?.summary?.low_stock_count || 0) > 0 ? 'warning' : ''}>
              <Boxes size={22} />
              <div>
                <strong>{valuationData?.summary?.total_items || insumos.length}</strong>
                <span>Insumos ({valuationData?.summary?.low_stock_count || 0} con alerta)</span>
              </div>
            </article>

            <article>
              <ChefHat size={22} />
              <div>
                <strong>{valuationData?.summary?.prepared_items_count || 0}</strong>
                <span>Elaborados en Cocina</span>
              </div>
            </article>
          </section>

          {/* BARRA DE HERRAMIENTAS ESTÁNDAR */}
          <div className="inventory-toolbar">
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <Search size={18} className="ds-text-muted" />
              <input
                type="text"
                value={valuationSearch}
                onChange={(e) => setValuationSearch(e.target.value)}
                placeholder="Buscar por insumo o categoría…"
                className="ds-input ds-search"
              />
              {valuationSearch && (
                <button onClick={() => setValuationSearch('')} className="ds-text-muted hover:ds-text-secondary">
                  <X size={16} />
                </button>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => reloadAll()}
                disabled={busy}
                className="ds-btn ds-btn-secondary ds-btn-sm"
                title="Actualizar datos de valoración"
              >
                <RefreshCw size={14} className={busy ? 'animate-spin' : ''} />
                <span>Actualizar Datos</span>
              </button>
              <button
                type="button"
                onClick={() => exportToCSV('Inventario_DistritoBG_Completo', insumos)}
                className="ds-btn ds-btn-primary ds-btn-sm"
                title="Descargar reporte completo en formato CSV"
              >
                <Download size={14} />
                <span>Exportar Inventario (CSV)</span>
              </button>
            </div>
          </div>

          {/* TABLAS EN FORMATO SISTEMA */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Top Insumos con Mayor Capital Almacenado */}
            <div className="ds-card">
              <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--ds-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h4 style={{ margin: 0, fontSize: '15px', fontWeight: '700', color: 'var(--ds-text-primary)' }}>
                    🏆 Top Insumos con Mayor Capital
                  </h4>
                  <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: 'var(--ds-text-muted)' }}>
                    Insumos de mayor impacto económico almacenados en bodega
                  </p>
                </div>
                <span className="ds-badge ds-badge-primary">
                  {filteredTopValued.length} insumos
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="ds-table">
                  <thead className="ds-text-secondary font-bold uppercase text-xs tracking-wider border-b">
                    <tr>
                      <th className="py-3.5 px-4">Insumo</th>
                      <th className="py-3.5 px-4 text-right">Existencia</th>
                      <th className="py-3.5 px-4 text-right">Costo Promedio</th>
                      <th className="py-3.5 px-4 text-right">Valor Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 font-medium">
                    {filteredTopValued.map((t, idx) => (
                      <tr key={t.id || idx} className="hover: transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--ds-text-muted)', width: '20px' }}>
                              #{idx + 1}
                            </span>
                            <div>
                              <div className="font-bold">{t.name}</div>
                              <div className="text-xs ds-text-muted">{t.unit || 'unidad'}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right font-bold">
                          {Number(t.stock).toLocaleString('es-CO')} {t.unit}
                        </td>
                        <td className="py-3.5 px-4 text-right ds-text-muted">
                          {formatCurrency(t.unit_cost)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-black ds-text-warning">
                          {formatCurrency(t.total_value)}
                        </td>
                      </tr>
                    ))}
                    {!filteredTopValued.length && (
                      <tr>
                        <td colSpan={4} className="py-8 text-center ds-text-muted">
                          No se encontraron insumos valorizados
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Desglose por Categoría */}
            <div className="ds-card">
              <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--ds-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h4 style={{ margin: 0, fontSize: '15px', fontWeight: '700', color: 'var(--ds-text-primary)' }}>
                    🏷️ Valoración por Categoría
                  </h4>
                  <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: 'var(--ds-text-muted)' }}>
                    Distribución de capital e insumos por familia
                  </p>
                </div>
                <span className="ds-badge ds-badge-primary">
                  {filteredCategoriesValued.length} categorías
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="ds-table">
                  <thead className="ds-text-secondary font-bold uppercase text-xs tracking-wider border-b">
                    <tr>
                      <th className="py-3.5 px-4">Categoría</th>
                      <th className="py-3.5 px-4 text-right">Insumos</th>
                      <th className="py-3.5 px-4 text-right">% Bodega</th>
                      <th className="py-3.5 px-4 text-right">Valor Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 font-medium">
                    {filteredCategoriesValued.map((c, idx) => {
                      const totalValuation = Number(valuationData?.summary?.total_valuation || 1);
                      const sharePct = totalValuation > 0 ? ((c.valuation / totalValuation) * 100).toFixed(1) : 0;
                      return (
                        <tr key={c.category || idx} className="hover: transition-colors">
                          <td className="py-3.5 px-4 font-bold">
                            {c.category}
                          </td>
                          <td className="py-3.5 px-4 text-right font-medium ds-text-secondary">
                            {c.items_count}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <span className="ds-badge ds-badge-secondary" style={{ fontSize: '11px' }}>
                              {sharePct}%
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right font-black ds-text-warning">
                            {formatCurrency(c.valuation)}
                          </td>
                        </tr>
                      );
                    })}
                      {!filteredCategoriesValued.length && (
                      <tr>
                        <td colSpan={4} className="py-8 text-center ds-text-muted">
                          No se encontraron categorías valorizadas
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* DETECTOR DE INFLACIÓN / VARIACIÓN DE PRECIOS EN COMPRAS RECIENTES */}
          <div className="ds-card">
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--ds-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <div>
                <h4 style={{ margin: 0, fontSize: '15px', fontWeight: '700', color: 'var(--ds-text-primary)' }}>
                  📈 Variación de Costos de Compra (Inflación / Ahorro por Insumo)
                </h4>
                <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: 'var(--ds-text-muted)' }}>
                  Compara automáticamente el precio pagado en la última factura contra la compra inmediatamente anterior
                </p>
              </div>
              <span className="ds-badge ds-badge-neutral">
                {filteredPriceVariations.length} insumos con cambio de precio
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="ds-table">
                <thead className="ds-text-secondary font-bold uppercase text-xs tracking-wider border-b">
                  <tr>
                    <th className="py-3 px-4">Insumo</th>
                    <th className="py-3 px-4">Último Proveedor</th>
                    <th className="py-3 px-4 text-right">Compra Anterior</th>
                    <th className="py-3 px-4 text-right">Última Compra</th>
                    <th className="py-3 px-4 text-right">Variación</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPriceVariations.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center ds-text-muted">
                        No se detectaron variaciones significativas de precio entre las dos últimas compras de tus insumos.
                      </td>
                    </tr>
                  ) : (
                    filteredPriceVariations.map((v) => (
                      <tr key={v.inventory_id}>
                        <td className="py-3 px-4">
                          <strong>{v.name}</strong>
                          <div className="text-xs ds-text-muted">Última compra: {v.last_purchase_date}</div>
                        </td>
                        <td className="py-3 px-4 text-xs ds-text-secondary">{v.last_supplier}</td>
                        <td className="py-3 px-4 text-right ds-text-muted">
                          {formatCurrency(v.prev_unit_cost)} / {v.unit}
                        </td>
                        <td className="py-3 px-4 text-right font-bold ds-text-warning">
                          {formatCurrency(v.last_unit_cost)} / {v.unit}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <span
                            className={`ds-badge ${v.pct_change > 0 ? 'ds-badge-danger' : 'ds-badge-success'}`}
                            style={{ fontWeight: 800 }}
                          >
                            {v.pct_change > 0 ? `▲ +${v.pct_change}% (Subió)` : `▼ ${v.pct_change}% (Bajó)`}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: AJUSTE RÁPIDO DE STOCK MÍNIMO */}
      {/* ========================================================================= */}
      {minStockModal && minStockItem && (
        <div className="ds-modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && setMinStockModal(false)}>
          <div className="ds-modal" style={{ maxWidth: '480px' }}>
            <div className="ds-modal-header">
              <h2 className="ds-modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <AlertTriangle size={18} color="var(--ds-warning)" />
                <span>Configurar Stock Mínimo</span>
              </h2>
              <button className="ds-modal-close" onClick={() => setMinStockModal(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveMinStock}>
              <div className="ds-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div style={{ background: 'var(--ds-bg-elevated)', border: '1px solid var(--ds-border)', borderRadius: '10px', padding: '12px' }}>
                  <div style={{ fontWeight: '700', fontSize: '15px', color: 'var(--ds-text-primary)' }}>{minStockItem.name}</div>
                  <div style={{ fontSize: '13px', color: 'var(--ds-text-secondary)', marginTop: '4px' }}>
                    Stock actual: <strong style={{ color: 'var(--ds-text-primary)' }}>{Number(minStockItem.stock).toLocaleString('es-CO')} {minStockItem.unit}</strong>
                  </div>
                </div>

                <div className="ds-form-group">
                  <label className="ds-form-label">
                    Umbral Mínimo de Alerta ({minStockItem.unit}) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="ds-input"
                    style={{ fontSize: '16px', fontWeight: '700' }}
                    value={minStockValue}
                    onChange={(e) => setMinStockValue(e.target.value)}
                    placeholder="0 para desactivar"
                    required
                  />
                  <small style={{ color: 'var(--ds-text-muted)', fontSize: '12px', marginTop: '6px', display: 'block' }}>
                    Si el stock cae por debajo de este valor se marcará en 🔴 Crítico. Si está dentro del 40% por encima, se marcará en 🟡 Bajo.
                  </small>
                </div>
              </div>

              <div className="ds-modal-footer">
                <button type="button" onClick={() => setMinStockModal(false)} className="ds-btn ds-btn-secondary">
                  Cancelar
                </button>
                <button type="submit" disabled={busy} className="ds-btn ds-btn-primary">
                  <CheckCircle2 size={16} /> Guardar Umbral
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: DETALLE DEL MOVIMIENTO KARDEX (MODAL MODERNO CON ORIGEN) */}
      {/* ========================================================================= */}
      {movementDetailModal && selectedMovement && (
        <div className="ds-modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && setMovementDetailModal(false)}>
          <div className="ds-modal" style={{ maxWidth: '540px' }}>
            <div className="ds-modal-header">
              <div>
                <span className="ds-page-kicker" style={{ fontSize: '11px', display: 'block', marginBottom: '2px' }}>
                  Movimiento #{selectedMovement.id}
                </span>
                <h2 className="ds-modal-title" style={{ margin: 0 }}>{selectedMovement.inventory_title}</h2>
              </div>
              <button className="ds-modal-close" onClick={() => setMovementDetailModal(false)}>
                <X size={18} />
              </button>
            </div>

            <div className="ds-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Impacto en stock */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px', background: 'var(--ds-bg-elevated)', border: '1px solid var(--ds-border)', borderRadius: '10px', padding: '12px', textAlign: 'center' }}>
                <div>
                  <span style={{ fontSize: '11px', textTransform: 'uppercase', color: 'var(--ds-text-muted)', fontWeight: '700' }}>Stock Antes</span>
                  <div style={{ fontSize: '15px', fontWeight: '700', color: 'var(--ds-text-primary)', marginTop: '4px' }}>
                    {(Number(selectedMovement.balance_after) - Number(selectedMovement.quantity)).toLocaleString('es-CO')}
                  </div>
                </div>
                <div style={{ borderLeft: '1px solid var(--ds-border)', borderRight: '1px solid var(--ds-border)' }}>
                  <span style={{ fontSize: '11px', textTransform: 'uppercase', color: 'var(--ds-text-muted)', fontWeight: '700' }}>Movimiento</span>
                  <div style={{ fontSize: '15px', fontWeight: '800', marginTop: '4px', color: Number(selectedMovement.quantity) > 0 ? 'var(--ds-success)' : 'var(--ds-danger)' }}>
                    {Number(selectedMovement.quantity) > 0 ? '+' : ''}{Number(selectedMovement.quantity).toLocaleString('es-CO')}
                  </div>
                </div>
                <div>
                  <span style={{ fontSize: '11px', textTransform: 'uppercase', color: 'var(--ds-text-muted)', fontWeight: '700' }}>Stock Después</span>
                  <div style={{ fontSize: '15px', fontWeight: '700', color: 'var(--ds-text-primary)', marginTop: '4px' }}>
                    {Number(selectedMovement.balance_after).toLocaleString('es-CO')} {selectedMovement.inventory_unit}
                  </div>
                </div>
              </div>

              {/* Origen */}
              <div>
                <h4 style={{ fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--ds-primary)', letterSpacing: '0.05em', marginBottom: '8px' }}>
                  🧾 Origen del Movimiento
                </h4>

                {selectedMovement.order_id ? (
                  <div style={{ background: 'var(--ds-bg-elevated)', border: '1px solid var(--ds-border)', borderRadius: '10px', padding: '12px', fontSize: '13px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ color: 'var(--ds-primary)' }}>Pedido #{selectedMovement.order_id}</strong>
                      <span className="ds-badge ds-badge-info">{selectedMovement.order_status || 'Venta'}</span>
                    </div>
                    {selectedMovement.sold_product_title && (
                      <div style={{ color: 'var(--ds-text-secondary)' }}>
                        Producto: <strong style={{ color: 'var(--ds-text-primary)' }}>{selectedMovement.sold_product_title}</strong>
                      </div>
                    )}
                    {selectedMovement.customer_name && (
                      <div style={{ color: 'var(--ds-text-secondary)' }}>
                        Cliente: <strong style={{ color: 'var(--ds-text-primary)' }}>{selectedMovement.customer_name} {selectedMovement.customer_phone ? `(${selectedMovement.customer_phone})` : ''}</strong>
                      </div>
                    )}
                    {selectedMovement.order_total && (
                      <div style={{ color: 'var(--ds-text-secondary)' }}>
                        Total Pedido: <strong style={{ color: 'var(--ds-text-primary)' }}>{formatCurrency(selectedMovement.order_total)}</strong>
                      </div>
                    )}
                  </div>
                ) : selectedMovement.purchase_id ? (
                  <div style={{ background: 'var(--ds-bg-elevated)', border: '1px solid var(--ds-border)', borderRadius: '10px', padding: '12px', fontSize: '13px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ color: 'var(--ds-success)' }}>Compra #{selectedMovement.purchase_id}</strong>
                      <span className="ds-badge ds-badge-success">Ingreso de Stock</span>
                    </div>
                    <div style={{ color: 'var(--ds-text-secondary)' }}>
                      Proveedor: <strong style={{ color: 'var(--ds-text-primary)' }}>{typeof selectedMovement.purchase_supplier === 'object' ? (selectedMovement.purchase_supplier?.name || 'General') : (selectedMovement.purchase_supplier || 'General')}</strong>
                    </div>
                    {selectedMovement.purchase_total_cost && (
                      <div style={{ color: 'var(--ds-text-secondary)' }}>
                        Total Factura: <strong style={{ color: 'var(--ds-text-primary)' }}>{formatCurrency(selectedMovement.purchase_total_cost)}</strong>
                      </div>
                    )}
                  </div>
                ) : (
                  <div style={{ background: 'var(--ds-bg-elevated)', border: '1px solid var(--ds-border)', borderRadius: '10px', padding: '12px', fontSize: '13px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ color: 'var(--ds-text-primary)' }}>{selectedMovement.movement_type}</strong>
                      <span className="ds-badge ds-badge-neutral">Ajuste</span>
                    </div>
                    <div style={{ color: 'var(--ds-text-secondary)' }}>
                      Motivo: <strong style={{ color: 'var(--ds-text-primary)' }}>{selectedMovement.reason || 'Operación directa'}</strong>
                    </div>
                  </div>
                )}

                <div style={{ fontSize: '12px', color: 'var(--ds-text-muted)', marginTop: '12px', paddingTop: '10px', borderTop: '1px solid var(--ds-border)', display: 'flex', justifyContent: 'space-between' }}>
                  <span>Registrado por: <strong>{selectedMovement.created_by || 'Sistema'}</strong></span>
                  <span>{formatDateTime(selectedMovement.created_at)}</span>
                </div>
              </div>
            </div>

            <div className="ds-modal-footer">
              <button type="button" onClick={() => setMovementDetailModal(false)} className="ds-btn ds-btn-secondary">
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: EDICIÓN SEGURA DE COMPRA */}
      {/* ========================================================================= */}
      {/* MODAL: EDICIÓN SEGURA DE COMPRA */}
      {/* ========================================================================= */}
      {editPurchaseModal && (
        <div className="ds-modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && setEditPurchaseModal(false)}>
          <div className="ds-modal" style={{ maxWidth: '640px', width: '100%', borderRadius: '16px' }}>
            {/* Header Moderno */}
            <div className="ds-modal-header" style={{ padding: '20px 24px', borderBottom: '1px solid var(--ds-border)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '10px',
                  background: 'rgba(245, 158, 11, 0.12)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--ds-warning)'
                }}>
                  <Edit3 size={22} />
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '2px' }}>
                    <span className="ds-badge ds-badge-warning" style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Auditoría de Compra #{editPurchaseForm.id}
                    </span>
                  </div>
                  <h3 className="ds-modal-title" style={{ fontSize: '17px', margin: 0, fontWeight: '700' }}>
                    {editPurchaseForm.inventory_title}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                className="ds-modal-close"
                onClick={() => setEditPurchaseModal(false)}
                style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--ds-text-muted)' }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveEditPurchase} style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
              {/* Comparativa Visual: Original vs Ajuste */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '12px',
                background: 'var(--ds-bg-elevated)',
                border: '1px solid var(--ds-border)',
                borderRadius: '12px',
                padding: '14px 16px',
                fontSize: '12px'
              }}>
                <div>
                  <div style={{ color: 'var(--ds-text-muted)', textTransform: 'uppercase', fontWeight: '700', fontSize: '10px', letterSpacing: '0.05em', marginBottom: '6px' }}>
                    Valores Registrados
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                    <div>
                      <span style={{ color: 'var(--ds-text-secondary)' }}>Cantidad: </span>
                      <strong>{Number(editPurchaseForm.original_quantity).toLocaleString('es-CO')} {editPurchaseForm.base_unit}</strong>
                    </div>
                    <div>
                      <span style={{ color: 'var(--ds-text-secondary)' }}>Costo Total: </span>
                      <strong style={{ color: 'var(--ds-text-primary)' }}>{formatCurrency(editPurchaseForm.original_total_cost)}</strong>
                    </div>
                    <div>
                      <span style={{ color: 'var(--ds-text-secondary)' }}>Costo Unitario: </span>
                      <span>
                        {formatCurrency(
                          editPurchaseForm.original_quantity > 0
                            ? editPurchaseForm.original_total_cost / editPurchaseForm.original_quantity
                            : 0
                        )} / {editPurchaseForm.base_unit}
                      </span>
                    </div>
                  </div>
                </div>

                <div style={{ borderLeft: '1px solid var(--ds-border)', paddingLeft: '12px' }}>
                  <div style={{ color: 'var(--ds-primary)', textTransform: 'uppercase', fontWeight: '700', fontSize: '10px', letterSpacing: '0.05em', marginBottom: '6px' }}>
                    Valores Corregidos (En vivo)
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                    <div>
                      <span style={{ color: 'var(--ds-text-secondary)' }}>Nueva Cantidad: </span>
                      <strong>
                        {editPurchaseConversionInfo ? Number(editPurchaseConversionInfo.newConvertedQty).toLocaleString('es-CO') : Number(editPurchaseForm.quantity).toLocaleString('es-CO')} {editPurchaseForm.base_unit}
                      </strong>
                    </div>
                    <div>
                      <span style={{ color: 'var(--ds-text-secondary)' }}>Nuevo Total: </span>
                      <strong style={{ color: 'var(--ds-warning)' }}>
                        {formatCurrency(Number(editPurchaseForm.total_cost) || 0)}
                      </strong>
                    </div>
                    <div>
                      <span style={{ color: 'var(--ds-text-secondary)' }}>Nuevo Unitario: </span>
                      <strong style={{ color: 'var(--ds-success)' }}>
                        {formatCurrency(editPurchaseConversionInfo?.costPerBaseUnit || 0)} / {editPurchaseForm.base_unit}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* Fila 1: Cantidad y Unidad */}
              <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '14px' }}>
                <div className="ds-form-group">
                  <label className="ds-form-label" style={{ fontWeight: '600', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>Nueva Cantidad *</span>
                  </label>
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    className="ds-input"
                    value={editPurchaseForm.quantity}
                    onChange={(e) => setEditPurchaseForm({ ...editPurchaseForm, quantity: e.target.value })}
                    placeholder="Ej: 10"
                    required
                  />
                </div>

                <div className="ds-form-group">
                  <label className="ds-form-label" style={{ fontWeight: '600' }}>Unidad de Medida</label>
                  <input
                    type="text"
                    className="ds-input capitalize"
                    style={{ background: 'var(--ds-bg-elevated)', cursor: 'not-allowed', color: 'var(--ds-text-muted)' }}
                    value={editPurchaseForm.purchase_unit || editPurchaseForm.base_unit}
                    readOnly
                  />
                </div>
              </div>

              {/* Fila 2: Costo Total Pagado y Costo Unitario Proyectado */}
              <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '14px' }}>
                <div className="ds-form-group">
                  <label className="ds-form-label" style={{ fontWeight: '600' }}>
                    Nuevo Costo Total Pagado ($) *
                  </label>
                  <CopMoneyInput
                    value={editPurchaseForm.total_cost}
                    onValueChange={(raw) => setEditPurchaseForm({ ...editPurchaseForm, total_cost: raw })}
                    placeholder="Ej: 420.000"
                    required
                  />
                </div>

                <div className="ds-form-group">
                  <label className="ds-form-label" style={{ fontWeight: '600' }}>Costo Unit. Calculado</label>
                  <div style={{
                    height: '38px',
                    display: 'flex',
                    alignItems: 'center',
                    padding: '0 12px',
                    background: 'var(--ds-bg-elevated)',
                    border: '1px solid var(--ds-border)',
                    borderRadius: '8px',
                    fontSize: '13px',
                    fontWeight: '700',
                    color: 'var(--ds-text-primary)'
                  }}>
                    {formatCurrency(editPurchaseConversionInfo?.costPerBaseUnit || 0)}
                  </div>
                </div>
              </div>

              {/* Fila 3: Proveedor y Fecha */}
              <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '14px' }}>
                <div className="ds-form-group" style={{ position: 'relative' }}>
                  <label className="ds-form-label" style={{ fontWeight: '600' }}>Proveedor</label>
                  <input
                    type="text"
                    className="ds-input"
                    placeholder="Nombre o empresa del proveedor…"
                    value={typeof editPurchaseForm.supplier === 'string' ? editPurchaseForm.supplier : (editPurchaseForm.supplier?.name || '')}
                    onFocus={() => setEditSupplierInputFocused(true)}
                    onBlur={() => setTimeout(() => setEditSupplierInputFocused(false), 250)}
                    onChange={(e) => setEditPurchaseForm({ ...editPurchaseForm, supplier: e.target.value })}
                  />
                  {editSupplierInputFocused && editFilteredSuppliers.length > 0 && (
                    <div className="ds-card" style={{
                      position: 'absolute',
                      top: '100%',
                      left: 0,
                      right: 0,
                      zIndex: 30,
                      maxHeight: '160px',
                      overflowY: 'auto',
                      marginTop: '4px',
                      boxShadow: 'var(--ds-shadow-lg)'
                    }}>
                      <div style={{ padding: '6px 12px', fontSize: '11px', color: 'var(--ds-text-muted)', fontWeight: '700', textTransform: 'uppercase', borderBottom: '1px solid var(--ds-border)' }}>
                        Sugerencias de Proveedor
                      </div>
                      {editFilteredSuppliers.map((sup, idx) => {
                        const supName = typeof sup === 'string' ? sup : (sup?.name || '');
                        return (
                          <div
                            key={idx}
                            onMouseDown={() => {
                              setEditPurchaseForm((prev) => ({ ...prev, supplier: supName }));
                              setEditSupplierInputFocused(false);
                            }}
                            style={{
                              padding: '8px 12px',
                              fontSize: '12px',
                              cursor: 'pointer',
                              borderBottom: '1px solid var(--ds-border)',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center'
                            }}
                          >
                            <span>{supName}</span>
                            <Check size={14} color="var(--ds-primary)" />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="ds-form-group">
                  <label className="ds-form-label" style={{ fontWeight: '600' }}>Fecha de Factura</label>
                  <input
                    type="date"
                    className="ds-input"
                    value={editPurchaseForm.purchase_date}
                    onChange={(e) => setEditPurchaseForm({ ...editPurchaseForm, purchase_date: e.target.value })}
                  />
                </div>
              </div>

              {/* Fila 4: Motivo de la Modificación (Auditoría obligatoria) */}
              <div className="ds-form-group">
                <label className="ds-form-label" style={{ fontWeight: '600', display: 'flex', justifyContent: 'space-between' }}>
                  <span>Motivo de la Modificación (Requerido para Auditoría) *</span>
                  <span style={{ fontSize: '11px', color: 'var(--ds-text-muted)', fontWeight: 'normal' }}>Quedará registrado en el historial</span>
                </label>
                <input
                  type="text"
                  className="ds-input"
                  placeholder="Ej: Corrección en factura física, ajuste de precio pactado o conteo recibido"
                  value={editPurchaseForm.edit_reason}
                  onChange={(e) => setEditPurchaseForm({ ...editPurchaseForm, edit_reason: e.target.value })}
                  required
                />
              </div>

              {/* Factura / Comprobante Adjunto en Edición */}
              <div className="ds-form-group">
                <label className="ds-form-label" style={{ fontWeight: '600', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Paperclip size={14} color="var(--ds-primary)" />
                  <span>Factura / Comprobante (PDF o Foto)</span>
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minHeight: '38px', flexWrap: 'wrap' }}>
                  <label
                    className="ds-btn ds-btn-secondary ds-btn-sm"
                    style={{ cursor: 'pointer', height: '36px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                  >
                    <Camera size={14} />
                    <span>{editPurchaseForm.invoice_url ? 'Cambiar Factura' : 'Adjuntar Factura'}</span>
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      onChange={(e) => handleInvoiceFileUpload(e, true)}
                      style={{ display: 'none' }}
                    />
                  </label>

                  {editPurchaseForm.invoice_url && (
                    <div style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px',
                      background: 'rgba(16, 185, 129, 0.12)',
                      border: '1px solid rgba(16, 185, 129, 0.35)',
                      borderRadius: '8px',
                      padding: '4px 10px',
                      height: '36px'
                    }}>
                      {editPurchaseForm.invoice_url.startsWith('data:application/pdf') ? (
                        <span style={{ fontSize: '12px', color: '#10B981', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '5px' }}>
                          <FileText size={15} /> PDF Adjunto
                        </span>
                      ) : (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <img
                            src={editPurchaseForm.invoice_url}
                            alt="Factura"
                            style={{ width: '26px', height: '26px', objectFit: 'cover', borderRadius: '4px' }}
                          />
                          <span style={{ fontSize: '12px', color: '#10B981', fontWeight: '700' }}>Foto Adjunta</span>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => setViewInvoicePurchase({
                          id: editPurchaseForm.id,
                          supplier: editPurchaseForm.supplier,
                          inventory_title: editPurchaseForm.inventory_title,
                          invoice_url: editPurchaseForm.invoice_url
                        })}
                        className="ds-btn ds-btn-ghost ds-btn-sm"
                        style={{ padding: '0 6px', height: '24px', fontSize: '11px', color: 'var(--ds-primary)' }}
                        title="Ver factura"
                      >
                        <Eye size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditPurchaseForm(prev => ({ ...prev, invoice_url: '' }))}
                        style={{ background: 'transparent', border: 'none', color: '#EF4444', cursor: 'pointer', padding: '2px', display: 'flex' }}
                        title="Eliminar factura"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Previsualización del Impacto en Kardex / Inventario */}
              {editPurchaseConversionInfo && (
                <div style={{
                  padding: '14px 16px',
                  borderRadius: '12px',
                  border: editPurchaseConversionInfo.isNegative ? '1px solid #ef4444' : '1px solid var(--ds-border)',
                  background: editPurchaseConversionInfo.isNegative ? 'rgba(239, 68, 68, 0.1)' : 'var(--ds-bg-elevated)',
                  fontSize: '13px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ color: 'var(--ds-text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <ArrowRightLeft size={15} color="var(--ds-text-muted)" />
                      Diferencia Neta en Stock:
                    </span>
                    <strong style={{
                      color: editPurchaseConversionInfo.deltaQty > 0 ? 'var(--ds-success)' : editPurchaseConversionInfo.deltaQty < 0 ? 'var(--ds-warning)' : 'var(--ds-text-primary)'
                    }}>
                      {editPurchaseConversionInfo.deltaQty >= 0 ? '+' : ''}
                      {editPurchaseConversionInfo.deltaQty} {editPurchaseForm.base_unit}
                    </strong>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ color: 'var(--ds-text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Boxes size={15} color="var(--ds-text-muted)" />
                      Stock Resultante en Almacén:
                    </span>
                    <strong style={{
                      fontSize: '15px',
                      color: editPurchaseConversionInfo.isNegative ? 'var(--ds-danger)' : 'var(--ds-text-primary)'
                    }}>
                      {editPurchaseConversionInfo.resultingStock} {editPurchaseForm.base_unit}
                    </strong>
                  </div>

                  {editPurchaseConversionInfo.isNegative && (
                    <div style={{
                      marginTop: '6px',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      background: 'rgba(239, 68, 68, 0.15)',
                      color: 'var(--ds-danger)',
                      fontSize: '12px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      fontWeight: '600'
                    }}>
                      <ShieldAlert size={18} />
                      <span>Bloqueo de seguridad: El insumo ya fue consumido en ventas previas y el stock no puede quedar en negativo.</span>
                    </div>
                  )}
                </div>
              )}

              {/* Footer */}
              <div className="ds-modal-footer" style={{ padding: '16px 0 0 0', margin: 0, borderTop: '1px solid var(--ds-border)' }}>
                <button
                  type="button"
                  onClick={() => setEditPurchaseModal(false)}
                  className="ds-btn ds-btn-secondary"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy || editPurchaseConversionInfo?.isNegative}
                  className="ds-btn ds-btn-primary"
                  style={{
                    background: editPurchaseConversionInfo?.isNegative ? 'var(--ds-bg-elevated)' : 'var(--ds-primary)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px'
                  }}
                >
                  <CheckCircle2 size={16} />
                  <span>{busy ? 'Guardando...' : 'Confirmar Corrección y Recalcular'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODALES ADICIONALES: CREAR/EDITAR INSUMO, MERMA, CREACIÓN RÁPIDA */}
      {/* ========================================================================= */}
      {insumoModal && (
        <div className="ds-modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && setInsumoModal(false)}>
          <div className="ds-modal" style={{ maxWidth: '520px' }}>
            <div className="ds-modal-header">
              <h2 className="ds-modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Boxes size={20} color="var(--ds-primary)" />
                <span>{insumoForm.id ? 'Editar Metadatos del Insumo' : 'Nuevo Insumo'}</span>
              </h2>
              <button className="ds-modal-close" onClick={() => setInsumoModal(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveInsumo}>
              <div className="ds-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div className="ds-form-group">
                  <label className="ds-form-label">Nombre del Insumo *</label>
                  <input
                    type="text"
                    className="ds-input"
                    value={insumoForm.name}
                    onChange={(e) => setInsumoForm({ ...insumoForm, name: e.target.value })}
                    placeholder="Ej: Pan Hamburguesa Brioche"
                    required
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="ds-form-group">
                    <label className="ds-form-label">Unidad Base *</label>
                    <select
                      className="ds-select"
                      value={insumoForm.unit}
                      onChange={(e) => setInsumoForm({ ...insumoForm, unit: e.target.value })}
                    >
                      <option value="unidad">Unidad (und)</option>
                      <option value="gramos">Gramos (g)</option>
                      <option value="mililitros">Mililitros (ml)</option>
                    </select>
                  </div>
                  <div className="ds-form-group">
                    <label className="ds-form-label">Stock Mínimo</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className="ds-input"
                      value={insumoForm.min_stock}
                      onChange={(e) => setInsumoForm({ ...insumoForm, min_stock: e.target.value })}
                      placeholder="0 para desactivar"
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="ds-form-group">
                    <label className="ds-form-label">Categoría</label>
                    <input
                      type="text"
                      className="ds-input"
                      value={insumoForm.category}
                      onChange={(e) => setInsumoForm({ ...insumoForm, category: e.target.value })}
                      placeholder="Carnes, Panes, Salsas…"
                    />
                  </div>
                  <div className="ds-form-group">
                    <label className="ds-form-label">Código SKU / Referencia</label>
                    <input
                      type="text"
                      className="ds-input"
                      value={insumoForm.sku}
                      onChange={(e) => setInsumoForm({ ...insumoForm, sku: e.target.value })}
                      placeholder="Opcional"
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="ds-form-group">
                    <label className="ds-form-label">Unidad de Compra (Empaque)</label>
                    <input
                      type="text"
                      className="ds-input"
                      value={insumoForm.purchase_unit || ''}
                      onChange={(e) => setInsumoForm({ ...insumoForm, purchase_unit: e.target.value })}
                      placeholder="Ej: Kg, Caja x24, Paca, Galón"
                    />
                  </div>
                  <div className="ds-form-group">
                    <label className="ds-form-label">Factor de Conversión</label>
                    <input
                      type="number"
                      step="0.0001"
                      min="0.0001"
                      className="ds-input"
                      value={insumoForm.conversion_factor || 1}
                      onChange={(e) => setInsumoForm({ ...insumoForm, conversion_factor: e.target.value })}
                      placeholder="Ej: 1000 si 1 Kg = 1000 g"
                    />
                    <small style={{ fontSize: '11px', color: 'var(--ds-text-muted)', display: 'block', marginTop: '2px' }}>
                      Contenido por empaque en {insumoForm.unit}
                    </small>
                  </div>
                </div>

                <div className="ds-form-group" style={{ background: 'var(--ds-bg-elevated)', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--ds-border)' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', margin: 0 }}>
                    <input
                      type="checkbox"
                      checked={Boolean(insumoForm.is_prepared)}
                      onChange={(e) => setInsumoForm({ ...insumoForm, is_prepared: e.target.checked })}
                    />
                    <div>
                      <strong style={{ fontSize: '13px', color: 'var(--ds-text-primary)' }}>🍳 Es preparación interna de cocina (Sub-receta)</strong>
                      <p style={{ margin: '2px 0 0 0', fontSize: '11px', color: 'var(--ds-text-muted)' }}>
                        Marca esta casilla si el insumo se produce en el restaurante a partir de materias primas (ej: Salsa Tártara, Carne Molida).
                      </p>
                    </div>
                  </label>
                </div>

                <div style={{ background: 'var(--ds-bg-elevated)', border: '1px solid var(--ds-border)', borderRadius: '10px', padding: '12px', fontSize: '12px', color: 'var(--ds-text-secondary)', lineHeight: 1.5 }}>
                  ℹ️ <strong>Regla de Inventario:</strong> El stock físico siempre inicia en 0 y se incrementa al registrar una <strong>Compra</strong> o una <strong>Producción Interna</strong>.
                </div>
              </div>

              <div className="ds-modal-footer">
                <button type="button" onClick={() => setInsumoModal(false)} className="ds-btn ds-btn-secondary">
                  Cancelar
                </button>
                <button type="submit" disabled={busy} className="ds-btn ds-btn-primary">
                  <CheckCircle2 size={16} />
                  <span>{insumoForm.id ? 'Guardar Cambios' : 'Crear Insumo'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Ajuste / Merma */}
      {adjustModal && (
        <div className="ds-modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && setAdjustModal(false)}>
          <div className="ds-modal" style={{ maxWidth: '480px' }}>
            <div className="ds-modal-header">
              <h2 className="ds-modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <AlertTriangle size={20} color="var(--ds-warning)" />
                <span>Ajuste de Stock / Merma</span>
              </h2>
              <button className="ds-modal-close" onClick={() => setAdjustModal(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveAdjust}>
              <div className="ds-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div className="ds-form-group">
                  <label className="ds-form-label">Insumo Afectado *</label>
                  <select
                    className="ds-select"
                    value={adjustForm.inventory_id}
                    onChange={(e) => setAdjustForm({ ...adjustForm, inventory_id: e.target.value })}
                    required
                  >
                    <option value="">Selecciona insumo…</option>
                    {insumos.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name} (Stock: {Number(i.stock).toLocaleString('es-CO')} {i.unit})
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="ds-form-group">
                    <label className="ds-form-label">Tipo de Ajuste</label>
                    <select
                      className="ds-select"
                      value={adjustForm.adjustment_type}
                      onChange={(e) => setAdjustForm({ ...adjustForm, adjustment_type: e.target.value })}
                    >
                      <option value="MERMA">Merma (Desecho)</option>
                      <option value="DAÑO">Producto Dañado</option>
                      <option value="VENCIDO">Vencido</option>
                      <option value="PERDIDA">Pérdida</option>
                      <option value="CONTEO_FISICO">Conteo Físico</option>
                      <option value="AJUSTE">Ajuste General</option>
                    </select>
                  </div>
                  <div className="ds-form-group">
                    <label className="ds-form-label">Causa / Categoría de la Merma</label>
                    <select
                      className="ds-select"
                      value={adjustForm.waste_reason_category || 'MERMA_OPERATIVA'}
                      onChange={(e) => setAdjustForm({ ...adjustForm, waste_reason_category: e.target.value })}
                    >
                      <option value="MERMA_OPERATIVA">Merma Operativa (Corte/Porcionado)</option>
                      <option value="VENCIMIENTO">Vencimiento / Caducidad</option>
                      <option value="DAÑO_TRANSPORTE">Daño en Transporte / Proveedor</option>
                      <option value="ERROR_COCINA">Error de Cocina / Preparación</option>
                      <option value="CONSUMO_INTERNO">Consumo Interno / Pruebas</option>
                      <option value="OTRO">Otro Motivo</option>
                    </select>
                  </div>
                  <div className="ds-form-group">
                    <label className="ds-form-label">Cantidad a Restar *</label>
                    <input
                      type="number"
                      step="0.001"
                      min="0.001"
                      className="ds-input"
                      value={adjustForm.quantity}
                      onChange={(e) => setAdjustForm({ ...adjustForm, quantity: e.target.value })}
                      placeholder="0.00"
                      required
                    />
                  </div>
                </div>

                <div className="ds-form-group">
                  <label className="ds-form-label">Motivo u Observación *</label>
                  <input
                    type="text"
                    className="ds-input"
                    value={adjustForm.reason}
                    onChange={(e) => setAdjustForm({ ...adjustForm, reason: e.target.value })}
                    placeholder="Ej: Pan quemado, carne vencida, rotura"
                    required
                  />
                </div>
              </div>

              <div className="ds-modal-footer">
                <button type="button" onClick={() => setAdjustModal(false)} className="ds-btn ds-btn-secondary">
                  Cancelar
                </button>
                <button type="submit" disabled={busy} className="ds-btn ds-btn-primary">
                  <CheckCircle2 size={16} /> Aplicar Ajuste
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Creación Rápida de Insumo desde Compras */}
      {quickInsumoModal && (
        <div className="ds-modal-overlay">
          <div className="ds-modal max-w-md w-full p-6">
            <div className="flex items-center justify-between border-b  pb-3 mb-4">
              <h3 className="text-lg font-black ">Creación Rápida de Insumo</h3>
              <button onClick={() => setQuickInsumoModal(false)} className="ds-text-muted hover:ds-text-secondary">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleQuickSaveInsumo} className="space-y-4">
              <div>
                <label className="ds-form-label" style={{ fontSize: "13px", color: "var(--ds-text-secondary)", marginBottom: "6px" }}>Nombre del Insumo *</label>
                <input
                  type="text"
                  className="ds-input w-full"
                  placeholder="Ej: Queso Cheddar Tajado"
                  value={quickInsumoForm.name}
                  onChange={(e) => setQuickInsumoForm({ ...quickInsumoForm, name: e.target.value })}
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="ds-form-label" style={{ fontSize: "13px", color: "var(--ds-text-secondary)", marginBottom: "6px" }}>Unidad Base *</label>
                  <select
                    className="ds-select w-full"
                    value={quickInsumoForm.unit}
                    onChange={(e) => setQuickInsumoForm({ ...quickInsumoForm, unit: e.target.value })}
                  >
                    <option value="unidad">Unidad (und)</option>
                    <option value="gramos">Gramos (g)</option>
                    <option value="mililitros">Mililitros (ml)</option>
                  </select>
                </div>
                <div>
                  <label className="ds-form-label" style={{ fontSize: "13px", color: "var(--ds-text-secondary)", marginBottom: "6px" }}>Stock Mínimo</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="ds-input w-full"
                    value={quickInsumoForm.min_stock}
                    onChange={(e) => setQuickInsumoForm({ ...quickInsumoForm, min_stock: e.target.value })}
                    placeholder="0"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setQuickInsumoModal(false)} className="ds-btn ds-btn-secondary">
                  Cancelar
                </button>
                <button type="submit" disabled={busy} className="ds-btn ds-btn-primary">
                  Crear y Seleccionar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Duplicar Receta a Otro Producto */}
      {copyModalOpen && (
        <div className="ds-modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && setCopyModalOpen(false)}>
          <div className="ds-modal" style={{ maxWidth: '520px', width: '100%' }}>
            <div className="ds-modal-header">
              <h3 className="ds-modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Layers size={20} color="var(--ds-primary)" /> Duplicar Receta a Otro Producto
              </h3>
              <button type="button" className="ds-modal-close" onClick={() => setCopyModalOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ background: 'var(--ds-bg-elevated)', padding: '12px 16px', borderRadius: '10px', border: '1px solid var(--ds-border)', fontSize: '13px' }}>
                <div style={{ color: 'var(--ds-text-muted)', marginBottom: '4px', textTransform: 'uppercase', fontSize: '11px', fontWeight: '700' }}>
                  Receta Origen
                </div>
                <strong style={{ fontSize: '15px', color: 'var(--ds-text-primary)' }}>{copiedRecipe?.productTitle}</strong>
                <div style={{ color: 'var(--ds-text-secondary)', marginTop: '2px', fontSize: '12px' }}>
                  {copiedRecipe?.itemsCount} {copiedRecipe?.itemsCount === 1 ? 'insumo configurado' : 'insumos configurados'} · Costo de receta: {formatCurrency(copiedRecipe?.cost || 0)}
                </div>
              </div>

              <div className="ds-form-group">
                <label className="ds-form-label">Filtrar por Categoría</label>
                <select
                  className="ds-select"
                  value={copyCategoryFilter}
                  onChange={(e) => {
                    setCopyCategoryFilter(e.target.value);
                    setCopyTargetProductId('');
                  }}
                >
                  <option value="ALL">Todas las Categorías</option>
                  {recipeProductCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="ds-form-group">
                <label className="ds-form-label">Producto Destino que Recibirá la Receta *</label>
                <select
                  className="ds-select"
                  value={copyTargetProductId}
                  onChange={(e) => setCopyTargetProductId(e.target.value)}
                  required
                >
                  <option value="">Selecciona el producto destino…</option>
                  {copyFilteredProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} ({formatCurrency(p.price)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="ds-form-group">
                <label className="ds-form-label">Modo de Copia</label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', background: 'var(--ds-bg-elevated)', padding: '12px', borderRadius: '8px', border: '1px solid var(--ds-border)' }}>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
                    <input
                      type="radio"
                      name="copyMode"
                      value="replace"
                      checked={copyMode === 'replace'}
                      onChange={() => setCopyMode('replace')}
                      style={{ marginTop: '2px' }}
                    />
                    <div>
                      <strong>Reemplazar receta completa (Recomendado)</strong>
                      <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: 'var(--ds-text-muted)' }}>
                        El producto destino tendrá exactamente los mismos insumos y cantidades que la receta origen.
                      </p>
                    </div>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
                    <input
                      type="radio"
                      name="copyMode"
                      value="merge"
                      checked={copyMode === 'merge'}
                      onChange={() => setCopyMode('merge')}
                      style={{ marginTop: '2px' }}
                    />
                    <div>
                      <strong>Combinar con insumos existentes</strong>
                      <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: 'var(--ds-text-muted)' }}>
                        Mantiene los insumos que ya tenía el destino y añade/actualiza los insumos de la receta origen.
                      </p>
                    </div>
                  </label>
                </div>
              </div>
            </div>

            <div className="ds-modal-footer">
              <button
                type="button"
                className="ds-btn ds-btn-secondary"
                onClick={() => setCopyModalOpen(false)}
                disabled={copyingRecipe || busy}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="ds-btn ds-btn-primary"
                onClick={() => handlePasteRecipe(copyTargetProductId, copyMode)}
                disabled={!copyTargetProductId || copyingRecipe || busy}
              >
                {copyingRecipe || busy ? 'Duplicando...' : 'Duplicar Receta'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: PROVEEDOR (CREAR / EDITAR) */}
      {supplierModal && (
        <div className="ds-modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && setSupplierModal(false)}>
          <div className="ds-modal" style={{ maxWidth: '520px' }}>
            <div className="ds-modal-header">
              <h2 className="ds-modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Building2 size={20} color="var(--ds-primary)" />
                <span>{supplierForm.id ? 'Editar Proveedor' : 'Nuevo Proveedor'}</span>
              </h2>
              <button className="ds-modal-close" onClick={() => setSupplierModal(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveSupplier}>
              <div className="ds-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div className="ds-form-group">
                  <label className="ds-form-label">Nombre de la Empresa / Proveedor *</label>
                  <input
                    type="text"
                    className="ds-input"
                    value={supplierForm.name}
                    onChange={(e) => setSupplierForm({ ...supplierForm, name: e.target.value })}
                    placeholder="Ej: Distribuidora de Carnes del Norte"
                    required
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="ds-form-group">
                    <label className="ds-form-label">Persona de Contacto</label>
                    <input
                      type="text"
                      className="ds-input"
                      value={supplierForm.contact_name}
                      onChange={(e) => setSupplierForm({ ...supplierForm, contact_name: e.target.value })}
                      placeholder="Ej: Carlos Gómez"
                    />
                  </div>
                  <div className="ds-form-group">
                    <label className="ds-form-label">Teléfono / WhatsApp *</label>
                    <input
                      type="text"
                      className="ds-input"
                      value={supplierForm.phone}
                      onChange={(e) => setSupplierForm({ ...supplierForm, phone: e.target.value })}
                      placeholder="Ej: 3001234567"
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="ds-form-group">
                    <label className="ds-form-label">Correo Electrónico</label>
                    <input
                      type="email"
                      className="ds-input"
                      value={supplierForm.email}
                      onChange={(e) => setSupplierForm({ ...supplierForm, email: e.target.value })}
                      placeholder="ventas@proveedor.com"
                    />
                  </div>
                  <div className="ds-form-group">
                    <label className="ds-form-label">NIT / Documento Fiscal</label>
                    <input
                      type="text"
                      className="ds-input"
                      value={supplierForm.nit}
                      onChange={(e) => setSupplierForm({ ...supplierForm, nit: e.target.value })}
                      placeholder="900.123.456-7"
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="ds-form-group">
                    <label className="ds-form-label">Categoría de Suministros</label>
                    <input
                      type="text"
                      className="ds-input"
                      value={supplierForm.category}
                      onChange={(e) => setSupplierForm({ ...supplierForm, category: e.target.value })}
                      placeholder="Carnes, Empaques, Salsas…"
                    />
                  </div>
                  <div className="ds-form-group">
                    <label className="ds-form-label">Condición de Pago</label>
                    <select
                      className="ds-select"
                      value={supplierForm.payment_terms}
                      onChange={(e) => setSupplierForm({ ...supplierForm, payment_terms: e.target.value })}
                    >
                      <option value="Contado">Contado</option>
                      <option value="Crédito 8 días">Crédito 8 días</option>
                      <option value="Crédito 15 días">Crédito 15 días</option>
                      <option value="Crédito 30 días">Crédito 30 días</option>
                    </select>
                  </div>
                </div>

                <div className="ds-form-group">
                  <label className="ds-form-label">Dirección / Ciudad</label>
                  <input
                    type="text"
                    className="ds-input"
                    value={supplierForm.address}
                    onChange={(e) => setSupplierForm({ ...supplierForm, address: e.target.value })}
                    placeholder="Calle 123 #45-67"
                  />
                </div>

                <div className="ds-form-group">
                  <label className="ds-form-label">Notas Adicionales</label>
                  <textarea
                    className="ds-textarea"
                    rows="2"
                    value={supplierForm.notes}
                    onChange={(e) => setSupplierForm({ ...supplierForm, notes: e.target.value })}
                    placeholder="Días de despacho, pedido mínimo, observaciones…"
                  />
                </div>
              </div>

              <div className="ds-modal-footer">
                <button type="button" onClick={() => setSupplierModal(false)} className="ds-btn ds-btn-secondary">
                  Cancelar
                </button>
                <button type="submit" disabled={busy} className="ds-btn ds-btn-primary">
                  <CheckCircle2 size={16} />
                  <span>{supplierForm.id ? 'Guardar Cambios' : 'Registrar Proveedor'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: SUB-RECETA (AGREGAR INGREDIENTE A PREPARADO) */}
      {subrecipeModal && (
        <div className="ds-modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && setSubrecipeModal(false)}>
          <div className="ds-modal" style={{ maxWidth: '480px' }}>
            <div className="ds-modal-header">
              <h2 className="ds-modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ChefHat size={20} color="var(--ds-primary)" />
                <span>Ingrediente para Sub-receta</span>
              </h2>
              <button className="ds-modal-close" onClick={() => setSubrecipeModal(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveSubrecipe}>
              <div className="ds-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div className="ds-form-group">
                  <label className="ds-form-label">Insumo Preparado (Destino) *</label>
                  <select
                    className="ds-select"
                    value={subrecipeForm.target_inventory_id}
                    onChange={(e) => setSubrecipeForm({ ...subrecipeForm, target_inventory_id: e.target.value })}
                    required
                  >
                    <option value="">Selecciona preparado…</option>
                    {insumos.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name} ({i.unit})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="ds-form-group">
                  <label className="ds-form-label">Ingrediente Base a Descontar *</label>
                  <select
                    className="ds-select"
                    value={subrecipeForm.ingredient_inventory_id}
                    onChange={(e) => setSubrecipeForm({ ...subrecipeForm, ingredient_inventory_id: e.target.value })}
                    required
                  >
                    <option value="">Selecciona ingrediente…</option>
                    {insumos
                      .filter((i) => i.id !== subrecipeForm.target_inventory_id)
                      .map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.name} (Unidad: {i.unit}, Stock: {Number(i.stock).toLocaleString('es-CO')})
                        </option>
                      ))}
                  </select>
                </div>

                <div className="ds-form-group">
                  <label className="ds-form-label">Cantidad Requerida por 1 Unidad del Preparado *</label>
                  <input
                    type="number"
                    step="0.0001"
                    min="0.0001"
                    className="ds-input"
                    value={subrecipeForm.quantity}
                    onChange={(e) => setSubrecipeForm({ ...subrecipeForm, quantity: e.target.value })}
                    placeholder="Ej: 50 para 50g o 0.5 para 0.5 unidades"
                    required
                  />
                  <small style={{ fontSize: '11px', color: 'var(--ds-text-muted)' }}>
                    Cantidad de este ingrediente que se descuenta para producir 1 unidad/porción del insumo destino.
                  </small>
                </div>

                <div className="ds-form-group">
                  <label className="ds-form-label">Observaciones</label>
                  <input
                    type="text"
                    className="ds-input"
                    value={subrecipeForm.notes}
                    onChange={(e) => setSubrecipeForm({ ...subrecipeForm, notes: e.target.value })}
                    placeholder="Opcional: notas de preparación"
                  />
                </div>
              </div>

              <div className="ds-modal-footer">
                <button type="button" onClick={() => setSubrecipeModal(false)} className="ds-btn ds-btn-secondary">
                  Cancelar
                </button>
                <button type="submit" disabled={busy} className="ds-btn ds-btn-primary">
                  <CheckCircle2 size={16} /> Guardar en Sub-receta
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: REGISTRAR LOTE DE PRODUCCIÓN DE COCINA */}
      {produceModal && (
        <div className="ds-modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && setProduceModal(false)}>
          <div className="ds-modal" style={{ maxWidth: '520px' }}>
            <div className="ds-modal-header">
              <h2 className="ds-modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ChefHat size={20} color="var(--ds-primary)" />
                <span>Registrar Lote de Producción en Cocina</span>
              </h2>
              <button className="ds-modal-close" onClick={() => setProduceModal(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleProduceBatch}>
              <div className="ds-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div className="ds-form-group">
                  <label className="ds-form-label">Insumo Elaborado en Cocina *</label>
                  <select
                    className="ds-select"
                    value={produceForm.target_inventory_id}
                    onChange={(e) => setProduceForm({ ...produceForm, target_inventory_id: e.target.value })}
                    required
                  >
                    <option value="">Selecciona preparación…</option>
                    {insumos.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name} (Stock actual: {Number(i.stock).toLocaleString('es-CO')} {i.unit})
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="ds-form-group">
                    <label className="ds-form-label">Cantidad Producida *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      className="ds-input font-bold"
                      value={produceForm.quantity_produced}
                      onChange={(e) => setProduceForm({ ...produceForm, quantity_produced: e.target.value })}
                      placeholder="Ej: 5"
                      required
                    />
                  </div>
                  <div className="ds-form-group">
                    <label className="ds-form-label">Elaborado Por</label>
                    <input
                      type="text"
                      className="ds-input"
                      value={produceForm.produced_by}
                      onChange={(e) => setProduceForm({ ...produceForm, produced_by: e.target.value })}
                      placeholder="Ej: Cocina, Juan P."
                    />
                  </div>
                </div>

                <div className="ds-form-group">
                  <label className="ds-form-label">Notas del Lote</label>
                  <input
                    type="text"
                    className="ds-input"
                    value={produceForm.notes}
                    onChange={(e) => setProduceForm({ ...produceForm, notes: e.target.value })}
                    placeholder="Ej: Lote semanal para fin de semana"
                  />
                </div>

                <div style={{ background: 'var(--ds-bg-elevated)', border: '1px solid var(--ds-border)', borderRadius: '10px', padding: '12px', fontSize: '12px', color: 'var(--ds-text-secondary)', lineHeight: 1.5 }}>
                  ⚡ <strong>Impacto Automático:</strong> El sistema descontará proporcionalmente cada uno de los ingredientes base del almacén, calculará el costo unitario exacto del lote y sumará la cantidad producida al stock disponible.
                </div>
              </div>

              <div className="ds-modal-footer">
                <button type="button" onClick={() => setProduceModal(false)} className="ds-btn ds-btn-secondary">
                  Cancelar
                </button>
                <button type="submit" disabled={busy} className="ds-btn ds-btn-primary" style={{ background: '#16a34a', borderColor: '#16a34a' }}>
                  <ChefHat size={16} /> Confirmar y Producir Lote
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: MODIFICADOR / ADICIÓN */}
      {modifierModal && (
        <div className="ds-modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && setModifierModal(false)}>
          <div className="ds-modal" style={{ maxWidth: '480px' }}>
            <div className="ds-modal-header">
              <h2 className="ds-modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Layers size={20} color="var(--ds-primary)" />
                <span>{modifierForm.id ? 'Editar Adición' : 'Nueva Receta de Adición'}</span>
              </h2>
              <button className="ds-modal-close" onClick={() => setModifierModal(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveModifierRecipe}>
              <div className="ds-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div className="ds-form-group">
                  <label className="ds-form-label">Nombre del Modificador / Adición *</label>
                  <input
                    type="text"
                    className="ds-input"
                    value={modifierForm.modifier_name}
                    onChange={(e) => setModifierForm({ ...modifierForm, modifier_name: e.target.value })}
                    placeholder="Ej: Tocineta Extra, Queso Cheddar Doble, Salsa Tártara"
                    required
                  />
                  <small style={{ fontSize: '11px', color: 'var(--ds-text-muted)' }}>
                    Debe coincidir con el nombre de la adición seleccionada por el cliente.
                  </small>
                </div>

                <div className="ds-form-group">
                  <label className="ds-form-label">Insumo del Inventario a Descontar *</label>
                  <select
                    className="ds-select"
                    value={modifierForm.inventory_id}
                    onChange={(e) => setModifierForm({ ...modifierForm, inventory_id: e.target.value })}
                    required
                  >
                    <option value="">Selecciona insumo…</option>
                    {insumos.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name} ({i.unit})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="ds-form-group">
                  <label className="ds-form-label">Cantidad a Descontar por Porción *</label>
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    className="ds-input"
                    value={modifierForm.quantity}
                    onChange={(e) => setModifierForm({ ...modifierForm, quantity: e.target.value })}
                    placeholder="Ej: 2 para 2 lonjas de tocineta o 30 para 30g de queso"
                    required
                  />
                </div>
              </div>

              <div className="ds-modal-footer">
                <button type="button" onClick={() => setModifierModal(false)} className="ds-btn ds-btn-secondary">
                  Cancelar
                </button>
                <button type="submit" disabled={busy} className="ds-btn ds-btn-primary">
                  <CheckCircle2 size={16} /> Guardar Adición
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: PEDIDO INTELIGENTE WHATSAPP */}
      {whatsappModal && (
        <div className="ds-modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && setWhatsappModal(false)}>
          <div className="ds-modal" style={{ maxWidth: '600px' }}>
            <div className="ds-modal-header">
              <h2 className="ds-modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <MessageSquare size={20} color="#25D366" />
                <span>Generador de Pedidos a Proveedores por WhatsApp</span>
              </h2>
              <button className="ds-modal-close" onClick={() => setWhatsappModal(false)}>
                <X size={18} />
              </button>
            </div>

            <div className="ds-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ background: 'var(--ds-bg-elevated)', padding: '12px 14px', borderRadius: '10px', fontSize: '13px' }}>
                El sistema detectó <strong>{purchaseSuggestions.length} insumos</strong> por debajo de su umbral mínimo de seguridad. Selecciona el proveedor para redactar el mensaje listo para enviar.
              </div>

              <div className="ds-form-group">
                <label className="ds-form-label">Filtrar por Proveedor</label>
                <select
                  className="ds-select"
                  value={whatsappSupplierFilter}
                  onChange={(e) => setWhatsappSupplierFilter(e.target.value)}
                >
                  <option value="ALL">Todos los insumos con stock bajo ({purchaseSuggestions.length})</option>
                  {suppliersList.map((sup) => (
                    <option key={sup.name} value={sup.name}>
                      {sup.name} {sup.phone ? `(${sup.phone})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Lista de Insumos Sugeridos */}
              <div style={{ maxHeight: '220px', overflowY: 'auto', border: '1px solid var(--ds-border)', borderRadius: '8px', padding: '8px' }}>
                {purchaseSuggestions
                  .filter((it) => whatsappSupplierFilter === 'ALL' || (it.last_supplier && it.last_supplier.toLowerCase() === whatsappSupplierFilter.toLowerCase()))
                  .map((it) => (
                    <div key={it.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 8px', borderBottom: '1px solid rgba(255,255,255,0.05)', fontSize: '12px' }}>
                      <div>
                        <strong style={{ color: 'var(--ds-text-primary)' }}>{it.name}</strong>
                        <div style={{ color: 'var(--ds-text-muted)', fontSize: '11px' }}>
                          Stock: {Number(it.stock).toLocaleString('es-CO')} {it.unit} | Mínimo: {it.min_stock} {it.unit}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <span className="ds-badge ds-badge-warning" style={{ fontSize: '11px', fontWeight: 'bold' }}>
                          Sugerido: {it.suggested_purchase_units} {it.purchase_unit_display}
                        </span>
                        <div style={{ color: 'var(--ds-text-muted)', fontSize: '10px' }}>
                          Est: {formatCurrency(it.estimated_cost)}
                        </div>
                      </div>
                    </div>
                  ))}
              </div>

              <div className="ds-form-group">
                <label className="ds-form-label">Nota o Instrucción Adicional para el Proveedor</label>
                <input
                  type="text"
                  className="ds-input"
                  value={customWhatsAppNote}
                  onChange={(e) => setCustomWhatsAppNote(e.target.value)}
                  placeholder="Ej: Entregar antes de las 11:00 AM, favor enviar factura electrónica"
                />
              </div>
            </div>

            <div className="ds-modal-footer">
              <button type="button" onClick={() => setWhatsappModal(false)} className="ds-btn ds-btn-secondary">
                Cerrar
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetItems = purchaseSuggestions.filter(
                    (it) => whatsappSupplierFilter === 'ALL' || (it.last_supplier && it.last_supplier.toLowerCase() === whatsappSupplierFilter.toLowerCase())
                  );
                  const supObj = suppliersList.find((s) => s.name.toLowerCase() === whatsappSupplierFilter.toLowerCase()) || { name: whatsappSupplierFilter, phone: targetItems[0]?.supplier_phone };
                  handleSendWhatsAppOrder(supObj, targetItems);
                }}
                disabled={purchaseSuggestions.length === 0}
                className="ds-btn ds-btn-primary"
                style={{ background: '#25D366', borderColor: '#25D366', color: '#fff', fontWeight: '700' }}
              >
                <MessageSquare size={16} /> Abrir Pedido en WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: DETALLE DE AUDITORÍA */}
      {auditDetailModal && selectedAuditDetail && (
        <div className="ds-modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && setAuditDetailModal(false)}>
          <div className="ds-modal" style={{ maxWidth: '640px' }}>
            <div className="ds-modal-header">
              <div>
                <span className="ds-page-kicker" style={{ fontSize: '11px' }}>
                  Auditoría #{selectedAuditDetail.audit.id}
                </span>
                <h2 className="ds-modal-title" style={{ margin: 0 }}>
                  Detalle de Conciliación Física
                </h2>
              </div>
              <button className="ds-modal-close" onClick={() => setAuditDetailModal(false)}>
                <X size={18} />
              </button>
            </div>

            <div className="ds-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px', background: 'var(--ds-bg-elevated)', padding: '12px', borderRadius: '10px', textAlign: 'center' }}>
                <div>
                  <span style={{ fontSize: '10px', textTransform: 'uppercase', color: 'var(--ds-text-muted)', fontWeight: '700' }}>Fecha</span>
                  <div style={{ fontSize: '13px', fontWeight: '700', marginTop: '2px' }}>
                    {formatDateTime(selectedAuditDetail.audit.audit_date || selectedAuditDetail.audit.created_at)}
                  </div>
                </div>
                <div>
                  <span style={{ fontSize: '10px', textTransform: 'uppercase', color: 'var(--ds-text-muted)', fontWeight: '700' }}>Insumos Conciliados</span>
                  <div style={{ fontSize: '15px', fontWeight: '800', color: 'var(--ds-primary)', marginTop: '2px' }}>
                    {selectedAuditDetail.items?.length || 0}
                  </div>
                </div>
                <div>
                  <span style={{ fontSize: '10px', textTransform: 'uppercase', color: 'var(--ds-text-muted)', fontWeight: '700' }}>Discrepancia Total</span>
                  <div style={{ fontSize: '15px', fontWeight: '800', color: 'var(--ds-warning)', marginTop: '2px' }}>
                    {formatCurrency(selectedAuditDetail.audit.total_discrepancy_cost || 0)}
                  </div>
                </div>
              </div>

              <div style={{ maxHeight: '280px', overflowY: 'auto' }}>
                <table className="ds-table w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-neutral-700/50 uppercase ds-text-muted">
                      <th className="py-2 px-3">Insumo</th>
                      <th className="py-2 px-3 text-right">Sistema</th>
                      <th className="py-2 px-3 text-right">Conteo Físico</th>
                      <th className="py-2 px-3 text-right">Diferencia</th>
                      <th className="py-2 px-3 text-right">Impacto en $</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-800">
                    {(selectedAuditDetail.items || []).map((it) => (
                      <tr key={it.id}>
                        <td className="py-2 px-3 font-bold text-neutral-200">{it.inventory_name}</td>
                        <td className="py-2 px-3 text-right font-mono text-neutral-400">
                          {Number(it.system_stock).toLocaleString('es-CO')} {it.inventory_unit}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-neutral-100">
                          {Number(it.counted_stock).toLocaleString('es-CO')} {it.inventory_unit}
                        </td>
                        <td className="py-2 px-3 text-right font-bold" style={{ color: Number(it.difference) < 0 ? 'var(--ds-danger)' : Number(it.difference) > 0 ? 'var(--ds-success)' : 'inherit' }}>
                          {Number(it.difference) > 0 ? `+${it.difference}` : it.difference}
                        </td>
                        <td className="py-2 px-3 text-right font-bold" style={{ color: Number(it.cost_difference) > 0 ? 'var(--ds-warning)' : 'inherit' }}>
                          {formatCurrency(it.cost_difference)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="ds-modal-footer">
              <button type="button" onClick={() => setAuditDetailModal(false)} className="ds-btn ds-btn-secondary">
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL PARA VISUALIZAR FACTURA O COMPROBANTE DE COMPRA */}
      {viewInvoicePurchase && (
        <div
          className="ds-modal-overlay"
          onMouseDown={(e) => e.target === e.currentTarget && setViewInvoicePurchase(null)}
          style={{ zIndex: 99999 }}
        >
          <div className="ds-modal" style={{ maxWidth: '780px', width: '95%', maxHeight: '92vh', display: 'flex', flexDirection: 'column' }}>
            <div className="ds-modal-header" style={{ padding: '16px 20px', borderBottom: '1px solid var(--ds-border)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '8px',
                  background: viewInvoicePurchase.invoice_url?.startsWith('data:application/pdf') ? 'rgba(239, 68, 68, 0.12)' : 'rgba(59, 130, 246, 0.12)',
                  color: viewInvoicePurchase.invoice_url?.startsWith('data:application/pdf') ? '#EF4444' : '#3B82F6',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  {viewInvoicePurchase.invoice_url?.startsWith('data:application/pdf') ? <FileText size={20} /> : <Camera size={20} />}
                </div>
                <div>
                  <h3 className="ds-modal-title" style={{ margin: 0, fontSize: '16px' }}>
                    Factura de Compra {viewInvoicePurchase.id && viewInvoicePurchase.id !== 'Nueva' ? `#${viewInvoicePurchase.id}` : ''}
                  </h3>
                  <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: 'var(--ds-text-secondary)' }}>
                    {viewInvoicePurchase.supplier ? `Proveedor: ${typeof viewInvoicePurchase.supplier === 'object' ? (viewInvoicePurchase.supplier?.name || '') : viewInvoicePurchase.supplier}` : 'Proveedor General'}
                    {viewInvoicePurchase.inventory_title ? ` · Insumo: ${viewInvoicePurchase.inventory_title}` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="ds-modal-close"
                onClick={() => setViewInvoicePurchase(null)}
                style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--ds-text-muted)' }}
              >
                <X size={20} />
              </button>
            </div>

            <div className="ds-modal-body" style={{ padding: '20px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '340px' }}>
              {viewInvoicePurchase.invoice_url ? (
                isPdfSource(viewInvoicePurchase.invoice_url) ? (
                  <PdfDocumentPreview
                    src={viewInvoicePurchase.invoice_url}
                    fileName={`Factura_Compra_${viewInvoicePurchase.id || 'adjunta'}.pdf`}
                    height="480px"
                  />
                ) : (
                  <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', width: '100%', background: 'rgba(0,0,0,0.2)', padding: '12px', borderRadius: '8px', border: '1px solid var(--ds-border)' }}>
                    <img
                      src={viewInvoicePurchase.invoice_url}
                      alt="Factura"
                      style={{ maxWidth: '100%', maxHeight: '520px', objectFit: 'contain', borderRadius: '6px' }}
                    />
                  </div>
                )
              ) : (
                <div className="ds-empty-state" style={{ padding: '40px 20px', textAlign: 'center' }}>
                  <FileText size={36} color="var(--ds-text-muted)" style={{ opacity: 0.5, marginBottom: '8px' }} />
                  <p style={{ color: 'var(--ds-text-muted)' }}>Esta compra no cuenta con un archivo o comprobante adjunto.</p>
                </div>
              )}
            </div>

            <div className="ds-modal-footer" style={{ padding: '14px 20px', borderTop: '1px solid var(--ds-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              {viewInvoicePurchase.invoice_url ? (
                <button
                  type="button"
                  onClick={() => {
                    if (isPdfSource(viewInvoicePurchase.invoice_url)) {
                      openPdfInNewTab(viewInvoicePurchase.invoice_url);
                      return;
                    }
                    const w = window.open('');
                    if (w) {
                      w.document.write(`<body style="margin:0; background:#0f172a; display:flex; justify-content:center; align-items:center; min-height:100vh;"><img src="${viewInvoicePurchase.invoice_url}" style="max-width:100%; max-height:100vh; object-fit:contain;" /></body>`);
                    }
                  }}
                  className="ds-btn ds-btn-secondary ds-btn-sm"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <ExternalLink size={14} /> Abrir en pantalla completa
                </button>
              ) : <div />}
              <button
                type="button"
                onClick={() => setViewInvoicePurchase(null)}
                className="ds-btn ds-btn-primary ds-btn-sm"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
