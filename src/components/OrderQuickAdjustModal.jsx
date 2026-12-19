import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Banknote, Bike, Building2, Check, CreditCard, FileText, KeyRound,
  Loader2, Save, Store, Truck, Wallet, X
} from 'lucide-react';
import { API_URL } from '../config/api';
import { authFetch, readApiJson } from '../utils/http';
import { formatCurrency } from '../utils/formatters';
import CopMoneyInput from './CopMoneyInput';

const QUICK_DELIVERY_FEES = [0, 5000, 6000, 7000, 8000, 10000];
const QUICK_LOGISTICS_NOTES = ['Debe la base', 'Base cancelada', 'Pagó domicilio aparte'];

let cachedDrivers = null;
let cachedCompanies = null;

function parseInitialSplits(notes, total) {
  const str = String(notes || '');
  const efMatch = str.match(/\$([\d.,]+)\s*efectivo/i);
  const trMatch = str.match(/\$([\d.,]+)\s*transferencia/i);
  const ef = efMatch ? parseInt(efMatch[1].replace(/[.,]/g, ''), 10) || 0 : 0;
  const tr = trMatch ? parseInt(trMatch[1].replace(/[.,]/g, ''), 10) || 0 : 0;
  if (ef + tr > 0) return { cashSplit: String(ef), transferSplit: String(tr) };
  const half = Math.round((Number(total) || 0) / 2);
  return { cashSplit: String(half), transferSplit: String(Math.max(0, (Number(total) || 0) - half)) };
}

function stripSplitTag(notes) {
  return String(notes || '').replace(/\(Pago Compartido:[^)]*\)/gi, '').trim();
}

