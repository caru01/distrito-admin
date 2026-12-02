import React, { useCallback, useEffect, useState } from 'react';
import {
  Ban, CheckCircle2, KeyRound, LogOut, MapPin, RefreshCw,
  ShieldAlert, ShoppingBag, TrendingUp, User, Users, X,
} from 'lucide-react';
import ModernSearchField from './ModernSearchField';
import { API_URL } from '../config/api';
import { formatCurrency, formatDateTime } from '../utils/formatters';
import { readApiJson } from '../utils/http';

const authHeaders = () => ({ Authorization: `Bearer ${sessionStorage.getItem('distrito_admin_token')}` });

const AUTH_METHOD_LABELS = {
  google: 'Google',
  password: 'Correo / Contraseña',
  hybrid: 'Google + Contraseña',
  phone: 'Teléfono',
};

export default function CustomerAccountsPanel() {
  const [accounts, setAccounts] = useState([]);
  const [summary, setSummary] = useState({ total: 0, active: 0, blocked: 0, google_users: 0, total_revenue: 0 });
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [filters, setFilters] = useState({ search: '', auth_method: '', status: '', date_from: '', date_to: '' });
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  const load = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page, limit: 25 });
      Object.entries(filters).forEach(([k, v]) => {
        if (v) params.set(k, v);
      });
      const res = await fetch(`${API_URL}/admin/customer-accounts?${params}`, { headers: authHeaders() });
      const data = await readApiJson(res);
      if (!res.ok) throw new Error(data.error || 'No se pudieron cargar las cuentas de clientes.');
      setAccounts(data.accounts || []);
      setSummary(data.summary || {});
      setPagination(data.pagination || { page: 1, pages: 1, total: 0 });
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    const t = setTimeout(() => load(1), 250);
    return () => clearTimeout(t);
  }, [load]);

  const openDetail = async (accountId) => {
    setDetailLoading(true);
    setDetail({ account: { id: accountId }, identities: [], sessions: [], addresses: [], orders: [] });
    try {
      const res = await fetch(`${API_URL}/admin/customer-accounts/${accountId}`, { headers: authHeaders() });
      const data = await readApiJson(res);
      if (!res.ok) throw new Error(data.error || 'No se pudo cargar el detalle.');
      setDetail(data);
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleBlockToggle = async (acc) => {
    const isBlocked = acc.status === 'Bloqueado';
    let reason = '';
    if (!isBlocked) {
      reason = window.prompt(`Motivo para bloquear la cuenta #${acc.id} (${acc.email || acc.name}):`, 'Incumplimiento de términos');
      if (reason === null) return;
    }
    setActionBusy(true);
    setNotice(null);
    try {
      const endpoint = isBlocked ? 'unblock' : 'block';
      const res = await fetch(`${API_URL}/admin/customer-accounts/${acc.id}/${endpoint}`, {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      });
      const data = await readApiJson(res);
      if (!res.ok) throw new Error(data.error || 'No se pudo actualizar el estado.');
      setNotice({ type: 'success', text: data.message });
      await load(pagination.page);
      if (detail?.account?.id === acc.id) await openDetail(acc.id);
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setActionBusy(false);
    }
  };

  const handleRevokeSessions = async (acc) => {
    if (!window.confirm(`¿Revocar todas las sesiones activas de ${acc.name} (#${acc.id})?`)) return;
    setActionBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`${API_URL}/admin/customer-accounts/${acc.id}/revoke-sessions`, {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = await readApiJson(res);
      if (!res.ok) throw new Error(data.error || 'Error revocando sesiones.');
      setNotice({ type: 'success', text: data.message });
      await load(pagination.page);
      if (detail?.account?.id === acc.id) await openDetail(acc.id);
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <>
      {notice && (
        <div className={`ds-inline-alert ds-inline-alert-${notice.type === 'success' ? 'success' : 'danger'}`}>
          {notice.text}
        </div>
      )}

      <section className="customer-kpis">
        <article><Users /><div><strong>{summary.total || 0}</strong><span>Cuentas totales</span></div></article>
        <article><User /><div><strong>{summary.active || 0}</strong><span>Activas</span></div></article>
        <article><ShieldAlert /><div><strong>{summary.blocked || 0}</strong><span>Bloqueadas</span></div></article>
        <article><KeyRound /><div><strong>{summary.google_users || 0}</strong><span>Con Google</span></div></article>
        <article><TrendingUp /><div><strong>{formatCurrency(summary.total_revenue || 0)}</strong><span>Total comprado</span></div></article>
      </section>

      <section className="ds-card customer-directory">
        <div className="customer-toolbar" style={{ flexWrap: 'wrap', gap: 8 }}>
          <ModernSearchField
            value={filters.search}
            onChange={(search) => setFilters((c) => ({ ...c, search }))}
            placeholder="Buscar por nombre, correo o teléfono"
            helper="Identidad centralizada (App + Web)"
            loading={loading}
            resultCount={pagination.total}
            resultLabel="cuentas"
          />
          <select className="ds-select" value={filters.auth_method} onChange={(e) => setFilters((c) => ({ ...c, auth_method: e.target.value }))}>
            <option value="">Todos los métodos</option>
            <option value="google">Google</option>
            <option value="password">Correo / Contraseña</option>
            <option value="hybrid">Híbrido (Google + Clave)</option>
          </select>
          <select className="ds-select" value={filters.status} onChange={(e) => setFilters((c) => ({ ...c, status: e.target.value }))}>
            <option value="">Todos los estados</option>
            <option value="Activo">Activo</option>
            <option value="Bloqueado">Bloqueado</option>
          </select>
          <input type="date" className="ds-input" style={{ width: 'auto' }} title="Registrado desde" value={filters.date_from} onChange={(e) => setFilters((c) => ({ ...c, date_from: e.target.value }))} />
          <input type="date" className="ds-input" style={{ width: 'auto' }} title="Registrado hasta" value={filters.date_to} onChange={(e) => setFilters((c) => ({ ...c, date_to: e.target.value }))} />
          <button className="ds-btn ds-btn-ghost" title="Actualizar" onClick={() => load(pagination.page)}>
            <RefreshCw size={18} />
          </button>
        </div>

        {loading ? (
          <div className="ds-loader-container"><div className="ds-loader" /><p>Cargando cuentas…</p></div>
        ) : accounts.length ? (
          <>
            <div className="ds-table-container customer-table">
              <table className="ds-table">
                <thead>
                  <tr>
                    <th>ID / Cliente</th>
                    <th>Contacto</th>
                    <th>Método</th>
                    <th>Registro / Último acceso</th>
                    <th>Estado</th>
                    <th>Pedidos / Compras</th>
                    <th>Direcciones</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.map((acc) => (
                    <tr key={acc.id}>
                      <td>
                        <div className="customer-name">
                          {acc.avatar_url ? (
                            <img src={acc.avatar_url} alt="" style={{ width: 34, height: 34, borderRadius: '50%', objectFit: 'cover' }} />
                          ) : (
                            <span>{acc.name?.[0]?.toUpperCase() || '?'}</span>
                          )}
                          <div>
                            <strong>#{acc.id} · {acc.name || 'Sin nombre'}</strong>
                            <small>{acc.active_sessions || 0} sesión(es) activa(s)</small>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div>{acc.email || '—'}</div>
                        <small>{acc.phone || 'Sin teléfono'} {acc.phone_verified ? '✅' : ''}</small>
                      </td>
                      <td>
                        <span className="ds-badge ds-badge-neutral">{AUTH_METHOD_LABELS[acc.auth_method] || acc.auth_method}</span>
                      </td>
                      <td>
                        <div><small>Alta: {formatDateTime(acc.created_at)}</small></div>
                        <div><small>Últ. acceso: {acc.last_login_at ? formatDateTime(acc.last_login_at) : '—'}</small></div>
                      </td>
                      <td>
                        <span className={`ds-badge ${acc.status === 'Bloqueado' ? 'ds-badge-danger' : 'ds-badge-success'}`}>
                          {acc.status}
                        </span>
                      </td>
                      <td>
                        <div><strong>{acc.orders_count}</strong> pedido(s)</div>
                        <small>{formatCurrency(acc.total_spent)}</small>
                      </td>
                      <td>{acc.addresses_count}</td>
                      <td>
                        <button className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => openDetail(acc.id)}>Detalle</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <footer className="customer-pagination">
              <span>{pagination.total} cuentas registradas</span>
              <div>
                <button className="ds-btn ds-btn-secondary ds-btn-sm" disabled={pagination.page <= 1} onClick={() => load(pagination.page - 1)}>Anterior</button>
                <strong>{pagination.page} / {pagination.pages}</strong>
                <button className="ds-btn ds-btn-secondary ds-btn-sm" disabled={pagination.page >= pagination.pages} onClick={() => load(pagination.page + 1)}>Siguiente</button>
              </div>
            </footer>
          </>
        ) : (
          <div className="ds-empty-state">
            <Users />
            <h3>No hay cuentas registradas con estos filtros</h3>
            <p>Las cuentas creadas desde la App Flutter y la Tienda Web aparecerán aquí unificadas.</p>
          </div>
        )}
      </section>

      {detail && (
        <div className="ds-modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget && !actionBusy) setDetail(null); }}>
          <div className="ds-modal ds-modal-xl customer-modal" role="dialog" aria-modal="true">
            <div className="ds-modal-header">
              <div>
                <span className="ds-page-kicker">Cuenta Centralizada #{detail.account?.id}</span>
                <h2 className="ds-modal-title">{detail.account?.name || 'Cargando…'}</h2>
              </div>
              <button type="button" className="ds-modal-close" onClick={() => setDetail(null)}><X /></button>
            </div>
            <div className="ds-modal-body" style={{ display: 'grid', gap: 16 }}>
              {detailLoading ? (
                <div className="ds-loader-container"><div className="ds-loader" /></div>
              ) : (
                <>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e5e7eb', paddingBottom: 12 }}>
                    <div>
                      <div><strong>Correo:</strong> {detail.account.email || '—'} {detail.account.email_verified ? '✅' : ''}</div>
                      <div><strong>Teléfono:</strong> {detail.account.phone || '—'} {detail.account.phone_verified ? '✅ Verificado' : ''}</div>
                      <div><strong>Método:</strong> {AUTH_METHOD_LABELS[detail.account.auth_method] || detail.account.auth_method} · <strong>Estado:</strong> {detail.account.status}</div>
                      {detail.account.blocked_reason && <div style={{ color: '#b91c1c' }}><strong>Motivo bloqueo:</strong> {detail.account.blocked_reason}</div>}
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button type="button" className="ds-btn ds-btn-secondary" disabled={actionBusy} onClick={() => handleRevokeSessions(detail.account)}>
                        <LogOut size={16} /> Revocar sesiones
                      </button>
                      <button
                        type="button"
                        className={`ds-btn ${detail.account.status === 'Bloqueado' ? 'ds-btn-success' : 'ds-btn-danger'}`}
                        disabled={actionBusy}
                        onClick={() => handleBlockToggle(detail.account)}
                      >
                        {detail.account.status === 'Bloqueado' ? <><CheckCircle2 size={16} /> Desbloquear</> : <><Ban size={16} /> Bloquear cuenta</>}
                      </button>
                    </div>
                  </div>

                  <div>
                    <h4 style={{ margin: '0 0 8px' }}><KeyRound size={15} /> Identidades vinculadas (solo lectura)</h4>
                    {detail.identities.length ? (
                      <div style={{ display: 'grid', gap: 6 }}>
                        {detail.identities.map((idn) => (
                          <div key={idn.id} style={{ padding: 8, border: '1px solid #e5e7eb', borderRadius: 8, fontSize: 13 }}>
                            <strong>{idn.provider.toUpperCase()}</strong> · {idn.email || idn.provider_subject} · Último uso: {formatDateTime(idn.last_used_at)}
                          </div>
                        ))}
                      </div>
                    ) : <p className="ds-text-muted">Sin identidades registradas.</p>}
                  </div>

                  <div>
                    <h4 style={{ margin: '0 0 8px' }}><MapPin size={15} /> Direcciones ({detail.addresses.length})</h4>
                    {detail.addresses.length ? (
                      <div style={{ display: 'grid', gap: 6 }}>
                        {detail.addresses.map((a) => (
                          <div key={a.id} style={{ padding: 8, border: '1px solid #e5e7eb', borderRadius: 8, fontSize: 13 }}>
                            <strong>{a.label}</strong> {a.is_default ? '★' : ''} — {a.address} ({a.barrio})
                          </div>
                        ))}
                      </div>
                    ) : <p className="ds-text-muted">Sin direcciones guardadas.</p>}
                  </div>

                  <div>
                    <h4 style={{ margin: '0 0 8px' }}><ShoppingBag size={15} /> Historial de pedidos ({detail.orders.length})</h4>
                    {detail.orders.length ? (
                      <div style={{ display: 'grid', gap: 6, maxHeight: 220, overflowY: 'auto' }}>
                        {detail.orders.map((o) => (
                          <div key={o.id} style={{ padding: 8, border: '1px solid #e5e7eb', borderRadius: 8, display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                            <span><strong>#{o.id}</strong> · {o.status} · {o.source} · {formatDateTime(o.created_at)}</span>
                            <strong>{formatCurrency(o.total)}</strong>
                          </div>
                        ))}
                      </div>
                    ) : <p className="ds-text-muted">Aún no registra pedidos asociados a esta cuenta.</p>}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
