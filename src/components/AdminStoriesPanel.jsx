import React, { useCallback, useEffect, useState } from 'react';
import { API_URL } from '../config/api';
import {
  Eye, EyeOff, Trash2, ShieldAlert, CheckCircle, RefreshCw,
  AlertTriangle, Search, Film, Image as ImageIcon, Heart, Flag, UserX, UserCheck
} from 'lucide-react';

export default function AdminStoriesPanel() {
  const [viewMode, setViewMode] = useState('stories'); // 'stories' | 'reports'
  const [stats, setStats] = useState(null);
  const [storageDriver, setStorageDriver] = useState('local');
  const [stories, setStories] = useState([]);
  const [reports, setReports] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [reportedOnly, setReportedOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [feedback, setFeedback] = useState('');

  const getToken = () => sessionStorage.getItem('distrito_admin_token') || '';

  const loadData = useCallback(async () => {
    setLoading(true);
    const token = getToken();
    const headers = { Authorization: `Bearer ${token}` };

    try {
      const [statsRes, storiesRes, reportsRes] = await Promise.all([
        fetch(`${API_URL}/admin/stories/stats`, { headers }),
        fetch(
          `${API_URL}/admin/stories?status=${encodeURIComponent(statusFilter)}&reported=${reportedOnly}&search=${encodeURIComponent(search)}`,
          { headers }
        ),
        fetch(`${API_URL}/admin/stories/reports?status=pending`, { headers }),
      ]);

      if (statsRes.ok) {
        const sData = await statsRes.json();
        setStats(sData.stats || null);
        setStorageDriver(sData.storage_driver || 'local');
      }
      if (storiesRes.ok) {
        const lData = await storiesRes.json();
        setStories(lData.stories || []);
      }
      if (reportsRes.ok) {
        const rData = await reportsRes.json();
        setReports(rData.reports || []);
      }
    } catch (_) {
      setFeedback('Error de conexión cargando historias.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, reportedOnly, search]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleModerate = async (storyId, action) => {
    const labels = {
      hide: '¿Ocultar esta historia de la comunidad?',
      restore: '¿Volver a mostrar esta historia?',
      delete: '¿Eliminar definitivamente esta historia y borrar su archivo multimedia?',
    };
    if (!window.confirm(labels[action] || '¿Confirmar acción?')) return;

    const reason = action === 'hide' || action === 'delete'
      ? (window.prompt('Motivo de moderación (opcional):', 'Incumplimiento de normas de la comunidad') || '')
      : '';

    setBusyId(storyId);
    setFeedback('');
    try {
      const res = await fetch(`${API_URL}/admin/stories/${storyId}/moderate`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({ action, reason }),
      });
      if (res.ok) {
        setFeedback('Moderación aplicada correctamente.');
        await loadData();
      } else {
        const data = await res.json().catch(() => ({}));
        setFeedback(data.error || 'No se pudo moderar la historia.');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleBlockAuthor = async (authorId, currentStatus, authorName) => {
    const isBlocked = currentStatus === 'Bloqueado';
    const endpoint = isBlocked ? 'unblock' : 'block';
    const msg = isBlocked
      ? `¿Reactivar la cuenta de ${authorName}?`
      : `¿Suspender la cuenta de ${authorName}? Sus sesiones se cerrarán y sus historias dejarán de mostrarse.`;
    if (!window.confirm(msg)) return;

    setBusyId(`user-${authorId}`);
    try {
      const res = await fetch(`${API_URL}/admin/customer-accounts/${authorId}/${endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({ reason: 'Suspensión desde moderación de Historias' }),
      });
      if (res.ok) {
        setFeedback(isBlocked ? 'Cuenta reactivada.' : 'Usuario suspendido correctamente.');
        await loadData();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleResolveReport = async (reportId, status) => {
    setBusyId(`rep-${reportId}`);
    try {
      const res = await fetch(`${API_URL}/admin/stories/reports/${reportId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        await loadData();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleRunCleanup = async () => {
    setBusyId('cleanup');
    try {
      const res = await fetch(`${API_URL}/admin/stories/cleanup`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      if (res.ok) {
        const data = await res.json();
        setFeedback(`Limpieza ejecutada: ${data.expiredUpdated || 0} marcadas expiradas, ${data.mediaPurged || 0} archivos purgados.`);
        await loadData();
      }
    } finally {
      setBusyId(null);
    }
  };

  const withAdminToken = (url) => {
    if (!url) return '';
    if (url.includes('/api/pedidos/stories/media/')) {
      const sep = url.includes('?') ? '&' : '?';
      return `${url}${sep}admin_token=${encodeURIComponent(getToken())}`;
    }
    return url;
  };

  return (
    <div className="ds-card" style={{ padding: '24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '20px' }}>
        <div>
          <h2 className="ds-card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Film size={20} color="#B30401" /> Historias de la Comunidad (24h)
          </h2>
          <p className="ds-card-subtitle">
            Supervisa fotos y videos publicados, revisa reportes, oculta o elimina contenido y suspende cuentas infractoras. Almacenamiento activo: <strong>{storageDriver.toUpperCase()}</strong>
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button type="button" className="ds-btn ds-btn-secondary" onClick={handleRunCleanup} disabled={busyId === 'cleanup'}>
            <Trash2 size={15} /> Limpiar vencidas
          </button>
          <button type="button" className="ds-btn ds-btn-secondary" onClick={loadData}>
            <RefreshCw size={15} /> Actualizar
          </button>
        </div>
      </div>

      {feedback && (
        <div style={{ padding: '10px 14px', borderRadius: '8px', background: 'rgba(37, 99, 235, 0.1)', color: '#2563EB', fontWeight: 600, fontSize: '13px', marginBottom: '16px' }}>
          {feedback}
        </div>
      )}

      {/* Métricas rápidas */}
      {stats && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: '12px', marginBottom: '20px' }}>
          <div style={{ padding: '12px 14px', borderRadius: '10px', border: '1px solid var(--ds-border)', background: 'var(--ds-bg-elevated)' }}>
            <div style={{ fontSize: '11px', color: 'var(--ds-text-secondary)', fontWeight: 700 }}>ACTIVAS AHORA</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#10B981' }}>{stats.active_stories || 0}</div>
          </div>
          <div style={{ padding: '12px 14px', borderRadius: '10px', border: '1px solid var(--ds-border)', background: 'var(--ds-bg-elevated)' }}>
            <div style={{ fontSize: '11px', color: 'var(--ds-text-secondary)', fontWeight: 700 }}>PUBLICADAS (7 DÍAS)</div>
            <div style={{ fontSize: '22px', fontWeight: 800 }}>{stats.published_last_7d || 0}</div>
          </div>
          <div style={{ padding: '12px 14px', borderRadius: '10px', border: '1px solid var(--ds-border)', background: 'var(--ds-bg-elevated)' }}>
            <div style={{ fontSize: '11px', color: 'var(--ds-text-secondary)', fontWeight: 700 }}>VISTAS (7 DÍAS)</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#2563EB' }}>{stats.views_last_7d || 0}</div>
          </div>
          <div style={{ padding: '12px 14px', borderRadius: '10px', border: '1px solid var(--ds-border)', background: 'var(--ds-bg-elevated)' }}>
            <div style={{ fontSize: '11px', color: 'var(--ds-text-secondary)', fontWeight: 700 }}>REACCIONES (7 DÍAS)</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#F59E0B' }}>{stats.reactions_last_7d || 0}</div>
          </div>
          <div style={{ padding: '12px 14px', borderRadius: '10px', border: '1px solid rgba(239,68,68,0.35)', background: 'rgba(239,68,68,0.06)' }}>
            <div style={{ fontSize: '11px', color: '#EF4444', fontWeight: 700 }}>REPORTES PENDIENTES</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#EF4444' }}>{stats.pending_reports || 0}</div>
          </div>
        </div>
      )}

      {/* Sub-pestañas: Todas las historias vs Reportes pendientes */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            type="button"
            className={`ds-btn ${viewMode === 'stories' ? 'ds-btn-primary' : 'ds-btn-secondary'}`}
            onClick={() => setViewMode('stories')}
          >
            Publicaciones ({stories.length})
          </button>
          <button
            type="button"
            className={`ds-btn ${viewMode === 'reports' ? 'ds-btn-primary' : 'ds-btn-secondary'}`}
            onClick={() => setViewMode('reports')}
          >
            <Flag size={14} /> Reportes Pendientes ({reports.length})
          </button>
        </div>

        {viewMode === 'stories' && (
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative' }}>
              <Search size={14} style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--ds-text-secondary)' }} />
              <input
                className="ds-input"
                placeholder="Buscar autor, celular o texto..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ paddingLeft: '30px', width: '220px' }}
              />
            </div>
            <select className="ds-input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ width: '150px' }}>
              <option value="all">Todos los estados</option>
              <option value="active">Activas (24h)</option>
              <option value="hidden">Ocultas</option>
              <option value="expired">Expiradas</option>
              <option value="deleted">Eliminadas</option>
            </select>
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}>
              <input type="checkbox" checked={reportedOnly} onChange={(e) => setReportedOnly(e.target.checked)} />
              Solo con reportes
            </label>
          </div>
        )}
      </div>

      {loading ? (
        <div style={{ padding: '32px', textAlign: 'center', color: 'var(--ds-text-secondary)' }}>Cargando historias…</div>
      ) : viewMode === 'stories' ? (
        stories.length === 0 ? (
          <div style={{ padding: '32px', textAlign: 'center', color: 'var(--ds-text-secondary)' }}>
            No hay historias que coincidan con los filtros seleccionados.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '16px' }}>
            {stories.map((st) => (
              <div
                key={st.id}
                style={{
                  border: `1px solid ${st.reports_count > 0 ? '#EF4444' : 'var(--ds-border)'}`,
                  borderRadius: '12px',
                  overflow: 'hidden',
                  background: 'var(--ds-bg-elevated)',
                  display: 'flex',
                  flexDirection: 'column',
                }}
              >
                <div style={{ height: '220px', background: '#0F1115', position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {st.media_url ? (
                    st.media_type === 'video' ? (
                      <video
                        src={withAdminToken(st.media_url)}
                        controls
                        preload="metadata"
                        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                      />
                    ) : (
                      <img
                        src={withAdminToken(st.media_url)}
                        alt={st.caption || 'Historia'}
                        loading="lazy"
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    )
                  ) : (
                    <span style={{ color: '#9CA3AF', fontSize: '12px' }}>Archivo purgado ({st.effective_status})</span>
                  )}
                  <span
                    style={{
                      position: 'absolute',
                      top: '8px',
                      left: '8px',
                      padding: '3px 8px',
                      borderRadius: '6px',
                      fontSize: '10px',
                      fontWeight: 800,
                      textTransform: 'uppercase',
                      background: st.effective_status === 'active' ? '#10B981' : st.effective_status === 'hidden' ? '#F59E0B' : '#6B7280',
                      color: '#fff',
                    }}
                  >
                    {st.effective_status}
                  </span>
                  <span
                    style={{
                      position: 'absolute',
                      top: '8px',
                      right: '8px',
                      padding: '3px 7px',
                      borderRadius: '6px',
                      fontSize: '10px',
                      fontWeight: 700,
                      background: 'rgba(0,0,0,0.65)',
                      color: '#fff',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                  >
                    {st.media_type === 'video' ? <Film size={11} /> : <ImageIcon size={11} />}
                    {st.media_type}
                  </span>
                </div>

                <div style={{ padding: '12px', flex: 1, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '13.5px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span>{st.author_name || `Cliente #${st.customer_account_id}`}</span>
                      {st.author_status === 'Bloqueado' && (
                        <span style={{ fontSize: '10px', color: '#EF4444', fontWeight: 800 }}>SUSPENDIDO</span>
                      )}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--ds-text-secondary)' }}>
                      {st.author_email || st.author_phone || `ID #${st.customer_account_id}`}
                    </div>
                  </div>

                  {st.caption && (
                    <div style={{ fontSize: '12.5px', color: 'var(--ds-text-primary)', background: 'rgba(0,0,0,0.04)', padding: '6px 8px', borderRadius: '6px' }}>
                      {st.caption}
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: '12px', fontSize: '12px', color: 'var(--ds-text-secondary)', fontWeight: 600 }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><Eye size={13} /> {st.views_count}</span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><Heart size={13} /> {st.reactions_count}</span>
                    {st.reports_count > 0 && (
                      <span style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#EF4444', fontWeight: 800 }}>
                        <AlertTriangle size={13} /> {st.reports_count} rep.
                      </span>
                    )}
                  </div>

                  <div style={{ fontSize: '10.5px', color: 'var(--ds-text-secondary)' }}>
                    Publicada: {new Date(st.created_at).toLocaleString('es-CO')}
                  </div>

                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: 'auto', paddingTop: '6px' }}>
                    {st.status === 'active' && (
                      <button
                        type="button"
                        className="ds-btn ds-btn-secondary"
                        style={{ padding: '5px 8px', fontSize: '11.5px' }}
                        disabled={busyId === st.id}
                        onClick={() => handleModerate(st.id, 'hide')}
                      >
                        <EyeOff size={13} /> Ocultar
                      </button>
                    )}
                    {st.status === 'hidden' && (
                      <button
                        type="button"
                        className="ds-btn ds-btn-secondary"
                        style={{ padding: '5px 8px', fontSize: '11.5px' }}
                        disabled={busyId === st.id}
                        onClick={() => handleModerate(st.id, 'restore')}
                      >
                        <Eye size={13} /> Restaurar
                      </button>
                    )}
                    {st.status !== 'deleted' && (
                      <button
                        type="button"
                        className="ds-btn ds-btn-secondary"
                        style={{ padding: '5px 8px', fontSize: '11.5px', color: '#EF4444' }}
                        disabled={busyId === st.id}
                        onClick={() => handleModerate(st.id, 'delete')}
                      >
                        <Trash2 size={13} /> Eliminar
                      </button>
                    )}
                    <button
                      type="button"
                      className="ds-btn ds-btn-secondary"
                      style={{ padding: '5px 8px', fontSize: '11.5px', color: st.author_status === 'Bloqueado' ? '#10B981' : '#DC2626' }}
                      disabled={busyId === `user-${st.customer_account_id}`}
                      onClick={() => handleToggleBlockAuthor(st.customer_account_id, st.author_status, st.author_name || 'este usuario')}
                    >
                      {st.author_status === 'Bloqueado' ? <><UserCheck size={13} /> Reactivar</> : <><UserX size={13} /> Suspender</>}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {reports.length === 0 ? (
            <div style={{ padding: '32px', textAlign: 'center', color: 'var(--ds-text-secondary)' }}>
              <CheckCircle size={28} color="#10B981" style={{ marginBottom: '8px' }} />
              <div>No hay reportes pendientes de revisión.</div>
            </div>
          ) : (
            reports.map((rp) => (
              <div key={rp.id} style={{ border: '1px solid rgba(239,68,68,0.35)', borderRadius: '10px', padding: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '13.5px', color: '#EF4444' }}>
                    Motivo: {rp.reason.toUpperCase()} — Autor: {rp.author_name} ({rp.author_email || rp.author_phone})
                  </div>
                  {rp.details && <div style={{ fontSize: '12.5px', marginTop: '4px' }}>Detalle: {rp.details}</div>}
                  <div style={{ fontSize: '11.5px', color: 'var(--ds-text-secondary)', marginTop: '4px' }}>
                    Reportado por: {rp.reporter_name} • {new Date(rp.created_at).toLocaleString('es-CO')}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button type="button" className="ds-btn ds-btn-secondary" onClick={() => handleModerate(rp.story_id, 'hide')}>
                    <EyeOff size={14} /> Ocultar historia
                  </button>
                  <button type="button" className="ds-btn ds-btn-secondary" style={{ color: '#EF4444' }} onClick={() => handleModerate(rp.story_id, 'delete')}>
                    <Trash2 size={14} /> Eliminar historia
                  </button>
                  <button type="button" className="ds-btn ds-btn-secondary" onClick={() => handleResolveReport(rp.id, 'dismissed')} disabled={busyId === `rep-${rp.id}`}>
                    Descartar reporte
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
