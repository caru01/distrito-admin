import React, { useCallback, useEffect, useState } from 'react';
import { API_URL } from '../config/api';
import {
  ChefHat, Plus, Save, RefreshCw, Trash2, Edit2, CheckCircle, AlertCircle, Search, Eye, EyeOff, X
} from 'lucide-react';

const GROUP_OPTIONS = [
  { id: 'base', label: '1. Bases (Pan / Papas)' },
  { id: 'protein', label: '2. Proteínas / Carnes' },
  { id: 'cheese', label: '3. Quesos' },
  { id: 'topping', label: '4. Complementos / Toppings' },
  { id: 'sauce', label: '5. Salsas de la Casa' },
];

const DISH_OPTIONS = [
  { id: 'burger', label: '🍔 Hamburguesa' },
  { id: 'hotdog', label: '🌭 Perro caliente' },
  { id: 'salchipapa', label: '🍟 Salchipapa' },
];

const ICON_PRESETS = [
  { id: 'bun_burger', label: '🍔 Pan Hamburguesa 3D' },
  { id: 'bun_hotdog', label: '🌭 Pan Perro 3D' },
  { id: 'fries_base', label: '🍟 Base Papas 3D' },
  { id: 'beef_patty', label: '🥩 Carne a la Parrilla 3D' },
  { id: 'chicken_crispy', label: '🍗 Pollo Crispy 3D' },
  { id: 'sausage_chorizo', label: '🌭 Salchicha / Chorizo 3D' },
  { id: 'cheese', label: '🧀 Quesos Fundidos 3D' },
  { id: 'bacon', label: '🥓 Tocineta Crocante 3D' },
  { id: 'veggies', label: '🥬 Vegetales / Pepinillos 3D' },
  { id: 'egg_corn', label: '🍳 Huevo / Maicitos / Ángel 3D' },
  { id: 'sauces', label: '🍯 Salsas de la Casa 3D' },
];