export default function OrderQuickAdjustModal({ order, initialFocus = 'voucher', onClose, onSaved }) {
  const voucherInputRef = useRef(null);

  const netProducts = useMemo(
    () => Math.max(0, Math.round(Number(order?.total || 0) - Number(order?.delivery_fee || 0))),
    [order]
  );

  const initialPm = useMemo(() => {
    const raw = String(order?.payment_method || 'efectivo').trim().toLowerCase();
    if (raw === 'compartido') return 'compartido';
    if (raw === 'efectivo') return 'efectivo';
    return 'transferencia';
  }, [order]);

  const initialDt = useMemo(() => {
    const raw = String(order?.delivery_type || 'domicilio').trim().toLowerCase();
    return raw === 'domicilio' ? 'domicilio' : 'recoger';
  }, [order]);

  const initialSplits = useMemo(
    () => parseInitialSplits(order?.notes, order?.total),
    [order]
  );

  const [paymentMethod, setPaymentMethod] = useState(initialPm);
  const [voucherReference, setVoucherReference] = useState(order?.voucher_reference || '');
  const [cashAmount, setCashAmount] = useState(() => {
    const chg = Number(order?.change_required || 0);
    const tot = Number(order?.total || 0);
    return initialPm === 'efectivo' && chg > 0 ? String(tot + chg) : '';
  });
  const [cashSplit, setCashSplit] = useState(initialSplits.cashSplit);
  const [transferSplit, setTransferSplit] = useState(initialSplits.transferSplit);

  const [deliveryType, setDeliveryType] = useState(initialDt);
  const [deliveryFee, setDeliveryFee] = useState(Math.max(0, Math.round(Number(order?.delivery_fee || 0))));

  const [logisticsMode, setLogisticsMode] = useState('unchanged');
  const [drivers, setDrivers] = useState(cachedDrivers || []);
  const [companies, setCompanies] = useState(cachedCompanies || []);
  const [selectedDriverId, setSelectedDriverId] = useState(order?.delivery_user_id ? String(order.delivery_user_id) : '');
  const [selectedCompanyId, setSelectedCompanyId] = useState(
    order?.external_delivery_company_id ? String(order.external_delivery_company_id) : ''
  );
  const [externalDriverName, setExternalDriverName] = useState(order?.external_driver_name || '');
  const [externalDriverPhone, setExternalDriverPhone] = useState(order?.external_driver_phone || '');
  const [externalCost, setExternalCost] = useState(Math.max(0, Math.round(Number(order?.external_delivery_cost || 0))));

  const [externalNotes, setExternalNotes] = useState(order?.external_delivery_notes || '');
  const [generalNotes, setGeneralNotes] = useState(() => stripSplitTag(order?.notes || ''));

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (initialFocus === 'voucher' && voucherInputRef.current) {
      setTimeout(() => voucherInputRef.current?.focus(), 60);
    }
  }, [initialFocus]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      authFetch(`${API_URL}/admin/delivery/overview`).then(readApiJson).catch(() => ({ drivers: [] })),
      authFetch(`${API_URL}/admin/delivery-companies`).then(readApiJson).catch(() => ({ companies: [] })),
    ]).then(([overview, companyData]) => {
      if (cancelled) return;
      const ownList = (overview.drivers || []).filter((d) => !d.external_company_id && d.status !== 'Inactivo');
      const compList = (companyData.companies || []).filter((c) => c.status === 'Activa');
      cachedDrivers = ownList;
      cachedCompanies = compList;
      setDrivers(ownList);
      setCompanies(compList);
    });
    return () => { cancelled = true; };
  }, []);

  const effectiveDeliveryFee = deliveryType === 'domicilio' ? Math.max(0, Number(deliveryFee) || 0) : 0;
  const nextTotal = netProducts + effectiveDeliveryFee;
  const cashNum = Math.round(Number(cashAmount) || 0);
  const previewChange = paymentMethod === 'efectivo' && cashNum >= nextTotal ? cashNum - nextTotal : 0;

  const selectedCompanyObj = useMemo(
    () => companies.find((c) => String(c.id) === String(selectedCompanyId)),
    [companies, selectedCompanyId]
  );

  const handleSelectCompany = (compId) => {
    setSelectedCompanyId(compId);
    const comp = companies.find((c) => String(c.id) === String(compId));
    if (comp) {
      setExternalCost(Math.max(0, Math.round(Number(comp.default_fee || 0))));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (paymentMethod === 'compartido') {
      const sum = (Number(cashSplit) || 0) + (Number(transferSplit) || 0);
      if (sum !== nextTotal) {
        setError(`En pago compartido, Efectivo + Transferencia (${formatCurrency(sum)}) debe ser igual al total (${formatCurrency(nextTotal)}).`);
        return;
      }
    }
    if (paymentMethod === 'efectivo' && cashNum > 0 && cashNum < nextTotal) {
      setError(`El efectivo ingresado (${formatCurrency(cashNum)}) es menor al total (${formatCurrency(nextTotal)}).`);
      return;
    }
    if (deliveryType === 'domicilio' && logisticsMode === 'own' && !selectedDriverId) {
      setError('Selecciona un domiciliario de Distric House.');
      return;
    }
    if (deliveryType === 'domicilio' && logisticsMode === 'external' && !selectedCompanyId) {
      setError('Selecciona una empresa de domicilios externa.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        payment_method: paymentMethod,
        voucher_reference: paymentMethod === 'efectivo' ? '' : voucherReference.trim(),
        cash_amount: paymentMethod === 'efectivo' && cashNum > 0 ? cashNum : undefined,
        cash_split: paymentMethod === 'compartido' ? Number(cashSplit) || 0 : undefined,
        transfer_split: paymentMethod === 'compartido' ? Number(transferSplit) || 0 : undefined,
        delivery_type: deliveryType,
        delivery_fee: effectiveDeliveryFee,
        notes: generalNotes,
        external_delivery_notes: externalNotes,
        logistics_mode: deliveryType === 'domicilio' ? logisticsMode : 'clear',
      };

      if (deliveryType === 'domicilio' && logisticsMode === 'own') {
        payload.delivery_user_id = Number(selectedDriverId);
      } else if (deliveryType === 'domicilio' && logisticsMode === 'external') {
        payload.external_delivery_company_id = Number(selectedCompanyId);
        payload.external_driver_name = externalDriverName;
        payload.external_driver_phone = externalDriverPhone;
        payload.external_delivery_cost = externalCost;
      }

      const res = await authFetch(`${API_URL}/admin/orders/${order.id}/quick-adjust`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await readApiJson(res);
      if (!res.ok || data.status !== 'ok') {
        throw new Error(data.error || 'No fue posible guardar los cambios.');
      }
      onSaved?.(data.order);
      onClose();
    } catch (err) {
      setError(err.message || 'Error al actualizar el pedido');
    } finally {
      setSaving(false);
    }
  };

  const currentAssignmentText = order?.external_company_name
    ? `Empresa: ${order.external_company_name}${order.external_driver_name ? ` (${order.external_driver_name})` : ''}`
    : order?.delivery_driver_name
      ? `Propio: ${order.delivery_driver_name}`
      : 'Sin domiciliario asignado';

  return (
    <div
      className="ds-modal-overlay"
      onMouseDown={(e) => e.target === e.currentTarget && !saving && onClose()}
      style={{ zIndex: 1100 }}
    >
      <div
        className="ds-modal ds-modal-lg"
        role="dialog"
        aria-modal="true"
        style={{ maxWidth: '640px', maxHeight: '92dvh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
      >
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
          <div className="ds-modal-header" style={{ flexShrink: 0 }}>
            <div>
              <span className="ds-page-kicker">
                Pedido #{String(order?.id || '').padStart(4, '0')} · {order?.customer_name || 'Cliente'}
              </span>
              <h2 className="ds-modal-title" style={{ marginTop: '2px' }}>Ajuste Rápido de Caja y Domicilio</h2>
            </div>
            <button type="button" className="ds-modal-close" onClick={onClose}><X size={20} /></button>
          </div>

          <div className="ds-modal-body ds-form" style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '18px' }}>
            {/* 1. MÉTODO DE PAGO Y COMPROBANTE */}
            <div style={{ padding: '14px 16px', borderRadius: '12px', backgroundColor: 'var(--ds-bg-elevated)', border: '1px solid var(--ds-border)' }}>
              <label className="ds-form-label" style={{ fontWeight: 800, marginBottom: '10px', display: 'block' }}>
                1. Método de Pago y Comprobante
              </label>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', marginBottom: '12px' }}>
                {[
                  { id: 'efectivo', label: 'Efectivo', icon: <Banknote size={16} />, color: '#10B981' },
                  { id: 'transferencia', label: 'Llave / Transf.', icon: <KeyRound size={16} />, color: '#8B5CF6' },
                  { id: 'compartido', label: 'Compartido', icon: <CreditCard size={16} />, color: '#3B82F6' },
                ].map((opt) => {
                  const active = paymentMethod === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPaymentMethod(opt.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                        padding: '10px 8px',
                        borderRadius: '10px',
                        fontWeight: 700,
                        fontSize: '13px',
                        cursor: 'pointer',
                        border: active ? `2px solid ${opt.color}` : '1px solid var(--ds-border)',
                        backgroundColor: active ? `${opt.color}18` : 'var(--ds-bg-surface)',
                        color: active ? opt.color : 'var(--ds-text-primary)',
                      }}
                    >
                      {opt.icon}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              {(paymentMethod === 'transferencia' || paymentMethod === 'compartido') && (
                <div className="ds-form-group" style={{ marginBottom: paymentMethod === 'compartido' ? '12px' : 0 }}>
                  <label className="ds-form-label" style={{ fontSize: '12.5px' }}>Número de Comprobante / Referencia (Ej: M20178785)</label>
                  <input
                    ref={voucherInputRef}
                    type="text"
                    className="ds-input"
                    placeholder="Pega o escribe el comprobante..."
                    value={voucherReference}
                    onChange={(e) => setVoucherReference(e.target.value)}
                    style={{ fontWeight: 700, letterSpacing: '0.02em' }}
                  />
                </div>
              )}

              {paymentMethod === 'efectivo' && (
                <div className="ds-form-group" style={{ marginBottom: 0 }}>
                  <label className="ds-form-label" style={{ fontSize: '12.5px' }}>¿Con cuánto paga? (Opcional, para dejar registrado el cambio)</label>
                  <CopMoneyInput
                    placeholder={`Pago exacto (${formatCurrency(nextTotal)})`}
                    value={cashAmount}
                    allowZero={false}
                    onValueChange={(raw) => setCashAmount(raw)}
                  />
                  {cashNum >= nextTotal && cashNum > 0 && (
                    <small style={{ color: '#10B981', fontWeight: 700, marginTop: '4px', display: 'block' }}>
                      💵 Cambio a devolver: {formatCurrency(previewChange)}
                    </small>
                  )}
                </div>
              )}

              {paymentMethod === 'compartido' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div className="ds-form-group" style={{ marginBottom: 0 }}>
                    <label className="ds-form-label" style={{ fontSize: '12px' }}>Parte en Efectivo</label>
                    <CopMoneyInput value={cashSplit} onValueChange={(raw) => setCashSplit(raw)} />
                  </div>
                  <div className="ds-form-group" style={{ marginBottom: 0 }}>
                    <label className="ds-form-label" style={{ fontSize: '12px' }}>Parte en Transferencia</label>
                    <CopMoneyInput value={transferSplit} onValueChange={(raw) => setTransferSplit(raw)} />
                  </div>
                </div>
              )}
            </div>

            {/* 2. TIPO DE ENTREGA Y VALOR DEL DOMICILIO */}
            <div style={{ padding: '14px 16px', borderRadius: '12px', backgroundColor: 'var(--ds-bg-elevated)', border: '1px solid var(--ds-border)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' }}>
                <label className="ds-form-label" style={{ fontWeight: 800, margin: 0 }}>
                  2. Entrega y Valor del Domicilio
                </label>
                <div style={{ display: 'flex', gap: '6px' }}>
                  {[
                    { id: 'domicilio', label: 'A Domicilio', icon: <Truck size={14} /> },
                    { id: 'recoger', label: 'Recoger en local', icon: <Store size={14} /> },
                  ].map((dt) => (
                    <button
                      key={dt.id}
                      type="button"
                      onClick={() => setDeliveryType(dt.id)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '5px 10px',
                        borderRadius: '999px',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        border: deliveryType === dt.id ? '1.5px solid var(--ds-primary)' : '1px solid var(--ds-border)',
                        backgroundColor: deliveryType === dt.id ? 'rgba(179, 4, 1, 0.1)' : 'var(--ds-bg-surface)',
                        color: deliveryType === dt.id ? 'var(--ds-primary)' : 'var(--ds-text-secondary)',
                      }}
                    >
                      {dt.icon}
                      <span>{dt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {deliveryType === 'domicilio' && (
                <>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>
                    {QUICK_DELIVERY_FEES.map((fee) => {
                      const isSel = Number(deliveryFee) === fee;
                      return (
                        <button
                          key={fee}
                          type="button"
                          onClick={() => setDeliveryFee(fee)}
                          style={{
                            padding: '5px 11px',
                            borderRadius: '999px',
                            fontSize: '12px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            border: isSel ? '1.5px solid #F59E0B' : '1px solid var(--ds-border)',
                            backgroundColor: isSel ? 'rgba(245, 158, 11, 0.15)' : 'var(--ds-bg-surface)',
                            color: isSel ? '#D97706' : 'var(--ds-text-primary)',
                          }}
                        >
                          {fee === 0 ? 'Gratis ($0)' : formatCurrency(fee)}
                        </button>
                      );
                    })}
                  </div>

                  <CopMoneyInput
                    value={deliveryFee}
                    allowEmpty={false}
                    onValueChange={(_, num) => setDeliveryFee(num)}
                  />
                </>
              )}

              <div style={{
                marginTop: '10px',
                padding: '9px 12px',
                borderRadius: '8px',
                backgroundColor: 'var(--ds-bg-surface)',
                border: '1px solid var(--ds-border)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '8px',
                fontSize: '13px',
              }}>
                <span style={{ color: 'var(--ds-text-secondary)' }}>
                  Productos: <strong>{formatCurrency(netProducts)}</strong> + Domi: <strong>{formatCurrency(effectiveDeliveryFee)}</strong>
                </span>
                <span style={{ fontWeight: 900, fontSize: '15px', color: 'var(--ds-primary)' }}>
                  Total Pedido: {formatCurrency(nextTotal)}
                </span>
              </div>
            </div>

            {/* 3. REASIGNACIÓN DE DOMICILIARIO / EMPRESA Y OBSERVACIONES */}
            <div style={{ padding: '14px 16px', borderRadius: '12px', backgroundColor: 'var(--ds-bg-elevated)', border: '1px solid var(--ds-border)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                <label className="ds-form-label" style={{ fontWeight: 800, margin: 0 }}>
                  3. Domiciliario y Observaciones
                </label>
                {deliveryType === 'domicilio' && (
                  <span style={{ fontSize: '11.5px', color: 'var(--ds-text-secondary)', fontWeight: 600 }}>
                    Actual: {currentAssignmentText}
                  </span>
                )}
              </div>

              {deliveryType === 'domicilio' && (
                <>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {[
                      { id: 'unchanged', label: 'Mantener actual' },
                      { id: 'own', label: '🛵 Propio Distric House' },
                      { id: 'external', label: '🏢 Empresa Externa' },
                      { id: 'clear', label: 'Quitar asignación' },
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setLogisticsMode(m.id)}
                        style={{
                          padding: '5px 10px',
                          borderRadius: '8px',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          border: logisticsMode === m.id ? '1.5px solid #3B82F6' : '1px solid var(--ds-border)',
                          backgroundColor: logisticsMode === m.id ? 'rgba(59, 130, 246, 0.12)' : 'var(--ds-bg-surface)',
                          color: logisticsMode === m.id ? '#2563EB' : 'var(--ds-text-secondary)',
                        }}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  {logisticsMode === 'own' && (
                    <div className="ds-form-group" style={{ marginBottom: 0 }}>
                      <label className="ds-form-label" style={{ fontSize: '12px' }}>Seleccionar domiciliario Distric House</label>
                      <select
                        className="ds-select"
                        value={selectedDriverId}
                        onChange={(e) => setSelectedDriverId(e.target.value)}
                      >
                        <option value="">Selecciona domiciliario…</option>
                        {drivers.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name || d.username} {d.phone ? `(${d.phone})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {logisticsMode === 'external' && (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                      <div className="ds-form-group" style={{ marginBottom: 0 }}>
                        <label className="ds-form-label" style={{ fontSize: '12px' }}>Empresa Externa *</label>
                        <select
                          className="ds-select"
                          value={selectedCompanyId}
                          onChange={(e) => handleSelectCompany(e.target.value)}
                        >
                          <option value="">Selecciona empresa…</option>
                          {companies.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} ({formatCurrency(c.default_fee || 0)})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="ds-form-group" style={{ marginBottom: 0 }}>
                        <label className="ds-form-label" style={{ fontSize: '12px' }}>Costo Empresa Externa</label>
                        <CopMoneyInput
                          value={externalCost}
                          allowEmpty={false}
                          onValueChange={(_, num) => setExternalCost(num)}
                        />
                      </div>

                      {selectedCompanyObj && (selectedCompanyObj.active_drivers || []).length > 0 && (
                        <div className="ds-form-group" style={{ gridColumn: '1 / -1', marginBottom: 0 }}>
                          <label className="ds-form-label" style={{ fontSize: '12px' }}>Mensajero de {selectedCompanyObj.name} (opcional)</label>
                          <select
                            className="ds-select"
                            value=""
                            onChange={(e) => {
                              const drv = (selectedCompanyObj.active_drivers || []).find((d) => String(d.id) === e.target.value);
                              if (drv) {
                                setExternalDriverName(drv.name || '');
                                setExternalDriverPhone(drv.phone || '');
                              }
                            }}
                          >
                            <option value="">Elegir de la lista para autocompletar…</option>
                            {(selectedCompanyObj.active_drivers || []).map((d) => (
                              <option key={d.id} value={d.id}>{d.name} · {d.phone}</option>
                            ))}
                          </select>
                        </div>
                      )}

                      <div className="ds-form-group" style={{ gridColumn: '1 / -1', marginBottom: 0 }}>
                        <label className="ds-form-label" style={{ fontSize: '12px' }}>Nombre del Mensajero Externo (opcional)</label>
                        <input
                          type="text"
                          className="ds-input"
                          placeholder="Ej: Mensajero Domiflaz"
                          value={externalDriverName}
                          onChange={(e) => setExternalDriverName(e.target.value)}
                        />
                      </div>
                    </div>
                  )}

                  <div className="ds-form-group" style={{ marginBottom: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px', marginBottom: '4px' }}>
                      <label className="ds-form-label" style={{ fontSize: '12px', margin: 0 }}>Observación Logística (Domicilio / Base)</label>
                      <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                        {QUICK_LOGISTICS_NOTES.map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            onClick={() => setExternalNotes((prev) => (prev ? `${prev} · ${chip}` : chip))}
                            style={{
                              padding: '2px 7px',
                              borderRadius: '999px',
                              fontSize: '11px',
                              fontWeight: 600,
                              cursor: 'pointer',
                              border: '1px solid var(--ds-border)',
                              backgroundColor: 'var(--ds-bg-surface)',
                              color: 'var(--ds-text-secondary)',
                            }}
                          >
                            + {chip}
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      type="text"
                      className="ds-input"
                      placeholder="Ej: Se lo llevó Domiflaz y debe la base..."
                      value={externalNotes}
                      onChange={(e) => setExternalNotes(e.target.value)}
                    />
                  </div>
                </>
              )}

              <div className="ds-form-group" style={{ marginBottom: 0 }}>
                <label className="ds-form-label" style={{ fontSize: '12px' }}>Nota / Observación General del Pedido</label>
                <input
                  type="text"
                  className="ds-input"
                  placeholder="Observación visible en el pedido..."
                  value={generalNotes}
                  onChange={(e) => setGeneralNotes(e.target.value)}
                />
              </div>
            </div>

            {error && <div className="ds-inline-alert ds-inline-alert-danger">{error}</div>}
          </div>

          <div className="ds-modal-footer" style={{ flexShrink: 0 }}>
            <button type="button" className="ds-btn ds-btn-secondary" onClick={onClose} disabled={saving}>
              Cancelar
            </button>
            <button type="submit" className="ds-btn ds-btn-primary" disabled={saving}>
              {saving ? <><Loader2 size={17} className="animate-spin" /> Guardando…</> : <><Save size={17} /> Guardar Ajuste</>}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
