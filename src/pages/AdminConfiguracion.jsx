import { API_URL } from '../config/api';
import React, { useState, useEffect } from 'react';
import { authFetch } from '../utils/http';
import { optimizeImageFile } from '../utils/imageOptimizer';
import CopMoneyInput from '../components/CopMoneyInput';
import RappiConfigTab from '../components/RappiConfigTab';
import PrintersConfigTab from '../components/PrintersConfigTab';
import { DeliveryAddressPicker, NOTIFICATION_LANGUAGES, NOTIFICATION_VOICES, speakNotification, unlockNotificationAudio } from '@distrito/shared-ui';
import { 
  Settings, Building2, CreditCard, Bike,
  Upload, Save, Clock, Phone,
  Mail, MapPin, Globe, Check, Palette, LocateFixed, BellRing, Volume2,
  CheckCircle2, AlertTriangle, Navigation, ExternalLink, RefreshCw, Zap, BatteryCharging, Compass, Printer,
  KeyRound, Banknote, Copy, ChevronDown, ChevronUp
} from 'lucide-react';


export default function AdminConfiguracion() {
  const [activeTab, setActiveTab] = useState('General');
  const [previewSurface, setPreviewSurface] = useState('web');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [locatingStore, setLocatingStore] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [isDirty, setIsDirty] = useState(false);
  const [showAdvancedGps, setShowAdvancedGps] = useState(false);
  const [copiedBreBPreview, setCopiedBreBPreview] = useState(false);
  const [liveScheduleStatus, setLiveScheduleStatus] = useState(null);
  
  const [settings, setSettings] = useState({
    restaurant_name: '', description: '', phone: '', email: '', address: '', schedule: '', logo: '',
    kitchen_address: '', kitchen_place_id: '',
    store_latitude: 10.4631, store_longitude: -73.2532,
    prep_time: '40 min', min_order: 0, delivery_cost: 7000, max_distance: '', delivery_schedule: '', default_order_type: 'Domicilio',
    delivery_completion_radius_meters: 150,
    gps_delivery_interval_seconds: 7, gps_free_interval_seconds: 45,
    presence_heartbeat_interval_seconds: 30, presence_timeout_seconds: 90,
    gps_max_age_seconds: 180, gps_max_accuracy_meters: 200,
    offline_location_queue_limit: 2000,
    default_max_driver_capacity: 5, sse_reconnect_initial_ms: 1500, sse_reconnect_max_ms: 30000,
    payment_efectivo: true, payment_nequi: false, payment_daviplata: false, payment_tarjeta: false, payment_transferencia: true, payment_pse: false,
    instagram: '', facebook: '', tiktok: '', whatsapp_number: '',
    welcome_message: '',
    currency: 'COP', timezone: 'America/Bogota', language: 'es', date_format: 'DD/MM/YYYY', time_format: '12h',
    nequi_number: '', bancolombia_number: '0093342926',
    web_primary_color: '#B30401', web_background_color: '#F1F2F6', web_surface_color: '#FFFFFF', web_text_color: '#2F3542',
    admin_primary_color: '#B30401', admin_background_color: '#F1F2F6', admin_surface_color: '#FFFFFF', admin_text_color: '#0F172A',
    delivery_primary_color: '#B30401', delivery_background_color: '#F8FAFC', delivery_surface_color: '#FFFFFF', delivery_text_color: '#0F172A',
    web_logo: '', web_page_title: 'Distric House', web_hero_title: 'Más que comida, una experiencia', web_hero_subtitle: 'Pedidos preparados al momento.', web_font_family: 'modern', web_card_style: 'rounded',
    admin_logo: '', admin_page_title: 'Distric House Admin', admin_sidebar_title: 'Distric House', admin_font_family: 'modern', admin_density: 'comfortable',
    delivery_logo: '', delivery_page_title: 'Distric House Delivery', delivery_heading: 'Pedidos disponibles', delivery_subtitle: 'Acepta, recoge y entrega desde un solo lugar.', delivery_font_family: 'modern', delivery_card_style: 'rounded',
    notification_voice: 'female-clear', notification_language: 'es-CO'
  });
  const [kitchenLocationConfirmed, setKitchenLocationConfirmed] = useState(false);

  // Integración Rappi Orders API
  const [rappiConfig, setRappiConfig] = useState({
    client_id: '',
    client_secret: '',
    client_secret_masked: '',
    has_secret: false,
    store_id: '',
    webhook_secret: '',
    webhook_secret_masked: '',
    has_webhook_secret: false,
    environment: 'sandbox',
    is_active: false,
    auto_accept: true,
    api_base_url: 'https://api-stage.rappi.com',
    webhook_url: '',
    last_sync_at: null,
    last_webhook_at: null,
    last_error: null
  });
  const [rappiStats, setRappiStats] = useState({ total_rappi_orders: 0, today_rappi_orders: 0, total_rappi_sales: 0 });
  const [rappiLogs, setRappiLogs] = useState([]);
  const [rappiLoading, setRappiLoading] = useState(false);
  const [rappiSaving, setRappiSaving] = useState(false);
  const [rappiTesting, setRappiTesting] = useState(false);
  const [rappiSimulating, setRappiSimulating] = useState(false);
  const [rappiMessage, setRappiMessage] = useState('');

  const fetchRappiData = async () => {
    try {
      setRappiLoading(true);
      const [confRes, logsRes] = await Promise.all([
        authFetch(`${API_URL}/admin/rappi/config`),
        authFetch(`${API_URL}/admin/rappi/logs`)
      ]);
      const confData = await confRes.json().catch(() => null);
      const logsData = await logsRes.json().catch(() => null);

      if (confData && confData.status === 'ok') {
        setRappiConfig(prev => ({
          ...prev,
          ...confData.config,
          client_secret: '',
          webhook_secret: ''
        }));
        if (confData.stats) setRappiStats(confData.stats);
      }
      if (logsData && logsData.status === 'ok') {
        setRappiLogs(logsData.logs || []);
      }
    } catch (err) {
      console.error('Error fetching Rappi info:', err);
    } finally {
      setRappiLoading(false);
    }
  };

  const handleSaveRappiConfig = async () => {
    setRappiSaving(true);
    setRappiMessage('');
    try {
      const payload = {
        client_id: rappiConfig.client_id,
        client_secret: rappiConfig.client_secret || undefined,
        store_id: rappiConfig.store_id,
        webhook_secret: rappiConfig.webhook_secret || undefined,
        environment: rappiConfig.environment,
        is_active: rappiConfig.is_active,
        auto_accept: rappiConfig.auto_accept,
        api_base_url: rappiConfig.api_base_url
      };
      const res = await authFetch(`${API_URL}/admin/rappi/config`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (res.ok && data.status === 'ok') {
        setRappiMessage('✅ Credenciales de Rappi guardadas correctamente');
        fetchRappiData();
        setTimeout(() => setRappiMessage(''), 4000);
      } else {
        setRappiMessage(`❌ ${data.error || 'Error al guardar credenciales'}`);
      }
    } catch (err) {
      setRappiMessage(`❌ Error de conexión: ${err.message}`);
    } finally {
      setRappiSaving(false);
    }
  };

  const handleTestRappiConnection = async () => {
    setRappiTesting(true);
    setRappiMessage('');
    try {
      const res = await authFetch(`${API_URL}/admin/rappi/test-connection`, {
        method: 'POST',
      });
      const data = await res.json();
      if (res.ok && data.status === 'ok') {
        setRappiMessage(`✅ ${data.message} (Tienda: ${data.store_id})`);
        setTimeout(() => setRappiMessage(''), 5000);
      } else {
        setRappiMessage(`❌ ${data.error || 'Fallo en la prueba de conexión'}`);
      }
    } catch (err) {
      setRappiMessage(`❌ Error: ${err.message}`);
    } finally {
      setRappiTesting(false);
    }
  };

  const handleSimulateRappiOrder = async () => {
    if (!window.confirm('¿Deseas enviar un pedido simulado de Rappi? Esto creará un pedido de prueba en vivo en la pantalla de Pedidos.')) {
      return;
    }
    setRappiSimulating(true);
    setRappiMessage('');
    try {
      const res = await authFetch(`${API_URL}/admin/rappi/simulate-order`, {
        method: 'POST',
      });
      const data = await res.json();
      if (res.ok && data.status === 'ok') {
        setRappiMessage(`🎉 ${data.message}`);
        fetchRappiData();
      } else {
        setRappiMessage(`❌ ${data.error || 'Error al generar pedido de prueba'}`);
      }
    } catch (err) {
      setRappiMessage(`❌ Error al simular: ${err.message}`);
    } finally {
      setRappiSimulating(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'Rappi') {
      fetchRappiData();
    }
  }, [activeTab]);

  useEffect(() => {
    fetchSettings();
    fetch(`${API_URL}/horarios/status`)
      .then((r) => r.json())
      .then((d) => setLiveScheduleStatus(d))
      .catch(() => {});
  }, []);

  const fetchSettings = async () => {
    try {
      const res = await authFetch(`${API_URL}/admin/settings`);
      const data = await res.json();
      if (data.status === 'ok') {
        setSettings(prev => ({ ...prev, ...data.settings }));
        setKitchenLocationConfirmed(data.settings?.store_latitude != null && data.settings?.store_longitude != null);
        setIsDirty(false);
      }
    } catch (err) {
      console.error('Error fetching settings:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleLogoFileUpload = async (field, file) => {
    if (!file) return;
    try {
      const optimizedDataUrl = await optimizeImageFile(file, {
        maxWidth: 640,
        maxHeight: 640,
        quality: 0.86,
        preferredFormat: 'image/webp',
      });
      handleChange(field, optimizedDataUrl);
      setSaveMessage('✅ Logo optimizado y listo; pulsa "Guardar cambios" para publicar.');
      setTimeout(() => setSaveMessage(''), 4000);
    } catch (err) {
      setSaveMessage(`❌ ${err.message || 'No fue posible procesar el logo'}`);
    }
  };

  const handleSave = async () => {
    const latitude = Number(settings.store_latitude);
    const longitude = Number(settings.store_longitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      setSaveMessage('❌ Las coordenadas de la cocina no son válidas');
      setActiveTab('Domicilios');
      return;
    }
    if (settings.payment_efectivo === false && settings.payment_transferencia === false) {
      setSaveMessage('❌ Debes dejar activo al menos un método de pago (Efectivo o Llave Bre-B)');
      setActiveTab('Pagos');
      return;
    }
    if (settings.payment_transferencia !== false && !String(settings.bancolombia_number || '').trim()) {
      setSaveMessage('❌ Ingresa el número de tu Llave Bre-B antes de guardar');
      setActiveTab('Pagos');
      return;
    }
    setSaving(true);
    setSaveMessage('');
    try {
      const normalizedWhatsapp = String(settings.whatsapp_number || '').replace(/\D/g, '');
      const finalWhatsapp = normalizedWhatsapp.length === 10 ? `57${normalizedWhatsapp}` : (normalizedWhatsapp || settings.whatsapp_number);
      const rawPrep = String(settings.prep_time || '').trim();
      const finalPrep = /^\d+(\s*-\s*\d+)?$/.test(rawPrep) ? `${rawPrep} min` : rawPrep;
      const unifiedAddress = String(settings.kitchen_address || settings.address || '').trim();

      // Sane payload: strip id and updated_at, force unused payment methods off
      const payload = {
        ...settings,
        whatsapp_number: finalWhatsapp,
        prep_time: finalPrep,
        address: unifiedAddress || settings.address,
        kitchen_address: unifiedAddress || settings.kitchen_address,
        payment_nequi: false,
        payment_daviplata: false,
        payment_tarjeta: false,
        payment_pse: false,
        app_allow_cash: settings.payment_efectivo !== false,
        app_allow_nequi: false,
        app_allow_transfer: settings.payment_transferencia !== false,
      };
      delete payload.id;
      delete payload.updated_at;

      const res = await authFetch(`${API_URL}/admin/settings`, {
        method: 'PUT',
        headers: { 
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (res.ok) {
        setSettings(prev => ({ ...prev, ...data.settings }));
        setKitchenLocationConfirmed(true);
        setIsDirty(false);
        window.dispatchEvent(new CustomEvent('distrito:settings-updated'));
        setSaveMessage('✅ Configuración guardada y publicada en vivo');
        setTimeout(() => setSaveMessage(''), 4000);
      } else {
        setSaveMessage(`❌ ${data.error || 'Error al guardar'}`);
      }
    } catch (err) {
      console.error(err);
      setSaveMessage('❌ Error al guardar');
    } finally {
      setSaving(false);
    }
  };

  const handleChange = (field, value) => {
    setSettings(prev => ({ ...prev, [field]: value }));
    setIsDirty(true);
  };

  const updateKitchenLocation = (updates) => {
    setSettings((current) => ({
      ...current,
      kitchen_address: updates.address !== undefined ? updates.address : current.kitchen_address,
      kitchen_place_id: updates.placeId !== undefined ? updates.placeId : current.kitchen_place_id,
      store_latitude: updates.latitude !== undefined ? updates.latitude : current.store_latitude,
      store_longitude: updates.longitude !== undefined ? updates.longitude : current.store_longitude,
    }));
    if (updates.locationConfirmed !== undefined) {
      setKitchenLocationConfirmed(Boolean(updates.locationConfirmed));
    } else if (updates.latitude != null && updates.longitude != null) {
      setKitchenLocationConfirmed(true);
    }
  };

  const captureStoreLocation = () => {
    if (!navigator.geolocation) {
      setSaveMessage('❌ Este dispositivo no permite obtener ubicación');
      return;
    }
    setLocatingStore(true);
    setSaveMessage('');
    navigator.geolocation.getCurrentPosition((position) => {
      setSettings((current) => ({
        ...current,
        store_latitude: Number(position.coords.latitude.toFixed(7)),
        store_longitude: Number(position.coords.longitude.toFixed(7)),
      }));
      setKitchenLocationConfirmed(true);
      setLocatingStore(false);
      setSaveMessage('✅ Punto GPS de la cocina capturado con éxito; guarda los cambios');
    }, (error) => {
      setLocatingStore(false);
      setSaveMessage(`❌ ${error.message || 'No fue posible obtener la ubicación'}`);
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  };

  const centerOnValledupar = () => {
    setSettings(prev => ({
      ...prev,
      store_latitude: 10.4631,
      store_longitude: -73.2532,
      kitchen_address: prev.kitchen_address || 'Valledupar, Cesar, Colombia'
    }));
    setKitchenLocationConfirmed(true);
    setSaveMessage('📍 Ubicación centrada en Valledupar; recuerda guardar los cambios');
  };

  const applyGpsPreset = (preset) => {
    if (preset === 'pico') {
      setSettings(prev => ({
        ...prev,
        gps_delivery_interval_seconds: 4,
        gps_free_interval_seconds: 25,
        presence_heartbeat_interval_seconds: 15,
        presence_timeout_seconds: 45,
      }));
      setSaveMessage('⚡ Perfil GPS "Alta Demanda" aplicado; guarda los cambios');
    } else if (preset === 'equilibrado') {
      setSettings(prev => ({
        ...prev,
        gps_delivery_interval_seconds: 7,
        gps_free_interval_seconds: 45,
        presence_heartbeat_interval_seconds: 30,
        presence_timeout_seconds: 90,
      }));
      setSaveMessage('⚖️ Perfil GPS "Equilibrado" aplicado; guarda los cambios');
    } else if (preset === 'ahorro') {
      setSettings(prev => ({
        ...prev,
        gps_delivery_interval_seconds: 15,
        gps_free_interval_seconds: 90,
        presence_heartbeat_interval_seconds: 60,
        presence_timeout_seconds: 180,
      }));
      setSaveMessage('🔋 Perfil GPS "Ahorro de Batería" aplicado; guarda los cambios');
    }
  };

  const tabs = [
    { id: 'General', icon: <Settings size={18} /> },
    { id: 'Empresa', icon: <Building2 size={18} /> },
    { id: 'Apariencia', icon: <Palette size={18} /> },
    { id: 'Pagos', icon: <CreditCard size={18} /> },
    { id: 'Domicilios', icon: <Bike size={18} /> },
    { id: 'Impresoras', icon: <Printer size={18} /> },
    { id: 'Rappi', icon: <Zap size={18} color="#FF441F" /> }
  ];

  if (loading) return (
    <div className="ds-page configuration-page">
      <div className="ds-loader-container">
        <div className="ds-loader"></div>
        <p>Cargando configuraciones...</p>
      </div>
    </div>
  );

  return (
    <div className="ds-page">
      {/* Header */}
      <div className="ds-page-header">
        <div>
          <div style={{ color: 'var(--ds-text-secondary, #64748B)', fontSize: '14px', marginBottom: '8px', fontWeight: '500' }}>
            Dashboard <span style={{ margin: '0 8px' }}>/</span> <span style={{ color: 'var(--ds-text-primary, #0F172A)', fontWeight: '600' }}>Configuración</span>
          </div>
          <h1 className="ds-page-title">Configuración</h1>
          <p style={{ color: 'var(--ds-text-secondary, #64748B)', fontSize: '16px', margin: 0 }}>Administra todas las configuraciones generales del restaurante de forma centralizada.</p>
        </div>
        <div className="ds-page-actions" style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {saveMessage && <span style={{ color: saveMessage.includes('✅') || saveMessage.includes('ℹ️') ? '#22C55E' : '#EF4444', fontWeight: '600', fontSize: '13.5px' }}>{saveMessage}</span>}
          {activeTab !== 'Impresoras' && activeTab !== 'Rappi' && isDirty && !saveMessage && (
            <span className="ds-badge ds-badge-warning" style={{ fontWeight: '700', padding: '5px 10px' }}>
              ● Cambios sin guardar
            </span>
          )}
          {activeTab !== 'Impresoras' && activeTab !== 'Rappi' && (
            <button 
              onClick={handleSave}
              disabled={saving}
              className="ds-btn ds-btn-primary"
            >
              <Save size={20} /> {saving ? 'Guardando...' : 'Guardar cambios'}
            </button>
          )}
        </div>
      </div>

      <div className="configuration-source-banner">
        <div><Palette size={24} /><div><strong>Configuración central de la tienda</strong><p>Los datos y colores guardados aquí se publican en la web y en el panel administrativo.</p></div></div>
        <button className="ds-btn ds-btn-secondary ds-btn-sm" onClick={() => setActiveTab('Apariencia')}>Editar apariencia</button>
      </div>

      {/* Tabs */}
      <div className="ds-tabs configuration-tabs" aria-label="Secciones de configuración">
        {tabs.map(tab => (
          <button 
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`ds-tab ${activeTab === tab.id ? 'active' : ''}`}
          >
            {tab.icon} {tab.id}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="configuration-content">
        
        {/* TAB EMPRESA */}
        {activeTab === 'Empresa' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {/* Tarjeta 1 */}
            <div className="ds-card">
              <div className="ds-card-header">
                <h2 className="ds-card-title">
                  <Building2 size={24} color="#B30401" /> Información del Restaurante
                </h2>
              </div>
              
              <div className="ds-card-body ds-form">
                <div className="ds-form-grid">
                  <div className="ds-form-group">
                    <label className="ds-form-label">Nombre del Restaurante</label>
                    <input type="text" className="ds-input" value={settings.restaurant_name} onChange={e => handleChange('restaurant_name', e.target.value)} />
                  </div>
                  <div className="ds-form-group">
                    <label className="ds-form-label">Teléfono de Contacto</label>
                    <div className="ds-input-group">
                      <span className="ds-input-group-icon"><Phone size={18} /></span>
                      <input type="text" className="ds-input" value={settings.phone} onChange={e => handleChange('phone', e.target.value)} style={{ paddingLeft: '40px' }} />
                    </div>
                  </div>
                  <div className="ds-form-group" style={{ gridColumn: '1 / -1' }}>
                    <label className="ds-form-label">Descripción Breve</label>
                    <input type="text" className="ds-input" value={settings.description} onChange={e => handleChange('description', e.target.value)} />
                  </div>
                  <div className="ds-form-group">
                    <label className="ds-form-label">Correo Electrónico</label>
                    <div className="ds-input-group">
                      <span className="ds-input-group-icon"><Mail size={18} /></span>
                      <input type="text" className="ds-input" value={settings.email} onChange={e => handleChange('email', e.target.value)} style={{ paddingLeft: '40px' }} />
                    </div>
                  </div>
                  <div className="ds-form-group">
                    <label className="ds-form-label">Horario de Atención</label>
                    <div className="ds-input-group">
                      <span className="ds-input-group-icon"><Clock size={18} /></span>
                      <input type="text" className="ds-input" value={settings.schedule} onChange={e => handleChange('schedule', e.target.value)} placeholder="Ej. Lunes a Viernes 11:00 AM - 10:00 PM" style={{ paddingLeft: '40px' }} />
                    </div>
                  </div>
                  <p className="ds-text-muted" style={{ gridColumn: '1 / -1' }}>El bloqueo real de pedidos se administra en el módulo Horarios. Este texto es únicamente informativo.</p>
                  <div className="ds-form-group" style={{ gridColumn: '1 / -1' }}>
                    <label className="ds-form-label">Dirección Principal</label>
                    <div className="ds-input-group">
                      <span className="ds-input-group-icon"><MapPin size={18} /></span>
                      <input type="text" className="ds-input" value={settings.address} onChange={e => handleChange('address', e.target.value)} style={{ paddingLeft: '40px' }} />
                    </div>
                  </div>
                </div>

                <div className="ds-divider" style={{ margin: '24px 0' }}></div>
                
                <div className="ds-form-group">
                  <label className="ds-form-label">Logotipo del Restaurante</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '24px', flexWrap: 'wrap' }}>
                    {settings.logo ? (
                      <img src={settings.logo} alt="Logo" style={{ width: '80px', height: '80px', objectFit: 'contain', borderRadius: '12px', border: '1px solid var(--ds-border)', backgroundColor: 'var(--ds-bg-elevated)' }} />
                    ) : (
                      <div style={{ width: '80px', height: '80px', backgroundColor: 'var(--ds-bg-elevated)', borderRadius: '12px', border: '1px dashed var(--ds-border)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Building2 color="var(--ds-text-muted)" />
                      </div>
                    )}
                    <div className="admin-settings-logo-upload" style={{ flex: 1, minWidth: '250px', border: '1px dashed var(--ds-border)', borderRadius: '12px', padding: '24px', textAlign: 'center', backgroundColor: 'var(--ds-bg-elevated)' }}>
                      <Upload size={24} color="#B30401" style={{ margin: '0 auto 8px' }} />
                      <div style={{ fontWeight: '600' }}>Subir nuevo logo (optimizado en WebP automáticamente)</div>
                      <div style={{ fontSize: '13px', color: 'var(--ds-text-secondary)', marginTop: '4px' }}>Sube una imagen PNG, JPG o WebP sin preocuparte por el peso</div>
                      <input type="file" accept="image/png,image/jpeg,image/webp" className="ds-input" style={{ marginTop: '12px' }} onChange={e => {
                        const file = e.target.files?.[0];
                        if (file) handleLogoFileUpload('logo', file);
                      }} />
                      <input type="text" className="ds-input" value={settings.logo || ''} onChange={e => handleChange('logo', e.target.value)} placeholder="URL del logotipo (https://...)" style={{ marginTop: '16px' }} />
                    </div>
                  </div>
                </div>
              </div>
            </div>
            
            {/* Tarjeta 4 - Redes Sociales */}
            <div className="ds-card">
              <div className="ds-card-header">
                <h2 className="ds-card-title">
                  <Globe size={24} color="#B30401" /> Redes Sociales y WhatsApp de Pedidos
                </h2>
              </div>
              <div className="ds-card-body ds-form">
                <div className="ds-form-grid">
                  <div className="ds-form-group">
                    <label className="ds-form-label">WhatsApp de Pedidos (ej. 573228236926)</label>
                    <input type="text" className="ds-input" value={settings.whatsapp_number || ''} onChange={e => handleChange('whatsapp_number', e.target.value)} placeholder="573228236926" />
                    <small className="ds-text-muted">A este número llegan todos los pedidos confirmados en Web y PWA.</small>
                  </div>
                  <div className="ds-form-group">
                    <label className="ds-form-label">Instagram (@usuario o enlace)</label>
                    <input type="text" className="ds-input" value={settings.instagram || ''} onChange={e => handleChange('instagram', e.target.value)} placeholder="Ej. @districhouse o https://instagram.com/..." />
                  </div>
                  <div className="ds-form-group">
                    <label className="ds-form-label">Facebook (usuario o enlace)</label>
                    <input type="text" className="ds-input" value={settings.facebook || ''} onChange={e => handleChange('facebook', e.target.value)} placeholder="Ej. https://facebook.com/..." />
                  </div>
                  <div className="ds-form-group">
                    <label className="ds-form-label">TikTok (@usuario o enlace)</label>
                    <input type="text" className="ds-input" value={settings.tiktok || ''} onChange={e => handleChange('tiktok', e.target.value)} placeholder="Ej. @districhouse" />
                  </div>
                </div>
              </div>
            </div>

            <div className="ds-card">
              <div className="ds-card-header">
                <h2 className="ds-card-title"><BellRing size={24} color="#B30401" /> Alertas de pedidos</h2>
              </div>
              <div className="ds-card-body ds-form">
                <p className="ds-text-muted">La misma preferencia se aplica al panel y a Distrito Delivery. La voz disponible puede variar según el dispositivo.</p>
                <div className="ds-form-grid">
                  <div className="ds-form-group">
                    <label className="ds-form-label">Tipo de voz</label>
                    <select className="ds-select" value={settings.notification_voice} onChange={e => handleChange('notification_voice', e.target.value)}>
                      {NOTIFICATION_VOICES.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </select>
                  </div>
                  <div className="ds-form-group">
                    <label className="ds-form-label">Idioma de las alertas</label>
                    <select className="ds-select" value={settings.notification_language} onChange={e => handleChange('notification_language', e.target.value)}>
                      {NOTIFICATION_LANGUAGES.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </select>
                  </div>
                </div>
                <button type="button" className="ds-btn ds-btn-secondary" onClick={async () => { await unlockNotificationAudio(); speakNotification('new_order', settings); }}><Volume2 size={18} /> Probar voz: Nuevo pedido</button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'Apariencia' && (
          <div className="settings-branding-stack">
            <div className="ds-card">
              <div className="ds-card-header"><div><span className="ds-page-kicker">Identidad por aplicación</span><h2 className="ds-card-title"><Palette size={22} /> Logos, nombres y textos</h2></div></div>
              <div className="ds-card-body settings-surface-grid">
                <SurfaceBrandCard title="Tienda virtual (PC)" prefix="web" settings={settings} onChange={handleChange} onLogoUpload={handleLogoFileUpload} fields={[
                  ['web_page_title', 'Nombre de la página'], ['web_hero_title', 'Título principal'], ['web_hero_subtitle', 'Texto de apoyo'],
                ]} />
                <SurfaceBrandCard title="Panel administrativo" prefix="admin" settings={settings} onChange={handleChange} onLogoUpload={handleLogoFileUpload} fields={[
                  ['admin_page_title', 'Nombre de la página'], ['admin_sidebar_title', 'Título del menú lateral'],
                ]} />
                <SurfaceBrandCard title="Distrito Delivery" prefix="delivery" settings={settings} onChange={handleChange} onLogoUpload={handleLogoFileUpload} fields={[
                  ['delivery_page_title', 'Nombre de la página'], ['delivery_heading', 'Título principal'], ['delivery_subtitle', 'Texto de apoyo'],
                ]} />
              </div>
            </div>

            <div className="settings-theme-grid">
              <ThemeCard title="Tienda web / app" prefix="web" settings={settings} onChange={handleChange} />
              <ThemeCard title="Panel administrativo" prefix="admin" settings={settings} onChange={handleChange} />
              <ThemeCard title="Distrito Delivery" prefix="delivery" settings={settings} onChange={handleChange} />
            </div>

            <div className="ds-card">
              <div className="ds-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  <h2 className="ds-card-title">Tipografía y diseño</h2>
                  <p className="ds-text-muted" style={{ margin: '4px 0 0 0', fontSize: '13px' }}>Personaliza las fuentes tipográficas y el acabado visual de cada aplicación</p>
                </div>
                <button
                  type="button"
                  className="ds-btn ds-btn-secondary ds-btn-sm"
                  title="Restablecer colores y fuentes oficiales de la marca"
                  onClick={() => {
                    setSettings(prev => ({
                      ...prev,
                      web_primary_color: '#B30401',
                      web_background_color: '#F1F2F6',
                      web_surface_color: '#FFFFFF',
                      web_text_color: '#2F3542',
                      admin_primary_color: '#B30401',
                      admin_background_color: '#F1F2F6',
                      admin_surface_color: '#FFFFFF',
                      admin_text_color: '#0F172A',
                      delivery_primary_color: '#B30401',
                      delivery_background_color: '#F8FAFC',
                      delivery_surface_color: '#FFFFFF',
                      delivery_text_color: '#0F172A',
                      web_font_family: 'modern',
                      admin_font_family: 'modern',
                      delivery_font_family: 'modern',
                      web_card_style: 'rounded',
                      delivery_card_style: 'rounded',
                      admin_density: 'comfortable'
                    }));
                    setSaveMessage('ℹ️ Valores restablecidos al diseño oficial de la marca. Haz clic en Guardar para aplicar.');
                    setTimeout(() => setSaveMessage(''), 4500);
                  }}
                >
                  <RefreshCw size={14} /> Restaurar valores oficiales
                </button>
              </div>
              <div className="ds-card-body ds-form-grid">
                {['web', 'admin', 'delivery'].map(prefix => (
                  <label className="ds-form-group" key={`${prefix}-font`}>
                    <span className="ds-form-label">
                      Tipografía · {prefix === 'web' ? 'Tienda Virtual' : prefix === 'admin' ? 'Panel Admin' : 'Delivery App'}
                    </span>
                    <select
                      className="ds-select"
                      value={settings[`${prefix}_font_family`] || 'modern'}
                      onChange={e => handleChange(`${prefix}_font_family`, e.target.value)}
                    >
                      <option value="modern">Oficial Distrito (MAGNUZ / Inter / Montserrat)</option>
                      <option value="friendly">Moderna & Amigable (Poppins / Nunito)</option>
                      <option value="classic">Clásica Editorial (Playfair / Georgia)</option>
                      <option value="system">Sistema Nativo (San Francisco / Segoe UI)</option>
                    </select>
                  </label>
                ))}
                <label className="ds-form-group">
                  <span className="ds-form-label">Tarjetas de la tienda</span>
                  <select
                    className="ds-select"
                    value={settings.web_card_style || 'rounded'}
                    onChange={e => handleChange('web_card_style', e.target.value)}
                  >
                    <option value="rounded">Redondeadas (Oficial Distrito)</option>
                    <option value="compact">Compactas</option>
                    <option value="outlined">Contorno destacado</option>
                  </select>
                </label>
                <label className="ds-form-group">
                  <span className="ds-form-label">Tarjetas de Delivery</span>
                  <select
                    className="ds-select"
                    value={settings.delivery_card_style || 'rounded'}
                    onChange={e => handleChange('delivery_card_style', e.target.value)}
                  >
                    <option value="rounded">Redondeadas (Oficial)</option>
                    <option value="compact">Compactas</option>
                    <option value="outlined">Contorno destacado</option>
                  </select>
                </label>
                <label className="ds-form-group">
                  <span className="ds-form-label">Densidad del panel</span>
                  <select
                    className="ds-select"
                    value={settings.admin_density || 'comfortable'}
                    onChange={e => handleChange('admin_density', e.target.value)}
                  >
                    <option value="comfortable">Cómoda (Espaciado amplio)</option>
                    <option value="compact">Compacta (Alta densidad)</option>
                  </select>
                </label>
              </div>
            </div>

            <div className="ds-card settings-theme-preview">
              <div className="ds-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  <h2 className="ds-card-title"><Palette size={22} color="var(--ds-primary)" /> Vista previa en vivo</h2>
                  <p className="ds-text-muted" style={{ margin: '4px 0 0 0', fontSize: '13px' }}>Comprueba en tiempo real cómo lucen los colores, tipografía e identidad elegidos</p>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    className={`ds-btn ds-btn-sm ${previewSurface === 'web' ? 'ds-btn-primary' : 'ds-btn-secondary'}`}
                    onClick={() => setPreviewSurface('web')}
                  >
                    Tienda Virtual
                  </button>
                  <button
                    type="button"
                    className={`ds-btn ds-btn-sm ${previewSurface === 'admin' ? 'ds-btn-primary' : 'ds-btn-secondary'}`}
                    onClick={() => setPreviewSurface('admin')}
                  >
                    Panel Admin
                  </button>
                  <button
                    type="button"
                    className={`ds-btn ds-btn-sm ${previewSurface === 'delivery' ? 'ds-btn-primary' : 'ds-btn-secondary'}`}
                    onClick={() => setPreviewSurface('delivery')}
                  >
                    Delivery App
                  </button>
                </div>
              </div>
              <div className="ds-card-body">
                {previewSurface === 'web' && (
                  <div
                    className="theme-preview"
                    style={{
                      background: settings.web_background_color || '#F1F2F6',
                      color: settings.web_text_color || '#2F3542',
                      fontFamily: settings.web_font_family === 'friendly' ? "'Poppins', 'Nunito', sans-serif" : settings.web_font_family === 'classic' ? "Georgia, serif" : settings.web_font_family === 'system' ? "system-ui, sans-serif" : "'Inter', 'Montserrat', sans-serif",
                      padding: '24px',
                      borderRadius: '16px',
                      border: '1px solid rgba(0,0,0,0.08)',
                      boxShadow: '0 4px 16px rgba(0,0,0,0.04)'
                    }}
                  >
                    {/* Header tienda */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px', paddingBottom: '14px', borderBottom: '1px solid rgba(0,0,0,0.06)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        {(settings.web_logo || settings.logo) ? (
                          <img src={settings.web_logo || settings.logo} alt="Logo" style={{ width: '40px', height: '40px', objectFit: 'contain', borderRadius: '10px' }} />
                        ) : (
                          <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: settings.web_primary_color || '#B30401', display: 'grid', placeItems: 'center', color: '#FFFFFF', fontWeight: 'bold', fontSize: '18px' }}>D</div>
                        )}
                        <div>
                          <strong style={{ fontSize: '17px', color: settings.web_text_color || '#111827', display: 'block' }}>
                            {settings.web_page_title || settings.restaurant_name || 'Distric House'}
                          </strong>
                          <span style={{ fontSize: '12px', color: '#6B7280' }}>Tienda en línea</span>
                        </div>
                      </div>
                      <span style={{ fontSize: '12px', padding: '4px 12px', borderRadius: '999px', background: `${settings.web_primary_color || '#B30401'}15`, color: settings.web_primary_color || '#B30401', fontWeight: '700' }}>
                        Abierto ahora
                      </span>
                    </div>

                    {/* Hero / Presentación */}
                    <div style={{ marginBottom: '20px' }}>
                      <h3 style={{ margin: '0 0 6px 0', fontSize: '20px', fontWeight: '800', color: settings.web_text_color || '#111827', letterSpacing: '-0.02em' }}>
                        {settings.web_hero_title || 'Más que comida, una experiencia'}
                      </h3>
                      <p style={{ margin: 0, color: '#6B7280', fontSize: '14px' }}>
                        {settings.web_hero_subtitle || 'Pedidos preparados al momento.'}
                      </p>
                    </div>

                    {/* Muestra de tarjeta de producto con estilo oficial de la tienda */}
                    <div
                      style={{
                        background: settings.web_surface_color || '#FFFFFF',
                        borderRadius: settings.web_card_style === 'rounded' ? '18px' : settings.web_card_style === 'compact' ? '8px' : '14px',
                        border: settings.web_card_style === 'outlined' ? `2px solid ${settings.web_primary_color || '#B30401'}` : '1px solid #EAEAEA',
                        boxShadow: '0 4px 14px rgba(0,0,0,0.04)',
                        padding: settings.web_card_style === 'compact' ? '14px' : '20px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '20px'
                      }}
                    >
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: '800', fontSize: '16px', marginBottom: '4px', color: settings.web_text_color || '#111827' }}>
                          Distric Burger Especial
                        </div>
                        <div style={{ color: '#6B7280', fontSize: '13px', marginBottom: '10px', lineHeight: '1.4' }}>
                          Carne artesanal, queso cheddar, tocineta crocante y salsa de la casa.
                        </div>
                        <div style={{ fontSize: '18px', fontWeight: '900', color: settings.web_primary_color || '#B30401' }}>
                          $ 28.000
                        </div>
                      </div>
                      <button
                        type="button"
                        style={{
                          background: settings.web_primary_color || '#B30401',
                          color: '#FFFFFF',
                          border: 'none',
                          padding: '10px 20px',
                          borderRadius: settings.web_card_style === 'compact' ? '8px' : '24px',
                          fontWeight: '800',
                          fontSize: '13px',
                          cursor: 'pointer',
                          whiteSpace: 'nowrap',
                          boxShadow: `0 4px 12px ${settings.web_primary_color || '#B30401'}40`,
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px'
                        }}
                      >
                        + AGREGAR
                      </button>
                    </div>
                  </div>
                )}

                {previewSurface === 'admin' && (
                  <div
                    className="theme-preview"
                    style={{
                      background: settings.admin_background_color || '#F1F2F6',
                      color: settings.admin_text_color || '#0F172A',
                      fontFamily: settings.admin_font_family === 'friendly' ? "'Poppins', 'Nunito', sans-serif" : settings.admin_font_family === 'classic' ? "Georgia, serif" : settings.admin_font_family === 'system' ? "system-ui, sans-serif" : "'Inter', 'Montserrat', sans-serif",
                      padding: '24px',
                      borderRadius: '16px',
                      border: '1px solid rgba(0,0,0,0.08)',
                      boxShadow: '0 4px 16px rgba(0,0,0,0.04)'
                    }}
                  >
                    {/* Barra superior / lateral simulada del panel */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '18px', paddingBottom: '14px', borderBottom: '1px solid rgba(0,0,0,0.06)' }}>
                      {(settings.admin_logo || settings.logo) ? (
                        <img src={settings.admin_logo || settings.logo} alt="Logo" style={{ width: '36px', height: '36px', objectFit: 'contain', borderRadius: '8px' }} />
                      ) : (
                        <div style={{ width: '36px', height: '36px', borderRadius: '8px', background: settings.admin_primary_color || '#B30401', display: 'grid', placeItems: 'center', color: '#FFFFFF', fontWeight: 'bold' }}>A</div>
                      )}
                      <div>
                        <strong style={{ fontSize: '16px', color: settings.admin_text_color || '#0F172A', display: 'block' }}>
                          {settings.admin_sidebar_title || settings.admin_page_title || 'Distrito Admin'}
                        </strong>
                        <span style={{ fontSize: '11px', color: '#6B7280' }}>Panel de Control y Operaciones</span>
                      </div>
                      <span style={{ fontSize: '11px', padding: '3px 10px', borderRadius: '999px', background: '#FFFFFF', border: '1px solid #E2E8F0', color: '#475569', marginLeft: 'auto', fontWeight: '600' }}>
                        Densidad: {settings.admin_density === 'compact' ? 'Compacta' : 'Cómoda'}
                      </span>
                    </div>

                    {/* Muestra de tarjeta de métrica KPI oficial */}
                    <div
                      style={{
                        background: settings.admin_surface_color || '#FFFFFF',
                        borderRadius: '14px',
                        padding: settings.admin_density === 'compact' ? '14px' : '20px',
                        border: '1px solid #E2E8F0',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center'
                      }}
                    >
                      <div>
                        <div style={{ fontSize: '13px', color: '#64748B', fontWeight: '600', marginBottom: '4px' }}>
                          Ventas confirmadas hoy
                        </div>
                        <div style={{ fontSize: '26px', fontWeight: '900', color: settings.admin_primary_color || '#B30401', letterSpacing: '-0.02em' }}>
                          $ 380.000
                        </div>
                      </div>
                      <span style={{ padding: '6px 14px', borderRadius: '10px', background: `${settings.admin_primary_color || '#B30401'}15`, color: settings.admin_primary_color || '#B30401', fontSize: '13px', fontWeight: '800' }}>
                        14 pedidos
                      </span>
                    </div>
                  </div>
                )}

                {previewSurface === 'delivery' && (
                  <div
                    className="theme-preview"
                    style={{
                      background: settings.delivery_background_color || '#F8FAFC',
                      color: settings.delivery_text_color || '#0F172A',
                      fontFamily: settings.delivery_font_family === 'friendly' ? "'Poppins', 'Nunito', sans-serif" : settings.delivery_font_family === 'classic' ? "Georgia, serif" : settings.delivery_font_family === 'system' ? "system-ui, sans-serif" : "'Inter', 'Montserrat', sans-serif",
                      padding: '24px',
                      borderRadius: '16px',
                      border: '1px solid rgba(0,0,0,0.08)',
                      boxShadow: '0 4px 16px rgba(0,0,0,0.04)'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
                      {(settings.delivery_logo || settings.logo) ? (
                        <img src={settings.delivery_logo || settings.logo} alt="Logo" style={{ width: '36px', height: '36px', objectFit: 'contain', borderRadius: '8px' }} />
                      ) : (
                        <div style={{ width: '36px', height: '36px', borderRadius: '8px', background: settings.delivery_primary_color || '#B30401', display: 'grid', placeItems: 'center', color: '#FFFFFF', fontWeight: 'bold', fontSize: '16px' }}>🛵</div>
                      )}
                      <div>
                        <strong style={{ fontSize: '16px', color: settings.delivery_text_color || '#0F172A', display: 'block' }}>
                          {settings.delivery_heading || 'Pedidos disponibles'}
                        </strong>
                        <span style={{ fontSize: '12px', color: '#64748B' }}>
                          {settings.delivery_page_title || 'Distrito Delivery'}
                        </span>
                      </div>
                    </div>
                    <p style={{ margin: '0 0 16px 0', color: '#64748B', fontSize: '13px' }}>
                      {settings.delivery_subtitle || 'Acepta, recoge y entrega desde un solo lugar.'}
                    </p>
                    <div
                      style={{
                        background: settings.delivery_surface_color || '#FFFFFF',
                        borderRadius: settings.delivery_card_style === 'rounded' ? '16px' : settings.delivery_card_style === 'compact' ? '8px' : '12px',
                        border: settings.delivery_card_style === 'outlined' ? `2px solid ${settings.delivery_primary_color || '#B30401'}` : '1px solid #E2E8F0',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
                        padding: settings.delivery_card_style === 'compact' ? '12px' : '16px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center'
                      }}
                    >
                      <div>
                        <strong style={{ fontSize: '15px', color: settings.delivery_text_color || '#0F172A', display: 'block' }}>
                          Pedido #0045 · Domicilio
                        </strong>
                        <div style={{ fontSize: '13px', color: '#64748B', marginTop: '2px' }}>
                          Carrera 15 # 85-30 · El Poblado
                        </div>
                      </div>
                      <button
                        type="button"
                        style={{
                          background: settings.delivery_primary_color || '#B30401',
                          color: '#FFFFFF',
                          border: 'none',
                          padding: '8px 16px',
                          borderRadius: '10px',
                          fontWeight: '800',
                          fontSize: '12px',
                          boxShadow: `0 3px 10px ${settings.delivery_primary_color || '#B30401'}40`,
                          cursor: 'pointer'
                        }}
                      >
                        Aceptar
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB DOMICILIOS Y PEDIDOS */}
        {activeTab === 'Domicilios' && (
          <div className="cfg-domicilios-stack">
            {/* CARD 1: UBICACIÓN DE LA COCINA */}
            <div className="ds-card kitchen-location-card" style={{ borderTop: '3px solid #B30401' }}>
              <div className="ds-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(179,4,1,0.12)', color: '#B30401', display: 'grid', placeItems: 'center' }}>
                    <MapPin size={22} />
                  </div>
                  <div>
                    <h2 className="ds-card-title" style={{ margin: 0 }}>Ubicación de la Cocina & Sede Principal</h2>
                    <p className="ds-text-muted" style={{ margin: 0, fontSize: '12px' }}>
                      Punto de partida oficial para el cálculo de distancias, cálculo de fletes y mapa en vivo de domiciliarios.
                    </p>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  {kitchenLocationConfirmed ? (
                    <span className="ds-badge ds-badge-success" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '5px 10px', fontWeight: 'bold' }}>
                      <CheckCircle2 size={14} /> Cocina Confirmada
                    </span>
                  ) : (
                    <span className="ds-badge ds-badge-warning" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '5px 10px', fontWeight: 'bold' }}>
                      <AlertTriangle size={14} /> Pendiente Confirmar
                    </span>
                  )}

                  <span className="cfg-coords-badge">
                    📍 {Number(settings.store_latitude).toFixed(4)}, {Number(settings.store_longitude).toFixed(4)}
                  </span>
                </div>
              </div>

              <div className="ds-card-body ds-form" style={{ display: 'grid', gap: '18px' }}>
                {/* Selector de Dirección y Autocompletado de Google Maps */}
                <DeliveryAddressPicker
                  value={{
                    address: settings.kitchen_address || settings.address || '',
                    latitude: settings.store_latitude,
                    longitude: settings.store_longitude,
                    placeId: settings.kitchen_place_id || '',
                    locationConfirmed: kitchenLocationConfirmed,
                  }}
                  onChange={updateKitchenLocation}
                  apiKey={import.meta.env.VITE_GOOGLE_MAPS_API_KEY || ''}
                  mapId={import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || ''}
                  inputClassName="ds-input"
                  compact
                  labels={{
                    title: 'Dirección de la cocina',
                    readyHelp: 'Escribe el nombre o dirección y selecciona la sugerencia para ajustar el marcador.',
                    manualHelp: 'Escribe la dirección física exacta de la sede.',
                    placeholder: 'Ej. Calle 12 # 9-45, Valledupar',
                    inputAriaLabel: 'Dirección de la cocina',
                    mapAriaLabel: 'Mapa para confirmar la ubicación de la cocina',
                    markerTitle: 'Punto de salida oficial de los pedidos',
                    confirmed: 'Punto confirmado',
                    confirm: 'Confirmar ubicación de la cocina',
                  }}
                  alwaysShowMap
                />

                {/* Barra de Acciones Rápidas (Botones Pills) */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', padding: '10px 14px', background: 'rgba(255,255,255,0.02)', borderRadius: '12px', border: '1px solid var(--ds-border)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="cfg-preset-pill"
                      disabled={locatingStore}
                      onClick={captureStoreLocation}
                      style={{ color: '#B30401' }}
                    >
                      <LocateFixed size={15} className={locatingStore ? 'animate-spin' : ''} />
                      {locatingStore ? 'Obteniendo GPS…' : 'Usar mi ubicación actual (GPS)'}
                    </button>

                    <button
                      type="button"
                      className="cfg-preset-pill"
                      onClick={centerOnValledupar}
                    >
                      <Compass size={15} /> Centrar en Valledupar
                    </button>

                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${settings.store_latitude},${settings.store_longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="cfg-preset-pill"
                    >
                      <ExternalLink size={14} /> Abrir en Google Maps
                    </a>
                  </div>

                  <button
                    type="button"
                    className="ds-btn ds-btn-primary"
                    style={{ padding: '7px 16px', fontSize: '12.5px', fontWeight: 'bold' }}
                    onClick={() => {
                      setKitchenLocationConfirmed(true);
                      setSaveMessage('✅ Ubicación de la cocina verificada y confirmada');
                      setTimeout(() => setSaveMessage(''), 3000);
                    }}
                  >
                    <Check size={16} /> Confirmar Punto de Cocina
                  </button>
                </div>

                {/* Mapa Visual de Alta Visibilidad (Iframe interactivo con marcador satelital/calle) */}
                <div style={{ display: 'grid', gap: '8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '12px', color: 'var(--ds-text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Navigation size={14} color="#B30401" /> Vista previa satelital y de calles de la sede:
                    </span>
                    <small style={{ color: 'var(--ds-text-muted)', fontSize: '11px' }}>
                      Punto fijado en ({Number(settings.store_latitude).toFixed(6)}, {Number(settings.store_longitude).toFixed(6)})
                    </small>
                  </div>

                  <iframe
                    title="Mapa de la cocina"
                    className="kitchen-map-frame"
                    src={`https://maps.google.com/maps?q=${settings.store_latitude || 10.4631},${settings.store_longitude || -73.2532}&z=17&output=embed`}
                    loading="lazy"
                  />
                </div>

                {/* Coordenadas numéricas directas */}
                <div className="ds-form-grid kitchen-coordinate-grid" style={{ marginTop: '4px' }}>
                  <label className="ds-form-group">
                    <span className="ds-form-label">Latitud Decimal</span>
                    <input
                      type="number"
                      step="0.0000001"
                      min="-90"
                      max="90"
                      className="ds-input"
                      value={settings.store_latitude ?? ''}
                      onChange={e => { handleChange('store_latitude', e.target.value); }}
                    />
                  </label>
                  <label className="ds-form-group">
                    <span className="ds-form-label">Longitud Decimal</span>
                    <input
                      type="number"
                      step="0.0000001"
                      min="-180"
                      max="180"
                      className="ds-input"
                      value={settings.store_longitude ?? ''}
                      onChange={e => { handleChange('store_longitude', e.target.value); }}
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* FILA DE 2 CARDS: CONFIGURACIÓN OPERATIVA Y RASTREO GPS */}
            <div className="cfg-domicilios-grid">
              {/* CARD 2: PARÁMETROS OPERATIVOS */}
              <div className="ds-card" style={{ borderTop: '3px solid #3B82F6' }}>
                <div className="ds-card-header" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: 'rgba(59,130,246,0.12)', color: '#3B82F6', display: 'grid', placeItems: 'center' }}>
                    <Bike size={20} />
                  </div>
                  <div>
                    <h2 className="ds-card-title" style={{ margin: 0 }}>Parámetros de Entrega</h2>
                    <p className="ds-text-muted" style={{ margin: 0, fontSize: '12px' }}>Tiempos, tarifas de envío y condiciones mínimas de venta.</p>
                  </div>
                </div>

                <div className="ds-card-body ds-form">
                  <div className="ds-form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
                    <div className="ds-form-group">
                      <label className="ds-form-label">Tiempo estimado de preparación</label>
                      <input
                        type="text"
                        className="ds-input"
                        value={settings.prep_time || ''}
                        onChange={e => handleChange('prep_time', e.target.value)}
                        placeholder="Ej. 30 - 45 min"
                      />
                      <small className="ds-text-muted">Se muestra en vivo en la Tienda Web y en la PWA móvil.</small>
                    </div>

                    <div className="ds-form-group">
                      <label className="ds-form-label">Costo del domicilio ($ COP)</label>
                      <CopMoneyInput
                        value={settings.delivery_cost ?? 0}
                        allowEmpty={false}
                        onValueChange={(_, num) => handleChange('delivery_cost', num)}
                      />
                      <small className="ds-text-muted">Tarifa base cobrada en pedidos a domicilio.</small>
                    </div>

                    <div className="ds-form-group">
                      <label className="ds-form-label">Pedido Mínimo Domicilio ($ COP)</label>
                      <CopMoneyInput
                        value={settings.min_order ?? 0}
                        allowEmpty={false}
                        onValueChange={(_, num) => handleChange('min_order', num)}
                      />
                      <small className="ds-text-muted">Deja 0 si no deseas exigir monto mínimo en domicilios.</small>
                    </div>

                    <div className="ds-form-group">
                      <label className="ds-form-label">Cobertura referencial</label>
                      <input
                        type="text"
                        className="ds-input"
                        value={settings.max_distance || ''}
                        onChange={e => handleChange('max_distance', e.target.value)}
                        placeholder="Ej. Todo Valledupar"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* CARD 3: RASTREO GPS Y GEOCERCA */}
              <div className="ds-card" style={{ borderTop: '3px solid #10B981' }}>
                <div className="ds-card-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: 'rgba(16,185,129,0.12)', color: '#10B981', display: 'grid', placeItems: 'center' }}>
                      <Navigation size={20} />
                    </div>
                    <div>
                      <h2 className="ds-card-title" style={{ margin: 0 }}>Rastreo GPS y Geocerca</h2>
                      <p className="ds-text-muted" style={{ margin: 0, fontSize: '12px' }}>Control diario de llegada y capacidad de domiciliarios.</p>
                    </div>
                  </div>
                </div>

                <div className="ds-card-body ds-form">
                  <label className="ds-form-label" style={{ marginBottom: '6px', display: 'block' }}>
                    Perfil de Rendimiento GPS Rápido:
                  </label>
                  <div className="cfg-preset-pills">
                    <button
                      type="button"
                      className={`cfg-preset-pill ${settings.gps_delivery_interval_seconds <= 4 ? 'is-active' : ''}`}
                      onClick={() => applyGpsPreset('pico')}
                    >
                      <Zap size={14} /> Alta Demanda (4s)
                    </button>
                    <button
                      type="button"
                      className={`cfg-preset-pill ${settings.gps_delivery_interval_seconds === 7 ? 'is-active' : ''}`}
                      onClick={() => applyGpsPreset('equilibrado')}
                    >
                      <Compass size={14} /> Equilibrado (7s)
                    </button>
                    <button
                      type="button"
                      className={`cfg-preset-pill ${settings.gps_delivery_interval_seconds >= 15 ? 'is-active' : ''}`}
                      onClick={() => applyGpsPreset('ahorro')}
                    >
                      <BatteryCharging size={14} /> Ahorro de Batería (15s)
                    </button>
                  </div>

                  <div className="ds-form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
                    <div className="ds-form-group">
                      <label className="ds-form-label">
                        Radio para finalizar ({settings.delivery_completion_radius_meters}m)
                      </label>
                      <input
                        type="range"
                        min="50"
                        max="500"
                        step="10"
                        value={settings.delivery_completion_radius_meters || 150}
                        onChange={e => handleChange('delivery_completion_radius_meters', parseInt(e.target.value, 10) || 150)}
                        style={{ width: '100%', accentColor: 'var(--ds-primary)' }}
                      />
                      <small className="ds-text-muted">Distancia máxima al cliente para marcar entrega completada.</small>
                    </div>

                    <div className="ds-form-group">
                      <label className="ds-form-label">Capacidad por domiciliario</label>
                      <input
                        type="number"
                        min="1"
                        max="5"
                        className="ds-input"
                        value={settings.default_max_driver_capacity}
                        onChange={e => handleChange('default_max_driver_capacity', Number(e.target.value))}
                      />
                      <small className="ds-text-muted">Límite de pedidos simultáneos por repartidor.</small>
                    </div>
                  </div>

                  <div style={{ marginTop: '14px', borderTop: '1px solid var(--ds-border)', paddingTop: '12px' }}>
                    <button
                      type="button"
                      className="ds-btn ds-btn-ghost ds-btn-sm"
                      onClick={() => setShowAdvancedGps(prev => !prev)}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12.5px' }}
                    >
                      {showAdvancedGps ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                      {showAdvancedGps ? 'Ocultar parámetros técnicos avanzados' : '⚙️ Parámetros técnicos avanzados (intervalos GPS)'}
                    </button>

                    {showAdvancedGps && (
                      <div className="ds-form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', marginTop: '12px' }}>
                        <div className="ds-form-group">
                          <label className="ds-form-label">GPS en entrega activa (segundos)</label>
                          <input
                            type="number"
                            min="3"
                            max="60"
                            className="ds-input"
                            value={settings.gps_delivery_interval_seconds}
                            onChange={e => handleChange('gps_delivery_interval_seconds', Number(e.target.value))}
                          />
                        </div>
                        <div className="ds-form-group">
                          <label className="ds-form-label">GPS en turno libre (segundos)</label>
                          <input
                            type="number"
                            min="15"
                            max="300"
                            className="ds-input"
                            value={settings.gps_free_interval_seconds}
                            onChange={e => handleChange('gps_free_interval_seconds', Number(e.target.value))}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB PAGOS */}
        {activeTab === 'Pagos' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            <div className="ds-card">
              <div className="ds-card-header">
                <div>
                  <h2 className="ds-card-title">
                    <CreditCard size={24} color="#B30401" /> Métodos de Pago Habilitados (Web y PWA)
                  </h2>
                  <p className="ds-text-muted" style={{ margin: '4px 0 0 0', fontSize: '13px' }}>
                    Los métodos activos aquí son exactamente los que el cliente puede elegir al confirmar su pedido.
                  </p>
                </div>
              </div>
              <div className="ds-card-body" style={{ display: 'grid', gap: '20px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <PaymentRow
                    name="Efectivo (Con cálculo automático de vueltas)"
                    description="Permite al cliente indicar con qué billete paga o marcar pago exacto."
                    icon={<Banknote size={20} color="#16A34A" />}
                    field="payment_efectivo"
                    settings={settings}
                    onChange={handleChange}
                  />
                  <PaymentRow
                    name="Llave Bre-B (Transferencia inmediata)"
                    description="Muestra tu Llave Bre-B con botón de copiado rápido en un toque."
                    icon={<KeyRound size={20} color="#B30401" />}
                    field="payment_transferencia"
                    settings={settings}
                    onChange={handleChange}
                  />
                </div>

                <div className="ds-form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', alignItems: 'start' }}>
                  <div className="ds-form-group">
                    <label className="ds-form-label">Número / Llave Bre-B Oficial *</label>
                    <div className="ds-input-group">
                      <span className="ds-input-group-icon"><KeyRound size={18} /></span>
                      <input
                        className="ds-input"
                        style={{ paddingLeft: '40px', fontWeight: '700', fontSize: '15px', letterSpacing: '0.02em' }}
                        value={settings.bancolombia_number || ''}
                        onChange={e => handleChange('bancolombia_number', e.target.value)}
                        placeholder="Ej. 0093342926"
                      />
                    </div>
                    {settings.payment_transferencia !== false && !String(settings.bancolombia_number || '').trim() && (
                      <small style={{ color: '#EF4444', fontWeight: 600 }}>⚠️ Ingresa tu Llave Bre-B para que los clientes puedan copiarla.</small>
                    )}
                  </div>

                  {/* Vista previa exacta del checkout */}
                  <div style={{
                    padding: '16px 18px',
                    borderRadius: '14px',
                    background: 'var(--ds-bg-elevated)',
                    border: '1px solid var(--ds-border)',
                  }}>
                    <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--ds-text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '10px' }}>
                      Vista previa en el Carrito del Cliente
                    </div>
                    <div style={{ display: 'flex', gap: '10px', marginBottom: '12px' }}>
                      {settings.payment_efectivo !== false && (
                        <div style={{ flex: 1, padding: '10px', borderRadius: '10px', border: '1.5px solid var(--ds-border)', background: 'var(--ds-bg-surface)', textAlign: 'center', fontWeight: 700, fontSize: '13px' }}>
                          💵 Efectivo
                        </div>
                      )}
                      {settings.payment_transferencia !== false && (
                        <div style={{ flex: 1, padding: '10px', borderRadius: '10px', border: '2px solid #B30401', background: 'rgba(179, 4, 1, 0.06)', color: '#B30401', textAlign: 'center', fontWeight: 800, fontSize: '13px' }}>
                          🔑 Llave Bre-B
                        </div>
                      )}
                    </div>
                    {settings.payment_transferencia !== false && (
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '10px 12px', borderRadius: '10px', background: 'var(--ds-bg-surface)', border: '1px solid var(--ds-border)' }}>
                        <span style={{ fontWeight: 800, fontSize: '13.5px' }}>
                          Llave Bre-B: {settings.bancolombia_number || 'Sin configurar'}
                        </span>
                        <button
                          type="button"
                          className="ds-btn ds-btn-secondary ds-btn-sm"
                          onClick={() => {
                            if (!settings.bancolombia_number) return;
                            navigator.clipboard.writeText(settings.bancolombia_number);
                            setCopiedBreBPreview(true);
                            setTimeout(() => setCopiedBreBPreview(false), 2000);
                          }}
                        >
                          {copiedBreBPreview ? <Check size={14} color="#16A34A" /> : <Copy size={14} />}
                          {copiedBreBPreview ? 'Copiada' : 'Probar'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB GENERAL */}
        {activeTab === 'General' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {/* Resumen operativo en vivo */}
            <div className="ds-card" style={{ borderTop: '3px solid #B30401' }}>
              <div className="ds-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  <h2 className="ds-card-title">
                    <Settings size={24} color="#B30401" /> Resumen Operativo en Vivo
                  </h2>
                  <p className="ds-text-muted" style={{ margin: '4px 0 0 0', fontSize: '13px' }}>
                    Estado actual de tu tienda pública (Web PC + PWA Móvil) sincronizado en tiempo real.
                  </p>
                </div>
                {liveScheduleStatus && (
                  <span
                    className="ds-badge"
                    style={{
                      padding: '6px 12px',
                      fontWeight: 800,
                      fontSize: '13px',
                      backgroundColor: liveScheduleStatus.isOpen ? 'rgba(22, 163, 74, 0.14)' : 'rgba(239, 68, 68, 0.14)',
                      color: liveScheduleStatus.isOpen ? '#16A34A' : '#EF4444',
                    }}
                  >
                    {liveScheduleStatus.isOpen ? '● Tienda Abierta Ahora' : '● Tienda Cerrada por Horario'}
                  </span>
                )}
              </div>
              <div className="ds-card-body">
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '14px' }}>
                  <div style={{ padding: '14px 16px', borderRadius: '12px', background: 'var(--ds-bg-elevated)', border: '1px solid var(--ds-border)' }}>
                    <div style={{ fontSize: '12px', color: 'var(--ds-text-secondary)' }}>WhatsApp Receptor de Pedidos</div>
                    <div style={{ fontSize: '16px', fontWeight: 800, marginTop: '4px' }}>+{settings.whatsapp_number || 'No configurado'}</div>
                  </div>
                  <div style={{ padding: '14px 16px', borderRadius: '12px', background: 'var(--ds-bg-elevated)', border: '1px solid var(--ds-border)' }}>
                    <div style={{ fontSize: '12px', color: 'var(--ds-text-secondary)' }}>Pagos Activos</div>
                    <div style={{ fontSize: '15px', fontWeight: 800, marginTop: '4px' }}>
                      {[
                        settings.payment_efectivo !== false ? 'Efectivo' : null,
                        settings.payment_transferencia !== false ? `Llave Bre-B (${settings.bancolombia_number || '—'})` : null,
                      ].filter(Boolean).join(' + ') || 'Ninguno'}
                    </div>
                  </div>
                  <div style={{ padding: '14px 16px', borderRadius: '12px', background: 'var(--ds-bg-elevated)', border: '1px solid var(--ds-border)' }}>
                    <div style={{ fontSize: '12px', color: 'var(--ds-text-secondary)' }}>Domicilio y Tiempo Estimado</div>
                    <div style={{ fontSize: '15px', fontWeight: 800, marginTop: '4px' }}>
                      ${Number(settings.delivery_cost || 0).toLocaleString('es-CO')} · {settings.prep_time || '30 - 45 min'}
                    </div>
                  </div>
                  <div style={{ padding: '14px 16px', borderRadius: '12px', background: 'var(--ds-bg-elevated)', border: '1px solid var(--ds-border)' }}>
                    <div style={{ fontSize: '12px', color: 'var(--ds-text-secondary)' }}>Región y Moneda Fija</div>
                    <div style={{ fontSize: '15px', fontWeight: 800, marginTop: '4px' }}>Colombia (COP $) · UTC-5</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Alertas sonoras y voz */}
            <div className="ds-card">
              <div className="ds-card-header">
                <h2 className="ds-card-title"><BellRing size={24} color="#B30401" /> Voz y Alertas de Nuevos Pedidos</h2>
              </div>
              <div className="ds-card-body ds-form">
                <p className="ds-text-muted">Se aplica tanto al Panel Administrativo como a la app de Domiciliarios cuando entra un pedido nuevo.</p>
                <div className="ds-form-grid">
                  <div className="ds-form-group">
                    <label className="ds-form-label">Tipo de voz</label>
                    <select className="ds-select" value={settings.notification_voice} onChange={e => handleChange('notification_voice', e.target.value)}>
                      {NOTIFICATION_VOICES.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </select>
                  </div>
                  <div className="ds-form-group">
                    <label className="ds-form-label">Acento de la alerta</label>
                    <select className="ds-select" value={settings.notification_language} onChange={e => handleChange('notification_language', e.target.value)}>
                      {NOTIFICATION_LANGUAGES.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </select>
                  </div>
                </div>
                <div>
                  <button type="button" className="ds-btn ds-btn-secondary" onClick={async () => { await unlockNotificationAudio(); speakNotification('new_order', settings); }}>
                    <Volume2 size={18} /> Probar voz: Nuevo pedido
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB IMPRESORAS */}
        {activeTab === 'Impresoras' && (
          <PrintersConfigTab />
        )}

        {/* TAB RAPPI */}
        {activeTab === 'Rappi' && (
          <RappiConfigTab
            config={rappiConfig}
            setConfig={setRappiConfig}
            stats={rappiStats}
            logs={rappiLogs}
            loading={rappiLoading}
            saving={rappiSaving}
            testing={rappiTesting}
            simulating={rappiSimulating}
            message={rappiMessage}
            onSave={handleSaveRappiConfig}
            onTestConnection={handleTestRappiConnection}
            onSimulateOrder={handleSimulateRappiOrder}
            onRefreshLogs={() => {
              authFetch(`${API_URL}/admin/rappi/logs`)
                .then(r => r.json())
                .then(d => d.status === 'ok' && setRappiLogs(d.logs || []))
                .catch(() => {});
            }}
          />
        )}

      </div>
    </div>
  );
}

// Componentes Auxiliares

const PaymentRow = ({ name, description, icon, field, settings, onChange }) => {
  const isActive = settings[field] !== false;
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px', backgroundColor: 'var(--ds-bg-surface)', padding: '16px 20px', borderRadius: '12px', border: `1.5px solid ${isActive ? 'rgba(179, 4, 1, 0.35)' : 'var(--ds-border)'}` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        {icon && (
          <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: 'var(--ds-bg-elevated)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
            {icon}
          </div>
        )}
        <div>
          <div style={{ color: 'var(--ds-text-primary)', fontWeight: '700', fontSize: '15px' }}>{name}</div>
          {description && <div style={{ color: 'var(--ds-text-secondary)', fontSize: '12.5px', marginTop: '2px' }}>{description}</div>}
        </div>
      </div>
      <button 
        type="button"
        onClick={() => onChange(field, !isActive)}
        style={{ 
          width: '50px', height: '28px', borderRadius: '999px', border: 'none', cursor: 'pointer', position: 'relative', flexShrink: 0,
          backgroundColor: isActive ? '#B30401' : '#CBD5E1', transition: 'background-color 0.2s'
        }}
      >
        <div style={{ 
          position: 'absolute', top: '4px', left: isActive ? '26px' : '4px', 
          width: '20px', height: '20px', borderRadius: '50%', backgroundColor: '#FFF',
          transition: 'left 0.2s ease', display: 'flex', alignItems: 'center', justifyContent: 'center'
        }}>
          {isActive && <Check size={12} color="#B30401" />}
        </div>
      </button>
    </div>
  );
};

const ThemeCard = ({ title, prefix, settings, onChange }) => {
  const fields = [
    ['primary_color', 'Color principal'], ['background_color', 'Fondo'],
    ['surface_color', 'Tarjetas y superficies'], ['text_color', 'Texto principal'],
  ];
  return <div className="ds-card"><div className="ds-card-header"><h2 className="ds-card-title"><Palette size={22} /> {title}</h2></div><div className="ds-card-body settings-color-list">{fields.map(([field, label]) => { const key = `${prefix}_${field}`; return <label className="settings-color-field" key={key}><span>{label}</span><input type="color" value={settings[key]} onChange={e => onChange(key, e.target.value.toUpperCase())} /><input className="ds-input" value={settings[key]} pattern="#[0-9A-Fa-f]{6}" onChange={e => onChange(key, e.target.value)} /></label>; })}</div></div>;
};

const SurfaceBrandCard = ({ title, prefix, settings, onChange, onLogoUpload, fields }) => {
  const logoKey = `${prefix}_logo`;
  return <section className="settings-surface-card"><div className="settings-surface-heading">{settings[logoKey] ? <img src={settings[logoKey]} alt="" /> : <Building2 size={26} />}<div><strong>{title}</strong><small>Configuración independiente con respaldo del logo general.</small></div></div><label className="announcement-upload"><Upload size={17} /><span>Subir logo (WebP liviano)</span><input type="file" accept="image/png,image/jpeg,image/webp" onChange={event => { const file = event.target.files?.[0]; if (file && onLogoUpload) onLogoUpload(logoKey, file); }} /></label>{settings[logoKey] && <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => onChange(logoKey, '')}>Usar logo general</button>}<div className="ds-form">{fields.map(([key, label]) => <label className="ds-form-group" key={key}><span className="ds-form-label">{label}</span>{key.endsWith('subtitle') ? <textarea className="ds-textarea" value={settings[key] || ''} onChange={event => onChange(key, event.target.value)} /> : <input className="ds-input" value={settings[key] || ''} onChange={event => onChange(key, event.target.value)} />}</label>)}</div></section>;
};
