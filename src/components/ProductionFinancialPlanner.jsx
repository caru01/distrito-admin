import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle, AlertTriangle, Calendar, CheckCircle2, ChevronDown, ChevronRight,
  DollarSign, Edit3, HelpCircle, Layers, PieChart, Plus, RefreshCw, Save,
  ShieldAlert, ShoppingCart, SlidersHorizontal, Sparkles, Target, Trash2, TrendingUp
} from 'lucide-react';
import { formatCurrency } from '../utils/formatters';
import CopMoneyInput from './CopMoneyInput';

const FREQUENCY_OPTIONS = [
  { value: 'DIARIO', label: 'Diario (por día abierto)' },
  { value: 'SEMANAL', label: 'Semanal' },
  { value: 'QUINCENAL', label: 'Quincenal (cada 15 días)' },
  { value: 'MENSUAL', label: 'Mensual' }
];

function computeLocalRates(item, operatingDaysPerWeek = 5, weeksPerMonth = 4) {
  const amt = item.active !== false ? Math.max(0, Number(item.amount) || 0) : 0;
  const daysW = Math.max(1, Number(operatingDaysPerWeek) || 5);
  const daysBiweekly = daysW * 2;
  const daysMonth = daysW * weeksPerMonth;

  let daily = 0;
  let weekly = 0;
  let biweekly = 0;
  let monthly = 0;

  switch (String(item.frequency || 'SEMANAL').toUpperCase()) {
    case 'DIARIO':
      daily = amt;
      weekly = amt * daysW;
      biweekly = amt * daysBiweekly;
      monthly = amt * daysMonth;
      break;
    case 'QUINCENAL':
      biweekly = amt;
      weekly = amt / 2;
      daily = amt / daysBiweekly;
      monthly = amt * (weeksPerMonth / 2);
      break;
    case 'MENSUAL':
      monthly = amt;
      weekly = amt / weeksPerMonth;
      biweekly = (amt / weeksPerMonth) * 2;
      daily = amt / daysMonth;
      break;
    case 'SEMANAL':
    default:
      weekly = amt;
      daily = amt / daysW;
      biweekly = amt * 2;
      monthly = amt * weeksPerMonth;
      break;
  }

  return {
    daily: Math.round(daily),
    weekly: Math.round(weekly),
    biweekly: Math.round(biweekly),
    monthly: Math.round(monthly)
  };
}

function computeLocalCoverage(item, rates, deduct = true) {
  const isActive = item.active !== false;
  const freq = String(item.frequency || 'SEMANAL').toUpperCase();
  const spentToday = Math.max(0, Math.round(Number(item.spent_today) || 0));
  const spentWeek = Math.max(0, Math.round(Number(item.spent_week) || 0));
  const spentFortnight = Math.max(0, Math.round(Number(item.spent_fortnight) || 0));
  const spentMonth = Math.max(0, Math.round(Number(item.spent_month) || 0));

  let periodTarget = rates.weekly;
  let spentInPeriod = spentWeek;
  let periodLabel = 'Semana';
  let coveredBadge = 'Semana cubierta';

  if (freq === 'DIARIO') {
    periodTarget = rates.daily;
    spentInPeriod = spentToday;
    periodLabel = 'Hoy';
    coveredBadge = 'Hoy cubierto';
  } else if (freq === 'QUINCENAL') {
    periodTarget = rates.biweekly;
    spentInPeriod = spentFortnight;
    periodLabel = 'Quincena';
    coveredBadge = 'Quincena cubierta';
  } else if (freq === 'MENSUAL') {
    periodTarget = rates.monthly;
    spentInPeriod = spentMonth;
    periodLabel = 'Mes';
    coveredBadge = 'Mes cubierto';
  }

  const periodRemaining = isActive ? Math.max(0, periodTarget - spentInPeriod) : 0;
  const isPeriodCovered = isActive && periodTarget > 0 && periodRemaining === 0;

  if (!isActive) {
    return {
      period_label: periodLabel,
      covered_badge: coveredBadge,
      period_target: 0,
      spent_in_period: spentInPeriod,
      period_remaining: 0,
      is_period_covered: false,
      to_save_week: 0,
      to_save_today: 0,
      deducted_week: 0,
      deducted_today: 0
    };
  }

  if (!deduct) {
    return {
      period_label: periodLabel,
      covered_badge: coveredBadge,
      period_target: periodTarget,
      spent_in_period: spentInPeriod,
      period_remaining: periodRemaining,
      is_period_covered: isPeriodCovered,
      to_save_week: rates.weekly,
      to_save_today: rates.daily,
      deducted_week: 0,
      deducted_today: 0
    };
  }

  let toSaveWeek = 0;
  if (freq === 'MENSUAL' || freq === 'QUINCENAL') {
    const spentBeforeThisWeek = Math.max(0, spentInPeriod - spentWeek);
    const remainingAtWeekStart = Math.max(0, periodTarget - spentBeforeThisWeek);
    const weekNeeded = Math.min(rates.weekly, remainingAtWeekStart);
    toSaveWeek = Math.max(0, weekNeeded - spentWeek);
  } else {
    toSaveWeek = Math.max(0, rates.weekly - spentWeek);
  }

  let toSaveToday = 0;
  if (freq === 'DIARIO') {
    toSaveToday = Math.max(0, rates.daily - spentToday);
  } else {
    const spentBeforeTodayInWeek = Math.max(0, spentWeek - spentToday);
    let remainingAtDayStartInWeek = 0;
    if (freq === 'MENSUAL' || freq === 'QUINCENAL') {
      const spentBeforeThisWeek = Math.max(0, spentInPeriod - spentWeek);
      const remainingAtWeekStart = Math.max(0, periodTarget - spentBeforeThisWeek);
      const weekCap = Math.min(rates.weekly, remainingAtWeekStart);
      remainingAtDayStartInWeek = Math.max(0, weekCap - spentBeforeTodayInWeek);
    } else {
      remainingAtDayStartInWeek = Math.max(0, rates.weekly - spentBeforeTodayInWeek);
    }
    const dayNeeded = Math.min(rates.daily, remainingAtDayStartInWeek);
    toSaveToday = Math.max(0, dayNeeded - spentToday);
  }

  return {
    period_label: periodLabel,
    covered_badge: coveredBadge,
    period_target: periodTarget,
    spent_in_period: spentInPeriod,
    period_remaining: periodRemaining,
    is_period_covered: isPeriodCovered,
    to_save_week: toSaveWeek,
    to_save_today: toSaveToday,
    deducted_week: Math.max(0, rates.weekly - toSaveWeek),
    deducted_today: Math.max(0, rates.daily - toSaveToday)
  };
}