export default function AdminModoChefPanel() {
  const [config, setConfig] = useState({
    welcome_title: '¡Bienvenido al Modo Chef!',
    welcome_message:
      'Hoy tú mandas en la cocina de DISTRIC HOUSE. Elige qué deseas preparar para el día de hoy, ponle nombre a tu creación y ármala a tu gusto.',
    enable_burger: true,
    enable_hotdog: true,
    enable_salchipapa: true,
  });
  const [items, setItems] = useState([]);
  const [priceDrafts, setPriceDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [feedback, setFeedback] = useState({ text: '', type: '' });

  const [groupFilter, setGroupFilter] = useState('all');
  const [dishFilter, setDishFilter] = useState('all');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [savingModal, setSavingModal] = useState(false);
  const [form, setForm] = useState({
    name: '',
    subtitle: '',
    group_id: 'protein',
    price: 5000,
    max_qty: 3,
    product_types: ['burger', 'hotdog', 'salchipapa'],
    icon_key: 'beef_patty',
    image_url: '',
    is_active: true,
    sort_order: 500,
  });

  const getToken = () => sessionStorage.getItem('distrito_admin_token') || '';

  const showNotice = (text, type = 'success') => {
    setFeedback({ text, type });
    setTimeout(() => {
      setFeedback((prev) => (prev.text === text ? { text: '', type: '' } : prev));
    }, 4000);
  };

  const loadModoChef = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/admin/modo-chef`, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      const data = await res.json();
      if (res.ok && data.status === 'ok') {
        if (data.config) setConfig((prev) => ({ ...prev, ...data.config }));
        const list = Array.isArray(data.items) ? data.items : [];
        setItems(list);
        const drafts = {};
        list.forEach((it) => {
          drafts[it.id] = it.price;
        });
        setPriceDrafts(drafts);
      } else {
        showNotice(data.error || 'No se pudo cargar Modo Chef.', 'error');
      }
    } catch (_) {
      showNotice('Error de conexión cargando Modo Chef.', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadModoChef();
  }, [loadModoChef]);

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    setSavingConfig(true);
    try {
      const res = await fetch(`${API_URL}/admin/modo-chef/config`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify(config),
      });
      const data = await res.json();
      if (res.ok && data.status === 'ok') {
        showNotice('Bienvenida y categorías de Modo Chef guardadas correctamente.');
      } else {
        showNotice(data.error || 'No se pudo guardar la configuración.', 'error');
      }
    } catch (_) {
      showNotice('Error de red al guardar configuración.', 'error');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleQuickSavePrice = async (item) => {
    const nextPrice = Math.max(0, Math.round(Number(priceDrafts[item.id]) || 0));
    setBusyId(item.id);
    try {
      const res = await fetch(`${API_URL}/admin/modo-chef/items/${encodeURIComponent(item.id)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({ price: nextPrice }),
      });
      const data = await res.json();
      if (res.ok && data.status === 'ok') {
        setItems((prev) => prev.map((it) => (it.id === item.id ? data.item : it)));
        setPriceDrafts((prev) => ({ ...prev, [item.id]: data.item.price }));
        showNotice(`Precio de "${item.name}" actualizado a $${data.item.price.toLocaleString('es-CO')}.`);
      } else {
        showNotice(data.error || 'No se pudo actualizar el precio.', 'error');
      }
    } catch (_) {
      showNotice('Error de red al guardar el precio.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleActive = async (item) => {
    setBusyId(item.id);
    try {
      const res = await fetch(`${API_URL}/admin/modo-chef/items/${encodeURIComponent(item.id)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({ is_active: !item.is_active }),
      });
      const data = await res.json();
      if (res.ok && data.status === 'ok') {
        setItems((prev) => prev.map((it) => (it.id === item.id ? data.item : it)));
        showNotice(`"${item.name}" ahora está ${data.item.is_active ? 'activo' : 'oculto'} en la App.`);
      }
    } catch (_) {
      showNotice('Error cambiando visibilidad.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteItem = async (item) => {
    if (!window.confirm(`¿Eliminar "${item.name}" del Modo Chef?`)) return;
    setBusyId(item.id);
    try {
      const res = await fetch(`${API_URL}/admin/modo-chef/items/${encodeURIComponent(item.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      if (res.ok) {
        setItems((prev) => prev.filter((it) => it.id !== item.id));
        showNotice(`"${item.name}" eliminado del Modo Chef.`);
      } else {
        const data = await res.json();
        showNotice(data.error || 'No se pudo eliminar.', 'error');
      }
    } catch (_) {
      showNotice('Error de red al eliminar.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const openCreateModal = () => {
    setEditingItem(null);
    setForm({
      name: '',
      subtitle: '',
      group_id: groupFilter !== 'all' ? groupFilter : 'protein',
      price: 5000,
      max_qty: 3,
      product_types: ['burger', 'hotdog', 'salchipapa'],
      icon_key: 'beef_patty',
      image_url: '',
      is_active: true,
      sort_order: 500,
    });
    setModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setForm({
      name: item.name || '',
      subtitle: item.subtitle || '',
      group_id: item.group_id || 'protein',
      price: Number(item.price) || 0,
      max_qty: Number(item.max_qty) || 3,
      product_types: Array.isArray(item.product_types) && item.product_types.length
        ? item.product_types
        : ['burger', 'hotdog', 'salchipapa'],
      icon_key: item.icon_key || 'beef_patty',
      image_url: item.image_url || '',
      is_active: Boolean(item.is_active),
      sort_order: Number(item.sort_order) || 100,
    });
    setModalOpen(true);
  };

  const toggleDishInForm = (dishId) => {
    setForm((prev) => {
      const exists = prev.product_types.includes(dishId);
      const next = exists
        ? prev.product_types.filter((d) => d !== dishId)
        : [...prev.product_types, dishId];
      return { ...prev, product_types: next.length ? next : [dishId] };
    });
  };

  const handleSaveModal = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      showNotice('El nombre del producto es obligatorio.', 'error');
      return;
    }
    setSavingModal(true);
    try {
      const url = editingItem
        ? `${API_URL}/admin/modo-chef/items/${encodeURIComponent(editingItem.id)}`
        : `${API_URL}/admin/modo-chef/items`;
      const method = editingItem ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({
          ...form,
          price: Math.max(0, Math.round(Number(form.price) || 0)),
          max_qty: form.group_id === 'base' ? 1 : Math.max(1, Math.min(10, Number(form.max_qty) || 3)),
        }),
      });
      const data = await res.json();
      if (res.ok && data.status === 'ok') {
        if (editingItem) {
          setItems((prev) => prev.map((it) => (it.id === editingItem.id ? data.item : it)));
        } else {
          setItems((prev) => [...prev, data.item]);
        }
        setPriceDrafts((prev) => ({ ...prev, [data.item.id]: data.item.price }));
        setModalOpen(false);
        showNotice(editingItem ? 'Producto actualizado correctamente.' : 'Nuevo producto agregado a Modo Chef.');
      } else {
        showNotice(data.error || 'No se pudo guardar el producto.', 'error');
      }
    } catch (_) {
      showNotice('Error de conexión al guardar.', 'error');
    } finally {
      setSavingModal(false);
    }
  };

  const filteredItems = items.filter((it) => {
    if (groupFilter !== 'all' && it.group_id !== groupFilter) return false;
    if (dishFilter !== 'all' && (!Array.isArray(it.product_types) || !it.product_types.includes(dishFilter))) {
      return false;
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        String(it.name || '').toLowerCase().includes(q) ||
        String(it.subtitle || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const getGroupLabel = (gid) => GROUP_OPTIONS.find((g) => g.id === gid)?.label || gid;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {feedback.text && (
        <div
          style={{
            padding: '12px 16px',
            borderRadius: '12px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            background: feedback.type === 'error' ? 'rgba(239,68,68,0.12)' : 'rgba(34,197,94,0.12)',
            border: `1px solid ${feedback.type === 'error' ? 'rgba(239,68,68,0.35)' : 'rgba(34,197,94,0.35)'}`,
            color: feedback.type === 'error' ? '#FCA5A5' : '#86EFAC',
            fontWeight: 600,
            fontSize: '13px',
          }}
        >
          {feedback.type === 'error' ? <AlertCircle size={17} /> : <CheckCircle size={17} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* 1. Bienvenida y Categorías Habilitadas en Modo Chef */}
      <form onSubmit={handleSaveConfig} className="ds-card" style={{ padding: '22px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: 'rgba(179,4,1,0.18)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#F87171' }}>
              <ChefHat size={20} />
            </div>
            <div>
              <h2 className="ds-card-title" style={{ margin: 0 }}>Bienvenida y Platos del Modo Chef (3D)</h2>
              <p className="ds-card-subtitle" style={{ margin: 0 }}>
                Configura el mensaje inicial y qué opciones puede elegir preparar el cliente (Hamburguesa, Perro caliente o Salchipapa).
              </p>
            </div>
          </div>
          <button type="submit" className="ds-btn ds-btn-primary" disabled={savingConfig}>
            <Save size={15} />
            <span>{savingConfig ? 'Guardando...' : 'Guardar Bienvenida'}</span>
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '14px', marginBottom: '14px' }}>
          <div>
            <label className="ds-label">Título de Bienvenida</label>
            <input
              type="text"
              className="ds-input"
              value={config.welcome_title}
              onChange={(e) => setConfig({ ...config, welcome_title: e.target.value })}
              maxLength={140}
            />
          </div>
          <div>
            <label className="ds-label">Platos habilitados para preparar hoy</label>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '6px' }}>
              {[
                { key: 'enable_burger', label: '🍔 Hamburguesa' },
                { key: 'enable_hotdog', label: '🌭 Perro caliente' },
                { key: 'enable_salchipapa', label: '🍟 Salchipapa' },
              ].map((opt) => (
                <label
                  key={opt.key}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '7px',
                    padding: '7px 12px',
                    borderRadius: '10px',
                    cursor: 'pointer',
                    background: config[opt.key] ? 'rgba(179,4,1,0.2)' : 'rgba(255,255,255,0.04)',
                    border: `1px solid ${config[opt.key] ? '#B30401' : 'rgba(255,255,255,0.1)'}`,
                    fontSize: '12.5px',
                    fontWeight: 600,
                  }}
                >
                  <input
                    type="checkbox"
                    checked={Boolean(config[opt.key])}
                    onChange={(e) => setConfig({ ...config, [opt.key]: e.target.checked })}
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>
        </div>

        <div>
          <label className="ds-label">Mensaje de Bienvenida del Chef Virtual</label>
          <textarea
            className="ds-input"
            rows={2}
            value={config.welcome_message}
            onChange={(e) => setConfig({ ...config, welcome_message: e.target.value })}
            maxLength={400}
          />
        </div>
      </form>

      {/* 2. Catálogo de Productos e Ingredientes Modo Chef + Configuración de Precios */}
      <div className="ds-card" style={{ padding: '22px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
          <div>
            <h2 className="ds-card-title" style={{ margin: 0 }}>Productos e Ingredientes de Modo Chef ({items.length})</h2>
            <p className="ds-card-subtitle" style={{ margin: 0 }}>
              Agrega bases, carnes, quesos, toppings o salsas con ilustraciones 3D y ajusta sus precios en vivo para la App.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="button" className="ds-btn ds-btn-secondary" onClick={loadModoChef} disabled={loading}>
              <RefreshCw size={15} />
              <span>Actualizar</span>
            </button>
            <button type="button" className="ds-btn ds-btn-primary" onClick={openCreateModal}>
              <Plus size={15} />
              <span>Agregar Producto Modo Chef</span>
            </button>
          </div>
        </div>

        {/* Filtros */}
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '16px' }}>
          <div style={{ position: 'relative', flex: '1 1 220px' }}>
            <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', opacity: 0.5 }} />
            <input
              type="text"
              className="ds-input"
              style={{ paddingLeft: '36px' }}
              placeholder="Buscar ingrediente o base..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select className="ds-input" style={{ width: 'auto' }} value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)}>
            <option value="all">Todas las etapas</option>
            {GROUP_OPTIONS.map((g) => (
              <option key={g.id} value={g.id}>{g.label}</option>
            ))}
          </select>
          <select className="ds-input" style={{ width: 'auto' }} value={dishFilter} onChange={(e) => setDishFilter(e.target.value)}>
            <option value="all">Todos los platos</option>
            {DISH_OPTIONS.map((d) => (
              <option key={d.id} value={d.id}>{d.label}</option>
            ))}
          </select>
        </div>

        {loading ? (
          <div style={{ padding: '32px', textAlign: 'center', opacity: 0.7 }}>Cargando catálogo de Modo Chef...</div>
        ) : filteredItems.length === 0 ? (
          <div style={{ padding: '32px', textAlign: 'center', opacity: 0.7 }}>No hay productos que coincidan con el filtro actual.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {filteredItems.map((item) => {
              const draftPrice = priceDrafts[item.id] ?? item.price;
              const priceChanged = Number(draftPrice) !== Number(item.price);
              return (
                <div
                  key={item.id}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'minmax(200px, 1.8fr) minmax(130px, 1fr) minmax(175px, 1.1fr) auto',
                    gap: '12px',
                    alignItems: 'center',
                    padding: '12px 14px',
                    borderRadius: '12px',
                    background: item.is_active ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.015)',
                    border: '1px solid rgba(255,255,255,0.08)',
                    opacity: item.is_active ? 1 : 0.58,
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: '14px' }}>{item.name}</strong>
                      <span style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '999px', background: 'rgba(255,255,255,0.08)' }}>
                        {getGroupLabel(item.group_id)}
                      </span>
                    </div>
                    {item.subtitle && (
                      <div style={{ fontSize: '12px', opacity: 0.68, marginTop: '2px' }}>{item.subtitle}</div>
                    )}
                  </div>

                  {/* Platos donde aparece */}
                  <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                    {(item.product_types || []).map((pt) => (
                      <span
                        key={pt}
                        style={{
                          fontSize: '11px',
                          padding: '2px 7px',
                          borderRadius: '6px',
                          background: 'rgba(179,4,1,0.16)',
                          color: '#FCA5A5',
                          fontWeight: 600,
                        }}
                      >
                        {pt === 'burger' ? '🍔 Burger' : pt === 'hotdog' ? '🌭 Perro' : '🍟 Salchi'}
                      </span>
                    ))}
                  </div>

                  {/* Precio editable en línea */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '12px', opacity: 0.7 }}>$</span>
                    <input
                      type="number"
                      min="0"
                      step="100"
                      className="ds-input"
                      style={{ width: '105px', padding: '6px 10px', fontWeight: 700 }}
                      value={draftPrice}
                      onChange={(e) => setPriceDrafts({ ...priceDrafts, [item.id]: e.target.value })}
                    />
                    {priceChanged && (
                      <button
                        type="button"
                        className="ds-btn ds-btn-primary"
                        style={{ padding: '6px 10px', fontSize: '12px' }}
                        disabled={busyId === item.id}
                        onClick={() => handleQuickSavePrice(item)}
                        title="Guardar nuevo precio"
                      >
                        <Save size={14} />
                      </button>
                    )}
                  </div>

                  {/* Acciones */}
                  <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      className="ds-btn ds-btn-secondary"
                      style={{ padding: '6px 9px' }}
                      disabled={busyId === item.id}
                      onClick={() => handleToggleActive(item)}
                      title={item.is_active ? 'Ocultar en la App' : 'Activar en la App'}
                    >
                      {item.is_active ? <Eye size={15} /> : <EyeOff size={15} />}
                    </button>
                    <button
                      type="button"
                      className="ds-btn ds-btn-secondary"
                      style={{ padding: '6px 9px' }}
                      onClick={() => openEditModal(item)}
                      title="Editar detalles"
                    >
                      <Edit2 size={15} />
                    </button>
                    <button
                      type="button"
                      className="ds-btn ds-btn-secondary"
                      style={{ padding: '6px 9px', color: '#F87171' }}
                      disabled={busyId === item.id}
                      onClick={() => handleDeleteItem(item)}
                      title="Eliminar"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal Crear / Editar Producto Modo Chef */}
      {modalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.72)',
            zIndex: 1200,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <form
            onSubmit={handleSaveModal}
            className="ds-card"
            style={{ width: '100%', maxWidth: '540px', padding: '24px', maxHeight: '90vh', overflowY: 'auto' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, fontSize: '17px' }}>
                {editingItem ? 'Editar Producto Modo Chef' : 'Nuevo Producto Modo Chef'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label className="ds-label">Nombre del Producto / Ingrediente *</label>
                <input
                  type="text"
                  className="ds-input"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Ej: Carne Desmechada Artesanal"
                />
              </div>

              <div>
                <label className="ds-label">Descripción corta</label>
                <input
                  type="text"
                  className="ds-input"
                  value={form.subtitle}
                  onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
                  placeholder="Ej: Cocinada a fuego lento en salsa criolla"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label className="ds-label">Etapa en Modo Chef</label>
                  <select
                    className="ds-input"
                    value={form.group_id}
                    onChange={(e) => setForm({ ...form, group_id: e.target.value })}
                  >
                    {GROUP_OPTIONS.map((g) => (
                      <option key={g.id} value={g.id}>{g.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="ds-label">Precio COP ($)</label>
                  <input
                    type="number"
                    min="0"
                    step="100"
                    className="ds-input"
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label className="ds-label">Ilustración 3D Estilo Rappi</label>
                  <select
                    className="ds-input"
                    value={form.icon_key}
                    onChange={(e) => setForm({ ...form, icon_key: e.target.value })}
                  >
                    {ICON_PRESETS.map((ic) => (
                      <option key={ic.id} value={ic.id}>{ic.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="ds-label">Cantidad máxima por pedido</label>
                  <input
                    type="number"
                    min="1"
                    max="10"
                    disabled={form.group_id === 'base'}
                    className="ds-input"
                    value={form.group_id === 'base' ? 1 : form.max_qty}
                    onChange={(e) => setForm({ ...form, max_qty: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className="ds-label">Disponible cuando el cliente elija preparar:</label>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '4px' }}>
                  {DISH_OPTIONS.map((dish) => {
                    const checked = form.product_types.includes(dish.id);
                    return (
                      <label
                        key={dish.id}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '6px 12px',
                          borderRadius: '10px',
                          cursor: 'pointer',
                          background: checked ? 'rgba(179,4,1,0.22)' : 'rgba(255,255,255,0.05)',
                          border: `1px solid ${checked ? '#B30401' : 'rgba(255,255,255,0.1)'}`,
                          fontSize: '12.5px',
                          fontWeight: 600,
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleDishInForm(dish.id)}
                        />
                        <span>{dish.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="ds-label">URL de imagen personalizada (opcional — reemplaza al ícono 3D)</label>
                <input
                  type="url"
                  className="ds-input"
                  value={form.image_url}
                  onChange={(e) => setForm({ ...form, image_url: e.target.value })}
                  placeholder="https://..."
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '20px' }}>
              <button type="button" className="ds-btn ds-btn-secondary" onClick={() => setModalOpen(false)}>
                Cancelar
              </button>
              <button type="submit" className="ds-btn ds-btn-primary" disabled={savingModal}>
                <Save size={15} />
                <span>{savingModal ? 'Guardando...' : 'Guardar Producto'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
