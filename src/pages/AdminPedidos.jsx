import { API_URL, STOREFRONT_URL } from '../config/api';
import React, { useState, useEffect, useMemo, useCallback, useContext, useRef } from 'react';
import { AuthContext } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { printTicket, dispatchPrint } from '../services/printService';
import { buildReadyOrderWhatsAppMessage, createWhatsAppUrl, orderStatusMeta } from '@distrito/shared-ui';
import DeliveryAssignmentModal from '../components/DeliveryAssignmentModal';
import DriverSettlementModal from '../components/DriverSettlementModal';
import OrderQuickAdjustModal from '../components/OrderQuickAdjustModal';
import { authFetch, readApiJson } from '../utils/http';
import { copCurrencyFormatter as formatter, formatCurrency } from '../utils/formatters';
import {
  ShoppingCart, Plus, Search, Filter, Globe, MessageCircle, Store, Phone,
  Clock, Eye, EyeOff, Pencil, Printer, MoreVertical, CheckCircle, ChefHat, Trash2, MapPin,
  Banknote, CreditCard, Smartphone, X, ChevronLeft, ChevronRight, Zap, Minus, Wallet, User, AlertCircle, Package, Building2, Truck, Bike,
  Volume2, VolumeX, RefreshCw, Loader2, FileText, TrendingUp, Utensils, SlidersHorizontal, KeyRound
} from 'lucide-react';
const colombiaDateKey = (value = new Date()) => {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date(value)).filter(part => part.type !== 'literal').map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
};
const formatColombiaDateTime = (value) => new Date(value).toLocaleString('es-CO', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Bogota'
});

// Sintetizador de campana de restaurante nativo (Ding-Dong sin archivos externos)
function playNewOrderChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume();
    }
    const now = ctx.currentTime;
    
    // Tono 1 (Re5 / 587.33 Hz)
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(587.33, now);
    gain1.gain.setValueAtTime(0.28, now);
    gain1.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.45);

    // Tono 2 (La5 / 880 Hz) - Armónico brillante
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(880, now + 0.12);
    gain2.gain.setValueAtTime(0.35, now + 0.12);
    gain2.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.12);
    osc2.stop(now + 0.9);
  } catch (e) {
    console.warn('Audio notice:', e);
  }
}