export default function ProductionFinancialPlanner({
  financialData,
  loadingFinancial,
  selectedDate,
  onDateChange,
  onReloadFinancial,
  onSaveBudget,
  onQuickRegisterExpense,
  savingBudget,
  planAnalysis,
  onApplySuggestedTargets
}) {
  // 'DAY' | 'WEEK' | 'PLAN_PROJECTION'
  const [envelopeMode, setEnvelopeMode] = useState('DAY');
  const [editorOpen, setEditorOpen] = useState(false);
  const [draftBudget, setDraftBudget] = useState(null);
  const [isDirty, setIsDirty] = useState(false);
  const [newItemGroup, setNewItemGroup] = useState('FIJO_OPERATIVO');

  // Sincronizar borrador editable cuando cargan datos del servidor (si no hay cambios sin guardar)
  useEffect(() => {
    if (financialData?.budget && !isDirty) {
      setDraftBudget({
        horizon: financialData.budget.horizon || 'SEMANAL',
        use_schedule_days: financialData.budget.use_schedule_days !== false,
        custom_operating_days_per_week: financialData.budget.custom_operating_days_per_week || 5,
        weeks_per_month: financialData.budget.weeks_per_month || 4,
        deduct_registered_expenses: financialData.budget.deduct_registered_expenses !== false,
        items: (financialData.budget.items || []).map((it) => ({
          id: it.id,
          group: it.group,
          name: it.name,
          amount: Number(it.amount) || 0,
          frequency: it.frequency || 'SEMANAL',
          active: it.active !== false,
          expense_category: it.expense_category || '',
          expense_keywords: Array.isArray(it.expense_keywords) ? it.expense_keywords.join(', ') : (it.expense_keywords || ''),
          spent_today: Number(it.spent_today) || 0,
          spent_week: Number(it.spent_week) || 0,
          spent_fortnight: Number(it.spent_fortnight) || 0,
          spent_month: Number(it.spent_month) || 0
        }))
      });
    }
  }, [financialData, isDirty]);

  const scheduleDaysCount = financialData?.schedule?.schedule_days_count || 5;
  const activeScheduleDays = financialData?.schedule?.active_days || [];

  const effectiveOperatingDays = useMemo(() => {
    if (!draftBudget) return financialData?.schedule?.operating_days_per_week || 5;
    return draftBudget.use_schedule_days
      ? scheduleDaysCount
      : Math.min(7, Math.max(1, parseInt(draftBudget.custom_operating_days_per_week, 10) || 5));
  }, [draftBudget, financialData, scheduleDaysCount]);

  // Recalcular en tiempo real apenas el usuario edite cualquier valor del presupuesto
  const liveComputed = useMemo(() => {
    const items = draftBudget?.items || [];
    const weeksPerMonth = draftBudget?.weeks_per_month || 4;
    const deduct = draftBudget ? draftBudget.deduct_registered_expenses !== false : true;

    const enriched = items.map((it) => {
      const rates = computeLocalRates(it, effectiveOperatingDays, weeksPerMonth);
      const coverage = computeLocalCoverage(it, rates, deduct);
      return {
        ...it,
        rates,
        ...coverage
      };
    });

    const varItems = enriched.filter((i) => i.group === 'VARIABLE_COCINA');
    const fixItems = enriched.filter((i) => i.group === 'FIJO_OPERATIVO');

    const sumRate = (list, key) => list.reduce((acc, x) => acc + (x.rates[key] || 0), 0);
    const sumField = (list, key) => list.reduce((acc, x) => acc + (Number(x[key]) || 0), 0);

    const varDaily = sumRate(varItems, 'daily');
    const varWeekly = sumRate(varItems, 'weekly');
    const varMonthly = sumRate(varItems, 'monthly');
    const varToSaveToday = deduct ? sumField(varItems, 'to_save_today') : varDaily;
    const varToSaveWeek = deduct ? sumField(varItems, 'to_save_week') : varWeekly;
    const varDeductedToday = deduct ? sumField(varItems, 'deducted_today') : 0;
    const varDeductedWeek = deduct ? sumField(varItems, 'deducted_week') : 0;
    const coveredVarItems = varItems.filter((i) => i.is_period_covered);

    const fixDaily = sumRate(fixItems, 'daily');
    const fixWeekly = sumRate(fixItems, 'weekly');
    const fixMonthly = sumRate(fixItems, 'monthly');
    const fixToSaveToday = deduct ? sumField(fixItems, 'to_save_today') : fixDaily;
    const fixToSaveWeek = deduct ? sumField(fixItems, 'to_save_week') : fixWeekly;
    const fixDeductedToday = deduct ? sumField(fixItems, 'deducted_today') : 0;
    const fixDeductedWeek = deduct ? sumField(fixItems, 'deducted_week') : 0;
    const coveredFixItems = fixItems.filter((i) => i.is_period_covered);

    const marginPct = financialData?.totals?.avg_gross_margin_pct || 43;
    const marginRatio = Math.min(0.85, Math.max(0.15, marginPct / 100));

    const combinedDaily = varDaily + fixDaily;
    const combinedWeekly = varWeekly + fixWeekly;
    const combinedMonthly = varMonthly + fixMonthly;

    const dailyBreakEven = Math.round(combinedDaily / marginRatio);
    const weeklyBreakEven = Math.round(combinedWeekly / marginRatio);

    // Datos reales de ventas hoy / semana
    const dayData = financialData?.envelopes?.day || { orders_count: 0, food_revenue: 0, envelope_1_recipes: 0 };
    const weekData = financialData?.envelopes?.week || { orders_count: 0, days_worked_so_far: 0, food_revenue: 0, envelope_1_recipes: 0 };

    // Modo seleccionado para las tarjetas de Sobres
    let activeView;
    if (envelopeMode === 'DAY') {
      const rev = dayData.food_revenue || 0;
      const env1 = dayData.envelope_1_recipes || 0;
      const netProfit = Math.round(rev - env1 - varDaily - fixDaily);
      activeView = {
        label: `Cierre / Sobres del Día (${selectedDate || financialData?.target_date || 'Hoy'})`,
        ordersCount: dayData.orders_count || 0,
        revenue: rev,
        breakEven: dailyBreakEven,
        env1Recipes: env1,
        env2Quota: varDaily,
        env2Spent: varDeductedToday,
        env2ToSave: varToSaveToday,
        env3Quota: fixDaily,
        env3Spent: fixDeductedToday,
        env3ToSave: fixToSaveToday,
        env4NetProfit: netProfit,
        isProjection: false
      };
    } else if (envelopeMode === 'WEEK') {
      const rev = weekData.food_revenue || 0;
      const env1 = weekData.envelope_1_recipes || 0;
      const netProfit = Math.round(rev - env1 - varWeekly - fixWeekly);
      activeView = {
        label: `Acumulado de la Semana (${financialData?.week_range?.start || ''} a ${financialData?.week_range?.end || ''})`,
        ordersCount: weekData.orders_count || 0,
        daysWorked: weekData.days_worked_so_far || 0,
        revenue: rev,
        breakEven: weeklyBreakEven,
        env1Recipes: env1,
        env2Quota: varWeekly,
        env2Spent: varDeductedWeek,
        env2ToSave: varToSaveWeek,
        env3Quota: fixWeekly,
        env3Spent: fixDeductedWeek,
        env3ToSave: fixToSaveWeek,
        env4NetProfit: netProfit,
        isProjection: false
      };
    } else {
      // Proyección según la Meta del Plan configurada abajo (sin descontar inventario físico)
      const isDailyPlan = (draftBudget?.horizon || 'SEMANAL') === 'DIARIO';
      const rev = Math.round(planAnalysis?.totalProjectedRevenue || 0);
      const env1 = Math.round(planAnalysis?.totalMaterialsCost || 0);
      const qVar = isDailyPlan ? varDaily : varWeekly;
      const qFix = isDailyPlan ? fixDaily : fixWeekly;
      const netVar = isDailyPlan ? varToSaveToday : varToSaveWeek;
      const netFix = isDailyPlan ? fixToSaveToday : fixToSaveWeek;
      const netProfit = Math.round(rev - env1 - qVar - qFix);
      activeView = {
        label: `Simulación al cumplir Meta ${isDailyPlan ? 'Diaria (1 día)' : `Semanal (${effectiveOperatingDays} días)`} del Plan (${planAnalysis?.totalPlannedUnits || 0} uds)`,
        ordersCount: null,
        revenue: rev,
        breakEven: isDailyPlan ? dailyBreakEven : weeklyBreakEven,
        env1Recipes: env1,
        env2Quota: qVar,
        env2Spent: Math.max(0, qVar - netVar),
        env2ToSave: netVar,
        env3Quota: qFix,
        env3Spent: Math.max(0, qFix - netFix),
        env3ToSave: netFix,
        env4NetProfit: netProfit,
        isProjection: true
      };
    }

    return {
      varItems,
      fixItems,
      coveredVarItems,
      coveredFixItems,
      varDaily,
      varWeekly,
      varMonthly,
      varToSaveToday,
      varToSaveWeek,
      fixDaily,
      fixWeekly,
      fixMonthly,
      fixToSaveToday,
      fixToSaveWeek,
      combinedDaily,
      combinedWeekly,
      combinedMonthly,
      dailyBreakEven,
      weeklyBreakEven,
      marginPct,
      deduct,
      activeView
    };
  }, [draftBudget, effectiveOperatingDays, financialData, envelopeMode, selectedDate, planAnalysis]);

  const handleFieldChange = (key, val) => {
    setDraftBudget((prev) => ({ ...(prev || {}), [key]: val }));
    setIsDirty(true);
  };

  const handleItemChange = (id, key, val) => {
    setDraftBudget((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        items: prev.items.map((it) => (it.id === id ? { ...it, [key]: val } : it))
      };
    });
    setIsDirty(true);
  };

  const handleAddItem = (group) => {
    const newId = `custom_${Date.now()}`;
    setDraftBudget((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        items: [
          ...prev.items,
          {
            id: newId,
            group,
            name: group === 'VARIABLE_COCINA' ? 'Nuevo insumo variable' : 'Nuevo gasto fijo / operativo',
            amount: 0,
            frequency: 'SEMANAL',
            active: true,
            expense_category: '',
            expense_keywords: '',
            spent_today: 0,
            spent_week: 0
          }
        ]
      };
    });
    setIsDirty(true);
  };

  const handleRemoveItem = (id, name) => {
    if (!window.confirm(`¿Eliminar el rubro "${name}" del presupuesto?`)) return;
    setDraftBudget((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        items: prev.items.filter((it) => it.id !== id)
      };
    });
    setIsDirty(true);
  };

  const handleSave = async () => {
    if (!draftBudget) return;
    const payload = {
      horizon: draftBudget.horizon,
      use_schedule_days: draftBudget.use_schedule_days,
      custom_operating_days_per_week: Number(draftBudget.custom_operating_days_per_week) || 5,
      weeks_per_month: Number(draftBudget.weeks_per_month) || 4,
      deduct_registered_expenses: draftBudget.deduct_registered_expenses,
      items: draftBudget.items.map((it) => ({
        id: it.id,
        group: it.group,
        name: it.name,
        amount: Math.max(0, Math.round(Number(it.amount) || 0)),
        frequency: it.frequency,
        active: it.active !== false,
        expense_category: it.expense_category || '',
        expense_keywords: String(it.expense_keywords || '')
          .split(',')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean)
      }))
    };
    const ok = await onSaveBudget(payload);
    if (ok) {
      setIsDirty(false);
    }
  };

  const duplicateWarnings = financialData?.anti_duplication?.controlled_items_in_expenses_week || [];
  const { activeView } = liveComputed;
  const breakEvenProgress = activeView.breakEven > 0
    ? Math.min(100, Math.round((activeView.revenue / activeView.breakEven) * 100))
    : 100;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* BLOQUE PRINCIPAL: SOBRES FINANCIEROS Y PUNTO DE EQUILIBRIO */}
      <div className="ds-card" style={{ padding: '18px', border: '1.5px solid rgba(16, 185, 129, 0.28)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap', marginBottom: '14px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '18px' }}>💰</span>
              <h4 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: 'var(--ds-text-primary)' }}>
                Sobres de Caja & Reserva Financiera ({effectiveOperatingDays} días operativos/sem)
              </h4>
              {isDirty && (
                <span className="ds-badge" style={{ background: 'rgba(245, 158, 11, 0.16)', color: '#d97706', border: '1px solid rgba(245, 158, 11, 0.4)', fontSize: '11px', fontWeight: '700' }}>
                  Cambios sin guardar (recalculado en vivo)
                </span>
              )}
            </div>
            <p style={{ margin: '4px 0 0 0', fontSize: '12.5px', color: 'var(--ds-text-secondary)' }}>
              Indica cuánto dinero ir apartando de tus ventas reales para reponer inventario, comprar salsas/verduras/ripio y cubrir arriendo, nómina, publicidad, gas y aseo. <strong>Las proyecciones nunca descuentan stock físico.</strong>
            </p>
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            {/* Selector de modo de visualización */}
            <div style={{ display: 'inline-flex', background: 'var(--ds-surface-secondary, rgba(255,255,255,0.05))', padding: '3px', borderRadius: '8px', border: '1px solid var(--ds-border-color)' }}>
              <button
                type="button"
                onClick={() => setEnvelopeMode('DAY')}
                className="ds-btn ds-btn-sm"
                style={{
                  background: envelopeMode === 'DAY' ? '#10b981' : 'transparent',
                  color: envelopeMode === 'DAY' ? '#fff' : 'var(--ds-text-secondary)',
                  border: 'none',
                  fontWeight: '700',
                  fontSize: '12px',
                  padding: '4px 10px'
                }}
              >
                Hoy
              </button>
              <button
                type="button"
                onClick={() => setEnvelopeMode('WEEK')}
                className="ds-btn ds-btn-sm"
                style={{
                  background: envelopeMode === 'WEEK' ? '#3b82f6' : 'transparent',
                  color: envelopeMode === 'WEEK' ? '#fff' : 'var(--ds-text-secondary)',
                  border: 'none',
                  fontWeight: '700',
                  fontSize: '12px',
                  padding: '4px 10px'
                }}
              >
                Esta Semana
              </button>
              <button
                type="button"
                onClick={() => setEnvelopeMode('PLAN_PROJECTION')}
                className="ds-btn ds-btn-sm"
                style={{
                  background: envelopeMode === 'PLAN_PROJECTION' ? '#7c3aed' : 'transparent',
                  color: envelopeMode === 'PLAN_PROJECTION' ? '#fff' : 'var(--ds-text-secondary)',
                  border: 'none',
                  fontWeight: '700',
                  fontSize: '12px',
                  padding: '4px 10px'
                }}
                title="Simula cuánto dejará tu Plan de Producción configurado sin afectar el inventario"
              >
                Simular Meta Plan
              </button>
            </div>

            {envelopeMode === 'DAY' && (
              <input
                type="date"
                className="ds-input ds-input-sm"
                value={selectedDate}
                onChange={(e) => onDateChange(e.target.value)}
                style={{ width: '142px', height: '32px', fontSize: '12px' }}
                title="Consultar sobres de una fecha específica"
              />
            )}

            <button
              type="button"
              onClick={() => setEditorOpen((v) => !v)}
              className={`ds-btn ds-btn-sm ${editorOpen || isDirty ? 'ds-btn-primary' : 'ds-btn-secondary'}`}
              style={isDirty ? { background: '#f59e0b', borderColor: '#f59e0b', color: '#fff', fontWeight: '700' } : {}}
            >
              <SlidersHorizontal size={14} />
              {editorOpen ? 'Ocultar Presupuesto Editable' : 'Editar Gastos, Salarios y Salsas'}
            </button>
          </div>
        </div>

        {/* BARRA DE PUNTO DE EQUILIBRIO */}
        <div style={{
          background: 'var(--ds-surface-secondary, rgba(255,255,255,0.03))',
          border: '1px solid var(--ds-border-color)',
          borderRadius: '10px',
          padding: '12px 14px',
          marginBottom: '14px'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '6px', fontSize: '12.5px' }}>
            <div>
              <strong style={{ color: 'var(--ds-text-primary)' }}>{activeView.label}</strong>
              {activeView.ordersCount !== null && (
                <span style={{ color: 'var(--ds-text-muted)', marginLeft: '8px' }}>
                  ({activeView.ordersCount} {activeView.ordersCount === 1 ? 'pedido' : 'pedidos'} • Venta comida: <strong style={{ color: '#10b981' }}>{formatCurrency(activeView.revenue)}</strong>)
                </span>
              )}
              {activeView.isProjection && (
                <span style={{ color: '#8b5cf6', marginLeft: '8px', fontWeight: '700' }}>
                  (Venta proyectada del plan: {formatCurrency(activeView.revenue)})
                </span>
              )}
            </div>
            <div style={{ fontSize: '12px', color: 'var(--ds-text-secondary)' }}>
              Punto de equilibrio ({liveComputed.marginPct}% margen receta):{' '}
              <strong style={{ color: activeView.revenue >= activeView.breakEven ? '#10b981' : '#f59e0b' }}>
                {formatCurrency(activeView.breakEven)}
              </strong>{' '}
              ({breakEvenProgress}%)
            </div>
          </div>
          <div style={{ width: '100%', height: '8px', background: 'rgba(148, 163, 184, 0.2)', borderRadius: '999px', overflow: 'hidden' }}>
            <div
              style={{
                width: `${breakEvenProgress}%`,
                height: '100%',
                background: activeView.revenue >= activeView.breakEven
                  ? 'linear-gradient(90deg, #10b981, #059669)'
                  : 'linear-gradient(90deg, #f59e0b, #eab308)',
                transition: 'width 0.3s ease'
              }}
            />
          </div>
        </div>

        {/* TARJETAS DE LOS 4 SOBRES */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(235px, 1fr))', gap: '12px' }}>
          {/* SOBRE 1: REPOSICIÓN INVENTARIO RECETAS */}
          <div style={{
            border: '1px solid var(--ds-border-color)',
            borderLeft: '4px solid #3b82f6',
            borderRadius: '10px',
            padding: '14px',
            background: 'rgba(59, 130, 246, 0.04)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span style={{ fontSize: '11.5px', fontWeight: '800', textTransform: 'uppercase', color: '#3b82f6' }}>
                1. 🥩 Sobre Inventario (Recetas)
              </span>
              <ShoppingCart size={16} color="#3b82f6" />
            </div>
            <div style={{ fontSize: '22px', fontWeight: '900', color: 'var(--ds-text-primary)' }}>
              {formatCurrency(activeView.env1Recipes)}
            </div>
            <div style={{ fontSize: '11.5px', color: 'var(--ds-text-secondary)', marginTop: '4px' }}>
              {activeView.isProjection
                ? 'Costo teórico de receta de toda la meta'
                : 'Guardar para reponer pan, carne, salchicha, queso, papas, gaseosa y empaque vendido'}
            </div>
            {planAnalysis?.totalEstimatedCost > 0 && (
              <div style={{ marginTop: '8px', paddingTop: '6px', borderTop: '1px dashed var(--ds-border-color)', fontSize: '11px', color: '#f59e0b', fontWeight: '700' }}>
                🛒 Faltante actual en stock para cumplir plan: {formatCurrency(planAnalysis.totalEstimatedCost)}
              </div>
            )}
          </div>

          {/* SOBRE 2: SALSAS, VERDURAS, ACEITE Y RIPIO */}
          <div style={{
            border: '1px solid var(--ds-border-color)',
            borderLeft: '4px solid #f59e0b',
            borderRadius: '10px',
            padding: '14px',
            background: 'rgba(245, 158, 11, 0.04)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span style={{ fontSize: '11.5px', fontWeight: '800', textTransform: 'uppercase', color: '#d97706' }}>
                2. 🥬 Sobre Salsas, Verdura y Ripio
              </span>
              <Layers size={16} color="#f59e0b" />
            </div>
            <div style={{ fontSize: '22px', fontWeight: '900', color: 'var(--ds-text-primary)' }}>
              {formatCurrency(activeView.env2ToSave)}
            </div>
            <div style={{ fontSize: '11.5px', color: 'var(--ds-text-secondary)', marginTop: '4px' }}>
              Cuota total: <strong>{formatCurrency(activeView.env2Quota)}</strong>
              {liveComputed.deduct && activeView.env2Spent > 0 && (
                <span style={{ color: '#10b981', marginLeft: '6px', fontWeight: '700' }}>
                  (Cubierto {formatCurrency(activeView.env2Spent)})
                </span>
              )}
            </div>
            {liveComputed.deduct && liveComputed.coveredVarItems.length > 0 && (
              <div style={{ marginTop: '6px', fontSize: '10.8px', color: '#059669', fontWeight: '700' }}>
                ✓ En $0 ({liveComputed.coveredVarItems.map((c) => `${c.name.split('(')[0].trim()} · ${c.period_label}`).join(', ')})
              </div>
            )}
            <div style={{ marginTop: '6px', fontSize: '11px', color: 'var(--ds-text-muted)' }}>
              Mayonesa, piña, lechuga diaria, aceite ({formatCurrency(liveComputed.varWeekly)}/sem • {formatCurrency(liveComputed.varMonthly)}/mes)
            </div>
          </div>

          {/* SOBRE 3: COMPROMISOS FIJOS Y NÓMINA */}
          <div style={{
            border: '1px solid var(--ds-border-color)',
            borderLeft: '4px solid #8b5cf6',
            borderRadius: '10px',
            padding: '14px',
            background: 'rgba(139, 92, 246, 0.04)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span style={{ fontSize: '11.5px', fontWeight: '800', textTransform: 'uppercase', color: '#8b5cf6' }}>
                3. 🏠 Sobre Fijos, Nómina y Ads
              </span>
              <Calendar size={16} color="#8b5cf6" />
            </div>
            <div style={{ fontSize: '22px', fontWeight: '900', color: 'var(--ds-text-primary)' }}>
              {formatCurrency(activeView.env3ToSave)}
            </div>
            <div style={{ fontSize: '11.5px', color: 'var(--ds-text-secondary)', marginTop: '4px' }}>
              Cuota total: <strong>{formatCurrency(activeView.env3Quota)}</strong>
              {liveComputed.deduct && activeView.env3Spent > 0 && (
                <span style={{ color: '#10b981', marginLeft: '6px', fontWeight: '700' }}>
                  (Cubierto {formatCurrency(activeView.env3Spent)})
                </span>
              )}
            </div>
            {liveComputed.deduct && liveComputed.coveredFixItems.length > 0 && (
              <div style={{ marginTop: '6px', fontSize: '10.8px', color: '#059669', fontWeight: '700' }}>
                ✓ En $0 ({liveComputed.coveredFixItems.map((c) => `${c.name.split('(')[0].trim()} · ${c.period_label}`).join(', ')})
              </div>
            )}
            <div style={{ marginTop: '6px', fontSize: '11px', color: 'var(--ds-text-muted)' }}>
              Cocinero, arriendo, publicidad, gas, aseo ({formatCurrency(liveComputed.fixWeekly)}/sem • {formatCurrency(liveComputed.fixMonthly)}/mes)
            </div>
          </div>

          {/* SOBRE 4: GANANCIA NETA LIBRE */}
          <div style={{
            border: '1px solid var(--ds-border-color)',
            borderLeft: `4px solid ${activeView.env4NetProfit >= 0 ? '#10b981' : '#ef4444'}`,
            borderRadius: '10px',
            padding: '14px',
            background: activeView.env4NetProfit >= 0 ? 'rgba(16, 185, 129, 0.06)' : 'rgba(239, 68, 68, 0.05)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span style={{ fontSize: '11.5px', fontWeight: '800', textTransform: 'uppercase', color: activeView.env4NetProfit >= 0 ? '#10b981' : '#ef4444' }}>
                4. 💰 Ganancia Libre Real
              </span>
              <TrendingUp size={16} color={activeView.env4NetProfit >= 0 ? '#10b981' : '#ef4444'} />
            </div>
            <div style={{ fontSize: '22px', fontWeight: '900', color: activeView.env4NetProfit >= 0 ? '#10b981' : '#ef4444' }}>
              {formatCurrency(activeView.env4NetProfit)}
            </div>
            <div style={{ fontSize: '11.5px', color: 'var(--ds-text-secondary)', marginTop: '4px' }}>
              {activeView.env4NetProfit >= 0
                ? 'Utilidad limpia después de cubrir recetas, salsas/verduras y todos tus gastos fijos'
                : `Faltan ${formatCurrency(Math.abs(activeView.env4NetProfit))} de margen para cubrir todas las cuotas del periodo`}
            </div>
          </div>
        </div>

        {/* ALERTA ANTI-DUPLICACIÓN SI SE DETECTARON INSUMOS DE RECETA EN GASTOS */}
        {duplicateWarnings.length > 0 && (
          <div style={{
            marginTop: '12px',
            padding: '10px 14px',
            borderRadius: '8px',
            background: 'rgba(59, 130, 246, 0.08)',
            border: '1px solid rgba(59, 130, 246, 0.3)',
            fontSize: '12px',
            color: 'var(--ds-text-secondary)',
            display: 'flex',
            alignItems: 'center',
            gap: '10px'
          }}>
            <ShieldAlert size={18} color="#3b82f6" style={{ flexShrink: 0 }} />
            <div>
              <strong style={{ color: 'var(--ds-text-primary)' }}>Protección Anti-Duplicación Activa:</strong> Detectamos {duplicateWarnings.length} compra(s) esta semana en el módulo Gastos que corresponden a insumos con receta (ej: <em>{duplicateWarnings.slice(0, 2).map((d) => `${d.description} ${formatCurrency(d.amount)}`).join(', ')}</em>). El sistema <strong>no las duplicó</strong> en los Sobres 2 y 3 porque ya se reservan en el Sobre 1. Regístralas siempre en <strong>Inventario → Compras</strong> para sumar stock.
            </div>
          </div>
        )}
      </div>

      {/* PANEL DESPLEGABLE: CONFIGURADOR 100% EDITABLE DE PRESUPUESTO */}
      {editorOpen && draftBudget && (
        <div className="ds-card" style={{ padding: '18px', border: '1.5px solid #8b5cf6' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px', paddingBottom: '12px', borderBottom: '1px solid var(--ds-border-color)' }}>
            <div>
              <h4 style={{ margin: 0, fontSize: '15.5px', fontWeight: '800', color: 'var(--ds-text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Edit3 size={16} color="#8b5cf6" /> Presupuesto Operativo Editable (Recálculo Automático)
              </h4>
              <p style={{ margin: '3px 0 0 0', fontSize: '12px', color: 'var(--ds-text-muted)' }}>
                Cambia cualquier valor o frecuencia (Diario, Semanal, Quincenal, Mensual): las cuotas diarias, semanales y mensuales se actualizan al instante.
              </p>
            </div>

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={onReloadFinancial}
                disabled={loadingFinancial || savingBudget}
                className="ds-btn ds-btn-secondary ds-btn-sm"
              >
                <RefreshCw size={13} /> Recargar
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={savingBudget}
                className="ds-btn ds-btn-primary ds-btn-sm"
                style={{ background: '#10b981', borderColor: '#10b981', color: '#fff', fontWeight: '800' }}
              >
                <Save size={14} /> {savingBudget ? 'Guardando...' : 'Guardar Cambios del Presupuesto'}
              </button>
            </div>
          </div>

          {/* PARÁMETROS GENERALES DE CÁLCULO */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '12px',
            marginBottom: '18px',
            padding: '12px',
            borderRadius: '8px',
            background: 'var(--ds-surface-secondary, rgba(255,255,255,0.03))',
            border: '1px solid var(--ds-border-color)'
          }}>
            <div>
              <label style={{ display: 'block', fontSize: '11.5px', fontWeight: '700', color: 'var(--ds-text-secondary)', marginBottom: '4px' }}>
                Horizonte de las Metas de Producción
              </label>
              <select
                className="ds-select ds-select-sm"
                value={draftBudget.horizon}
                onChange={(e) => handleFieldChange('horizon', e.target.value)}
                style={{ width: '100%' }}
              >
                <option value="SEMANAL">Plan Semanal ({effectiveOperatingDays} días abiertos)</option>
                <option value="DIARIO">Plan Diario (1 día abierto)</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11.5px', fontWeight: '700', color: 'var(--ds-text-secondary)', marginBottom: '4px' }}>
                Días Operativos por Semana
              </label>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '12px', cursor: 'pointer', whiteSpace: 'nowrap' }}>
                  <input
                    type="checkbox"
                    checked={draftBudget.use_schedule_days}
                    onChange={(e) => handleFieldChange('use_schedule_days', e.target.checked)}
                  />
                  Leer de Horarios ({scheduleDaysCount}d)
                </label>
                {!draftBudget.use_schedule_days && (
                  <input
                    type="number"
                    min="1"
                    max="7"
                    className="ds-input ds-input-sm"
                    style={{ width: '64px', textAlign: 'center', fontWeight: '700' }}
                    value={draftBudget.custom_operating_days_per_week}
                    onChange={(e) => handleFieldChange('custom_operating_days_per_week', e.target.value)}
                  />
                )}
              </div>
              {activeScheduleDays.length > 0 && (
                <div style={{ fontSize: '10.5px', color: 'var(--ds-text-muted)', marginTop: '3px' }}>
                  Activos: {activeScheduleDays.join(', ')}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center' }}>
              <label style={{ display: 'flex', alignItems: 'flex-start', gap: '7px', fontSize: '12px', cursor: 'pointer', color: 'var(--ds-text-secondary)' }}>
                <input
                  type="checkbox"
                  checked={draftBudget.deduct_registered_expenses}
                  onChange={(e) => handleFieldChange('deduct_registered_expenses', e.target.checked)}
                  style={{ marginTop: '2px' }}
                />
                <span>
                  <strong>Descontar automáticamente compras registradas en Gastos</strong>
                  <span style={{ display: 'block', fontSize: '11px', color: 'var(--ds-text-muted)' }}>
                    Si pagas lechuga o aseo hoy y lo anotas en Gastos, se resta del sobre para no apartarlo dos veces.
                  </span>
                </span>
              </label>
            </div>
          </div>

          {/* SECCIÓN A: INSUMOS VARIABLES SIN RECETA EXACTA */}
          {[
            {
              groupKey: 'VARIABLE_COCINA',
              title: 'A. 🥬 Insumos Variables de Cocina (Sin receta por gramo: Salsas, Lechuga, Aceite, Ripio)',
              badgeColor: '#d97706',
              rows: liveComputed.varItems,
              subDaily: liveComputed.varDaily,
              subWeekly: liveComputed.varWeekly,
              subMonthly: liveComputed.varMonthly
            },
            {
              groupKey: 'FIJO_OPERATIVO',
              title: 'B. 🏠 Compromisos Fijos, Nómina y Operación (Cocinero, Arriendo, Publicidad, Gas, Aseo, Servicios)',
              badgeColor: '#8b5cf6',
              rows: liveComputed.fixItems,
              subDaily: liveComputed.fixDaily,
              subWeekly: liveComputed.fixWeekly,
              subMonthly: liveComputed.fixMonthly
            }
          ].map((sec) => (
            <div key={sec.groupKey} style={{ marginBottom: '18px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
                <h5 style={{ margin: 0, fontSize: '13.5px', fontWeight: '800', color: sec.badgeColor }}>
                  {sec.title}
                </h5>
                <button
                  type="button"
                  onClick={() => handleAddItem(sec.groupKey)}
                  className="ds-btn ds-btn-secondary ds-btn-sm"
                  style={{ fontSize: '11.5px', padding: '3px 9px' }}
                >
                  <Plus size={13} /> Agregar rubro
                </button>
              </div>

              <div style={{ overflowX: 'auto', border: '1px solid var(--ds-border-color)', borderRadius: '8px' }}>
                <table className="ds-table" style={{ width: '100%', fontSize: '12px', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: 'var(--ds-surface-secondary, rgba(255,255,255,0.04))', borderBottom: '1px solid var(--ds-border-color)' }}>
                      <th style={{ padding: '8px 10px', width: '40px', textAlign: 'center' }}>Activo</th>
                      <th style={{ padding: '8px 10px', textAlign: 'left', minWidth: '210px' }}>Rubro / Concepto</th>
                      <th style={{ padding: '8px 10px', textAlign: 'right', width: '130px' }}>Valor ($)</th>
                      <th style={{ padding: '8px 10px', textAlign: 'left', width: '170px' }}>Frecuencia</th>
                      <th style={{ padding: '8px 10px', textAlign: 'right' }}>Reserva / Día</th>
                      <th style={{ padding: '8px 10px', textAlign: 'right' }}>Semanal</th>
                      <th style={{ padding: '8px 10px', textAlign: 'right' }}>Mensual</th>
                      <th style={{ padding: '8px 10px', textAlign: 'right', minWidth: '155px' }}>Pagado en Periodo</th>
                      <th style={{ padding: '8px 8px', width: '38px' }} />
                    </tr>
                  </thead>
                  <tbody>
                    {sec.rows.map((row) => (
                      <tr key={row.id} style={{ borderBottom: '1px solid var(--ds-border-color)', opacity: row.active !== false ? 1 : 0.5 }}>
                        <td style={{ padding: '6px 10px', textAlign: 'center' }}>
                          <input
                            type="checkbox"
                            checked={row.active !== false}
                            onChange={(e) => handleItemChange(row.id, 'active', e.target.checked)}
                          />
                        </td>
                        <td style={{ padding: '6px 10px' }}>
                          <input
                            type="text"
                            className="ds-input ds-input-sm"
                            value={row.name}
                            onChange={(e) => handleItemChange(row.id, 'name', e.target.value)}
                            style={{ width: '100%', fontWeight: '600', height: '30px' }}
                          />
                        </td>
                        <td style={{ padding: '6px 10px', textAlign: 'right' }}>
                          <CopMoneyInput
                            className="ds-input ds-input-sm"
                            value={row.amount === 0 ? '' : row.amount}
                            allowZero={false}
                            placeholder="0"
                            onValueChange={(raw, num) => handleItemChange(row.id, 'amount', raw === '' ? 0 : num)}
                            wrapperStyle={{ width: '128px', marginLeft: 'auto' }}
                            style={{ textAlign: 'right', fontWeight: '800', height: '30px' }}
                          />
                        </td>
                        <td style={{ padding: '6px 10px' }}>
                          <select
                            className="ds-select ds-select-sm"
                            value={row.frequency}
                            onChange={(e) => handleItemChange(row.id, 'frequency', e.target.value)}
                            style={{ width: '100%', height: '30px' }}
                          >
                            {FREQUENCY_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>{opt.label}</option>
                            ))}
                          </select>
                        </td>
                        <td style={{ padding: '6px 10px', textAlign: 'right', fontWeight: '800', color: liveComputed.deduct && row.is_period_covered ? '#10b981' : sec.badgeColor, whiteSpace: 'nowrap' }}>
                          {liveComputed.deduct && row.is_period_covered ? (
                            <div>
                              <div>$ 0 hoy</div>
                              <div style={{ fontSize: '10px', color: 'var(--ds-text-muted)', fontWeight: '500', textDecoration: 'line-through' }}>
                                {formatCurrency(row.rates.daily)}
                              </div>
                            </div>
                          ) : (
                            formatCurrency(row.rates.daily)
                          )}
                        </td>
                        <td style={{ padding: '6px 10px', textAlign: 'right', fontWeight: '600', whiteSpace: 'nowrap', color: liveComputed.deduct && row.is_period_covered ? '#10b981' : 'inherit' }}>
                          {liveComputed.deduct && row.is_period_covered ? (
                            <div>
                              <div>$ 0 sem.</div>
                              <div style={{ fontSize: '10px', color: 'var(--ds-text-muted)', fontWeight: '500', textDecoration: 'line-through' }}>
                                {formatCurrency(row.rates.weekly)}
                              </div>
                            </div>
                          ) : (
                            formatCurrency(row.rates.weekly)
                          )}
                        </td>
                        <td style={{ padding: '6px 10px', textAlign: 'right', color: 'var(--ds-text-secondary)', whiteSpace: 'nowrap' }}>
                          {formatCurrency(row.rates.monthly)}
                        </td>
                        <td style={{ padding: '6px 10px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                          {row.is_period_covered ? (
                            <div>
                              <span style={{
                                display: 'inline-block',
                                padding: '2px 7px',
                                borderRadius: '999px',
                                background: 'rgba(16, 185, 129, 0.14)',
                                color: '#059669',
                                fontWeight: '800',
                                fontSize: '10.5px'
                              }}>
                                ✓ {row.covered_badge}
                              </span>
                              <div style={{ fontSize: '10.5px', color: '#10b981', fontWeight: '700', marginTop: '2px' }}>
                                {formatCurrency(row.spent_in_period)}
                              </div>
                            </div>
                          ) : row.spent_in_period > 0 ? (
                            <div>
                              <div style={{ color: '#10b981', fontWeight: '700', fontSize: '11.5px' }}>
                                {formatCurrency(row.spent_in_period)} <span style={{ color: 'var(--ds-text-muted)', fontWeight: '500' }}>({row.period_label})</span>
                              </div>
                              <div style={{ fontSize: '10px', color: '#d97706', fontWeight: '600' }}>
                                Falta {row.period_label.toLowerCase()}: {formatCurrency(row.period_remaining)}
                              </div>
                              {onQuickRegisterExpense && row.active !== false && row.period_remaining > 0 && (
                                <button
                                  type="button"
                                  onClick={() => onQuickRegisterExpense(row)}
                                  style={{
                                    marginTop: '3px',
                                    background: 'none',
                                    border: '1px solid rgba(16, 185, 129, 0.45)',
                                    borderRadius: '5px',
                                    color: '#059669',
                                    fontSize: '10px',
                                    fontWeight: '700',
                                    padding: '1px 6px',
                                    cursor: 'pointer'
                                  }}
                                  title="Registrar el saldo en el módulo Gastos y marcar periodo cubierto"
                                >
                                  + Completar pago
                                </button>
                              )}
                            </div>
                          ) : (
                            <div>
                              <div style={{ color: 'var(--ds-text-muted)', fontSize: '11px' }}>
                                $ 0 ({row.period_label})
                              </div>
                              {onQuickRegisterExpense && row.active !== false && row.period_remaining > 0 && (
                                <button
                                  type="button"
                                  onClick={() => onQuickRegisterExpense(row)}
                                  style={{
                                    marginTop: '3px',
                                    background: 'none',
                                    border: '1px solid rgba(16, 185, 129, 0.45)',
                                    borderRadius: '5px',
                                    color: '#059669',
                                    fontSize: '10px',
                                    fontWeight: '700',
                                    padding: '1px 6px',
                                    cursor: 'pointer'
                                  }}
                                  title="Registrar factura/pago en el módulo Gastos y marcar en $0 automáticamente"
                                >
                                  + Marcar pagado
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '6px 8px', textAlign: 'center' }}>
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(row.id, row.name)}
                            className="ds-btn ds-btn-ghost ds-btn-sm"
                            style={{ color: '#ef4444', padding: '4px' }}
                            title="Eliminar rubro"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr style={{ background: 'var(--ds-surface-secondary, rgba(255,255,255,0.05))', fontWeight: '800' }}>
                      <td colSpan={4} style={{ padding: '8px 10px', textAlign: 'right' }}>Subtotal sección:</td>
                      <td style={{ padding: '8px 10px', textAlign: 'right', color: sec.badgeColor }}>{formatCurrency(sec.subDaily)}/día</td>
                      <td style={{ padding: '8px 10px', textAlign: 'right' }}>{formatCurrency(sec.subWeekly)}/sem</td>
                      <td style={{ padding: '8px 10px', textAlign: 'right' }}>{formatCurrency(sec.subMonthly)}/mes</td>
                      <td colSpan={2} />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          ))}

          {/* RESUMEN TOTAL CONSOLIDADO DEL PRESUPUESTO */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
            padding: '12px 16px',
            borderRadius: '10px',
            background: 'rgba(139, 92, 246, 0.08)',
            border: '1px solid rgba(139, 92, 246, 0.3)'
          }}>
            <div style={{ fontSize: '13px', color: 'var(--ds-text-primary)' }}>
              <strong>Total Reservas No-Receta (Sobre 2 + Sobre 3):</strong>{' '}
              <span style={{ color: '#10b981', fontWeight: '900', marginLeft: '6px' }}>{formatCurrency(liveComputed.combinedDaily)} / día abierto</span>
              <span style={{ margin: '0 8px', color: 'var(--ds-text-muted)' }}>•</span>
              <strong>{formatCurrency(liveComputed.combinedWeekly)} / semana</strong>
              <span style={{ margin: '0 8px', color: 'var(--ds-text-muted)' }}>•</span>
              <span>{formatCurrency(liveComputed.combinedMonthly)} / mes</span>
            </div>

            <button
              type="button"
              onClick={handleSave}
              disabled={savingBudget}
              className="ds-btn ds-btn-primary ds-btn-sm"
              style={{ background: '#10b981', borderColor: '#10b981', color: '#fff', fontWeight: '800' }}
            >
              <Save size={14} /> {savingBudget ? 'Guardando...' : 'Guardar Presupuesto'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