export default function AdminPedidos() {
  const navigate = useNavigate();
  const { user } = useContext(AuthContext);
  const isAdmin = ['Admin', 'Administrador', 'Super Administrador', 'super_admin'].includes(user?.role || user?.role_name || '');

  // 🚀 OPTIMIZACIÓN 1: Inicialización inmediata desde Caché en 0ms
  const getInitialOrders = () => {
    try {
      const cached = sessionStorage.getItem('distrito_admin_orders_cache');
      const parsed = cached ? JSON.parse(cached) : [];
      return Array.isArray(parsed) ? parsed.filter(o => o && typeof o === 'object') : [];
    } catch (e) { return []; }
  };

  const [orders, setOrders] = useState(getInitialOrders);
  const [productsMap, setProductsMap] = useState(() => {
    try {
      const cached = sessionStorage.getItem('distrito_products_map_cache');
      return cached ? JSON.parse(cached) : {};
    } catch {
      return {};
    }
  });
  const [loading, setLoading] = useState(orders.length === 0);
  const [activeTab, setActiveTab] = useState('Todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterDate, setFilterDate] = useState(() => colombiaDateKey());
  const [showDriverReportModal, setShowDriverReportModal] = useState(false);

  // Más filtros states
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');
  const [sortByValue, setSortByValue] = useState('default');
  const [filterDeliveryType, setFilterDeliveryType] = useState('todos');
  const [filterSource, setFilterSource] = useState('todos');

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (filterDateFrom || filterDateTo) count++;
    if (sortByValue !== 'default') count++;
    if (filterDeliveryType !== 'todos') count++;
    if (filterSource !== 'todos') count++;
    return count;
  }, [filterDateFrom, filterDateTo, sortByValue, filterDeliveryType, filterSource]);

  const resetMoreFilters = () => {
    setFilterDateFrom('');
    setFilterDateTo('');
    setSortByValue('default');
    setFilterDeliveryType('todos');
    setFilterSource('todos');
  };

  // Modal & Print State
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [quickAdjustTarget, setQuickAdjustTarget] = useState(null); // { order, focus }
  const [onlyMissingVoucher, setOnlyMissingVoucher] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const ORDERS_PER_PAGE = 50;
  const [openMenuId, setOpenMenuId] = useState(null);
  const [openPrintMenuId, setOpenPrintMenuId] = useState(null);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  const [updatingOrderId, setUpdatingOrderId] = useState(null);
  const [assigningOrder, setAssigningOrder] = useState(null);
  const [toastMessage, setToastMessage] = useState(null);
  const [sendingDriverId, setSendingDriverId] = useState(null);

  // Real-time tracking & Sound
  const knownOrderIdsRef = useRef(new Set());
  const isFirstLoadRef = useRef(true);
  const [soundEnabled, setSoundEnabled] = useState(() => {
    return localStorage.getItem('distrito_admin_order_sound') !== 'false';
  });
  const [showStats, setShowStats] = useState(() => {
    return localStorage.getItem('distrito_admin_show_stats') !== 'false';
  });
  const autoPrintedOrderIdsRef = useRef(new Set(
    (() => {
      try {
        return JSON.parse(sessionStorage.getItem('distrito_printed_orders') || '[]');
      } catch (e) {
        return [];
      }
    })()
  ));
  const [refreshInterval, setRefreshInterval] = useState(() => {
    const saved = localStorage.getItem('distrito_admin_orders_refresh_interval');
    return saved !== null ? Number(saved) : 10;
  });
  const [isFetching, setIsFetching] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState(() => new Date());

  const fetchOrders = useCallback(async (isSilent = false) => {
    try {
      const token = sessionStorage.getItem('distrito_admin_token');
      if (!token) return;
      if (!isSilent) setIsFetching(true);

      const params = new URLSearchParams();
      if (filterDateFrom || filterDateTo) {
        if (filterDateFrom) params.set('from', filterDateFrom);
        if (filterDateTo) params.set('to', filterDateTo);
        params.set('limit', '1500');
      } else if (filterDate) {
        params.set('date', filterDate);
        params.set('limit', '1000');
      } else {
        params.set('limit', '500');
      }

      const res = await authFetch(`${API_URL}/admin/orders?${params.toString()}`);
      if (!res.ok) {
        console.warn(`[pedidos] Error al consultar pedidos: HTTP ${res.status}`);
        return;
      }
      const data = await res.json().catch(() => null);
      if (!data || data.status !== 'ok' || !Array.isArray(data.orders)) return;

      // Detectar si entraron pedidos nuevos después de la carga inicial
      if (!isFirstLoadRef.current && knownOrderIdsRef.current.size > 0) {
        const incomingOrders = data.orders.filter(o => 
          !knownOrderIdsRef.current.has(Number(o.id)) && 
          ['Nuevo', 'En preparación', 'Por preparar'].includes(o.status)
        );
        if (incomingOrders.length > 0) {
          if (soundEnabled) {
            playNewOrderChime();
          }
        }
      }

      // Registrar IDs de pedidos
      data.orders.forEach(o => o?.id && knownOrderIdsRef.current.add(Number(o.id)));
      isFirstLoadRef.current = false;

      setOrders(data.orders);
      setSelectedOrder(current => current
        ? data.orders.find(order => Number(order?.id) === Number(current?.id)) || current
        : null);
      setLastSyncTime(new Date());
      try {
        sessionStorage.setItem('distrito_admin_orders_cache', JSON.stringify(data.orders));
      } catch (e) { }
    } catch (err) {
      console.error('Error fetching orders:', err);
    } finally {
      setIsFetching(false);
      setLoading(false);
    }
  }, [soundEnabled, filterDate, filterDateFrom, filterDateTo]);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, searchQuery, filterDate, filterDateFrom, filterDateTo, filterDeliveryType, filterSource, sortByValue, onlyMissingVoucher]);

  useEffect(() => {
    fetchOrders();
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [fetchOrders]);

  useEffect(() => {
    // Cargar mapa real de equivalencia de unidades de comida por producto
    const applyProductsToMap = (list) => {
      if (!Array.isArray(list) || list.length === 0) return;
      const map = {};
      list.forEach((p) => {
        if (p.id) map[String(p.id)] = Number(p.units_count ?? 1);
        if (p.title) map[p.title.trim().toLowerCase()] = Number(p.units_count ?? 1);
      });
      setProductsMap(map);
      try {
        sessionStorage.setItem('distrito_products_map_cache', JSON.stringify(map));
      } catch {}
    };

    authFetch(`${API_URL}/admin/products`)
      .then((r) => (r.ok ? r.json() : fetch(`${API_URL}/init`).then((r2) => r2.json())))
      .then((d) => {
        if (d && Array.isArray(d.products)) applyProductsToMap(d.products);
      })
      .catch(() => {});
  }, []);

  // Polling automático de seguridad (por defecto cada 10s) y Smart Focus
  useEffect(() => {
    if (!refreshInterval || refreshInterval <= 0) return;

    const intervalId = setInterval(() => {
      // Si la pestaña está oculta, evitamos saturar
      if (document.hidden) return;
      fetchOrders(true);
    }, refreshInterval * 1000);

    // Smart Focus: cuando vuelve a la pestaña, refresca de inmediato
    const handleVisibility = () => {
      if (!document.hidden) {
        fetchOrders(true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [fetchOrders, refreshInterval]);

  // Canal SSE Instantáneo (0ms) con reconexión y renovación transparente de sesión
  useEffect(() => {
    const controller = new AbortController();
    let reconnectTimer;
    const connect = async () => {
      try {
        const token = sessionStorage.getItem('distrito_admin_token');
        if (!token) return;
        const response = await authFetch(`${API_URL}/realtime/stream`, {
          signal: controller.signal,
        });
        if (!response.ok || !response.body) {
          reconnectTimer = window.setTimeout(connect, 5000);
          return;
        }
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const events = buffer.split('\n\n');
          buffer = events.pop() || '';
          if (events.some(event => event && !event.startsWith(':'))) fetchOrders(true);
        }
        reconnectTimer = window.setTimeout(connect, 3000);
      } catch (streamError) {
        if (streamError.name !== 'AbortError') reconnectTimer = window.setTimeout(connect, 4000);
      }
    };
    connect();
    return () => { controller.abort(); window.clearTimeout(reconnectTimer); };
  }, [fetchOrders]);

  const handleUpdateStatus = async (id, newStatus) => {
    const order = orders.find(o => o.id === id);
    const isPickupOrder = order && String(order.delivery_type || '').toLowerCase() !== 'domicilio';
    const isAppOrder = order && !String(order.source || '').toLowerCase().includes('whatsapp') && (
      String(order.source || '').trim().toLowerCase() === 'app' ||
      String(order.source || '').toLowerCase().startsWith('app') ||
      String(order.source || '').toLowerCase().includes('movil') ||
      String(order.source || '').toLowerCase().includes('móvil') ||
      String(order.source || '').toLowerCase().includes('mobile')
    );
    if (newStatus === 'Listo' && order && !isAppOrder && !order.tracking_sent_at) {
      const prompt = isPickupOrder
        ? '¿Deseas avisar por WhatsApp que el pedido está listo para recoger?'
        : '¿Deseas enviar el enlace de seguimiento a este cliente por WhatsApp?';
      if (window.confirm(prompt)) {
        handleSendWhatsApp(order.customer_phone, id, order);
      }
    }

    const token = sessionStorage.getItem('distrito_admin_token');
    const nowIso = new Date().toISOString();
    setUpdatingOrderId(id);

    // Actualizar estado local inmediatamente para congelar el reloj al instante en pantalla
    setOrders(prev => prev.map(o => {
      if (o.id === id) {
        const isDelivered = newStatus === 'Entregado' || newStatus === 'Completado';
        return {
          ...o,
          status: newStatus,
          updated_at: nowIso,
          delivered_at: isDelivered ? (o.delivered_at || nowIso) : o.delivered_at
        };
      }
      return o;
    }));
    setSelectedOrder(current => current && current.id === id
      ? {
          ...current,
          status: newStatus,
          updated_at: nowIso,
          delivered_at: newStatus === 'Entregado' || newStatus === 'Completado'
            ? (current.delivered_at || nowIso)
            : current.delivered_at,
        }
      : current);

    try {
      const res = await authFetch(`${API_URL}/admin/orders/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': globalThis.crypto?.randomUUID?.() || `order-${id}-${Date.now()}`,
        },
        body: JSON.stringify({ status: newStatus, version: order?.version })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.status === 'ok' && data.order) {
          setOrders(prev => prev.map(o => o.id === id ? { ...o, ...data.order } : o));
        }
        setSelectedOrder(null);
        return true;
      } else {
        const data = await res.json();
        alert(data.error || 'Error al actualizar el estado del pedido');
        fetchOrders();
        return false;
      }
    } catch (err) {
      console.error(err);
      alert('Error de red al intentar actualizar');
      fetchOrders();
      return false;
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleDeleteOrder = async (id) => {
    if (!window.confirm('¿Estás seguro de eliminar este pedido?')) return;
    try {
      await authFetch(`${API_URL}/admin/orders/${id}`, {
        method: 'DELETE',
      });
      fetchOrders();
    } catch (err) {
      console.error(err);
    }
  };

  const handlePrintOrder = (order) => {
    if (order?.id) {
      autoPrintedOrderIdsRef.current.add(Number(order.id));
      try {
        sessionStorage.setItem('distrito_printed_orders', JSON.stringify([...autoPrintedOrderIdsRef.current]));
      } catch (e) {}
    }
    dispatchPrint(order, { paperWidth: 58 });
  };

  const handlePrepareOrder = async (order) => {
    handlePrintOrder(order);
    await handleUpdateStatus(order.id, 'En preparación');
  };

  const handleExternalTransition = async (order, action, body = {}) => {
    setUpdatingOrderId(order.id);
    try {
      const response = await authFetch(`${API_URL}/admin/delivery/orders/${order.id}/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await readApiJson(response);
      if (!response.ok) throw new Error(data.error || 'No fue posible actualizar la entrega.');
      setSelectedOrder(null);
      await fetchOrders();
    } catch (error) { alert(error.message); }
    finally { setUpdatingOrderId(null); }
  };

  const confirmExternalCompletion = async (order) => {
    if (!window.confirm('¿Confirmas que el cliente recibió este pedido?')) return;
    const notes = window.prompt('Observaciones de entrega (opcional):', '') || '';
    await handleExternalTransition(order, 'external-complete', { confirmReceived: true, notes });
  };

  const handleSendWhatsApp = async (phone, id, order = null) => {
    const orderData = order || orders.find(o => o.id === id);

    // Caso 1: Tiene teléfono -> usar wa.me
    if (phone && String(phone).trim()) {
      try {
        const code = String(phone).replace(/\D/g, '').slice(-4);
        const publicBase = 'https://www.distritobg.app';
        const trackingUrl = `${publicBase}/rastrear/${id}?c=${code}`;
        const message = buildReadyOrderWhatsAppMessage({
          orderId: id,
          trackingUrl,
          restaurantName: 'Distric House',
          deliveryType: orderData?.delivery_type || orderData?.deliveryType,
          providerType: orderData?.delivery_provider_type || orderData?.deliveryProviderType,
          externalCompanyName: orderData?.external_company_name || orderData?.externalCompany?.name,
          status: orderData?.delivery_status || orderData?.status,
        });
        window.open(createWhatsAppUrl(phone, message), '_blank', 'noopener,noreferrer');
        await authFetch(`${API_URL}/admin/orders/${id}/tracking-sent`, {
          method: 'POST',
        });
        setOrders(prev => prev.map(o => o.id === id ? { ...o, tracking_sent_at: new Date().toISOString() } : o));
        if (selectedOrder && selectedOrder.id === id) {
          setSelectedOrder(cur => ({ ...cur, tracking_sent_at: new Date().toISOString() }));
        }
      } catch (error) {
        alert(error.message);
      }
      return;
    }

    // Caso 2: No tiene teléfono, pero tiene crm_contact_id (BSUID) -> Notificar por Cloud API
    if (orderData?.crm_contact_id) {
      try {
        const publicBase = 'https://www.distritobg.app';
        const trackingUrl = `${publicBase}/rastrear/${id}?c=${String(id).padStart(4, '0').slice(-4)}`;
        const message = buildReadyOrderWhatsAppMessage({
          orderId: id,
          trackingUrl,
          restaurantName: 'Distric House',
          deliveryType: orderData?.delivery_type || orderData?.deliveryType,
          providerType: orderData?.delivery_provider_type || orderData?.deliveryProviderType,
          externalCompanyName: orderData?.external_company_name || orderData?.externalCompany?.name,
          status: orderData?.delivery_status || orderData?.status,
        });

        const res = await authFetch(`${API_URL}/admin/orders/${id}/notify-whatsapp`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message })
        });
        const data = await res.json();
        if (res.ok && data.status === 'ok') {
          alert(`Notificación enviada a WhatsApp Cloud API (Destino: ${data.sent_to})`);
          setOrders(prev => prev.map(o => o.id === id ? { ...o, tracking_sent_at: new Date().toISOString() } : o));
          if (selectedOrder && selectedOrder.id === id) {
            setSelectedOrder(cur => ({ ...cur, tracking_sent_at: new Date().toISOString() }));
          }
        } else {
          alert(data.error || 'No fue posible enviar la notificación por WhatsApp');
        }
      } catch (error) {
        alert(error.message);
      }
      return;
    }

    alert('No hay número de teléfono ni contacto de WhatsApp asociado');
  };

  const handleEditOrder = (order) => {
    navigate(`/admin/tomar-pedido?edit=${order.id}`);
  };

  const handleOpenQuickAdjust = (order, focus = 'voucher') => {
    setQuickAdjustTarget({ order, focus });
  };

  const handleQuickAdjustedOrder = (updatedOrder) => {
    if (!updatedOrder) return;
    setOrders(prev => prev.map(o => Number(o.id) === Number(updatedOrder.id) ? updatedOrder : o));
    setSelectedOrder(cur => (cur && Number(cur.id) === Number(updatedOrder.id) ? updatedOrder : cur));
    setToastMessage(`Pedido #${String(updatedOrder.id).padStart(4, '0')} actualizado`);
    setTimeout(() => setToastMessage(null), 3200);
  };

  const handleSendWhatsAppToDriver = async (order) => {
    if (!order) return;
    setSendingDriverId(order.id);
    try {
      const res = await authFetch(`${API_URL}/admin/delivery/orders/${order.id}/notify-driver`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      const data = await res.json();
      if (res.ok) {
        if (data.whatsapp_sent) {
          setToastMessage('Mensaje enviado al domiciliario');
          setTimeout(() => setToastMessage(null), 3500);
        } else {
          if (data.whatsapp_url) {
            window.open(data.whatsapp_url, '_blank');
          }
          alert('Aviso: La ventana de 24 horas de WhatsApp con este domiciliario está inactiva (Meta exige que el domiciliario escriba al menos un mensaje al restaurante en las últimas 24h para envíos automáticos).\n\nSe abrió WhatsApp para que le envíes los datos directamente.\n\nTip: Pídele a tu domiciliario que envíe "Hola" al WhatsApp del restaurante para que las próximas asignaciones sean 100% automáticas.');
        }
      } else {
        alert(data.error || 'No fue posible enviar el mensaje al domiciliario');
      }
    } catch (err) {
      alert('Error de red al intentar enviar el mensaje al domiciliario');
    } finally {
      setSendingDriverId(null);
    }
  };

  const handleOpenWhatsAppChat = (phone) => {
    if (!phone) return;
    const digits = String(phone).replace(/\D/g, '');
    const fullPhone = digits.length === 10 ? `57${digits}` : digits;
    const url = `https://api.whatsapp.com/send/?phone=${fullPhone}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const tabs = ['Todos', 'Recibidos', 'En cocina', 'Listos para despacho', 'En reparto', 'Entregados', 'Pago pendiente', 'Cancelados'];

  const isTransferWithoutVoucher = useCallback((order) => {
    if (!order || order.status === 'Cancelado') return false;
    const pm = String(order.payment_method || '').trim().toLowerCase();
    if (pm.includes('rappi')) return false;
    const isTransferLike = ['transferencia', 'compartido', 'nequi', 'bancolombia', 'daviplata', 'llave', 'bre-b'].some(k => pm.includes(k));
    return isTransferLike && !String(order.voucher_reference || '').trim();
  }, []);

  // 🚀 OPTIMIZACIÓN 1: Rango de fecha memoizado para pedidos
  const ordersInDate = useMemo(() => {
    return orders.filter(o => {
      if (!o.created_at) return true;
      const orderDate = new Date(o.created_at);
      if (isNaN(orderDate.getTime())) return false;
      const dateKey = colombiaDateKey(orderDate);
      if (filterDateFrom || filterDateTo) {
        if (filterDateFrom && dateKey < filterDateFrom) return false;
        if (filterDateTo && dateKey > filterDateTo) return false;
        return true;
      }
      if (filterDate) {
        return dateKey === filterDate;
      }
      return true;
    });
  }, [orders, filterDate, filterDateFrom, filterDateTo]);

  const missingVoucherCount = useMemo(
    () => ordersInDate.filter(isTransferWithoutVoucher).length,
    [ordersInDate, isTransferWithoutVoucher]
  );

  const tabCounts = useMemo(() => {
    const counts = {
      'Todos': ordersInDate.length,
      'Recibidos': 0,
      'En cocina': 0,
      'Listos para despacho': 0,
      'En reparto': 0,
      'Entregados': 0,
      'Pago pendiente': 0,
      'Cancelados': 0,
    };
    for (let i = 0; i < ordersInDate.length; i++) {
      const st = ordersInDate[i]?.status;
      if (st === 'Nuevo') counts['Recibidos']++;
      else if (st === 'En preparación') counts['En cocina']++;
      else if (['Listo', 'Asignado externo', 'Entregado al operador externo'].includes(st)) counts['Listos para despacho']++;
      else if (st === 'En camino') counts['En reparto']++;
      else if (st === 'Entregado' || st === 'Completado') counts['Entregados']++;
      else if (st === 'Pendiente Pago') counts['Pago pendiente']++;
      else if (st === 'Cancelado') counts['Cancelados']++;
    }
    return counts;
  }, [ordersInDate]);

  // 🚀 OPTIMIZACIÓN 2: Filtrado memoizado ultra-rápido a 60 FPS sobre el conjunto de fecha
  const filteredOrders = useMemo(() => {
    const searchLower = searchQuery.toLowerCase().trim();
    let result = ordersInDate.filter(order => {
      if (onlyMissingVoucher && !isTransferWithoutVoucher(order)) return false;

      const matchesTab = activeTab === 'Todos' ||
        (activeTab === 'Recibidos' && order.status === 'Nuevo') ||
        (activeTab === 'En cocina' && order.status === 'En preparación') ||
        (activeTab === 'Listos para despacho' && ['Listo', 'Asignado externo', 'Entregado al operador externo'].includes(order.status)) ||
        (activeTab === 'En reparto' && order.status === 'En camino') ||
        (activeTab === 'Entregados' && (order.status === 'Entregado' || order.status === 'Completado')) ||
        (activeTab === 'Pago pendiente' && order.status === 'Pendiente Pago') ||
        (activeTab === 'Cancelados' && order.status === 'Cancelado');

      if (!matchesTab) return false;

      const matchesSearch = !searchLower ||
        String(order?.id || '').includes(searchLower) ||
        (order.customer_name && order.customer_name.toLowerCase().includes(searchLower)) ||
        (order.customer_phone && order.customer_phone.includes(searchLower)) ||
        (order.voucher_reference && order.voucher_reference.toLowerCase().includes(searchLower)) ||
        (order.external_company_name && order.external_company_name.toLowerCase().includes(searchLower)) ||
        (order.source && (order.source.toLowerCase().includes(searchLower) || (searchLower === 'app' && (order.source.toLowerCase().includes('mobile') || order.source.toLowerCase().includes('movil') || order.source.toLowerCase().includes('móvil'))))) ||
        (order.delivery_driver_name && order.delivery_driver_name.toLowerCase().includes(searchLower)) ||
        (order.external_driver_name && order.external_driver_name.toLowerCase().includes(searchLower)) ||
        (order.external_provider_reference && order.external_provider_reference.toLowerCase().includes(searchLower));

      if (!matchesSearch) return false;

      // Filtro por tipo de entrega (domicilio / recoger)
      if (filterDeliveryType !== 'todos') {
        const dType = String(order.delivery_type || '').toLowerCase();
        if (filterDeliveryType === 'domicilio') {
          if (dType !== 'domicilio') return false;
        } else if (filterDeliveryType === 'recoger') {
          if (!['recoger', 'mostrador', 'mesa'].includes(dType)) return false;
        }
      }

      // Filtro por origen del pedido
      if (filterSource !== 'todos') {
        const src = String(order.source || '').toLowerCase();
        const targetSrc = filterSource.toLowerCase();
        if (targetSrc === 'app') {
          if (src.includes('whatsapp') || (!src.startsWith('app') && !src.includes('mobile') && !src.includes('movil') && !src.includes('móvil'))) return false;
        } else if (targetSrc === 'whatsapp') {
          if (!src.includes('whatsapp')) return false;
        } else if (targetSrc === 'presencial') {
          if (src !== 'presencial' && src !== 'mostrador') return false;
        } else if (targetSrc === 'rappi') {
          if (!src.includes('rappi')) return false;
        } else {
          if (src !== targetSrc) return false;
        }
      }

      return true;
    });

    // Ordenar por valor (menor a mayor / mayor a menor)
    if (sortByValue === 'asc') {
      result = [...result].sort((a, b) => Number(a.total || 0) - Number(b.total || 0));
    } else if (sortByValue === 'desc') {
      result = [...result].sort((a, b) => Number(b.total || 0) - Number(a.total || 0));
    }

    return result;
  }, [ordersInDate, searchQuery, activeTab, filterDeliveryType, filterSource, sortByValue, onlyMissingVoucher, isTransferWithoutVoucher]);

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / ORDERS_PER_PAGE));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const pageStartIndex = (safeCurrentPage - 1) * ORDERS_PER_PAGE;
  const paginatedOrders = useMemo(
    () => filteredOrders.slice(pageStartIndex, pageStartIndex + ORDERS_PER_PAGE),
    [filteredOrders, pageStartIndex, ORDERS_PER_PAGE]
  );

  const getStatusBadge = (status, order = null) => {
    const meta = orderStatusMeta(status, {
      deliveryType: order?.delivery_type,
      hasDriver: Boolean(order?.delivery_user_id),
      deliveryStatus: order?.delivery_status,
    });
    return <span className={`order-status-badge order-status-${meta.tone}`} title={meta.description}><i aria-hidden="true" /><span>{meta.label}</span></span>;
  };

  const getDeliveryTypeBadge = (type) => {
    const t = String(type || '').toLowerCase();
    if (t === 'domicilio') return <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#3B82F6', fontWeight: 600 }}><Truck size={14}/> Domicilio</div>;
    if (t === 'recoger') return <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#F59E0B', fontWeight: 600 }}><Package size={14}/> Recoger</div>;
    if (t === 'mostrador') return <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#8B5CF6', fontWeight: 600 }}><Store size={14}/> Mostrador</div>;
    if (t === 'mesa') return <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#EC4899', fontWeight: 600 }}><ChefHat size={14}/> Mesa</div>;
    return <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--ds-text-muted)' }}>{type || '-'}</div>;
  };

  const getSourceIcon = (source) => {
    const s = String(source || '').toLowerCase().trim();
    if (s === 'rappi' || s.includes('rappi')) {
      return (
        <span style={{ 
          display: 'inline-flex', 
          alignItems: 'center', 
          gap: '5px', 
          backgroundColor: 'rgba(255, 68, 31, 0.15)', 
          color: '#FF441F', 
          fontWeight: '700', 
          fontSize: '12px', 
          padding: '3px 8px', 
          borderRadius: '6px',
          border: '1px solid rgba(255, 68, 31, 0.35)'
        }}>
          🛵 Rappi
        </span>
      );
    }
    if (s.includes('whatsapp')) return <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><MessageCircle size={16} color="#22C55E" /> WhatsApp</div>;
    if (s === 'app' || s === 'mobile' || s.startsWith('app') || s.includes('móvil') || s.includes('movil')) {
      return (
        <span style={{ 
          display: 'inline-flex', 
          alignItems: 'center', 
          gap: '5px', 
          backgroundColor: 'rgba(37, 99, 235, 0.12)', 
          color: '#2563EB', 
          fontWeight: '700', 
          fontSize: '12px', 
          padding: '3px 8px', 
          borderRadius: '6px',
          border: '1px solid rgba(37, 99, 235, 0.3)'
        }}>
          <Smartphone size={13} strokeWidth={2.4} /> APP
        </span>
      );
    }
    if (s === 'presencial' || s === 'mostrador') return <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><Store size={16} color="#B30401" /> {source || 'Mostrador'}</div>;
    if (s.includes('tel')) return <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><Phone size={16} color="#60A5FA" /> Teléfono</div>;
    return <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><Globe size={16} color="#A78BFA" /> Web</div>;
  };

  const getPaymentIcon = (method) => {
    if (!method) return '-';
    const m = method.toLowerCase();
    if (m.includes('rappi')) return <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#FF441F', fontWeight: '600' }}>🛵 RappiPay</div>;
    if (m.includes('compartido')) return <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#0EA5E9', fontWeight: '600' }}><CreditCard size={16} color="#0EA5E9" /> Compartido</div>;
    if (m.includes('efectivo')) return <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><Banknote size={16} color="#4ADE80" /> Efectivo</div>;
    return <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><Wallet size={16} color="#8B5CF6" /> Transferencia</div>;
  };

  const renderQuickStepButton = (order) => {
    if (!order) return null;
    const isBusy = updatingOrderId === order.id;
    const isDomi = String(order.delivery_type || '').toLowerCase() === 'domicilio';
    const baseStyle = {
      height: '32px',
      padding: '0 10px',
      fontSize: '12px',
      fontWeight: '700',
      borderRadius: '8px',
      display: 'inline-flex',
      alignItems: 'center',
      gap: '5px',
      border: 'none',
      color: '#FFFFFF',
      cursor: isBusy ? 'wait' : 'pointer',
      whiteSpace: 'nowrap',
    };

    if (order.status === 'Nuevo' || order.status === 'Pendiente Pago') {
      return (
        <button
          type="button"
          disabled={isBusy}
          onClick={() => handlePrepareOrder(order)}
          style={{ ...baseStyle, backgroundColor: '#3B82F6' }}
          title="Imprimir comanda y pasar a cocina"
        >
          <ChefHat size={13} />
          <span>{isBusy ? '...' : 'Cocina'}</span>
        </button>
      );
    }

    if (order.status === 'En preparación') {
      return (
        <button
          type="button"
          disabled={isBusy}
          onClick={() => handleUpdateStatus(order.id, 'Listo')}
          style={{ ...baseStyle, backgroundColor: '#22C55E' }}
          title="Marcar pedido como Listo"
        >
          <Package size={13} />
          <span>{isBusy ? '...' : 'Listo'}</span>
        </button>
      );
    }

    if (order.status === 'Listo') {
      if (isDomi) {
        if (order.delivery_user_id) {
          return (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleUpdateStatus(order.id, 'En camino')}
              style={{ ...baseStyle, backgroundColor: '#0EA5E9' }}
              title="Despachar pedido a reparto"
            >
              <Truck size={13} />
              <span>{isBusy ? '...' : 'Despachar'}</span>
            </button>
          );
        }
        return (
          <button
            type="button"
            onClick={() => setAssigningOrder(order)}
            style={{ ...baseStyle, backgroundColor: '#F59E0B' }}
            title="Asignar domiciliario propio o empresa externa"
          >
            <Bike size={13} />
            <span>Asignar</span>
          </button>
        );
      }
      return (
        <button
          type="button"
          disabled={isBusy}
          onClick={() => handleUpdateStatus(order.id, 'Entregado')}
          style={{ ...baseStyle, backgroundColor: '#10B981' }}
          title="Confirmar entrega en el local"
        >
          <CheckCircle size={13} />
          <span>{isBusy ? '...' : 'Entregar'}</span>
        </button>
      );
    }

    if (order.status === 'Asignado externo') {
      return (
        <button
          type="button"
          disabled={isBusy}
          onClick={() => handleExternalTransition(order, 'external-handoff')}
          style={{ ...baseStyle, backgroundColor: '#3B82F6' }}
          title="Confirmar entrega al operador externo"
        >
          <Building2 size={13} />
          <span>{isBusy ? '...' : 'Despachar'}</span>
        </button>
      );
    }

    if (order.status === 'Entregado al operador externo') {
      return (
        <button
          type="button"
          disabled={isBusy}
          onClick={() => handleExternalTransition(order, 'external-start')}
          style={{ ...baseStyle, backgroundColor: '#0EA5E9' }}
          title="Confirmar que va en camino"
        >
          <Truck size={13} />
          <span>{isBusy ? '...' : 'En camino'}</span>
        </button>
      );
    }

    if (order.status === 'En camino') {
      return (
        <button
          type="button"
          disabled={isBusy}
          onClick={() =>
            String(order.delivery_provider_type || '').startsWith('external_')
              ? confirmExternalCompletion(order)
              : handleUpdateStatus(order.id, 'Entregado')
          }
          style={{ ...baseStyle, backgroundColor: '#10B981' }}
          title="Confirmar entrega final al cliente"
        >
          <CheckCircle size={13} />
          <span>{isBusy ? '...' : 'Entregar'}</span>
        </button>
      );
    }

    return null;
  };

  const formatDuration = (totalMins) => {
    if (totalMins < 60) return `${totalMins} min`;
    const hours = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    if (mins === 0) return `${hours} ${hours === 1 ? 'hora' : 'horas'}`;
    return `${hours} ${hours === 1 ? 'hora' : 'horas'} con ${mins} min`;
  };

  const getDeliveryDurationText = (order) => {
    const deliverySeconds = Number(order?.delivery_duration_seconds);
    if (Number.isFinite(deliverySeconds) && deliverySeconds >= 0) {
      return formatDuration(Math.max(1, Math.ceil(deliverySeconds / 60)));
    }
    if (!order?.created_at || !order?.delivered_at) return null;
    const elapsed = new Date(order.delivered_at) - new Date(order.created_at);
    return Number.isFinite(elapsed) && elapsed >= 0 ? formatDuration(Math.max(1, Math.ceil(elapsed / 60000))) : null;
  };

  const getTimeElapsed = (order) => {
    if (!order || !order.created_at) return '-';
    const start = new Date(order.created_at);
    if (isNaN(start.getTime())) return '-';

    const isCompleted = order.status === 'Entregado' || order.status === 'Completado' || order.status === 'Cancelado';
    
    let end;
    let hasDeliveryTimestamp = false;

    if (isCompleted) {
      if (order.delivered_at) {
        end = new Date(order.delivered_at);
        hasDeliveryTimestamp = true;
      } else if (order.updated_at) {
        end = new Date(order.updated_at);
        hasDeliveryTimestamp = true;
      } else {
        end = start;
      }
      if (isNaN(end.getTime())) {
        end = start;
        hasDeliveryTimestamp = false;
      }
    } else {
      end = new Date();
    }

    const diffMins = Math.max(0, Math.floor((end - start) / 60000));
    const isLate = !isCompleted && diffMins > 45;
    const formattedText = formatDuration(diffMins);

    if (isCompleted) {
      const deliveryDuration = order.status === 'Entregado' ? getDeliveryDurationText(order) : null;
      if (deliveryDuration) {
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#10B981', fontWeight: '700' }} title="Tiempo desde que el domiciliario aceptó hasta la entrega">
            <CheckCircle size={16} color="#10B981" /> {deliveryDuration} (Entregado)
          </div>
        );
      }
      // Si es un pedido histórico antiguo entregado sin marca de fecha entregado previa:
      if (!hasDeliveryTimestamp || diffMins === 0) {
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: order.status === 'Cancelado' ? '#F59E0B' : '#10B981', fontWeight: '700' }} title="Pedido finalizado">
            <CheckCircle size={16} /> {order.status === 'Cancelado' ? 'Cancelado' : 'Entregado'}
          </div>
        );
      }
      return (
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: order.status === 'Cancelado' ? '#F59E0B' : '#10B981', fontWeight: '700' }} title="Duración final fija">
          <CheckCircle size={16} /> {formattedText} ({order.status === 'Cancelado' ? 'Cancelado' : 'Entregado'})
        </div>
      );
    }

    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: isLate ? '#EF4444' : '#BDBDBD', fontWeight: isLate ? '600' : '400' }} title="Tiempo transcurrido en preparación">
        <Clock size={16} color={isLate ? '#EF4444' : '#BDBDBD'} /> {formattedText}
      </div>
    );
  };

  // 🚀 OPTIMIZACIÓN 3: Cálculo memoizado de estadísticas y finanzas en una sola pasada lineal
  const {
    statNuevos,
    statPreparacion,
    statEntregados,
    totalFacturado,
    totalDomicilios,
    totalSoloProductos,
    totalItemsFacturados,
    totalProductosVendidos,
    totalEfectivo,
    totalTransferencia,
    domiEfectivo,
    domiEfectivoCount,
    domiTransferencia,
    domiTransferenciaCount,
    domiTotalCount,
  } = useMemo(() => {
    let statNuevos = 0;
    let statPreparacion = 0;
    let statEntregados = 0;
    let totalFacturado = 0;
    let totalDomicilios = 0;
    let totalSoloProductos = 0;
    let totalItemsFacturados = 0;
    let totalProductosVendidos = 0;
    let totalEfectivo = 0;
    let totalTransferencia = 0;
    let domiEfectivo = 0;
    let domiEfectivoCount = 0;
    let domiTransferencia = 0;
    let domiTransferenciaCount = 0;
    let domiTotalCount = 0;

    for (let i = 0; i < ordersInDate.length; i++) {
      const o = ordersInDate[i];
      if (o.status === 'Nuevo') statNuevos++;
      else if (o.status === 'En preparación') statPreparacion++;
      else if (o.status === 'Entregado' || o.status === 'Completado') statEntregados++;

      const isCompleted = o.status === 'Entregado' || o.status === 'Completado';
      if (!isCompleted) continue;

      const total = o.total || 0;
      const fee = Number(o.delivery_fee || 0);
      const net = total - fee;
      totalFacturado += total;
      totalDomicilios += fee;
      totalSoloProductos += net;

      // Cart items con equivalencia de unidades de comida
      let items = [];
      if (Array.isArray(o.cart_json)) items = o.cart_json;
      else if (typeof o.cart_json === 'string') {
        try { items = JSON.parse(o.cart_json || '[]'); } catch { items = []; }
      }
      for (let j = 0; j < items.length; j++) {
        const item = items[j];
        const qty = Number(item.quantity || item.qty || 1) || 0;
        totalItemsFacturados += qty;
        const itemId = item.id ? String(item.id) : null;
        const itemTitle = (item.title || item.name || '').trim().toLowerCase();
        let unitsPerItem = 1;
        if (itemId && productsMap[itemId] !== undefined) {
          unitsPerItem = productsMap[itemId];
        } else if (itemTitle && productsMap[itemTitle] !== undefined) {
          unitsPerItem = productsMap[itemTitle];
        } else {
          if (/trio|trío/i.test(itemTitle)) unitsPerItem = 3;
          else if (/\b(4|familiar)\b/i.test(itemTitle)) unitsPerItem = 4;
          else if (/\b3\b/i.test(itemTitle)) unitsPerItem = 3;
          else if (/\b(2|dúo|duo|xl|burgerdog|dogburger|salchiburger|salchidog)\b/i.test(itemTitle) && !itemTitle.includes('1.250')) unitsPerItem = 2;
        }
        totalProductosVendidos += (qty * unitsPerItem);
      }

      if (fee > 0) {
        domiTotalCount++;
      }

      const pm = (o.payment_method || '').toLowerCase();
      if (pm === 'efectivo') {
        totalEfectivo += net;
        if (fee > 0) {
          domiEfectivo += fee;
          domiEfectivoCount++;
        }
      } else if (['transferencia', 'nequi', 'daviplata', 'tarjeta', 'bancolombia'].includes(pm)) {
        totalTransferencia += net;
        if (fee > 0) {
          domiTransferencia += fee;
          domiTransferenciaCount++;
        }
      } else if (pm === 'compartido') {
        let ef = 0;
        let tr = 0;
        if (o.notes) {
          const efMatch = o.notes.match(/\$([\d.,]+)\s*efectivo/i);
          const trMatch = o.notes.match(/\$([\d.,]+)\s*transferencia/i);
          if (efMatch) ef = parseInt(efMatch[1].replace(/[.,]/g, ''), 10);
          if (trMatch) tr = parseInt(trMatch[1].replace(/[.,]/g, ''), 10);
        }
        const splitTotal = ef + tr;
        if (splitTotal > 0 && splitTotal === total) {
          const efNet = Math.round(ef * (net / splitTotal));
          const trNet = net - efNet;
          totalEfectivo += efNet;
          totalTransferencia += trNet;
          if (fee > 0) {
            const efDomi = Math.round(fee * (ef / splitTotal));
            const trDomi = fee - efDomi;
            domiEfectivo += efDomi;
            domiTransferencia += trDomi;
            if (efDomi > 0 && trDomi > 0) {
              domiEfectivoCount += 0.5;
              domiTransferenciaCount += 0.5;
            } else if (efDomi > 0) {
              domiEfectivoCount++;
            } else {
              domiTransferenciaCount++;
            }
          }
        } else {
          totalEfectivo += Math.round(net / 2);
          totalTransferencia += net - Math.round(net / 2);
          if (fee > 0) {
            const half = Math.round(fee / 2);
            domiEfectivo += half;
            domiTransferencia += (fee - half);
            domiEfectivoCount += 0.5;
            domiTransferenciaCount += 0.5;
          }
        }
      } else {
        if (fee > 0) {
          domiTransferencia += fee;
          domiTransferenciaCount++;
        }
      }
    }

    return {
      statNuevos,
      statPreparacion,
      statEntregados,
      totalFacturado,
      totalDomicilios,
      totalSoloProductos,
      totalItemsFacturados,
      totalProductosVendidos,
      totalEfectivo,
      totalTransferencia,
      domiEfectivo,
      domiEfectivoCount,
      domiTransferencia,
      domiTransferenciaCount,
      domiTotalCount,
    };
  }, [ordersInDate, productsMap]);

  return (
    <div className="ds-page">
      <div className="ds-page-header pedidos-header" style={{ marginBottom: '24px' }}>
        <div>
          <div style={{ color: 'var(--ds-text-secondary)', fontSize: '13px', marginBottom: '6px', fontWeight: '500', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span>Dashboard</span>
            <span style={{ color: 'var(--ds-text-muted)' }}>/</span>
            <span style={{ color: 'var(--ds-text-primary)', fontWeight: '600' }}>Pedidos</span>
          </div>
          <h1 className="ds-page-title" style={{ margin: 0 }}>Pedidos</h1>
          <p style={{ color: 'var(--ds-text-secondary)', fontSize: '15px', margin: '4px 0 0 0' }}>
            Administra todos los pedidos recibidos por web, WhatsApp, teléfono y presencial.
          </p>
        </div>

        <div className="ds-page-actions" style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          {/* Barra de Control "En Vivo" Unificada */}
          <div className="pedidos-live-toolbar" role="region" aria-label="Control de actualización en tiempo real">
            {/* Indicador ● En Vivo */}
            <div 
              className={`pedidos-live-status ${refreshInterval > 0 ? 'active' : 'paused'}`}
              title={refreshInterval > 0 ? `Sincronización en vivo activa (SSE instantáneo + refresco cada ${refreshInterval}s)` : 'Sincronización automática pausada'}
            >
              <span className="pedidos-live-dot" />
              <span>{refreshInterval > 0 ? 'En Vivo' : 'Pausado'}</span>
            </div>

            <div className="pedidos-live-divider" />

            {/* Selector de Frecuencia */}
            <select
              value={refreshInterval}
              onChange={(e) => {
                const val = Number(e.target.value);
                setRefreshInterval(val);
                localStorage.setItem('distrito_admin_orders_refresh_interval', String(val));
              }}
              className="pedidos-live-select"
              title="Frecuencia de actualización automática"
              aria-label="Frecuencia de refresco"
            >
              <option value="10">Refresco: 10s (Ideal)</option>
              <option value="5">Refresco: 5s (Pico)</option>
              <option value="15">Refresco: 15s</option>
              <option value="30">Refresco: 30s</option>
              <option value="0">Pausar auto</option>
            </select>

            <div className="pedidos-live-divider" />

            {/* Botón de Campana / Sonido */}
            <button
              type="button"
              onClick={() => {
                const next = !soundEnabled;
                setSoundEnabled(next);
                localStorage.setItem('distrito_admin_order_sound', String(next));
                if (next) {
                  playNewOrderChime();
                }
              }}
              className={`pedidos-live-btn ${soundEnabled ? 'active' : ''}`}
              title={soundEnabled ? 'Campana sonora activada para nuevos pedidos (clic para silenciar)' : 'Campana silenciada (clic para activar)'}
              aria-label={soundEnabled ? 'Silenciar campana' : 'Activar campana'}
            >
              {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
            </button>

            <div className="pedidos-live-divider" />

            {/* Botón de Auto-Impresión */}
            <div className="pedidos-live-divider" />

            {/* Botón Refrescar Manual */}
            <button
              type="button"
              onClick={() => fetchOrders()}
              disabled={isFetching}
              className="pedidos-live-btn"
              title={`Refrescar pedidos ahora (Último chequeo: ${lastSyncTime ? lastSyncTime.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : 'reciente'})`}
              aria-label="Refrescar pedidos"
            >
              <RefreshCw size={15} className={isFetching ? 'animate-spin' : ''} />
            </button>
          </div>

          {/* Botón Reporte Domiciliarios */}
          <button
            type="button"
            className="ds-btn ds-btn-secondary"
            onClick={() => setShowDriverReportModal(true)}
            style={{
              height: '42px',
              padding: '0 16px',
              fontWeight: '600',
              borderRadius: '12px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              border: '1px solid rgba(16, 185, 129, 0.4)',
              backgroundColor: 'rgba(16, 185, 129, 0.08)',
              color: '#10B981'
            }}
            title="Generar y enviar reporte de domicilios a domiciliarios internos"
          >
            <Bike size={18} />
            <span>Reporte Domicilios</span>
          </button>

          {/* Botón Principal Nuevo Pedido */}
          <button
            className="ds-btn ds-btn-primary"
            onClick={() => navigate('/admin/tomar-pedido')}
            style={{ height: '42px', padding: '0 20px', fontWeight: '700', borderRadius: '12px' }}
          >
            <Plus size={18} /> Nuevo Pedido
          </button>
        </div>
      </div>

      {/* Control con ojito para ocultar/mostrar los cuadros de valores */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', marginBottom: showStats ? '12px' : '24px' }}>
        <button
          type="button"
          onClick={() => {
            const next = !showStats;
            setShowStats(next);
            localStorage.setItem('distrito_admin_show_stats', String(next));
          }}
          className="ds-btn ds-btn-ghost"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '5px 12px',
            borderRadius: '8px',
            fontSize: '12px',
            fontWeight: '600',
            color: 'var(--ds-text-secondary)',
            background: 'rgba(255, 255, 255, 0.04)',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            cursor: 'pointer'
          }}
          title={showStats ? 'Ocultar cuadros de valores' : 'Mostrar cuadros de valores'}
        >
          {showStats ? <EyeOff size={15} /> : <Eye size={15} />}
          <span>{showStats ? 'Ocultar cuadros' : 'Mostrar cuadros'}</span>
        </button>
      </div>

      {showStats && (
        <div className="ds-cards-grid" style={{ marginBottom: '40px' }}>
          {[
            { label: filterDate ? 'Pedidos' : 'Total Histórico', value: ordersInDate.length, icon: <ShoppingCart size={24} /> },
            { label: 'Recién recibidos', value: statNuevos, icon: <Clock size={24} /> },
            { label: 'En preparación', value: statPreparacion, icon: <ChefHat size={24} /> },
            { label: 'Pedidos entregados', value: statEntregados, icon: <CheckCircle size={24} /> },
            { 
              isFacturadoCard: true,
              label: filterDate ? 'Total Facturado' : 'Facturado Período',
              totalFacturado,
              totalSoloProductos,
            },
            { 
              isDeliveryCard: true,
              label: filterDate ? 'Domicilios del día' : 'Total Domicilios',
              totalDomicilios,
              domiTotalCount,
              domiEfectivo,
              domiEfectivoCount,
              domiTransferencia,
              domiTransferenciaCount
            },
            { 
              isPaymentMethodsCard: true,
              label: 'Métodos de Pago',
              totalFacturado,
              efectivoConDomi: totalEfectivo + domiEfectivo,
              totalEfectivo,
              transferenciaConDomi: totalTransferencia + domiTransferencia,
              totalTransferencia,
            },
            { 
              label: 'Productos Vendidos', 
              value: `${totalProductosVendidos} und.`, 
              icon: <Utensils size={24} color="#EC4899" />, 
              hint: totalItemsFacturados > 0 ? `${totalItemsFacturados} ítems en comandas` : 'Unidades reales de comida' 
            },
          ].map((stat, i) => (
            stat.isFacturadoCard ? (
              <div key={i} className="ds-card" style={{ borderColor: 'rgba(16, 185, 129, 0.4)', background: 'linear-gradient(180deg, rgba(16, 185, 129, 0.05) 0%, var(--ds-bg-surface) 100%)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <div className="ds-card-body" style={{ padding: '16px', display: 'flex', flexDirection: 'column', height: '100%', justifyContent: 'space-between', gap: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(16, 185, 129, 0.15)', color: '#10B981', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <TrendingUp size={22} />
                      </div>
                      <div>
                        <div style={{ fontSize: '26px', fontWeight: '800', color: 'var(--ds-text-primary)', lineHeight: '1' }}>
                          {formatCurrency(stat.totalFacturado)}
                        </div>
                        <div style={{ color: 'var(--ds-text-secondary)', fontSize: '13px', fontWeight: '600', marginTop: '4px' }}>
                          {stat.label}
                        </div>
                      </div>
                    </div>
                    <span style={{ fontSize: '11px', fontWeight: '700', color: '#10B981', background: 'rgba(16, 185, 129, 0.12)', border: '1px solid rgba(16, 185, 129, 0.25)', padding: '3px 8px', borderRadius: '12px', whiteSpace: 'nowrap' }}>
                      Comida + domi
                    </span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '8px', paddingTop: '10px', borderTop: '1px solid var(--ds-border)' }}>
                    <div style={{ background: 'rgba(59, 130, 246, 0.08)', border: '1px solid rgba(59, 130, 246, 0.25)', borderRadius: '8px', padding: '6px 10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#3B82F6', fontSize: '11px', fontWeight: '700', textTransform: 'uppercase' }}>
                          <Banknote size={12} />
                          <span>Solo Productos</span>
                        </div>
                        <div style={{ fontSize: '10px', color: 'var(--ds-text-muted)', marginTop: '1px' }}>
                          Ventas sin domicilio
                        </div>
                      </div>
                      <div style={{ fontSize: '16px', fontWeight: '800', color: 'var(--ds-text-primary)' }}>
                        {formatCurrency(stat.totalSoloProductos)}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : stat.isDeliveryCard ? (
              <div key={i} className="ds-card" style={{ borderColor: 'rgba(245, 158, 11, 0.4)', background: 'linear-gradient(180deg, rgba(245, 158, 11, 0.05) 0%, var(--ds-bg-surface) 100%)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <div className="ds-card-body" style={{ padding: '16px', display: 'flex', flexDirection: 'column', height: '100%', justifyContent: 'space-between', gap: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(245, 158, 11, 0.15)', color: '#F59E0B', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <Truck size={22} />
                      </div>
                      <div>
                        <div style={{ fontSize: '26px', fontWeight: '800', color: 'var(--ds-text-primary)', lineHeight: '1' }}>
                          {formatCurrency(stat.totalDomicilios)}
                        </div>
                        <div style={{ color: 'var(--ds-text-secondary)', fontSize: '13px', fontWeight: '600', marginTop: '4px' }}>
                          {stat.label}
                        </div>
                      </div>
                    </div>
                    <span style={{ fontSize: '11px', fontWeight: '700', color: '#F59E0B', background: 'rgba(245, 158, 11, 0.12)', border: '1px solid rgba(245, 158, 11, 0.25)', padding: '3px 8px', borderRadius: '12px', whiteSpace: 'nowrap' }}>
                      {stat.domiTotalCount} envíos
                    </span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', paddingTop: '10px', borderTop: '1px solid var(--ds-border)' }}>
                    <div style={{ background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.25)', borderRadius: '8px', padding: '6px 8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#10B981', fontSize: '11px', fontWeight: '700', textTransform: 'uppercase' }}>
                        <Banknote size={12} />
                        <span>Domi Efectivo</span>
                      </div>
                      <div style={{ fontSize: '15px', fontWeight: '800', color: 'var(--ds-text-primary)', marginTop: '2px' }}>
                        {formatCurrency(stat.domiEfectivo)}
                      </div>
                      <div style={{ fontSize: '10px', color: 'var(--ds-text-muted)', marginTop: '1px' }}>
                        {Math.round(stat.domiEfectivoCount)} {Math.round(stat.domiEfectivoCount) === 1 ? 'envío' : 'envíos'}
                      </div>
                    </div>

                    <div style={{ background: 'rgba(139, 92, 246, 0.08)', border: '1px solid rgba(139, 92, 246, 0.25)', borderRadius: '8px', padding: '6px 8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#8B5CF6', fontSize: '11px', fontWeight: '700', textTransform: 'uppercase' }}>
                        <Wallet size={12} />
                        <span>Domi Transf.</span>
                      </div>
                      <div style={{ fontSize: '15px', fontWeight: '800', color: 'var(--ds-text-primary)', marginTop: '2px' }}>
                        {formatCurrency(stat.domiTransferencia)}
                      </div>
                      <div style={{ fontSize: '10px', color: 'var(--ds-text-muted)', marginTop: '1px' }}>
                        {Math.round(stat.domiTransferenciaCount)} {Math.round(stat.domiTransferenciaCount) === 1 ? 'envío' : 'envíos'}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : stat.isPaymentMethodsCard ? (
              <div key={i} className="ds-card" style={{ borderColor: 'rgba(139, 92, 246, 0.4)', background: 'linear-gradient(180deg, rgba(139, 92, 246, 0.05) 0%, var(--ds-bg-surface) 100%)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <div className="ds-card-body" style={{ padding: '16px', display: 'flex', flexDirection: 'column', height: '100%', justifyContent: 'space-between', gap: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(139, 92, 246, 0.15)', color: '#8B5CF6', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <Wallet size={22} />
                      </div>
                      <div>
                        <div style={{ fontSize: '26px', fontWeight: '800', color: 'var(--ds-text-primary)', lineHeight: '1' }}>
                          {formatCurrency(stat.totalFacturado)}
                        </div>
                        <div style={{ color: 'var(--ds-text-secondary)', fontSize: '13px', fontWeight: '600', marginTop: '4px' }}>
                          {stat.label}
                        </div>
                      </div>
                    </div>
                    <span style={{ fontSize: '11px', fontWeight: '700', color: '#8B5CF6', background: 'rgba(139, 92, 246, 0.12)', border: '1px solid rgba(139, 92, 246, 0.25)', padding: '3px 8px', borderRadius: '12px', whiteSpace: 'nowrap' }}>
                      Total Recaudado
                    </span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', paddingTop: '10px', borderTop: '1px solid var(--ds-border)' }}>
                    <div style={{ background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.25)', borderRadius: '8px', padding: '6px 8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#10B981', fontSize: '11px', fontWeight: '700', textTransform: 'uppercase' }}>
                        <Banknote size={12} />
                        <span>Efectivo</span>
                      </div>
                      <div style={{ fontSize: '15px', fontWeight: '800', color: 'var(--ds-text-primary)', marginTop: '2px' }}>
                        {formatCurrency(stat.efectivoConDomi)}
                      </div>
                      <div style={{ fontSize: '10px', color: 'var(--ds-text-muted)', marginTop: '1px' }}>
                        Con domi (Sin: {formatCurrency(stat.totalEfectivo)})
                      </div>
                    </div>

                    <div style={{ background: 'rgba(139, 92, 246, 0.08)', border: '1px solid rgba(139, 92, 246, 0.25)', borderRadius: '8px', padding: '6px 8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#8B5CF6', fontSize: '11px', fontWeight: '700', textTransform: 'uppercase' }}>
                        <Wallet size={12} />
                        <span>Transferencia</span>
                      </div>
                      <div style={{ fontSize: '15px', fontWeight: '800', color: 'var(--ds-text-primary)', marginTop: '2px' }}>
                        {formatCurrency(stat.transferenciaConDomi)}
                      </div>
                      <div style={{ fontSize: '10px', color: 'var(--ds-text-muted)', marginTop: '1px' }}>
                        Con domi (Sin: {formatCurrency(stat.totalTransferencia)})
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div key={i} className="ds-card">
                <div className="ds-card-body" style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                  <div style={{ color: 'var(--ds-primary)' }}>{stat.icon}</div>
                  <div>
                    <div style={{ fontSize: '30px', fontWeight: '700', color: 'var(--ds-text-primary)', lineHeight: '1' }}>{stat.value}</div>
                    <div style={{ color: 'var(--ds-text-secondary)', fontSize: '13px', fontWeight: '500', marginTop: '6px' }}>{stat.label}</div>
                    {stat.hint && (
                      <div style={{ color: 'var(--ds-text-muted)', fontSize: '11px', marginTop: '3px', fontWeight: '500' }}>{stat.hint}</div>
                    )}
                  </div>
                </div>
              </div>
            )
          ))}
        </div>
      )}

      <div className="admin-orders-filters" style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', marginBottom: '24px', alignItems: 'center' }}>
        <div className="ds-search" style={{ flex: 1, minWidth: '300px' }}>
          <Search size={20} className="ds-search-icon" />
          <input type="text" placeholder="Buscar pedido, cliente, teléfono o comprobante..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
            className="ds-search-input ds-input" />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', backgroundColor: 'var(--ds-bg-elevated)', border: '1px solid var(--ds-border)', borderRadius: '12px', padding: '0 16px', height: '52px' }}>
          <label style={{ color: 'var(--ds-text-secondary)', fontSize: '14px', fontWeight: '500', marginRight: '12px' }}>Fecha:</label>
          <input type="date" onClick={(e) => { try { e.target.showPicker?.(); } catch {} }} value={filterDate} onChange={e => setFilterDate(e.target.value)}
            style={{ backgroundColor: 'transparent', color: 'var(--ds-text-primary)', border: 'none', outline: 'none', fontSize: '15px', cursor: 'pointer', colorScheme: 'light' }} />
          {filterDate && <button onClick={() => setFilterDate('')} style={{ background: 'none', border: 'none', color: 'var(--ds-text-muted)', cursor: 'pointer', marginLeft: '8px', padding: '4px' }}><X size={16} /></button>}
        </div>
        {(missingVoucherCount > 0 || onlyMissingVoucher) && (
          <button
            type="button"
            onClick={() => setOnlyMissingVoucher(prev => !prev)}
            className="ds-btn"
            style={{
              height: '52px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '0 16px',
              borderRadius: '12px',
              fontWeight: '700',
              fontSize: '13.5px',
              cursor: 'pointer',
              backgroundColor: onlyMissingVoucher ? '#F59E0B' : 'rgba(245, 158, 11, 0.12)',
              color: onlyMissingVoucher ? '#FFFFFF' : '#D97706',
              border: `1.5px solid ${onlyMissingVoucher ? '#D97706' : 'rgba(245, 158, 11, 0.45)'}`,
              boxShadow: onlyMissingVoucher ? '0 4px 12px rgba(245, 158, 11, 0.25)' : 'none'
            }}
            title="Filtrar pedidos por transferencia o pago compartido que aún no tienen número de comprobante registrado"
          >
            <AlertCircle size={17} />
            <span>Sin comprobante</span>
            <span style={{
              backgroundColor: onlyMissingVoucher ? 'rgba(0,0,0,0.22)' : '#F59E0B',
              color: '#FFFFFF',
              borderRadius: '999px',
              padding: '2px 8px',
              fontSize: '11px',
              fontWeight: '800'
            }}>
              {missingVoucherCount}
            </span>
          </button>
        )}
        <button
          type="button"
          className={`ds-btn ${showMoreFilters || activeFiltersCount > 0 ? 'ds-btn-primary' : 'ds-btn-secondary'}`}
          style={{ height: '52px', display: 'flex', alignItems: 'center', gap: '8px' }}
          onClick={() => setShowMoreFilters(prev => !prev)}
        >
          <Filter size={18} color={showMoreFilters || activeFiltersCount > 0 ? '#FFFFFF' : 'var(--ds-primary)'} />
          Más Filtros
          {activeFiltersCount > 0 && (
            <span style={{
              backgroundColor: '#B30401',
              color: '#FFFFFF',
              borderRadius: '999px',
              padding: '2px 8px',
              fontSize: '11px',
              fontWeight: '700'
            }}>
              {activeFiltersCount}
            </span>
          )}
        </button>
      </div>

      {/* Panel Desplegable: Más Filtros */}
      {showMoreFilters && (
        <div
          className="ds-card"
          style={{
            marginBottom: '24px',
            backgroundColor: 'var(--ds-bg-surface)',
            border: '1px solid var(--ds-border)',
            borderRadius: '16px',
            padding: '20px'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: '700', fontSize: '15px', color: 'var(--ds-text-primary)' }}>
              <Filter size={18} color="var(--ds-primary)" /> Filtros avanzados
            </div>
            {activeFiltersCount > 0 && (
              <button
                type="button"
                className="ds-btn ds-btn-ghost ds-btn-sm"
                onClick={resetMoreFilters}
                style={{ color: '#EF4444', fontWeight: '600' }}
              >
                Limpiar filtros ({activeFiltersCount})
              </button>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '16px' }}>
            {/* Rango de fecha: Desde */}
            <div className="ds-form-group" style={{ margin: 0 }}>
              <label className="ds-form-label" style={{ fontSize: '13px' }}>Fecha desde</label>
              <input
                type="date"
                value={filterDateFrom}
                onChange={e => {
                  setFilterDateFrom(e.target.value);
                  if (e.target.value) setFilterDate('');
                }}
                className="ds-input"
                style={{ colorScheme: 'light' }}
              />
            </div>

            {/* Rango de fecha: Hasta */}
            <div className="ds-form-group" style={{ margin: 0 }}>
              <label className="ds-form-label" style={{ fontSize: '13px' }}>Fecha hasta</label>
              <input
                type="date"
                value={filterDateTo}
                onChange={e => {
                  setFilterDateTo(e.target.value);
                  if (e.target.value) setFilterDate('');
                }}
                className="ds-input"
                style={{ colorScheme: 'light' }}
              />
            </div>

            {/* Ordenar por valor */}
            <div className="ds-form-group" style={{ margin: 0 }}>
              <label className="ds-form-label" style={{ fontSize: '13px' }}>Ordenar por valor ($)</label>
              <select
                value={sortByValue}
                onChange={e => setSortByValue(e.target.value)}
                className="ds-select"
              >
                <option value="default">Recientes (predeterminado)</option>
                <option value="asc">Menor a mayor ($)</option>
                <option value="desc">Mayor a menor ($)</option>
              </select>
            </div>

            {/* Tipo de entrega */}
            <div className="ds-form-group" style={{ margin: 0 }}>
              <label className="ds-form-label" style={{ fontSize: '13px' }}>Tipo de entrega</label>
              <select
                value={filterDeliveryType}
                onChange={e => setFilterDeliveryType(e.target.value)}
                className="ds-select"
              >
                <option value="todos">Todos los tipos</option>
                <option value="domicilio">Solo a Domicilio</option>
                <option value="recoger">Solo para Recoger</option>
              </select>
            </div>

            {/* Origen del pedido */}
            <div className="ds-form-group" style={{ margin: 0 }}>
              <label className="ds-form-label" style={{ fontSize: '13px' }}>Origen del pedido</label>
              <select
                value={filterSource}
                onChange={e => setFilterSource(e.target.value)}
                className="ds-select"
              >
                <option value="todos">Todos los orígenes</option>
                <option value="Web">Web</option>
                <option value="APP">APP</option>
                <option value="WhatsApp">WhatsApp</option>
                <option value="Presencial">Presencial / Mostrador</option>
                <option value="Teléfono">Teléfono</option>
                <option value="Rappi">Rappi</option>
              </select>
            </div>
          </div>
        </div>
      )}

      <div className="ds-tabs" style={{ marginBottom: '24px' }}>
        {tabs.map(tab => {
          const isActive = activeTab === tab;
          const count = tabCounts[tab] ?? 0;
          return (
            <button key={tab} onClick={() => setActiveTab(tab)} className={`ds-tab ${isActive ? 'active' : ''}`}>
              {tab}
              <span className="ds-badge ds-badge-neutral" style={{ marginLeft: '8px', backgroundColor: isActive ? 'rgba(0,0,0,0.2)' : 'var(--ds-bg-base)', color: isActive ? '#000' : 'var(--ds-text-secondary)' }}>{count}</span>
            </button>
          );
        })}
      </div>

      <div className="ds-card" style={{ overflow: 'hidden' }}>
        {!isMobile ? (
          <div className="ds-table-container">
            <table className="ds-table">
              <thead>
                <tr>
                  {['Pedido', 'Cliente', 'Origen', 'Estado', 'Productos', 'Domicilio', 'Método de pago', 'Tiempo', 'Acciones'].map((h, i) => (
                    <th key={i} style={{ textAlign: i === 8 ? 'right' : 'left' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {paginatedOrders.map((order) => (
                  <tr key={order.id}>
                    <td>
                      <div style={{ color: 'var(--ds-text-primary)', fontWeight: '700', fontSize: '16px' }}>#{String(order?.id || '').padStart(4, '0')}</div>
                      <div style={{ color: 'var(--ds-text-muted)', fontSize: '13px', marginTop: '4px' }}>{formatColombiaDateTime(order.created_at)}</div>
                    </td>
                    <td>
                      <div style={{ color: 'var(--ds-text-primary)', fontWeight: '600', fontSize: '15px' }}>{order.customer_name || 'Sin nombre'}</div>
                      <div style={{ color: 'var(--ds-text-secondary)', fontSize: '13px', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span>{order.customer_phone || 'Sin teléfono'}</span>
                        {order.customer_phone && (
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); handleOpenWhatsAppChat(order.customer_phone, order.customer_name); }}
                            className="ds-btn-whatsapp-chat"
                            title="Abrir chat en WhatsApp"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              backgroundColor: '#22C55E',
                              color: '#FFFFFF',
                              border: 'none',
                              borderRadius: '9999px',
                              padding: '2px 8px',
                              fontSize: '11px',
                              fontWeight: '600',
                              cursor: 'pointer',
                              lineHeight: '1.4',
                              boxShadow: '0 1px 2px rgba(0,0,0,0.1)',
                              transition: 'all 0.15s ease'
                            }}
                            onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#16A34A'; e.currentTarget.style.transform = 'scale(1.03)'; }}
                            onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = '#22C55E'; e.currentTarget.style.transform = 'scale(1)'; }}
                          >
                            <MessageCircle size={12} strokeWidth={2.4} />
                            <span>Abrir chat</span>
                          </button>
                        )}
                      </div>
                      <div style={{ marginTop: '4px' }}>{getDeliveryTypeBadge(order.delivery_type)}</div>
                      {String(order.delivery_type || '').toLowerCase() === 'domicilio' && (order.barrio || order.address) && (
                        <div style={{ color: 'var(--ds-text-muted)', fontSize: '12px', marginTop: '4px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <MapPin size={12} />
                            {[order.barrio, order.address].filter(Boolean).join(', ')}
                          </div>
                          {(order.delivery_apartment || order.delivery_tower || order.delivery_reference) && (
                            <div style={{ fontSize: '11px', color: '#38BDF8', fontWeight: 500, paddingLeft: '16px' }}>
                              {[
                                order.delivery_apartment && `Apto: ${order.delivery_apartment}`,
                                order.delivery_tower && `Torre: ${order.delivery_tower}`,
                                order.delivery_reference && `Ref: ${order.delivery_reference}`
                              ].filter(Boolean).join(' · ')}
                            </div>
                          )}
                        </div>
                      )}
                      {order.notes && (
                        <div style={{
                          color: 'var(--ds-text-secondary, #334155)',
                          fontSize: '12px',
                          marginTop: '6px',
                          padding: '4px 9px',
                          backgroundColor: 'var(--ds-bg-elevated, #F1F5F9)',
                          border: '1px solid var(--ds-border, #E2E8F0)',
                          borderLeft: '3px solid #64748B',
                          borderRadius: '6px',
                          display: 'inline-block',
                          lineHeight: '1.35'
                        }}>
                          <strong style={{ color: 'var(--ds-text-primary, #0F172A)', fontWeight: 700 }}>Nota:</strong> {order.notes}
                        </div>
                      )}
                    </td>
                    <td>{getSourceIcon(order.source || 'Web')}</td>
                    <td><div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '7px' }}>{getStatusBadge(order.status || 'Nuevo', order)}{order.status === 'Entregado' && getDeliveryDurationText(order) && <small style={{ color: '#10B981', fontWeight: 700 }}>{getDeliveryDurationText(order)}</small>}</div></td>
                    <td style={{ color: 'var(--ds-text-primary)', fontWeight: '700', fontSize: '15px' }}>{formatCurrency((order.total || 0) - (order.delivery_fee || 0))}</td>
                    <td style={{ verticalAlign: 'top' }}>
                      <button
                        type="button"
                        onClick={() => handleOpenQuickAdjust(order, 'delivery')}
                        title="Clic para ajustar valor de domicilio o repartidor"
                        style={{
                          background: 'none',
                          border: 'none',
                          padding: '2px 0',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          color: order.delivery_fee ? '#F59E0B' : 'var(--ds-text-muted)',
                          fontWeight: order.delivery_fee ? '700' : '500',
                          fontSize: '15px',
                          textAlign: 'left'
                        }}
                      >
                        {order.delivery_fee
                          ? formatCurrency(order.delivery_fee)
                          : String(order.delivery_type || '').toLowerCase() === 'domicilio'
                            ? <span style={{ fontSize: '11.5px', color: '#D97706', backgroundColor: 'rgba(245, 158, 11, 0.12)', border: '1px dashed rgba(245, 158, 11, 0.45)', borderRadius: '6px', padding: '2px 7px', fontWeight: '700' }}>+ Domi</span>
                            : '—'}
                      </button>
                      {/* Empresa y domiciliario que se llevó el pedido */}
                      {String(order.delivery_type || '').toLowerCase() === 'domicilio' && (order.external_company_name || order.external_driver_name || order.delivery_driver_name) && (
                        <div style={{ marginTop: '6px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                          {order.external_company_name ? (
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontSize: '11px',
                              fontWeight: '700',
                              color: '#3B82F6',
                              backgroundColor: 'rgba(59, 130, 246, 0.12)',
                              padding: '2px 7px',
                              borderRadius: '6px',
                              width: 'fit-content'
                            }}>
                              <Building2 size={12} />
                              {order.external_company_name}
                            </span>
                          ) : order.delivery_driver_name ? (
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontSize: '11px',
                              fontWeight: '700',
                              color: '#10B981',
                              backgroundColor: 'rgba(16, 185, 129, 0.12)',
                              padding: '2px 7px',
                              borderRadius: '6px',
                              width: 'fit-content'
                            }}>
                              <Bike size={12} />
                              Distric House
                            </span>
                          ) : null}

                          {(order.external_driver_name || order.delivery_driver_name) && (
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontSize: '12px',
                              fontWeight: '600',
                              color: 'var(--ds-text-primary)'
                            }} title="Domiciliario / Mensajero">
                              <Truck size={12} color="var(--ds-primary)" />
                              {order.external_driver_name || order.delivery_driver_name}
                            </span>
                          )}

                          {order.external_delivery_notes && (
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontSize: '11px',
                              fontWeight: '600',
                              color: '#B45309',
                              backgroundColor: 'rgba(245, 158, 11, 0.12)',
                              padding: '2px 6px',
                              borderRadius: '4px',
                              maxWidth: '190px',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap'
                            }} title={`Obs. logística: ${order.external_delivery_notes}`}>
                              <FileText size={11} style={{ flexShrink: 0 }} />
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{order.external_delivery_notes}</span>
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td>
                      {getPaymentIcon(order.payment_method)}
                      {String(order.payment_method || '').toLowerCase().includes('efectivo') && Number(order.change_required) > 0 && (
                        <div
                          title={`Paga con ${formatCurrency(Number(order.total || 0) + Number(order.change_required))}`}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            marginTop: '5px',
                            fontSize: '11.5px',
                            fontWeight: '700',
                            color: '#059669',
                            backgroundColor: 'rgba(16, 185, 129, 0.12)',
                            border: '1px solid rgba(16, 185, 129, 0.3)',
                            padding: '2px 7px',
                            borderRadius: '6px'
                          }}
                        >
                          Cambio: {formatCurrency(order.change_required)}
                        </div>
                      )}
                      {order.voucher_reference ? (
                        <div style={{ marginTop: '5px' }}>
                          <button
                            type="button"
                            onClick={() => handleOpenQuickAdjust(order, 'voucher')}
                            title="Clic para editar número de comprobante"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontSize: '11.5px',
                              fontWeight: '700',
                              color: '#7C3AED',
                              backgroundColor: 'rgba(139, 92, 246, 0.12)',
                              border: '1px solid rgba(139, 92, 246, 0.3)',
                              padding: '2px 7px',
                              borderRadius: '6px',
                              cursor: 'pointer'
                            }}
                          >
                            <KeyRound size={11} />
                            <span>Ref: {order.voucher_reference}</span>
                          </button>
                        </div>
                      ) : isTransferWithoutVoucher(order) ? (
                        <div style={{ marginTop: '5px' }}>
                          <button
                            type="button"
                            onClick={() => handleOpenQuickAdjust(order, 'voucher')}
                            title="Registrar número de comprobante en 1 clic"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontSize: '11.5px',
                              fontWeight: '700',
                              color: '#D97706',
                              backgroundColor: 'rgba(245, 158, 11, 0.14)',
                              border: '1px dashed rgba(217, 119, 6, 0.55)',
                              padding: '2px 8px',
                              borderRadius: '6px',
                              cursor: 'pointer'
                            }}
                          >
                            <Plus size={11} />
                            <span>Comprobante</span>
                          </button>
                        </div>
                      ) : null}
                    </td>
                    <td>{getTimeElapsed(order)}</td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end', alignItems: 'center', position: 'relative' }}>
                        {renderQuickStepButton(order)}
                        <button onClick={() => setSelectedOrder(order)} className="ds-btn ds-btn-icon ds-btn-secondary ds-btn-sm" title="Ver detalle del pedido"><Eye size={16} /></button>
                        <button onClick={() => handleOpenQuickAdjust(order, 'general')} className="ds-btn ds-btn-icon ds-btn-secondary ds-btn-sm" title="Ajuste rápido: pago, comprobante, domicilio o repartidor">
                          <SlidersHorizontal size={15} />
                        </button>
                        <button onClick={() => handlePrintOrder(order)} className="ds-btn ds-btn-icon ds-btn-secondary ds-btn-sm" title="Imprimir Comanda">
                          <Printer size={16} />
                        </button>

                        <button onClick={() => setOpenMenuId(openMenuId === order.id ? null : order.id)} className="ds-btn ds-btn-icon ds-btn-secondary ds-btn-sm" title="Más opciones"><MoreVertical size={16} /></button>
                        {openMenuId === order.id && (
                          <div className="ds-dropdown" style={{ display: 'block', top: '100%', right: 0, zIndex: 40 }}>
                            <div className="ds-dropdown-menu">
                              <button onClick={() => { handleOpenQuickAdjust(order, 'general'); setOpenMenuId(null); }} className="ds-dropdown-item">
                                <SlidersHorizontal size={16} color="#8B5CF6" /> Ajustar pago / domicilio / repartidor
                              </button>
                              {['Nuevo', 'En preparación', 'Pendiente Pago', 'Listo'].includes(order.status) && (
                                <button onClick={() => { handleEditOrder(order); setOpenMenuId(null); }} className="ds-dropdown-item">
                                  <Pencil size={16} /> Editar productos del pedido
                                </button>
                              )}
                              {String(order.delivery_type || '').toLowerCase() === 'domicilio' && order.status !== 'Cancelado' && (
                                <button onClick={() => { setAssigningOrder(order); setOpenMenuId(null); }} className="ds-dropdown-item">
                                  <Truck size={16} color="#0EA5E9" /> Asignar / Cambiar domiciliario
                                </button>
                              )}
                              <button onClick={() => { handleSendWhatsApp(order.customer_phone, order.id, order); setOpenMenuId(null); }} className="ds-dropdown-item">
                                <MessageCircle size={16} color={order.customer_phone ? "#22C55E" : "#10B981"} />
                                {order.customer_phone ? ' Enviar seguimiento (WhatsApp)' : ' Enviar seguimiento (Cloud API)'}
                              </button>
                              {order.status !== 'Cancelado' && (
                                <button onClick={() => { handleUpdateStatus(order.id, 'Cancelado'); setOpenMenuId(null); }} className="ds-dropdown-item" style={{ color: '#F59E0B' }}><X size={16} /> Anular Orden</button>
                              )}
                              <button onClick={() => { handleDeleteOrder(order.id); setOpenMenuId(null); }} className="ds-dropdown-item ds-dropdown-item-danger"><Trash2 size={16} /> Eliminar</button>
                            </div>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredOrders.length === 0 && (
                  <tr><td colSpan="9" style={{ padding: '60px', textAlign: 'center', color: 'var(--ds-text-secondary)' }}>No hay pedidos que coincidan con esta vista.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="ds-table-cards">
            {paginatedOrders.map((order) => (
              <div key={order.id} className="ds-table-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px' }}>
                  <div>
                    <div style={{ color: 'var(--ds-text-primary)', fontWeight: '700', fontSize: '16px' }}>#{String(order?.id || '').padStart(4, '0')}</div>
                    <div style={{ color: 'var(--ds-text-muted)', fontSize: '13px', marginTop: '4px' }}>{formatColombiaDateTime(order.created_at)}</div>
                  </div>
                  <div style={{ display: 'grid', justifyItems: 'end', gap: '5px' }}>{getStatusBadge(order.status || 'Nuevo', order)}{order.status === 'Entregado' && getDeliveryDurationText(order) && <small style={{ color: '#10B981', fontWeight: 700 }}>{getDeliveryDurationText(order)}</small>}</div>
                </div>

                <div className="ds-table-card-row">
                  <span className="ds-table-card-label">Cliente</span>
                  <span className="ds-table-card-value">
                    <div style={{ fontWeight: '600' }}>{order.customer_name || 'Sin nombre'}</div>
                    <div style={{ color: 'var(--ds-text-secondary)', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '2px' }}>
                      <span>{order.customer_phone || (order.crm_contact_id ? <span style={{ color: '#10B981', fontWeight: 600 }}>🔒 Número privado</span> : 'Sin teléfono')}</span>
                      {order.customer_phone && (
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); handleOpenWhatsAppChat(order.customer_phone, order.customer_name); }}
                          title="Abrir chat en WhatsApp"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            backgroundColor: '#22C55E',
                            color: '#FFFFFF',
                            border: 'none',
                            borderRadius: '9999px',
                            padding: '2px 8px',
                            fontSize: '11px',
                            fontWeight: '600',
                            cursor: 'pointer',
                            lineHeight: '1.4'
                          }}
                        >
                          <MessageCircle size={12} strokeWidth={2.4} />
                          <span>Abrir chat</span>
                        </button>
                      )}
                    </div>
                  </span>
                </div>
                <div className="ds-table-card-row">
                  <span className="ds-table-card-label">Tipo Entrega</span>
                  <span className="ds-table-card-value">{getDeliveryTypeBadge(order.delivery_type)}</span>
                </div>
                {String(order.delivery_type || '').toLowerCase() === 'domicilio' && (order.external_company_name || order.external_driver_name || order.delivery_driver_name) && (
                  <div className="ds-table-card-row">
                    <span className="ds-table-card-label">Empresa / Domiciliario</span>
                    <span className="ds-table-card-value" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '3px' }}>
                      {order.external_company_name ? (
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          fontSize: '11px',
                          fontWeight: '700',
                          color: '#3B82F6',
                          backgroundColor: 'rgba(59, 130, 246, 0.12)',
                          padding: '2px 7px',
                          borderRadius: '6px'
                        }}>
                          <Building2 size={12} />
                          {order.external_company_name}
                        </span>
                      ) : order.delivery_driver_name ? (
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          fontSize: '11px',
                          fontWeight: '700',
                          color: '#10B981',
                          backgroundColor: 'rgba(16, 185, 129, 0.12)',
                          padding: '2px 7px',
                          borderRadius: '6px'
                        }}>
                          <Bike size={12} />
                          Distric House (Propio)
                        </span>
                      ) : null}

                      {(order.external_driver_name || order.delivery_driver_name) && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '13px', fontWeight: '600' }}>
                          <Truck size={13} color="var(--ds-primary)" />
                          {order.external_driver_name || order.delivery_driver_name}
                        </span>
                      )}
                    </span>
                  </div>
                )}
                {String(order.delivery_type || '').toLowerCase() === 'domicilio' && (order.address || order.barrio) && (
                  <div className="ds-table-card-row">
                    <span className="ds-table-card-label">Dirección</span>
                    <span className="ds-table-card-value" style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                      <span style={{ display: 'flex', alignItems: 'flex-start', gap: '4px' }}>
                        <MapPin size={13} style={{ marginTop: '2px', flexShrink: 0, color: 'var(--ds-primary)' }} />
                        <span>{[order.barrio, order.address].filter(Boolean).join(' · ')}</span>
                      </span>
                      {(order.delivery_apartment || order.delivery_tower || order.delivery_reference) && (
                        <span style={{ fontSize: '11px', color: '#38BDF8', fontWeight: 500, paddingLeft: '17px' }}>
                          {[
                            order.delivery_apartment && `Apto: ${order.delivery_apartment}`,
                            order.delivery_tower && `Torre: ${order.delivery_tower}`,
                            order.delivery_reference && `Ref: ${order.delivery_reference}`
                          ].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </span>
                  </div>
                )}
                {order.external_delivery_notes && (
                  <div className="ds-table-card-row">
                    <span className="ds-table-card-label">Obs. logística</span>
                    <span className="ds-table-card-value" style={{ color: '#D97706', fontSize: '12px', fontWeight: '500', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <FileText size={12} style={{ flexShrink: 0 }} />
                      <span>{order.external_delivery_notes}</span>
                    </span>
                  </div>
                )}
                {order.notes && (
                  <div className="ds-table-card-row">
                    <span className="ds-table-card-label">Observaciones</span>
                    <span className="ds-table-card-value" style={{ fontStyle: 'italic', color: 'var(--ds-text-secondary)' }}>{order.notes}</span>
                  </div>
                )}
                <div className="ds-table-card-row">
                  <span className="ds-table-card-label">Origen</span>
                  <span className="ds-table-card-value">{getSourceIcon(order.source || 'Web')}</span>
                </div>
                <div className="ds-table-card-row">
                  <span className="ds-table-card-label">Pago</span>
                  <span className="ds-table-card-value" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
                    {getPaymentIcon(order.payment_method)}
                    {String(order.payment_method || '').toLowerCase().includes('efectivo') && Number(order.change_required) > 0 && (
                      <span style={{ fontSize: '11.5px', fontWeight: '700', color: '#059669' }}>
                        Cambio: {formatCurrency(order.change_required)}
                      </span>
                    )}
                    {order.voucher_reference ? (
                      <button
                        type="button"
                        onClick={() => handleOpenQuickAdjust(order, 'voucher')}
                        style={{ fontSize: '11.5px', fontWeight: '700', color: '#7C3AED', background: 'rgba(139,92,246,0.12)', border: '1px solid rgba(139,92,246,0.3)', borderRadius: '6px', padding: '2px 7px', cursor: 'pointer' }}
                      >
                        Ref: {order.voucher_reference}
                      </button>
                    ) : isTransferWithoutVoucher(order) ? (
                      <button
                        type="button"
                        onClick={() => handleOpenQuickAdjust(order, 'voucher')}
                        style={{ fontSize: '11.5px', fontWeight: '700', color: '#D97706', background: 'rgba(245,158,11,0.14)', border: '1px dashed rgba(217,119,6,0.55)', borderRadius: '6px', padding: '2px 8px', cursor: 'pointer' }}
                      >
                        + Comprobante
                      </button>
                    ) : null}
                  </span>
                </div>
                <div className="ds-table-card-row">
                  <span className="ds-table-card-label">Productos</span>
                  <span className="ds-table-card-value" style={{ fontWeight: '700', color: 'var(--ds-text-primary)' }}>{formatCurrency((order.total || 0) - (order.delivery_fee || 0))}</span>
                </div>
                {(order.delivery_fee > 0 || String(order.delivery_type || '').toLowerCase() === 'domicilio') && (
                  <div className="ds-table-card-row">
                    <span className="ds-table-card-label">Domicilio</span>
                    <span className="ds-table-card-value">
                      <button
                        type="button"
                        onClick={() => handleOpenQuickAdjust(order, 'delivery')}
                        style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontWeight: '700', color: '#F59E0B' }}
                      >
                        {order.delivery_fee > 0 ? formatCurrency(order.delivery_fee) : '+ Domi'}
                      </button>
                    </span>
                  </div>
                )}

                <div className="ds-table-card-actions" style={{ display: 'flex', gap: '8px', marginTop: '16px', flexWrap: 'wrap', position: 'relative' }}>
                  {renderQuickStepButton(order)}
                  <button onClick={() => setSelectedOrder(order)} className="ds-btn ds-btn-secondary" style={{ flex: 1 }}><Eye size={16} /> Ver</button>
                  <button onClick={() => handleOpenQuickAdjust(order, 'general')} className="ds-btn ds-btn-secondary ds-btn-icon" title="Ajuste rápido"><SlidersHorizontal size={16} /></button>
                  <button onClick={() => handlePrintOrder(order)} className="ds-btn ds-btn-secondary ds-btn-icon" title="Imprimir"><Printer size={16} /></button>
                  <button onClick={() => setOpenMenuId(openMenuId === order.id ? null : order.id)} className="ds-btn ds-btn-secondary ds-btn-icon"><MoreVertical size={16} /></button>
                  {openMenuId === order.id && (
                    <div className="ds-dropdown" style={{ display: 'block', bottom: '100%', right: 0, marginBottom: '8px', zIndex: 40 }}>
                      <div className="ds-dropdown-menu">
                        <button onClick={() => { handleOpenQuickAdjust(order, 'general'); setOpenMenuId(null); }} className="ds-dropdown-item">
                          <SlidersHorizontal size={16} color="#8B5CF6" /> Ajustar pago / domicilio / repartidor
                        </button>
                        {['Nuevo', 'En preparación', 'Pendiente Pago', 'Listo'].includes(order.status) && (
                          <button onClick={() => { handleEditOrder(order); setOpenMenuId(null); }} className="ds-dropdown-item">
                            <Pencil size={16} /> Editar productos del pedido
                          </button>
                        )}
                        {String(order.delivery_type || '').toLowerCase() === 'domicilio' && order.status !== 'Cancelado' && (
                          <button onClick={() => { setAssigningOrder(order); setOpenMenuId(null); }} className="ds-dropdown-item">
                            <Truck size={16} color="#0EA5E9" /> Asignar / Cambiar domiciliario
                          </button>
                        )}
                        <button onClick={() => { handleSendWhatsApp(order.customer_phone, order.id, order); setOpenMenuId(null); }} className="ds-dropdown-item">
                          <MessageCircle size={16} color={order.customer_phone ? "#22C55E" : "#10B981"} />
                          {order.customer_phone ? ' Enviar seguimiento (WhatsApp)' : ' Enviar seguimiento (Cloud API)'}
                        </button>
                        {order.status !== 'Cancelado' && (
                          <button onClick={() => { handleUpdateStatus(order.id, 'Cancelado'); setOpenMenuId(null); }} className="ds-dropdown-item" style={{ color: '#F59E0B' }}><X size={16} /> Anular Orden</button>
                        )}
                        <button onClick={() => { handleDeleteOrder(order.id); setOpenMenuId(null); }} className="ds-dropdown-item ds-dropdown-item-danger"><Trash2 size={16} /> Eliminar</button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
            {filteredOrders.length === 0 && (
              <div style={{ padding: '60px', textAlign: 'center', color: 'var(--ds-text-secondary)' }}>No hay pedidos que coincidan con esta vista.</div>
            )}
          </div>
        )}

        <div className="ds-card-footer" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ color: 'var(--ds-text-secondary)', fontSize: '14px', fontWeight: '500' }}>
            Mostrando {filteredOrders.length > 0 ? pageStartIndex + 1 : 0} a {Math.min(pageStartIndex + ORDERS_PER_PAGE, filteredOrders.length)} de {filteredOrders.length} pedidos
          </div>
          <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
            <button
              type="button"
              disabled={safeCurrentPage <= 1}
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              className="ds-btn ds-btn-icon ds-btn-secondary ds-btn-sm"
              style={{ opacity: safeCurrentPage <= 1 ? 0.45 : 1, cursor: safeCurrentPage <= 1 ? 'not-allowed' : 'pointer' }}
            >
              <ChevronLeft size={18} />
            </button>
            {(() => {
              const startPage = Math.max(1, Math.min(safeCurrentPage - 2, totalPages - 4));
              const endPage = Math.min(totalPages, startPage + 4);
              const pages = [];
              for (let p = startPage; p <= endPage; p++) pages.push(p);
              return pages.map(p => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setCurrentPage(p)}
                  className={`ds-btn ds-btn-icon ${p === safeCurrentPage ? 'ds-btn-primary' : 'ds-btn-secondary'} ds-btn-sm`}
                  style={{ fontWeight: p === safeCurrentPage ? '800' : '500' }}
                >
                  {p}
                </button>
              ));
            })()}
            <button
              type="button"
              disabled={safeCurrentPage >= totalPages}
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              className="ds-btn ds-btn-icon ds-btn-secondary ds-btn-sm"
              style={{ opacity: safeCurrentPage >= totalPages ? 0.45 : 1, cursor: safeCurrentPage >= totalPages ? 'not-allowed' : 'pointer' }}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </div>

      {selectedOrder && (
        <div className="ds-modal-overlay">
          <div className="ds-modal ds-modal-lg" style={{ height: '100%', maxHeight: '100%', borderRadius: 0, borderLeft: '1px solid var(--ds-border)' }}>
            <div className="ds-modal-header">
              <div>
                <h2 className="ds-modal-title">Pedido #{String(selectedOrder?.id || '').padStart(4, '0')}</h2>
                <div style={{ color: 'var(--ds-text-secondary)', fontSize: '14px', marginTop: '4px' }}>{formatColombiaDateTime(selectedOrder?.created_at)}</div>
              </div>
              <button className="ds-modal-close" onClick={() => setSelectedOrder(null)}><X size={24} /></button>
            </div>
            <div className="ds-modal-body">
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '24px' }}>
                <div className="order-status-detail"><div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>{getStatusBadge(selectedOrder.status || 'Nuevo', selectedOrder)}{selectedOrder.status === 'Entregado' && getDeliveryDurationText(selectedOrder) && <strong style={{ color: '#10B981', fontSize: '13px' }}>Entregado en {getDeliveryDurationText(selectedOrder)}</strong>}</div><small>{orderStatusMeta(selectedOrder.status, { deliveryType: selectedOrder.delivery_type, hasDriver: Boolean(selectedOrder.delivery_user_id), deliveryStatus: selectedOrder.delivery_status }).description}</small></div>
                <div style={{ color: 'var(--ds-text-primary)', fontSize: '14px', fontWeight: '500' }}>{getSourceIcon(selectedOrder.source || 'Web')}</div>
              </div>
              {selectedOrder.source === 'Rappi' && (
                <div style={{
                  marginBottom: '20px',
                  padding: '14px 18px',
                  borderRadius: '10px',
                  backgroundColor: 'rgba(255, 68, 31, 0.12)',
                  border: '1px solid rgba(255, 68, 31, 0.35)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span style={{ fontSize: '20px' }}>🛵</span>
                    <div>
                      <strong style={{ color: '#FF441F', fontSize: '14px' }}>Pedido de Rappi Orders API</strong>
                      <div style={{ color: 'var(--ds-text-secondary)', fontSize: '12px', marginTop: '2px' }}>
                        Referencia Rappi: <strong style={{ color: 'var(--ds-text-primary, #0F172A)' }}>#{selectedOrder.external_provider_reference || selectedOrder.id}</strong>
                      </div>
                    </div>
                  </div>
                  <span style={{
                    padding: '4px 10px',
                    borderRadius: '6px',
                    backgroundColor: '#FF441F',
                    color: '#FFFFFF',
                    fontSize: '11px',
                    fontWeight: '800'
                  }}>
                    RAPPI
                  </span>
                </div>
              )}
              <div className="ds-card" style={{ padding: '20px', marginBottom: '24px' }}>
                <h3 style={{ color: 'var(--ds-text-secondary)', fontSize: '13px', textTransform: 'uppercase', letterSpacing: '1px', margin: '0 0 12px 0' }}>Cliente</h3>
                <div style={{ color: 'var(--ds-text-primary)', fontWeight: '600', fontSize: '16px', marginBottom: '4px' }}>{selectedOrder.customer_name}</div>
                <div style={{ color: 'var(--ds-text-secondary)', fontSize: '14px', marginBottom: '12px' }}>
                  {selectedOrder.customer_phone || (selectedOrder.crm_contact_id ? <span style={{ color: '#10B981', fontWeight: 600 }}>🔒 Número privado {selectedOrder.crm_username ? `(@${selectedOrder.crm_username})` : ''}</span> : 'Sin teléfono')}
                </div>
                <div style={{ borderTop: '1px solid var(--ds-border)', paddingTop: '12px' }}>
                  <div style={{ color: 'var(--ds-text-secondary)', fontSize: '14px' }}><strong>Dirección:</strong> {selectedOrder.address}, {selectedOrder.barrio}</div>
                  {selectedOrder.delivery_apartment && (
                    <div style={{ color: 'var(--ds-text-secondary)', fontSize: '14px', marginTop: '4px' }}><strong>Apartamento / Casa:</strong> {selectedOrder.delivery_apartment}</div>
                  )}
                  {selectedOrder.delivery_tower && (
                    <div style={{ color: 'var(--ds-text-secondary)', fontSize: '14px', marginTop: '4px' }}><strong>Torre:</strong> {selectedOrder.delivery_tower}</div>
                  )}
                  {selectedOrder.delivery_reference && (
                    <div style={{ color: 'var(--ds-text-secondary)', fontSize: '14px', marginTop: '4px' }}><strong>Referencia:</strong> {selectedOrder.delivery_reference}</div>
                  )}
                  <div style={{ color: 'var(--ds-text-secondary)', fontSize: '14px', marginTop: '4px' }}><strong>Entrega:</strong> {selectedOrder.delivery_type}</div>
                  
                  {/* Tarjeta de Envío de Enlace de Seguimiento WhatsApp para el Cliente */}
                  {(() => {
                    const isAppOrder = !String(selectedOrder.source || '').toLowerCase().includes('whatsapp') && (
                      String(selectedOrder.source || '').trim().toLowerCase() === 'app' ||
                      String(selectedOrder.source || '').toLowerCase().startsWith('app') ||
                      String(selectedOrder.source || '').toLowerCase().includes('movil') ||
                      String(selectedOrder.source || '').toLowerCase().includes('móvil') ||
                      String(selectedOrder.source || '').toLowerCase().includes('mobile')
                    );

                    if (isAppOrder) {
                      return (
                        <div style={{ marginTop: '14px', padding: '12px 14px', backgroundColor: 'rgba(59,130,246,0.08)', borderRadius: '10px', border: '1px solid rgba(59,130,246,0.25)' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                            <div>
                              <strong style={{ color: '#2563EB', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <Smartphone size={15} /> Pedido desde App Android (Rastreo en Vivo)
                              </strong>
                              <div style={{ color: 'var(--ds-text-secondary)', fontSize: '12px', marginTop: '3px' }}>
                                {selectedOrder.tracking_sent_at
                                  ? `Enlace WhatsApp enviado el ${new Date(selectedOrder.tracking_sent_at).toLocaleString('es-CO')}`
                                  : 'El cliente realiza el seguimiento en tiempo real directamente desde su app móvil.'}
                              </div>
                            </div>
                            <button 
                              type="button"
                              onClick={() => handleSendWhatsApp(selectedOrder.customer_phone, selectedOrder.id, selectedOrder)} 
                              className="ds-btn ds-btn-sm" 
                              style={{ 
                                backgroundColor: selectedOrder.tracking_sent_at ? '#22C55E' : 'rgba(59,130,246,0.15)', 
                                color: selectedOrder.tracking_sent_at ? '#fff' : '#2563EB', 
                                border: selectedOrder.tracking_sent_at ? 'none' : '1px solid rgba(59,130,246,0.3)',
                                fontSize: '12px', 
                                fontWeight: 700, 
                                padding: '6px 12px',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                borderRadius: '8px',
                                cursor: 'pointer'
                              }}
                              title="Enviar por WhatsApp como respaldo opcional si el cliente lo solicita"
                            >
                              <MessageCircle size={14} />
                              {selectedOrder.tracking_sent_at ? 'Reenviar WhatsApp' : 'Enviar respaldo WhatsApp'}
                            </button>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div style={{ marginTop: '14px', padding: '12px 14px', backgroundColor: selectedOrder.tracking_sent_at ? 'rgba(34,197,94,0.1)' : 'rgba(245,158,11,0.1)', borderRadius: '10px', border: `1px solid ${selectedOrder.tracking_sent_at ? 'rgba(34,197,94,0.25)' : 'rgba(245,158,11,0.25)'}` }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                          <div>
                            <strong style={{ color: selectedOrder.tracking_sent_at ? '#22C55E' : '#F59E0B', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <MessageCircle size={15} /> {selectedOrder.tracking_sent_at ? 'Seguimiento Enviado' : 'Seguimiento Pendiente'}
                            </strong>
                            <div style={{ color: 'var(--ds-text-secondary)', fontSize: '12px', marginTop: '3px' }}>
                              {selectedOrder.tracking_sent_at ? `Enviado el ${new Date(selectedOrder.tracking_sent_at).toLocaleString('es-CO')}` : 'El cliente aún no recibe el enlace de seguimiento'}
                            </div>
                          </div>
                          <button 
                            type="button"
                            onClick={() => handleSendWhatsApp(selectedOrder.customer_phone, selectedOrder.id, selectedOrder)} 
                            className="ds-btn ds-btn-sm" 
                            style={{ 
                              backgroundColor: '#25D366', 
                              color: '#fff', 
                              fontSize: '12.5px', 
                              fontWeight: 700, 
                              padding: '6px 14px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              borderRadius: '8px',
                              border: 'none',
                              cursor: 'pointer'
                            }}
                          >
                            <MessageCircle size={15} />
                            {selectedOrder.tracking_sent_at ? 'Reenviar seguimiento' : 'Enviar seguimiento'}
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
              {String(selectedOrder.delivery_type || '').toLowerCase() === 'domicilio' && (selectedOrder.delivery_provider_type || selectedOrder.delivery_user_id) && <div className="ds-card" style={{ padding: '20px', marginBottom: '24px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', gap: '8px', flexWrap: 'wrap' }}>
                  <h3 style={{ color: 'var(--ds-text-secondary)', fontSize: '13px', textTransform: 'uppercase', letterSpacing: '1px', margin: 0 }}>Logística de entrega</h3>
                  <button
                    type="button"
                    onClick={() => { setAssigningOrder(selectedOrder); setSelectedOrder(null); }}
                    className="ds-btn ds-btn-secondary ds-btn-sm"
                    style={{ fontSize: '12px', padding: '4px 10px' }}
                  >
                    <Truck size={13} /> Cambiar repartidor / empresa
                  </button>
                </div>
                {String(selectedOrder.delivery_provider_type || '').startsWith('external_') ? (
                  <div>
                    <div className="order-logistics-grid">
                      <div><span>Tipo de entrega</span><strong><Building2 size={15}/> Empresa externa</strong></div>
                      <div><span>Empresa</span><strong>{selectedOrder.external_company_name || 'Operador aliado'}</strong></div>
                      <div><span>Domiciliario</span><strong>{selectedOrder.external_driver_name || 'Pendiente de informar'}</strong></div>
                      <div><span>Teléfono</span><strong>{selectedOrder.external_driver_phone || 'No informado'}</strong></div>
                      <div><span>Placa / identificación</span><strong>{selectedOrder.external_vehicle_id || 'No informada'}</strong></div>
                      <div><span>ETA</span><strong>{selectedOrder.external_eta_minutes ? `${selectedOrder.external_eta_minutes} min` : 'No informado'}</strong></div>
                      <div><span>Domicilio cliente</span><strong>{formatCurrency(selectedOrder.delivery_fee || 0)}</strong></div>
                      <div><span>Costo externo</span><strong>{formatCurrency(selectedOrder.external_delivery_cost || 0)}</strong></div>
                      <div><span>Margen logístico</span><strong style={{ color: Number(selectedOrder.logistics_margin ?? ((selectedOrder.delivery_fee || 0) - (selectedOrder.external_delivery_cost || 0))) < 0 ? '#EF4444' : '#22C55E' }}>{formatCurrency(selectedOrder.logistics_margin ?? ((selectedOrder.delivery_fee || 0) - (selectedOrder.external_delivery_cost || 0)))}</strong></div>
                    </div>
                    {selectedOrder.external_delivery_notes && (
                      <div style={{ marginTop: '12px', padding: '10px 14px', backgroundColor: 'rgba(245, 158, 11, 0.08)', border: '1px dashed rgba(217, 119, 6, 0.35)', borderRadius: '8px' }}>
                        <div style={{ fontSize: '11px', textTransform: 'uppercase', fontWeight: '700', color: '#D97706', display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '4px' }}>
                          <FileText size={13} /> Observación logística
                        </div>
                        <div style={{ fontSize: '13px', color: 'var(--ds-text-primary)', whiteSpace: 'pre-wrap', lineHeight: '1.4' }}>
                          {selectedOrder.external_delivery_notes}
                        </div>
                      </div>
                    )}
                    {selectedOrder.external_driver_phone && <button type="button" disabled={sendingDriverId === selectedOrder.id} onClick={() => handleSendWhatsAppToDriver(selectedOrder)} className="ds-btn ds-btn-sm" style={{ backgroundColor: '#22C55E', color: '#fff', fontSize: '12px', padding: '5px 12px', marginTop: '10px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>{sendingDriverId === selectedOrder.id ? <><Loader2 size={13} className="animate-spin"/> Enviando…</> : <><MessageCircle size={14}/> Enviar datos al domiciliario por WhatsApp</>}</button>}
                  </div>
                ) : (
                  <div className="order-logistics-own">
                    <Truck size={20} color="var(--ds-primary)"/>
                    <div style={{ flex: 1 }}>
                      <strong>Domiciliario Distric House: {selectedOrder.delivery_driver_name || selectedOrder.driver_name || 'Asignado'}</strong>
                      {selectedOrder.delivery_driver_phone && <div style={{ fontSize: '13px', color: 'var(--ds-text-secondary)', marginTop: '2px' }}>Teléfono: {selectedOrder.delivery_driver_phone}</div>}
                      <small style={{ display: 'block', color: 'var(--ds-text-muted)', marginTop: '3px' }}>Entrega directa de Distric House (sin rastreo GPS).</small>
                      {selectedOrder.external_delivery_notes && (
                        <div style={{ marginTop: '8px', padding: '8px 12px', backgroundColor: 'rgba(245, 158, 11, 0.08)', border: '1px dashed rgba(217, 119, 6, 0.35)', borderRadius: '8px' }}>
                          <div style={{ fontSize: '11px', textTransform: 'uppercase', fontWeight: '700', color: '#D97706', display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '3px' }}>
                            <FileText size={12} /> Observación logística
                          </div>
                          <div style={{ fontSize: '13px', color: 'var(--ds-text-primary)', whiteSpace: 'pre-wrap' }}>
                            {selectedOrder.external_delivery_notes}
                          </div>
                        </div>
                      )}
                      {selectedOrder.delivery_driver_phone && <button type="button" disabled={sendingDriverId === selectedOrder.id} onClick={() => handleSendWhatsAppToDriver(selectedOrder)} className="ds-btn ds-btn-sm" style={{ backgroundColor: '#22C55E', color: '#fff', fontSize: '12px', padding: '5px 12px', marginTop: '8px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>{sendingDriverId === selectedOrder.id ? <><Loader2 size={13} className="animate-spin"/> Enviando…</> : <><MessageCircle size={14}/> Enviar datos al domiciliario por WhatsApp</>}</button>}
                    </div>
                  </div>
                )}
              </div>}
              <div className="ds-card" style={{ padding: '20px', marginBottom: '24px' }}>
                <h3 style={{ color: 'var(--ds-text-secondary)', fontSize: '13px', textTransform: 'uppercase', letterSpacing: '1px', margin: '0 0 12px 0' }}>Productos</h3>
                {(() => {
                  let items = [];
                  if (Array.isArray(selectedOrder.cart_json)) items = selectedOrder.cart_json;
                  else if (typeof selectedOrder.cart_json === 'string') {
                    try { items = JSON.parse(selectedOrder.cart_json || '[]'); } catch { items = []; }
                  }
                  return items.map((item, idx) => (
                    <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', borderBottom: idx < items.length - 1 ? '1px solid var(--ds-border)' : 'none', paddingBottom: '12px', marginBottom: '12px' }}>
                      <div>
                        <div style={{ color: 'var(--ds-text-primary)', fontWeight: '500' }}>{item.quantity || item.qty || 1}x {item.title || item.name}</div>
                        {item.notes && <div style={{ color: 'var(--ds-primary)', fontSize: '13px', marginTop: '4px' }}>Nota: {item.notes}</div>}
                      </div>
                      <div style={{ color: 'var(--ds-text-primary)', fontWeight: '600' }}>{formatCurrency((item.price || 0) * (item.quantity || item.qty || 1))}</div>
                    </div>
                  ));
                })()}
                {Number(selectedOrder.delivery_fee || 0) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px dashed var(--ds-border)', paddingTop: '10px', marginBottom: '8px', color: 'var(--ds-text-secondary)', fontSize: '14px' }}>
                    <span>Domicilio</span>
                    <strong style={{ color: '#F59E0B' }}>{formatCurrency(selectedOrder.delivery_fee)}</strong>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '2px solid var(--ds-border)', paddingTop: '12px', marginTop: '4px' }}>
                  <div style={{ color: 'var(--ds-text-primary)', fontWeight: '700', fontSize: '18px' }}>Total</div>
                  <div style={{ color: 'var(--ds-primary)', fontWeight: '800', fontSize: '18px' }}>{formatCurrency(selectedOrder.total)}</div>
                </div>
              </div>
              <div className="ds-card" style={{ padding: '20px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', gap: '8px', flexWrap: 'wrap' }}>
                  <h3 style={{ color: 'var(--ds-text-secondary)', fontSize: '13px', textTransform: 'uppercase', letterSpacing: '1px', margin: 0 }}>Pago y Caja</h3>
                  <button
                    type="button"
                    onClick={() => handleOpenQuickAdjust(selectedOrder, 'voucher')}
                    className="ds-btn ds-btn-secondary ds-btn-sm"
                    style={{ fontSize: '12px', padding: '5px 10px', fontWeight: '700' }}
                  >
                    <SlidersHorizontal size={13} /> Ajustar pago / domicilio
                  </button>
                </div>
                <div style={{ color: 'var(--ds-text-primary)', fontSize: '15px' }}>{getPaymentIcon(selectedOrder.payment_method)}</div>
                {String(selectedOrder.payment_method || '').toLowerCase().includes('efectivo') && Number(selectedOrder.change_required) > 0 && (
                  <div style={{ marginTop: '10px', padding: '9px 12px', borderRadius: '8px', backgroundColor: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.25)', color: '#059669', fontSize: '13px', fontWeight: '700' }}>
                    Paga con {formatCurrency(Number(selectedOrder.total || 0) + Number(selectedOrder.change_required))} · Cambio a devolver: {formatCurrency(selectedOrder.change_required)}
                  </div>
                )}
                {selectedOrder.voucher_reference ? (
                  <div style={{ marginTop: '10px', padding: '9px 12px', borderRadius: '8px', backgroundColor: 'rgba(139, 92, 246, 0.1)', border: '1px solid rgba(139, 92, 246, 0.28)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '13px', color: '#7C3AED', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <KeyRound size={14} /> Comprobante: {selectedOrder.voucher_reference}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleOpenQuickAdjust(selectedOrder, 'voucher')}
                      style={{ background: 'none', border: 'none', color: '#7C3AED', fontWeight: '700', fontSize: '12px', cursor: 'pointer', textDecoration: 'underline' }}
                    >
                      Editar
                    </button>
                  </div>
                ) : isTransferWithoutVoucher(selectedOrder) ? (
                  <div style={{ marginTop: '10px', padding: '10px 12px', borderRadius: '8px', backgroundColor: 'rgba(245, 158, 11, 0.12)', border: '1px dashed rgba(217, 119, 6, 0.5)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '12.5px', color: '#B45309', fontWeight: '700' }}>Sin número de comprobante registrado</span>
                    <button
                      type="button"
                      onClick={() => handleOpenQuickAdjust(selectedOrder, 'voucher')}
                      className="ds-btn ds-btn-sm"
                      style={{ backgroundColor: '#F59E0B', color: '#FFFFFF', border: 'none', fontWeight: '700', fontSize: '12px', padding: '4px 10px', borderRadius: '6px', cursor: 'pointer' }}
                    >
                      + Registrar comprobante
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
            <div className="ds-modal-footer" style={{ borderTop: '1px solid var(--ds-border)', backgroundColor: 'var(--ds-bg-elevated)' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '12px', width: '100%' }}>
                {selectedOrder.status === 'Nuevo' && <button disabled={updatingOrderId === selectedOrder.id} onClick={() => handlePrepareOrder(selectedOrder)} className="ds-btn ds-btn-full ds-btn-info" style={{ gridColumn: '1 / -1', backgroundColor: '#3B82F6' }}><Printer size={17}/> {updatingOrderId === selectedOrder.id ? 'Preparando…' : 'Preparar e imprimir cocina'}</button>}
                {selectedOrder.status === 'Pendiente Pago' && <button disabled={updatingOrderId === selectedOrder.id} onClick={() => handlePrepareOrder(selectedOrder)} className="ds-btn ds-btn-full ds-btn-info" style={{ gridColumn: '1 / -1', backgroundColor: '#3B82F6' }}><Printer size={17}/> {updatingOrderId === selectedOrder.id ? 'Confirmando…' : 'Pago confirmado: enviar a cocina'}</button>}
                {selectedOrder.status === 'En preparación' && <button disabled={updatingOrderId === selectedOrder.id} onClick={() => handleUpdateStatus(selectedOrder.id, 'Listo')} className="ds-btn ds-btn-full ds-btn-success" style={{ gridColumn: '1 / -1', backgroundColor: '#22C55E' }}><Package size={17}/> {updatingOrderId === selectedOrder.id ? 'Actualizando…' : 'Marcar listo para despacho'}</button>}
                {selectedOrder.status === 'Listo' && String(selectedOrder.delivery_type || '').toLowerCase() === 'domicilio' && (
                  selectedOrder.delivery_user_id ? (
                    <>
                      <button disabled={updatingOrderId === selectedOrder.id} onClick={() => handleUpdateStatus(selectedOrder.id, 'En camino')} className="ds-btn ds-btn-full ds-btn-success" style={{ gridColumn: '1 / -1', backgroundColor: '#22C55E' }}><Truck size={17}/> {updatingOrderId === selectedOrder.id ? 'Despachando…' : 'Despachar pedido (En reparto)'}</button>
                      <button type="button" onClick={() => { setAssigningOrder(selectedOrder); setSelectedOrder(null); }} className="ds-btn ds-btn-full ds-btn-secondary" style={{ gridColumn: '1 / -1' }}><Truck size={17}/> Cambiar domiciliario</button>
                    </>
                  ) : (
                    <button type="button" onClick={() => { setAssigningOrder(selectedOrder); setSelectedOrder(null); }} className="ds-btn ds-btn-full order-ready-action" style={{ gridColumn: '1 / -1', opacity: 1 }}><Truck size={17}/> Asignar entrega</button>
                  )
                )}
                {selectedOrder.status === 'Asignado externo' && <button disabled={updatingOrderId === selectedOrder.id} onClick={() => handleExternalTransition(selectedOrder, 'external-handoff')} className="ds-btn ds-btn-full ds-btn-info" style={{ gridColumn: '1 / -1' }}><Building2 size={17}/> Confirmar entrega al operador externo</button>}
                {selectedOrder.status === 'Entregado al operador externo' && <button disabled={updatingOrderId === selectedOrder.id} onClick={() => handleExternalTransition(selectedOrder, 'external-start')} className="ds-btn ds-btn-full order-delivery-action" style={{ gridColumn: '1 / -1' }}><Truck size={17}/> Confirmar que va en camino</button>}
                {selectedOrder.status === 'Listo' && String(selectedOrder.delivery_type || '').toLowerCase() !== 'domicilio' && <button disabled={updatingOrderId === selectedOrder.id} onClick={() => handleUpdateStatus(selectedOrder.id, 'Entregado')} className="ds-btn ds-btn-full ds-btn-success" style={{ gridColumn: '1 / -1', backgroundColor: '#22C55E' }}><CheckCircle size={17}/> Confirmar entrega en el local</button>}
                {selectedOrder.status === 'En camino' && (
                  <>
                    <button
                      disabled={updatingOrderId === selectedOrder.id}
                      onClick={() => String(selectedOrder.delivery_provider_type || '').startsWith('external_') ? confirmExternalCompletion(selectedOrder) : handleUpdateStatus(selectedOrder.id, 'Entregado')}
                      className="ds-btn ds-btn-full ds-btn-success"
                      style={{ gridColumn: '1 / -1', backgroundColor: '#22C55E' }}
                    >
                      <CheckCircle size={17}/> {updatingOrderId === selectedOrder.id ? 'Confirmando…' : 'Confirmar entrega del pedido'}
                    </button>
                    <button
                      type="button"
                      onClick={() => { setAssigningOrder(selectedOrder); setSelectedOrder(null); }}
                      className="ds-btn ds-btn-full ds-btn-secondary"
                      style={{ gridColumn: '1 / -1' }}
                    >
                      <Truck size={17}/> Reasignar domiciliario / empresa
                    </button>
                  </>
                )}
                {selectedOrder.status === 'Entregado' && (
                  <>
                    <div style={{ gridColumn: '1 / -1', padding: '12px', borderRadius: '10px', backgroundColor: 'rgba(34,197,94,.12)', color: '#22C55E', textAlign: 'center', fontWeight: 800 }}>
                      <CheckCircle size={17} style={{ verticalAlign: 'middle', marginRight: '7px' }}/> Entregado{getDeliveryDurationText(selectedOrder) ? ` en ${getDeliveryDurationText(selectedOrder)}` : ''}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenQuickAdjust(selectedOrder, 'general')}
                      className="ds-btn ds-btn-full ds-btn-secondary"
                      style={{ gridColumn: String(selectedOrder.delivery_type || '').toLowerCase() === 'domicilio' ? 'auto' : '1 / -1' }}
                    >
                      <SlidersHorizontal size={16} /> Ajustar pago / domicilio
                    </button>
                    {String(selectedOrder.delivery_type || '').toLowerCase() === 'domicilio' && (
                      <button
                        type="button"
                        onClick={() => { setAssigningOrder(selectedOrder); setSelectedOrder(null); }}
                        className="ds-btn ds-btn-full ds-btn-secondary"
                      >
                        <Truck size={16} /> Cambiar domiciliario
                      </button>
                    )}
                  </>
                )}
                {!['Pendiente Pago', 'Entregado', 'Completado', 'Cancelado', 'En camino', 'Asignado externo', 'Entregado al operador externo'].includes(selectedOrder.status) && <button disabled={updatingOrderId === selectedOrder.id} onClick={() => handleUpdateStatus(selectedOrder.id, 'Pendiente Pago')} className="ds-btn ds-btn-full" style={{ backgroundColor: '#8B5CF6', color: '#FFFFFF' }}>Marcar pago pendiente</button>}
                {!['Entregado', 'Completado', 'Cancelado'].includes(selectedOrder.status) && <button disabled={updatingOrderId === selectedOrder.id} onClick={() => handleUpdateStatus(selectedOrder.id, 'Cancelado')} className="ds-btn ds-btn-full ds-btn-danger">Cancelar pedido</button>}
              </div>
            </div>
          </div>
        </div>
      )}
      {quickAdjustTarget?.order && (
        <OrderQuickAdjustModal
          order={quickAdjustTarget.order}
          initialFocus={quickAdjustTarget.focus}
          onClose={() => setQuickAdjustTarget(null)}
          onSaved={handleQuickAdjustedOrder}
        />
      )}
      {assigningOrder && <DeliveryAssignmentModal
        order={assigningOrder}
        onClose={() => setAssigningOrder(null)}
        onSuccess={(updatedOrder, toastMsg) => {
          setAssigningOrder(null);
          fetchOrders();
          if (toastMsg) {
            setToastMessage(toastMsg);
            setTimeout(() => setToastMessage(null), 3500);
          }
        }}
      />}
      {showDriverReportModal && (
        <DriverSettlementModal
          isOpen={showDriverReportModal}
          onClose={() => setShowDriverReportModal(false)}
          orders={orders}
          activeDate={filterDate || colombiaDateKey()}
        />
      )}
      {toastMessage && (
        <div style={{
          position: 'fixed',
          bottom: '28px',
          right: '28px',
          backgroundColor: '#10B981',
          color: '#ffffff',
          padding: '12px 22px',
          borderRadius: '12px',
          boxShadow: '0 8px 24px rgba(0,0,0,0.22)',
          fontWeight: '700',
          fontSize: '14px',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          zIndex: 99999
        }}>
          <CheckCircle size={19} /> {toastMessage}
        </div>
      )}
    </div>
  );
}
