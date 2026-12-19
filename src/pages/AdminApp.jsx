import React, { useState, useEffect, useRef } from 'react';
import { API_URL } from '../config/api';
import { authFetch, readApiJson } from '../utils/http';
import { optimizeImageFile } from '../utils/imageOptimizer';
import { formatCurrency } from '../utils/formatters';
import CopMoneyInput from '../components/CopMoneyInput';
import {
  Smartphone, Save, RefreshCw, AlertCircle, CheckCircle, Upload, Eye,
  Sliders, Palette, ShoppingBag, Download, QrCode, ExternalLink, Sparkles,
  Phone, ShieldCheck, ShieldAlert, Store, Clock, DollarSign, Wallet, Banknote,
  RotateCcw, Megaphone, Check, Copy, Flame, Bell, Trash2, Plus, Send, ChevronRight, Image as ImageIcon,
  Ticket, Tag, Edit2, Film, ChefHat, X
} from 'lucide-react';
import AdminStoriesPanel from '../components/AdminStoriesPanel.jsx';
import AdminModoChefPanel from '../components/AdminModoChefPanel.jsx';

export default function AdminApp() {
  const [activeTab, setActiveTab] = useState('general');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState({ text: '', type: '' });
  const [metrics, setMetrics] = useState({ total_orders: 0, total_revenue: 0, total_customers: 0 });
  const [copiedLink, setCopiedLink] = useState(false);
  const [previewMode, setPreviewMode] = useState('home'); // 'home' | 'maintenance'

  // App Banners state
  const [appBanners, setAppBanners] = useState([]);
  const [catalogProducts, setCatalogProducts] = useState([]);
  const [bannerInterval, setBannerInterval] = useState(4);
  const [editingBannerId, setEditingBannerId] = useState(null);
  const bannerFormRef = useRef(null);
  const bannerImageFileRef = useRef(null);
  const [newBanner, setNewBanner] = useState({
    title: '',
    tag: 'PROMO APP',
    image_url: '',
    cta_link: '',
    body: '',
    is_active: true,
    priority: 0,
    popup_style: '',
    display_order: 1
  });
  const [creatingBanner, setCreatingBanner] = useState(false);
  const [bannerNotice, setBannerNotice] = useState({ text: '', type: '' });

  // Splash Ad state (Ventana de Anuncio Inicial para Android e iOS)
  const [splashAd, setSplashAd] = useState({
    id: null,
    title: 'Promo Exclusiva App',
    image_url: '',
    is_active: false,
    duration: 3,
    cta_url: ''
  });
  const [savingSplashAd, setSavingSplashAd] = useState(false);
  const splashFileInputRef = useRef(null);

  // Cupones de la App Móvil state
  const [coupons, setCoupons] = useState([]);
  const [loadingCoupons, setLoadingCoupons] = useState(false);
  const [couponModalOpen, setCouponModalOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState(null);
  const [savingCoupon, setSavingCoupon] = useState(false);
  const [couponForm, setCouponForm] = useState({
    code: '',
    title: '',
    description: '',
    discount_type: 'free_delivery',
    discount_value: 0,
    min_order_total: 0,
    max_uses_per_customer: 1,
    is_active: true,
    expires_at: ''
  });

  // Push Notifications state
  const [pushStats, setPushStats] = useState({ total: 0, customers: 0 });
  const [pushForm, setPushForm] = useState({
    title: '',
    message: '',
    url: '/'
  });
  const [sendingPush, setSendingPush] = useState(false);

  // Settings state
  const [settings, setSettings] = useState({
    // App specific
    app_name: 'Distric House',
    app_page_title: 'Distric House App',
    app_hero_title: 'Tus hamburguesas favoritas a un toque',
    app_hero_subtitle: 'Pide en segundos con entrega rápida y seguimiento en vivo.',
    app_logo: '',
    app_primary_color: '#B30401',
    app_background_color: '#0D0D0F',
    app_surface_color: '#1C1C22',
    app_text_color: '#FFFFFF',
    app_font_family: 'modern',
    app_card_style: 'rounded',
    app_is_active: true,
    app_banner_interval: 4,
    app_maintenance_message: 'Estamos realizando mejoras en nuestra app. Vuelve a intentar en unos minutos.',
    app_min_order: 0,
    app_delivery_cost: '',
    app_min_version: '1.0.0',
    app_current_version: '1.0.0',
    app_download_url: '',
    app_support_phone: '',
    app_show_chef_3d: true,
    app_welcome_discount_enabled: false,
    app_welcome_discount_text: '',
    app_allow_cash: true,
    app_allow_nequi: true,
    app_allow_transfer: true,

    // Shared / fallback settings
    logo: '',
    restaurant_name: 'Distric House',
    delivery_cost: 6000,
    whatsapp_number: '',
    nequi_number: '',
    bancolombia_number: ''
  });

  const fileInputRef = useRef(null);

  // 1. Cargar configuración y métricas
  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      // Configuración general y de la app
      const resSettings = await authFetch(`${API_URL}/admin/settings`);
      const dataSettings = await readApiJson(resSettings);
      if (dataSettings.status === 'ok') {
        setSettings(prev => ({
          ...prev,
          ...dataSettings.settings,
          app_name: dataSettings.settings.app_name || 'Distric House',
          app_primary_color: dataSettings.settings.app_primary_color || '#B30401',
          app_background_color: dataSettings.settings.app_background_color || '#0D0D0F',
          app_surface_color: dataSettings.settings.app_surface_color || '#1C1C22',
          app_text_color: dataSettings.settings.app_text_color || '#FFFFFF',
        }));
      }

      // Métricas de uso de la App
      const resMetrics = await authFetch(`${API_URL}/admin/app/metrics`);
      const dataMetrics = await readApiJson(resMetrics);
      if (dataMetrics.status === 'ok' && dataMetrics.metrics) {
        setMetrics(dataMetrics.metrics);
      }

      // Cargar Banners específicos de la APP
      const resBanners = await authFetch(`${API_URL}/admin/app-banners`);
      const dataBanners = await readApiJson(resBanners);
      if (dataBanners.status === 'ok') {
        setAppBanners(dataBanners.banners || []);
        if (dataBanners.interval) {
          setBannerInterval(dataBanners.interval);
        }
      }

      // Cargar productos activos para vincular un banner directo a "Agregar al carrito"
      try {
        const resInit = await fetch(`${API_URL}/init`);
        const dataInit = await resInit.json();
        if (dataInit.status === 'ok' && Array.isArray(dataInit.products)) {
          setCatalogProducts(
            dataInit.products.filter((p) => String(p.status || 'Activo').toLowerCase() !== 'inactivo')
          );
        }
      } catch (_) {}

      // Cargar Ventana de Anuncio Inicial (Splash Ad) de la APP
      try {
        const resSplash = await authFetch(`${API_URL}/admin/app-splash-ad`);
        const dataSplash = await readApiJson(resSplash);
        if (dataSplash.status === 'ok' && dataSplash.splashAd) {
          setSplashAd({
            id: dataSplash.splashAd.id,
            title: dataSplash.splashAd.title || '',
            image_url: dataSplash.splashAd.image_url || '',
            is_active: Boolean(dataSplash.splashAd.is_active),
            duration: dataSplash.splashAd.duration || 3,
            cta_url: dataSplash.splashAd.cta_url || ''
          });
        }
      } catch (_) {}

      // Cargar conteo de suscriptores Push
      const resPush = await authFetch(`${API_URL}/admin/push/subscriptions/count`);
      const dataPush = await readApiJson(resPush);
      if (dataPush.status === 'ok') {
        setPushStats(dataPush);
      }

      // Cargar cupones de la app móvil
      fetchCoupons();
    } catch (err) {
      console.error('Error cargando configuración de la app:', err);
      setStatusMessage({ text: err.message || 'Error al conectar con el servidor', type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (field, value) => {
    setSettings(prev => ({ ...prev, [field]: value }));
  };

  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      setStatusMessage({ text: 'El logo no debe superar los 8 MB', type: 'error' });
      return;
    }
    try {
      const optimized = await optimizeImageFile(file, { maxWidth: 600, maxHeight: 600, quality: 0.85 });
      handleChange('app_logo', optimized);
      setStatusMessage({ text: 'Logo optimizado y cargado. Haz clic en Guardar Cambios para aplicar.', type: 'info' });
    } catch (err) {
      setStatusMessage({ text: err.message || 'No se pudo procesar el logo.', type: 'error' });
    } finally {
      e.target.value = '';
    }
  };

  const handleResetColors = () => {
    setSettings(prev => ({
      ...prev,
      app_primary_color: '#B30401',
      app_background_color: '#0D0D0F',
      app_surface_color: '#1C1C22',
      app_text_color: '#FFFFFF'
    }));
    setStatusMessage({ text: 'Colores oficiales de la marca restaurados. Recuerda guardar.', type: 'info' });
  };

  const handleSave = async (e) => {
    if (e) e.preventDefault();
    setSaving(true);
    setStatusMessage({ text: '', type: '' });

    try {
      // Si el usuario tiene un banner en edición o con imagen cargada en el formulario de banners, guardarlo también
      let bannerSavedToo = false;
      if (editingBannerId !== null || String(newBanner.image_url || '').trim()) {
        bannerSavedToo = await saveAppBannerData({ silentIfEmpty: true });
      }

      const payload = { ...settings };
      delete payload.id;
      delete payload.updated_at;

      // Normalizar enteros
      if (payload.app_min_order !== '') payload.app_min_order = parseInt(payload.app_min_order || 0, 10);
      if (payload.app_delivery_cost !== '' && payload.app_delivery_cost != null) {
        payload.app_delivery_cost = parseInt(payload.app_delivery_cost, 10);
      } else {
        payload.app_delivery_cost = null;
      }

      const res = await authFetch(`${API_URL}/admin/settings`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload)
      });

      const data = await readApiJson(res);
      if (res.ok && data.status === 'ok') {
        const msg = bannerSavedToo
          ? '¡Banner promocional y configuración de la APP guardados exitosamente!'
          : '¡Configuración de la APP guardada exitosamente!';
        setStatusMessage({ text: msg, type: 'success' });
        if (data.settings) {
          setSettings(prev => ({ ...prev, ...data.settings }));
        }
      } else {
        setStatusMessage({ text: data.error || 'Error al guardar la configuración', type: 'error' });
      }
    } catch (err) {
      setStatusMessage({ text: `Error: ${err.message}`, type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleCopyLink = () => {
    const url = settings.app_download_url || `${window.location.origin.replace(':3000', ':5173')}`;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  // Gestión de Banners de la APP (Crear y Editar)
  const resetBannerForm = () => {
    setEditingBannerId(null);
    setNewBanner({
      title: '',
      tag: 'PROMO APP',
      image_url: '',
      cta_link: '',
      body: '',
      is_active: true,
      priority: 0,
      popup_style: '',
      display_order: 1
    });
  };

  const handleStartEditBanner = (banner) => {
    setEditingBannerId(banner.id);
    setBannerNotice({
      text: `Editando el banner "${banner.title || `#${banner.id}`}". Modifica los campos y pulsa "Guardar Cambios del Banner".`,
      type: 'info'
    });
    setNewBanner({
      title: banner.title || '',
      tag: banner.tag || banner.cta_label || 'PROMO APP',
      image_url: banner.image_url || '',
      cta_link: banner.cta_link || banner.cta_url || '',
      body: banner.body || '',
      is_active: banner.is_active !== false,
      priority: Number(banner.priority) || 0,
      popup_style: banner.popup_style || `app_banner_interval_${bannerInterval}`,
      display_order: 1
    });
    setTimeout(() => {
      bannerFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  };

  const handleBannerImageFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 12 * 1024 * 1024) {
      const msg = 'La imagen del banner no debe superar los 12 MB';
      setBannerNotice({ text: msg, type: 'error' });
      setStatusMessage({ text: msg, type: 'error' });
      e.target.value = '';
      return;
    }
    try {
      setBannerNotice({ text: 'Optimizando imagen del banner...', type: 'info' });
      const optimizedDataUrl = await optimizeImageFile(file, {
        maxWidth: 1280,
        maxHeight: 800,
        quality: 0.82,
      });
      setNewBanner((prev) => ({ ...prev, image_url: String(optimizedDataUrl || '') }));
      setBannerNotice({
        text: editingBannerId
          ? 'Nueva imagen lista. Pulsa "Guardar Cambios del Banner" para aplicar.'
          : 'Imagen cargada y optimizada. Pulsa "Agregar Banner" para publicar.',
        type: 'info'
      });
    } catch (err) {
      const msg = err.message || 'No se pudo procesar la imagen seleccionada.';
      setBannerNotice({ text: msg, type: 'error' });
      setStatusMessage({ text: msg, type: 'error' });
    } finally {
      e.target.value = '';
    }
  };

  const normalizeBannerLink = (raw) => {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('/') || /^https:\/\//i.test(trimmed)) return trimmed;
    return `/${trimmed}`;
  };

  const saveAppBannerData = async ({ silentIfEmpty = false } = {}) => {
    const cleanImage = String(newBanner.image_url || '').trim();
    const cleanTitle = String(newBanner.title || '').trim();

    if (!cleanImage) {
      if (silentIfEmpty) return false;
      const msg = 'Por favor sube una imagen o pega la URL de la imagen del banner.';
      setBannerNotice({ text: msg, type: 'error' });
      setStatusMessage({ text: msg, type: 'error' });
      return false;
    }

    setCreatingBanner(true);
    setBannerNotice({ text: '', type: '' });
    const safeCtaLink = normalizeBannerLink(newBanner.cta_link);
    const matchedProduct = safeCtaLink.startsWith('/producto/')
      ? catalogProducts.find((p) => String(p.id) === safeCtaLink.replace(/^\/producto\//, ''))
      : null;
    const effectiveTitle = cleanTitle || matchedProduct?.title || 'Promo Especial Distric House';
    const effectiveTag = String(newBanner.tag || 'PROMO APP').trim().slice(0, 80) || 'PROMO APP';

    try {
      const isEditing = editingBannerId !== null;
      const endpoint = isEditing
        ? `${API_URL}/admin/announcements/${editingBannerId}`
        : `${API_URL}/admin/app-banners`;
      const method = isEditing ? 'PUT' : 'POST';
      const payload = isEditing
        ? {
            title: effectiveTitle,
            body: newBanner.body || '',
            image_url: cleanImage,
            cta_label: effectiveTag,
            cta_url: safeCtaLink,
            campaign_type: 'banner',
            popup_style: newBanner.popup_style && newBanner.popup_style.startsWith('app_banner')
              ? newBanner.popup_style
              : `app_banner_interval_${bannerInterval}`,
            audience: 'all',
            priority: Math.max(0, Math.min(100, Number(newBanner.priority) || 0)),
            is_active: Boolean(newBanner.is_active),
          }
        : {
            ...newBanner,
            title: effectiveTitle,
            tag: effectiveTag,
            cta_label: effectiveTag,
            image_url: cleanImage,
            cta_link: safeCtaLink,
            cta_url: safeCtaLink,
            priority: Math.max(0, Math.min(100, Number(newBanner.priority) || 0)),
            slide_interval: bannerInterval,
          };

      const res = await authFetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload)
      });
      const data = await readApiJson(res);
      if (res.ok && data.status === 'ok') {
        const okMsg = isEditing
          ? '¡Cambios del banner guardados exitosamente!'
          : '¡Nuevo banner promocional agregado exitosamente!';
        setBannerNotice({ text: okMsg, type: 'success' });
        setStatusMessage({ text: okMsg, type: 'success' });
        resetBannerForm();
        const resB = await authFetch(`${API_URL}/admin/app-banners`);
        const dataB = await readApiJson(resB);
        if (dataB.status === 'ok') setAppBanners(dataB.banners || []);
        return true;
      }
      const errMsg = data.error || 'Error al guardar el banner';
      setBannerNotice({ text: errMsg, type: 'error' });
      setStatusMessage({ text: errMsg, type: 'error' });
      return false;
    } catch (err) {
      const errMsg = `No se pudo guardar el banner: ${err.message}`;
      setBannerNotice({ text: errMsg, type: 'error' });
      setStatusMessage({ text: errMsg, type: 'error' });
      return false;
    } finally {
      setCreatingBanner(false);
    }
  };

  const handleCreateAppBanner = async (e) => {
    if (e) e.preventDefault();
    await saveAppBannerData();
  };

  const handleLinkBannerProduct = async (banner, productId) => {
    const nextUrl = productId ? `/producto/${productId}` : '';
    try {
      const res = await authFetch(`${API_URL}/admin/announcements/${banner.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          title: banner.title || 'Promo Especial Distric House',
          body: banner.body || '',
          image_url: banner.image_url || '',
          cta_label: (banner.tag || banner.cta_label || 'PROMO APP').slice(0, 80),
          cta_url: nextUrl,
          campaign_type: 'banner',
          popup_style: banner.popup_style || `app_banner_interval_${bannerInterval}`,
          audience: 'all',
          priority: Math.max(0, Math.min(100, Number(banner.priority) || 0)),
          is_active: Boolean(banner.is_active),
        })
      });
      const data = await readApiJson(res);
      if (res.ok && data.status === 'ok') {
        setAppBanners((prev) => prev.map((b) => (b.id === banner.id ? { ...b, cta_link: nextUrl, cta_url: nextUrl } : b)));
        const okMsg = 'Producto vinculado al banner exitosamente.';
        setBannerNotice({ text: okMsg, type: 'success' });
        setStatusMessage({ text: okMsg, type: 'success' });
      } else {
        const errMsg = data.error || 'No se pudo actualizar el producto del banner';
        setBannerNotice({ text: errMsg, type: 'error' });
        setStatusMessage({ text: errMsg, type: 'error' });
      }
    } catch (err) {
      const errMsg = `Error: ${err.message}`;
      setBannerNotice({ text: errMsg, type: 'error' });
      setStatusMessage({ text: errMsg, type: 'error' });
    }
  };

  const handleToggleBanner = async (id) => {
    try {
      const res = await authFetch(`${API_URL}/admin/announcements/${id}/toggle`, {
        method: 'PATCH',
      });
      const data = await readApiJson(res);
      if (res.ok && data.status === 'ok') {
        setAppBanners(prev => prev.map(b => b.id === id ? { ...b, is_active: data.announcement.is_active } : b));
        setBannerNotice({
          text: data.announcement.is_active ? 'Banner activado.' : 'Banner desactivado.',
          type: 'success'
        });
      }
    } catch (err) {
      console.error('Error toggling banner:', err);
      setBannerNotice({ text: `Error al cambiar estado: ${err.message}`, type: 'error' });
    }
  };

  const handleDeleteBanner = async (id) => {
    if (!window.confirm('¿Seguro que deseas eliminar este banner de la APP?')) return;
    try {
      const res = await authFetch(`${API_URL}/admin/announcements/${id}`, {
        method: 'DELETE',
      });
      const data = await readApiJson(res);
      if (res.ok && data.status === 'ok') {
        if (editingBannerId === id) resetBannerForm();
        setAppBanners(prev => prev.filter(b => b.id !== id));
        setBannerNotice({ text: 'Banner eliminado de la APP.', type: 'info' });
        setStatusMessage({ text: 'Banner eliminado de la APP.', type: 'info' });
      }
    } catch (err) {
      console.error('Error deleting banner:', err);
      setBannerNotice({ text: `Error al eliminar: ${err.message}`, type: 'error' });
    }
  };

  const handleSaveSplashAd = async (e) => {
    if (e) e.preventDefault();
    setSavingSplashAd(true);
    setStatusMessage({ text: '', type: '' });
    try {
      const res = await authFetch(`${API_URL}/admin/app-splash-ad`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(splashAd)
      });
      const data = await readApiJson(res);
      if (res.ok && data.status === 'ok' && data.splashAd) {
        setSplashAd(prev => ({
          ...prev,
          id: data.splashAd.id,
          image_url: data.splashAd.image_url,
          is_active: data.splashAd.is_active,
          duration: data.splashAd.duration || prev.duration
        }));
        setStatusMessage({ text: '¡Ventana de Anuncio Inicial guardada exitosamente!', type: 'success' });
      } else {
        setStatusMessage({ text: data.error || 'Error al guardar la ventana de anuncio', type: 'error' });
      }
    } catch (err) {
      console.error(err);
      setStatusMessage({ text: err.message || 'Error de conexión al guardar el anuncio de inicio', type: 'error' });
    } finally {
      setSavingSplashAd(false);
    }
  };

  const handleSplashImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 12 * 1024 * 1024) {
      setStatusMessage({ text: 'La imagen del anuncio no debe superar 12 MB', type: 'error' });
      e.target.value = '';
      return;
    }
    try {
      const optimized = await optimizeImageFile(file, { maxWidth: 1080, maxHeight: 1600, quality: 0.82 });
      setSplashAd(prev => ({ ...prev, image_url: optimized }));
      setStatusMessage({ text: 'Imagen de anuncio optimizada y cargada. Recuerda hacer clic en "Guardar Ventana de Anuncio".', type: 'info' });
    } catch (err) {
      setStatusMessage({ text: err.message || 'No se pudo procesar la imagen.', type: 'error' });
    } finally {
      e.target.value = '';
    }
  };

  const handleSendPush = async (e) => {
    e.preventDefault();
    if (!pushForm.title || !pushForm.message) {
      setStatusMessage({ text: 'Título y mensaje son obligatorios', type: 'error' });
      return;
    }
    setSendingPush(true);
    try {
      const res = await authFetch(`${API_URL}/admin/push/send`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(pushForm)
      });
      const data = await readApiJson(res);
      if (res.ok && data.status === 'ok') {
        setStatusMessage({ text: `¡Notificación enviada con éxito a ${data.sent || 0} dispositivos!`, type: 'success' });
        setPushForm({ title: '', message: '', url: '/' });
      } else {
        setStatusMessage({ text: data.error || 'Error al enviar notificación', type: 'error' });
      }
    } catch (err) {
      setStatusMessage({ text: `Error: ${err.message}`, type: 'error' });
    } finally {
      setSendingPush(false);
    }
  };

  // Cupones de la App Móvil handlers
  const fetchCoupons = async () => {
    try {
      setLoadingCoupons(true);
      const res = await authFetch(`${API_URL}/admin/coupons`);
      const data = await readApiJson(res);
      if (data.status === 'ok') {
        setCoupons(data.coupons || []);
      }
    } catch (err) {
      console.error('Error cargando cupones:', err);
    } finally {
      setLoadingCoupons(false);
    }
  };

  const handleOpenCreateCoupon = () => {
    setEditingCoupon(null);
    setCouponForm({
      code: '',
      title: '',
      description: '',
      discount_type: 'free_delivery',
      discount_value: 0,
      min_order_total: 0,
      max_uses_per_customer: 1,
      is_active: true,
      expires_at: ''
    });
    setCouponModalOpen(true);
  };

  const handleOpenEditCoupon = (coupon) => {
    setEditingCoupon(coupon);
    setCouponForm({
      code: coupon.code,
      title: coupon.title,
      description: coupon.description || '',
      discount_type: coupon.discount_type,
      discount_value: coupon.discount_value || 0,
      min_order_total: coupon.min_order_total || 0,
      max_uses_per_customer: coupon.max_uses_per_customer || 1,
      is_active: coupon.is_active,
      expires_at: coupon.expires_at ? coupon.expires_at.slice(0, 10) : ''
    });
    setCouponModalOpen(true);
  };

  const handleSaveCoupon = async (e) => {
    if (e) e.preventDefault();
    if (!couponForm.code.trim() || !couponForm.title.trim()) {
      setStatusMessage({ text: 'El código y el título del cupón son obligatorios', type: 'error' });
      return;
    }
    setSavingCoupon(true);
    try {
      const url = editingCoupon 
        ? `${API_URL}/admin/coupons/${editingCoupon.id}` 
        : `${API_URL}/admin/coupons`;
      const method = editingCoupon ? 'PUT' : 'POST';

      const res = await authFetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(couponForm)
      });
      const data = await readApiJson(res);
      if (res.ok && data.status === 'ok') {
        setCouponModalOpen(false);
        fetchCoupons();
        setStatusMessage({ 
          text: editingCoupon ? 'Cupón actualizado correctamente.' : '¡Cupón creado exitosamente!', 
          type: 'success' 
        });
      } else {
        setStatusMessage({ text: data.error || 'No se pudo guardar el cupón', type: 'error' });
      }
    } catch (err) {
      console.error('Error guardando cupón:', err);
      setStatusMessage({ text: err.message || 'Error de red al guardar el cupón', type: 'error' });
    } finally {
      setSavingCoupon(false);
    }
  };

  const handleToggleCoupon = async (id) => {
    try {
      const res = await authFetch(`${API_URL}/admin/coupons/${id}/toggle`, {
        method: 'PATCH',
      });
      const data = await readApiJson(res);
      if (res.ok && data.status === 'ok') {
        setCoupons(prev => prev.map(c => c.id === id ? { ...c, is_active: data.coupon.is_active } : c));
      }
    } catch (err) {
      console.error('Error toggling coupon:', err);
    }
  };

  const handleDeleteCoupon = async (id, code) => {
    if (!window.confirm(`¿Seguro que deseas eliminar el cupón "${code}"?`)) return;
    try {
      const res = await authFetch(`${API_URL}/admin/coupons/${id}`, {
        method: 'DELETE',
      });
      const data = await readApiJson(res);
      if (res.ok && data.status === 'ok') {
        setCoupons(prev => prev.filter(c => c.id !== id));
        setStatusMessage({ text: `Cupón ${code} eliminado con éxito.`, type: 'info' });
      } else {
        setStatusMessage({ text: data.error || 'No se pudo eliminar el cupón.', type: 'error' });
      }
    } catch (err) {
      console.error('Error deleting coupon:', err);
    }
  };

  // Keyboard shortcut Ctrl + S
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        handleSave();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [settings, newBanner, editingBannerId]);

  if (loading) {
    return (
      <div className="ds-loader-container">
        <div className="ds-loader" />
        <p style={{ marginTop: '16px', color: 'var(--ds-text-secondary)', fontWeight: 600 }}>Cargando configuración de la APP…</p>
      </div>
    );
  }

  const appLogoUrl = settings.app_logo || settings.logo || '';
  const qrTargetUrl = settings.app_download_url || window.location.origin;

  return (
    <div className="ds-page" style={{ paddingBottom: '60px' }}>
      {/* Header del Módulo */}
      <div className="ds-page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <span className="ds-badge" style={{ backgroundColor: 'rgba(37, 99, 235, 0.15)', color: '#2563EB', fontWeight: 700 }}>
              📱 App Móvil & PWA
            </span>
            <span className={`ds-badge ${settings.app_is_active ? 'ds-badge-success' : 'ds-badge-danger'}`}>
              {settings.app_is_active ? '🟢 Servicio Activo' : '🔴 En Mantenimiento'}
            </span>
          </div>
          <h1 className="ds-page-title" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Smartphone size={28} color="#2563EB" /> Configuración de la APP
          </h1>
          <p className="ds-page-subtitle">
            Controla la marca, apariencia visual, promociones, reglas de pedido y distribución de la aplicación para clientes.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            type="button"
            className="ds-btn ds-btn-secondary"
            onClick={fetchData}
            title="Recargar datos desde el servidor"
          >
            <RefreshCw size={16} /> Recargar
          </button>
          <button
            type="button"
            className="ds-btn ds-btn-primary"
            onClick={handleSave}
            disabled={saving}
            style={{ minWidth: '160px' }}
          >
            {saving ? <div className="ds-loader-sm" /> : <Save size={16} />}
            <span>{saving ? 'Guardando…' : 'Guardar Cambios'}</span>
          </button>
        </div>
      </div>

      {/* Banner de Feedback */}
      {statusMessage.text && (
        <div
          className={`ds-banner ${statusMessage.type === 'success' ? 'ds-banner-success' : statusMessage.type === 'error' ? 'ds-banner-danger' : 'ds-banner-info'}`}
          style={{ marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '10px', padding: '12px 16px', borderRadius: '10px' }}
        >
          {statusMessage.type === 'success' ? <CheckCircle size={20} /> : statusMessage.type === 'error' ? <AlertCircle size={20} /> : <Sparkles size={20} />}
          <span style={{ fontWeight: 600 }}>{statusMessage.text}</span>
        </div>
      )}

      {/* Métricas en Vivo de la APP */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '16px', marginBottom: '24px' }}>
        <div className="ds-card" style={{ padding: '18px 20px', display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '48px', height: '48px', borderRadius: '12px', backgroundColor: 'rgba(37, 99, 235, 0.12)', color: '#2563EB', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <ShoppingBag size={24} />
          </div>
          <div>
            <div style={{ fontSize: '13px', color: 'var(--ds-text-secondary)', fontWeight: 600 }}>Pedidos por la APP</div>
            <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--ds-text-primary)' }}>{metrics.total_orders || 0}</div>
          </div>
        </div>

        <div className="ds-card" style={{ padding: '18px 20px', display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '48px', height: '48px', borderRadius: '12px', backgroundColor: 'rgba(16, 185, 129, 0.12)', color: '#10B981', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <DollarSign size={24} />
          </div>
          <div>
            <div style={{ fontSize: '13px', color: 'var(--ds-text-secondary)', fontWeight: 600 }}>Ventas Totales APP</div>
            <div style={{ fontSize: '24px', fontWeight: 800, color: '#10B981' }}>
              {formatCurrency(metrics.total_revenue)}
            </div>
          </div>
        </div>

        <div className="ds-card" style={{ padding: '18px 20px', display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '48px', height: '48px', borderRadius: '12px', backgroundColor: 'rgba(245, 158, 11, 0.12)', color: '#F59E0B', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Phone size={24} />
          </div>
          <div>
            <div style={{ fontSize: '13px', color: 'var(--ds-text-secondary)', fontWeight: 600 }}>Clientes Móviles</div>
            <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--ds-text-primary)' }}>{metrics.total_customers || 0}</div>
          </div>
        </div>

        <div className="ds-card" style={{ padding: '18px 20px', display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '48px', height: '48px', borderRadius: '12px', backgroundColor: 'rgba(139, 92, 246, 0.12)', color: '#8B5CF6', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Download size={24} />
          </div>
          <div>
            <div style={{ fontSize: '13px', color: 'var(--ds-text-secondary)', fontWeight: 600 }}>Versión de la App</div>
            <div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--ds-text-primary)' }}>v{settings.app_current_version || '1.0.0'}</div>
          </div>
        </div>
      </div>

      {/* Contenedor Principal: Tabs de Configuración + Simulador de Celular */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 340px', gap: '24px', alignItems: 'start' }}>
        
        {/* Columna Izquierda: Pestañas y Formularios */}
        <div>
          {/* Navegación por Pestañas */}
          <div className="ds-tabs" style={{ marginBottom: '20px' }}>
            {[
              { id: 'general', label: 'General & Estado', icon: <Sliders size={16} /> },
              { id: 'apariencia', label: 'Marca & Apariencia', icon: <Palette size={16} /> },
              { id: 'pedidos', label: 'Pedidos & Pagos', icon: <ShoppingBag size={16} /> },
              { id: 'distribucion', label: 'Descarga & APK', icon: <Download size={16} /> },
              { id: 'banners', label: 'Anuncios & Banners', icon: <Megaphone size={16} /> },
              { id: 'cupones', label: 'Cupones & Promos', icon: <Ticket size={16} /> },
              { id: 'push', label: 'Notificaciones Push', icon: <Bell size={16} /> },
              { id: 'historias', label: 'Historias (24h)', icon: <Film size={16} /> },
              { id: 'modo-chef', label: 'Modo Chef (3D)', icon: <ChefHat size={16} /> },
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`ds-tab ${activeTab === tab.id ? 'active' : ''}`}
                style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          {/* TAB 1: GENERAL & ESTADO */}
          {activeTab === 'general' && (
            <div className="ds-card" style={{ padding: '24px' }}>
              <div className="ds-card-header" style={{ marginBottom: '20px' }}>
                <div>
                  <h2 className="ds-card-title">Estado y Disponibilidad de la APP</h2>
                  <p className="ds-card-subtitle">Define si la aplicación está operativa para recibir pedidos o en modo pausa / mantenimiento.</p>
                </div>
              </div>

              {/* Switch de Mantenimiento */}
              <div style={{
                backgroundColor: settings.app_is_active ? 'rgba(16, 185, 129, 0.08)' : 'rgba(239, 68, 68, 0.08)',
                border: `1px solid ${settings.app_is_active ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
                padding: '20px',
                borderRadius: '12px',
                marginBottom: '24px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '16px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                  {settings.app_is_active ? (
                    <ShieldCheck size={32} color="#10B981" />
                  ) : (
                    <ShieldAlert size={32} color="#EF4444" />
                  )}
                  <div>
                    <div style={{ fontSize: '16px', fontWeight: 700, color: settings.app_is_active ? '#10B981' : '#EF4444' }}>
                      {settings.app_is_active ? 'La APP está ACTIVA y recibiendo pedidos' : 'La APP está en MANTENIMIENTO'}
                    </div>
                    <div style={{ fontSize: '13px', color: 'var(--ds-text-secondary)', marginTop: '2px' }}>
                      {settings.app_is_active
                        ? 'Los clientes pueden abrir la app, agregar hamburguesas al carrito y confirmar pedidos.'
                        : 'Los clientes verán una pantalla amigable indicando que la app volverá a estar disponible pronto.'}
                    </div>
                  </div>
                </div>

                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={settings.app_is_active}
                    onChange={e => handleChange('app_is_active', e.target.checked)}
                    style={{ width: '20px', height: '20px', cursor: 'pointer', accentColor: '#10B981' }}
                  />
                  <span style={{ fontWeight: 700, fontSize: '14px' }}>{settings.app_is_active ? 'Desactivar App' : 'Activar App'}</span>
                </label>
              </div>

              {!settings.app_is_active && (
                <div className="ds-form-group" style={{ marginBottom: '20px' }}>
                  <label className="ds-form-label">Mensaje de Mantenimiento para Clientes</label>
                  <textarea
                    className="ds-textarea"
                    rows={3}
                    value={settings.app_maintenance_message || ''}
                    onChange={e => handleChange('app_maintenance_message', e.target.value)}
                    placeholder="Ej: Estamos preparando nuevos sabores para ti. Volvemos en unos minutos."
                  />
                  <span className="ds-form-help">Este mensaje se mostrará a pantalla completa cuando un cliente intente usar la app.</span>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '20px' }}>
                <div className="ds-form-group">
                  <label className="ds-form-label">Nombre Comercial de la App</label>
                  <input
                    type="text"
                    className="ds-input"
                    value={settings.app_name || ''}
                    onChange={e => handleChange('app_name', e.target.value)}
                    placeholder="Distric House"
                  />
                  <span className="ds-form-help">Nombre mostrado en la cabecera y notificaciones móviles.</span>
                </div>

                <div className="ds-form-group">
                  <label className="ds-form-label">Título en Barra Superior (PWA/Browser)</label>
                  <input
                    type="text"
                    className="ds-input"
                    value={settings.app_page_title || ''}
                    onChange={e => handleChange('app_page_title', e.target.value)}
                    placeholder="Distric House App"
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '20px' }}>
                <div className="ds-form-group">
                  <label className="ds-form-label">WhatsApp / Teléfono de Soporte en App</label>
                  <input
                    type="text"
                    className="ds-input"
                    value={settings.app_support_phone || ''}
                    onChange={e => handleChange('app_support_phone', e.target.value)}
                    placeholder="Ej: 573228236926"
                  />
                  <span className="ds-form-help">Número al que los clientes escribirán desde el botón de ayuda en su perfil y seguimiento.</span>
                </div>

                <div className="ds-form-group">
                  <label className="ds-form-label">Animación Interactiva de Chef 3D</label>
                  <div style={{ display: 'flex', alignItems: 'center', height: '42px', gap: '10px' }}>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={settings.app_show_chef_3d}
                        onChange={e => handleChange('app_show_chef_3d', e.target.checked)}
                        style={{ width: '18px', height: '18px', accentColor: '#2563EB', cursor: 'pointer' }}
                      />
                      <span style={{ fontWeight: 600, fontSize: '14px' }}>Mostrar Chef animado interactivo</span>
                    </label>
                  </div>
                  <span className="ds-form-help">Elemento tridimensional llamativo en la cabecera móvil.</span>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: MARCA & APARIENCIA */}
          {activeTab === 'apariencia' && (
            <div className="ds-card" style={{ padding: '24px' }}>
              <div className="ds-card-header" style={{ marginBottom: '20px' }}>
                <div>
                  <h2 className="ds-card-title">Identidad Visual y Colores de la APP</h2>
                  <p className="ds-card-subtitle">Personaliza la experiencia estética de tus clientes en sus teléfonos.</p>
                </div>
                <button
                  type="button"
                  className="ds-btn ds-btn-secondary ds-btn-sm"
                  onClick={handleResetColors}
                  title="Restablecer colores corporativos"
                >
                  <RotateCcw size={14} /> Restaurar Oficiales
                </button>
              </div>

              {/* Logo de la App */}
              <div style={{
                border: '1px dashed var(--ds-border)',
                borderRadius: '12px',
                padding: '20px',
                marginBottom: '24px',
                backgroundColor: 'var(--ds-bg-elevated)',
                display: 'flex',
                alignItems: 'center',
                gap: '20px',
                flexWrap: 'wrap'
              }}>
                <div style={{
                  width: '90px',
                  height: '90px',
                  borderRadius: '16px',
                  backgroundColor: '#0D0D0F',
                  border: '1px solid rgba(255,255,255,0.1)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden'
                }}>
                  {appLogoUrl ? (
                    <img src={appLogoUrl} alt="Logo App" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
                  ) : (
                    <Smartphone size={36} color="#A0A0A8" />
                  )}
                </div>

                <div style={{ flex: 1, minWidth: '240px' }}>
                  <div style={{ fontWeight: 700, fontSize: '15px', color: 'var(--ds-text-primary)' }}>Logotipo exclusivo para la App Móvil</div>
                  <div style={{ fontSize: '13px', color: 'var(--ds-text-secondary)', margin: '4px 0 12px 0' }}>
                    Recomendado: Imagen PNG transparente o SVG de 512x512 px. Si no se sube uno, la app usará el logo general.
                  </div>
                  <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="ds-btn ds-btn-secondary ds-btn-sm"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload size={14} /> Subir Logo
                    </button>
                    {settings.app_logo && (
                      <button
                        type="button"
                        className="ds-btn ds-btn-ghost ds-btn-sm"
                        onClick={() => handleChange('app_logo', '')}
                      >
                        Usar Logo General
                      </button>
                    )}
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      style={{ display: 'none' }}
                      onChange={handleLogoUpload}
                    />
                  </div>
                </div>
              </div>

              {/* Títulos del Hero */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '16px', marginBottom: '24px' }}>
                <div className="ds-form-group">
                  <label className="ds-form-label">Título de Bienvenida (Hero)</label>
                  <input
                    type="text"
                    className="ds-input"
                    value={settings.app_hero_title || ''}
                    onChange={e => handleChange('app_hero_title', e.target.value)}
                    placeholder="Tus hamburguesas favoritas a un toque"
                  />
                </div>
                <div className="ds-form-group">
                  <label className="ds-form-label">Subtítulo Descriptivo</label>
                  <input
                    type="text"
                    className="ds-input"
                    value={settings.app_hero_subtitle || ''}
                    onChange={e => handleChange('app_hero_subtitle', e.target.value)}
                    placeholder="Pide en segundos con entrega rápida y seguimiento en vivo."
                  />
                </div>
              </div>

              {/* Paleta de Colores */}
              <h3 style={{ fontSize: '15px', fontWeight: 700, marginBottom: '14px', color: 'var(--ds-text-primary)' }}>
                Paleta de Colores Móviles
              </h3>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginBottom: '24px' }}>
                {/* Color Primario */}
                <div style={{ border: '1px solid var(--ds-border)', borderRadius: '10px', padding: '12px' }}>
                  <label className="ds-form-label" style={{ fontSize: '13px' }}>Color Primario (Botones/Acentos)</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '6px' }}>
                    <input
                      type="color"
                      value={settings.app_primary_color || '#B30401'}
                      onChange={e => handleChange('app_primary_color', e.target.value)}
                      style={{ width: '38px', height: '38px', border: 'none', borderRadius: '8px', cursor: 'pointer' }}
                    />
                    <input
                      type="text"
                      className="ds-input"
                      value={settings.app_primary_color || '#B30401'}
                      onChange={e => handleChange('app_primary_color', e.target.value)}
                      style={{ fontFamily: 'monospace', textTransform: 'uppercase' }}
                    />
                  </div>
                </div>

                {/* Color de Fondo */}
                <div style={{ border: '1px solid var(--ds-border)', borderRadius: '10px', padding: '12px' }}>
                  <label className="ds-form-label" style={{ fontSize: '13px' }}>Color de Fondo (Tema Oscuro)</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '6px' }}>
                    <input
                      type="color"
                      value={settings.app_background_color || '#0D0D0F'}
                      onChange={e => handleChange('app_background_color', e.target.value)}
                      style={{ width: '38px', height: '38px', border: 'none', borderRadius: '8px', cursor: 'pointer' }}
                    />
                    <input
                      type="text"
                      className="ds-input"
                      value={settings.app_background_color || '#0D0D0F'}
                      onChange={e => handleChange('app_background_color', e.target.value)}
                      style={{ fontFamily: 'monospace', textTransform: 'uppercase' }}
                    />
                  </div>
                </div>

                {/* Color Superficies */}
                <div style={{ border: '1px solid var(--ds-border)', borderRadius: '10px', padding: '12px' }}>
                  <label className="ds-form-label" style={{ fontSize: '13px' }}>Color de Tarjetas</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '6px' }}>
                    <input
                      type="color"
                      value={settings.app_surface_color || '#1C1C22'}
                      onChange={e => handleChange('app_surface_color', e.target.value)}
                      style={{ width: '38px', height: '38px', border: 'none', borderRadius: '8px', cursor: 'pointer' }}
                    />
                    <input
                      type="text"
                      className="ds-input"
                      value={settings.app_surface_color || '#1C1C22'}
                      onChange={e => handleChange('app_surface_color', e.target.value)}
                      style={{ fontFamily: 'monospace', textTransform: 'uppercase' }}
                    />
                  </div>
                </div>

                {/* Color de Texto */}
                <div style={{ border: '1px solid var(--ds-border)', borderRadius: '10px', padding: '12px' }}>
                  <label className="ds-form-label" style={{ fontSize: '13px' }}>Color de Textos</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '6px' }}>
                    <input
                      type="color"
                      value={settings.app_text_color || '#FFFFFF'}
                      onChange={e => handleChange('app_text_color', e.target.value)}
                      style={{ width: '38px', height: '38px', border: 'none', borderRadius: '8px', cursor: 'pointer' }}
                    />
                    <input
                      type="text"
                      className="ds-input"
                      value={settings.app_text_color || '#FFFFFF'}
                      onChange={e => handleChange('app_text_color', e.target.value)}
                      style={{ fontFamily: 'monospace', textTransform: 'uppercase' }}
                    />
                  </div>
                </div>
              </div>

              {/* Tipografía y Estilo */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                <div className="ds-form-group">
                  <label className="ds-form-label">Estilo de Tarjetas Móviles</label>
                  <select
                    className="ds-select"
                    value={settings.app_card_style || 'rounded'}
                    onChange={e => handleChange('app_card_style', e.target.value)}
                  >
                    <option value="rounded">Redondeadas (Modernas 18px)</option>
                    <option value="compact">Compactas (Bordes sutiles)</option>
                    <option value="outlined">Con Borde Destacado</option>
                  </select>
                </div>

                <div className="ds-form-group">
                  <label className="ds-form-label">Familia Tipográfica</label>
                  <select
                    className="ds-select"
                    value={settings.app_font_family || 'modern'}
                    onChange={e => handleChange('app_font_family', e.target.value)}
                  >
                    <option value="modern">Moderna (Montserrat + Inter)</option>
                    <option value="friendly">Amigable (Rounded Sans)</option>
                    <option value="system">Nativa del Sistema Operativo</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: PEDIDOS & PAGOS */}
          {activeTab === 'pedidos' && (
            <div className="ds-card" style={{ padding: '24px' }}>
              <div className="ds-card-header" style={{ marginBottom: '20px' }}>
                <div>
                  <h2 className="ds-card-title">Reglas de Checkout y Métodos de Pago en la APP</h2>
                  <p className="ds-card-subtitle">Controla los costos, montos mínimos y medios de pago exclusivos para los clientes de la aplicación.</p>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '24px' }}>
                <div className="ds-form-group">
                  <label className="ds-form-label">Costo de Domicilio en la App ($ COP)</label>
                  <CopMoneyInput
                    value={settings.app_delivery_cost !== '' && settings.app_delivery_cost != null ? settings.app_delivery_cost : ''}
                    onValueChange={(raw) => handleChange('app_delivery_cost', raw)}
                    placeholder={`Heredado de tienda: ${formatCurrency(settings.delivery_cost || 6000)}`}
                  />
                  <span className="ds-form-help">Si lo dejas vacío, usará el costo de domicilio general ({formatCurrency(settings.delivery_cost || 6000)}).</span>
                </div>

                <div className="ds-form-group">
                  <label className="ds-form-label">Pedido Mínimo en la App ($ COP)</label>
                  <CopMoneyInput
                    value={settings.app_min_order ?? 0}
                    allowEmpty={false}
                    onValueChange={(_, num) => handleChange('app_min_order', num)}
                    placeholder="0"
                  />
                  <span className="ds-form-help">Monto mínimo en carrito para poder procesar la orden desde la app.</span>
                </div>
              </div>

              {/* Métodos de Pago Habilitados */}
              <h3 style={{ fontSize: '15px', fontWeight: 700, marginBottom: '14px', color: 'var(--ds-text-primary)' }}>
                Métodos de Pago Aceptados en la App
              </h3>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px', marginBottom: '24px' }}>
                <label style={{
                  border: `1px solid ${settings.app_allow_cash ? '#10B981' : 'var(--ds-border)'}`,
                  backgroundColor: settings.app_allow_cash ? 'rgba(16, 185, 129, 0.08)' : 'var(--ds-bg-elevated)',
                  borderRadius: '12px',
                  padding: '16px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  cursor: 'pointer'
                }}>
                  <input
                    type="checkbox"
                    checked={settings.app_allow_cash}
                    onChange={e => handleChange('app_allow_cash', e.target.checked)}
                    style={{ width: '18px', height: '18px', accentColor: '#10B981' }}
                  />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '14px' }}>💵 Efectivo contra entrega</div>
                    <div style={{ fontSize: '12px', color: 'var(--ds-text-secondary)' }}>El cliente paga al recibir</div>
                  </div>
                </label>

                <label style={{
                  border: `1px solid ${settings.app_allow_nequi ? '#8B5CF6' : 'var(--ds-border)'}`,
                  backgroundColor: settings.app_allow_nequi ? 'rgba(139, 92, 246, 0.08)' : 'var(--ds-bg-elevated)',
                  borderRadius: '12px',
                  padding: '16px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  cursor: 'pointer'
                }}>
                  <input
                    type="checkbox"
                    checked={settings.app_allow_nequi}
                    onChange={e => handleChange('app_allow_nequi', e.target.checked)}
                    style={{ width: '18px', height: '18px', accentColor: '#8B5CF6' }}
                  />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '14px' }}>📱 Nequi</div>
                    <div style={{ fontSize: '12px', color: 'var(--ds-text-secondary)' }}>
                      {settings.nequi_number ? `Cuenta: ${settings.nequi_number}` : 'Sin número configurado'}
                    </div>
                  </div>
                </label>

                <label style={{
                  border: `1px solid ${settings.app_allow_transfer ? '#3B82F6' : 'var(--ds-border)'}`,
                  backgroundColor: settings.app_allow_transfer ? 'rgba(59, 130, 246, 0.08)' : 'var(--ds-bg-elevated)',
                  borderRadius: '12px',
                  padding: '16px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  cursor: 'pointer'
                }}>
                  <input
                    type="checkbox"
                    checked={settings.app_allow_transfer}
                    onChange={e => handleChange('app_allow_transfer', e.target.checked)}
                    style={{ width: '18px', height: '18px', accentColor: '#3B82F6' }}
                  />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '14px' }}>🏦 Bancolombia</div>
                    <div style={{ fontSize: '12px', color: 'var(--ds-text-secondary)' }}>
                      {settings.bancolombia_number ? `Cuenta: ${settings.bancolombia_number}` : 'Sin número configurado'}
                    </div>
                  </div>
                </label>
              </div>

              {/* Beneficio o Descuento de Bienvenida */}
              <div style={{
                border: '1px solid rgba(245, 158, 11, 0.3)',
                backgroundColor: 'rgba(245, 158, 11, 0.05)',
                borderRadius: '12px',
                padding: '18px',
                marginTop: '10px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, color: '#B45309' }}>
                    <Flame size={18} color="#D97706" /> Incentivo / Promoción de Bienvenida
                  </div>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={settings.app_welcome_discount_enabled}
                      onChange={e => handleChange('app_welcome_discount_enabled', e.target.checked)}
                      style={{ width: '18px', height: '18px', accentColor: '#D97706' }}
                    />
                    <span style={{ fontWeight: 600, fontSize: '13px' }}>Activar promoción</span>
                  </label>
                </div>

                {settings.app_welcome_discount_enabled && (
                  <div className="ds-form-group" style={{ margin: 0 }}>
                    <label className="ds-form-label">Texto promocional en la App</label>
                    <input
                      type="text"
                      className="ds-input"
                      value={settings.app_welcome_discount_text || ''}
                      onChange={e => handleChange('app_welcome_discount_text', e.target.value)}
                      placeholder="Ej: ¡Usa la App y obtén envío gratis en tu primer pedido!"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: DESCARGA & APK */}
          {activeTab === 'distribucion' && (
            <div className="ds-card" style={{ padding: '24px' }}>
              <div className="ds-card-header" style={{ marginBottom: '20px' }}>
                <div>
                  <h2 className="ds-card-title">Distribución, Código QR y Versiones</h2>
                  <p className="ds-card-subtitle">Administra los enlaces de descarga para tus clientes e imprime el código QR para colocar en las mesas o el mostrador.</p>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 220px', gap: '24px', alignItems: 'start', marginBottom: '24px' }}>
                <div>
                  <div className="ds-form-group" style={{ marginBottom: '16px' }}>
                    <label className="ds-form-label">Enlace de Descarga de la APP (APK o Play Store)</label>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <input
                        type="text"
                        className="ds-input"
                        value={settings.app_download_url || ''}
                        onChange={e => handleChange('app_download_url', e.target.value)}
                        placeholder="https://tudominio.com/app.apk o link de tienda"
                      />
                      <button
                        type="button"
                        className="ds-btn ds-btn-secondary"
                        onClick={handleCopyLink}
                        title="Copiar enlace"
                      >
                        {copiedLink ? <Check size={16} color="#10B981" /> : <Copy size={16} />}
                      </button>
                    </div>
                    <span className="ds-form-help">Los clientes que escaneen el código QR o abran este link podrán descargar la aplicación directamente.</span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                    <div className="ds-form-group">
                      <label className="ds-form-label">Versión Actual de la App</label>
                      <input
                        type="text"
                        className="ds-input"
                        value={settings.app_current_version || '1.0.0'}
                        onChange={e => handleChange('app_current_version', e.target.value)}
                        placeholder="1.0.0"
                      />
                    </div>

                    <div className="ds-form-group">
                      <label className="ds-form-label">Versión Mínima Requerida</label>
                      <input
                        type="text"
                        className="ds-input"
                        value={settings.app_min_version || '1.0.0'}
                        onChange={e => handleChange('app_min_version', e.target.value)}
                        placeholder="1.0.0"
                      />
                      <span className="ds-form-help">Si un cliente tiene una versión inferior, la app le pedirá actualizar.</span>
                    </div>
                  </div>
                </div>

                {/* Código QR Listo para Mostrar/Imprimir */}
                <div style={{
                  border: '1px solid var(--ds-border)',
                  borderRadius: '16px',
                  padding: '16px',
                  textAlign: 'center',
                  backgroundColor: 'var(--ds-bg-elevated)'
                }}>
                  <div style={{ fontWeight: 700, fontSize: '13px', marginBottom: '10px' }}>Código QR para Clientes</div>
                  <div style={{
                    backgroundColor: '#FFFFFF',
                    padding: '8px',
                    borderRadius: '12px',
                    display: 'inline-block',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
                  }}>
                    <img
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(qrTargetUrl)}`}
                      alt="Código QR App"
                      style={{ width: '150px', height: '150px', display: 'block' }}
                    />
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--ds-text-secondary)', marginTop: '8px' }}>
                    Escanea para abrir la app
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: BANNERS EN APP */}
          {activeTab === 'banners' && (
            <div className="ds-card" style={{ padding: '24px' }}>
              <div className="ds-card-header" style={{ marginBottom: '20px' }}>
                <div>
                  <h2 className="ds-card-title">Banners y Publicidad en la APP</h2>
                  <p className="ds-card-subtitle">
                    Gestiona los banners promocionales auto-deslizantes exclusivos para la aplicación móvil. Son 100% independientes de la web.
                  </p>
                </div>
              </div>

              {/* SECCIÓN 1: VENTANA DE ANUNCIO AL INICIAR LA APP (Android & iOS) */}
              <div style={{
                border: '1.5px solid var(--ds-border)',
                borderRadius: '16px',
                padding: '24px',
                marginBottom: '32px',
                backgroundColor: 'var(--ds-bg-card)',
                boxShadow: '0 4px 16px rgba(0,0,0,0.05)'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '14px', marginBottom: '16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{
                      width: '42px',
                      height: '42px',
                      borderRadius: '12px',
                      backgroundColor: splashAd.is_active ? 'rgba(16, 185, 129, 0.15)' : 'rgba(107, 114, 128, 0.15)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: splashAd.is_active ? '#10B981' : '#6B7280'
                    }}>
                      <Sparkles size={22} />
                    </div>
                    <div>
                      <h3 style={{ fontSize: '17px', fontWeight: 800, margin: 0, color: 'var(--ds-text-primary)' }}>
                        Ventana de Anuncio al Iniciar la APP (Android & iOS)
                      </h3>
                      <p style={{ fontSize: '13px', color: 'var(--ds-text-secondary)', margin: '2px 0 0 0' }}>
                        Publicidad emergente en pantalla completa que verán los clientes en la app apenas la abren, antes del mensaje bíblico.
                      </p>
                    </div>
                  </div>

                  {/* Switch Activar / Desactivar Anuncio de Inicio */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <span style={{
                      fontSize: '12px',
                      fontWeight: 800,
                      padding: '4px 10px',
                      borderRadius: '20px',
                      backgroundColor: splashAd.is_active ? '#DCFCE7' : '#F3F4F6',
                      color: splashAd.is_active ? '#15803D' : '#6B7280',
                      border: `1px solid ${splashAd.is_active ? '#86EFAC' : '#E5E7EB'}`
                    }}>
                      {splashAd.is_active ? '● ANUNCIO ACTIVO EN APP' : '○ ANUNCIO DESACTIVADO'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSplashAd(prev => ({ ...prev, is_active: !prev.is_active }))}
                      className={`ds-btn ds-btn-sm ${splashAd.is_active ? 'ds-btn-danger' : 'ds-btn-success'}`}
                      style={{ fontWeight: 700 }}
                    >
                      {splashAd.is_active ? 'Desactivar Anuncio' : 'Activar Anuncio'}
                    </button>
                  </div>
                </div>

                {/* NOTA DESTACADA DE TAMAÑO Y CALIDAD RECOMENDADA */}
                <div style={{
                  backgroundColor: '#EFF6FF',
                  border: '1.5px solid #BFDBFE',
                  borderRadius: '12px',
                  padding: '16px 18px',
                  marginBottom: '20px',
                  display: 'flex',
                  gap: '14px',
                  alignItems: 'flex-start'
                }}>
                  <div style={{ color: '#2563EB', flexShrink: 0, marginTop: '2px' }}>
                    <AlertCircle size={22} />
                  </div>
                  <div style={{ fontSize: '13px', color: '#1E3A8A', lineHeight: 1.5 }}>
                    <div style={{ fontWeight: 800, fontSize: '14px', marginBottom: '4px', color: '#1E40AF' }}>
                      📐 Especificaciones de Tamaño y Calidad de la Imagen:
                    </div>
                    <div>
                      • <strong>Tamaño recomendado:</strong> <strong>1080 x 1920 píxeles</strong> (Formato vertical 9:16 Full HD) o <strong>1080 x 2340 píxeles</strong> (para celulares alargados modernos).
                    </div>
                    <div>
                      • <strong>Calidad y Formato:</strong> Formato <strong>PNG</strong> o <strong>WebP</strong> de alta fidelidad, con peso optimizado (menor a 2.5 MB) para que cargue al instante y no pierda nitidez.
                    </div>
                    <div>
                      • <strong>Área Segura:</strong> Mantén los textos, logos y ofertas en el 80% central de la imagen para que no queden tapados por la barra superior de Android/iOS ni la barra de gestos inferior.
                    </div>
                  </div>
                </div>

                {/* Campos de Configuración del Anuncio */}
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.2fr) minmax(260px, 0.8fr)', gap: '22px' }}>
                  <div>
                    <div className="ds-form-group" style={{ marginBottom: '14px' }}>
                      <label className="ds-label">Título descriptivo de la Campaña (Interno)</label>
                      <input
                        type="text"
                        className="ds-input"
                        placeholder="Ej: Promo Combo Doble Burger Fin de Semana"
                        value={splashAd.title}
                        onChange={(e) => setSplashAd(prev => ({ ...prev, title: e.target.value }))}
                      />
                    </div>

                    <div className="ds-form-group" style={{ marginBottom: '14px' }}>
                      <label className="ds-label">Cargar Imagen del Anuncio</label>
                      <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                        <input
                          type="file"
                          ref={splashFileInputRef}
                          accept="image/*"
                          style={{ display: 'none' }}
                          onChange={handleSplashImageUpload}
                        />
                        <button
                          type="button"
                          className="ds-btn ds-btn-secondary"
                          onClick={() => splashFileInputRef.current?.click()}
                          style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
                        >
                          <Upload size={16} /> Subir Imagen desde el PC
                        </button>
                        {splashAd.image_url && (
                          <button
                            type="button"
                            className="ds-btn ds-btn-sm"
                            style={{ color: '#EF4444', border: '1px solid #FCA5A5' }}
                            onClick={() => setSplashAd(prev => ({ ...prev, image_url: '' }))}
                          >
                            Quitar Imagen
                          </button>
                        )}
                      </div>
                      <div style={{ marginTop: '8px' }}>
                        <span style={{ fontSize: '11px', color: 'var(--ds-text-secondary)' }}>O pega una URL directa de imagen web:</span>
                        <input
                          type="text"
                          className="ds-input"
                          style={{ marginTop: '4px' }}
                          placeholder={
                            String(splashAd.image_url || '').startsWith('data:image/')
                              ? '✓ Imagen subida desde tu dispositivo (o pega una URL)'
                              : 'https://... imagen vertical para el anuncio'
                          }
                          value={String(splashAd.image_url || '').startsWith('data:image/') ? '' : splashAd.image_url}
                          onChange={(e) => setSplashAd(prev => ({ ...prev, image_url: e.target.value }))}
                        />
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '14px' }}>
                      <div className="ds-form-group">
                        <label className="ds-label">Tiempo de visualización (Segundos)</label>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          {[2, 3, 4, 5].map(sec => (
                            <button
                              key={sec}
                              type="button"
                              onClick={() => setSplashAd(prev => ({ ...prev, duration: sec }))}
                              className="ds-btn ds-btn-sm"
                              style={{
                                flex: 1,
                                backgroundColor: splashAd.duration === sec ? '#2563EB' : 'var(--ds-bg-elevated)',
                                color: splashAd.duration === sec ? '#fff' : 'var(--ds-text-primary)',
                                fontWeight: 700,
                                border: '1px solid var(--ds-border)'
                              }}
                            >
                              {sec}s
                            </button>
                          ))}
                        </div>
                        <span style={{ fontSize: '11px', color: 'var(--ds-text-secondary)', marginTop: '4px', display: 'block' }}>
                          El cliente siempre tendrá visible el botón <strong>"Omitir"</strong> para saltarlo cuando desee.
                        </span>
                      </div>

                      <div className="ds-form-group">
                        <label className="ds-label">Categoría o Enlace al Tocar (Opcional)</label>
                        <input
                          type="text"
                          className="ds-input"
                          placeholder="Ej: Combo Buger"
                          value={splashAd.cta_url}
                          onChange={(e) => setSplashAd(prev => ({ ...prev, cta_url: e.target.value }))}
                        />
                      </div>
                    </div>

                    <div style={{ marginTop: '18px' }}>
                      <button
                        type="button"
                        onClick={handleSaveSplashAd}
                        disabled={savingSplashAd}
                        className="ds-btn ds-btn-primary"
                        style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 20px', fontWeight: 800 }}
                      >
                        <Save size={18} /> {savingSplashAd ? 'Guardando Anuncio...' : 'Guardar Ventana de Anuncio'}
                      </button>
                    </div>
                  </div>

                  {/* Vista Previa de la Imagen del Anuncio */}
                  <div>
                    <label className="ds-label" style={{ marginBottom: '8px', display: 'block' }}>Vista Previa de la Imagen:</label>
                    <div style={{
                      width: '100%',
                      height: '280px',
                      borderRadius: '14px',
                      overflow: 'hidden',
                      border: '1.5px dashed var(--ds-border)',
                      backgroundColor: '#0F172A',
                      position: 'relative',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}>
                      {splashAd.image_url ? (
                        <>
                          <img
                            src={splashAd.image_url}
                            alt="Vista previa anuncio"
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                          <div style={{
                            position: 'absolute',
                            top: '10px',
                            right: '10px',
                            backgroundColor: 'rgba(0,0,0,0.7)',
                            color: '#fff',
                            fontSize: '10px',
                            fontWeight: 700,
                            padding: '3px 8px',
                            borderRadius: '12px',
                            border: '1px solid rgba(255,255,255,0.3)'
                          }}>
                            Omitir {splashAd.duration || 3}s ❯
                          </div>
                          <div style={{
                            position: 'absolute',
                            bottom: '10px',
                            left: '10px',
                            backgroundColor: '#B30401',
                            color: '#fff',
                            fontSize: '9px',
                            fontWeight: 900,
                            padding: '2px 6px',
                            borderRadius: '4px'
                          }}>
                            ANUNCIO DE INICIO APP
                          </div>
                        </>
                      ) : (
                        <div style={{ textAlign: 'center', padding: '20px', color: '#94A3B8' }}>
                          <ImageIcon size={40} style={{ opacity: 0.5, marginBottom: '8px' }} />
                          <div style={{ fontSize: '13px', fontWeight: 700 }}>Sin Imagen de Anuncio</div>
                          <div style={{ fontSize: '11px', marginTop: '4px' }}>Sube una imagen o pega una URL para activar la ventana</div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* SECCIÓN 2: BANNERS PROMOCIONALES EN MENÚ */}
              <div style={{ borderTop: '1px solid var(--ds-border)', paddingTop: '24px', marginBottom: '20px' }}>
                <h3 style={{ fontSize: '16px', fontWeight: 800, margin: '0 0 6px 0', color: 'var(--ds-text-primary)' }}>
                  Banners Promocionales en Menú (Carrusel de Categorías)
                </h3>
                <p style={{ fontSize: '13px', color: 'var(--ds-text-secondary)', margin: 0 }}>
                  Gestiona los banners que se deslizan horizontalmente arriba de "Lo más vendido" en la aplicación móvil.
                </p>
              </div>

              {/* Selector de Intervalo de Transición Automática */}
              <div style={{
                backgroundColor: 'var(--ds-bg-elevated)',
                padding: '16px 20px',
                borderRadius: '12px',
                marginBottom: '24px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '12px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <Clock size={20} color="#2563EB" />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '14px' }}>Intervalo de Auto-Desplazamiento</div>
                    <div style={{ fontSize: '12px', color: 'var(--ds-text-secondary)' }}>
                      Tiempo que permanece cada anuncio antes de rotar automáticamente en la pantalla de la app.
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {[3, 4, 5, 7, 10].map(sec => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => {
                        setBannerInterval(sec);
                        handleChange('app_banner_interval', sec);
                        setStatusMessage({ text: `Intervalo configurado a ${sec} segundos. Recuerda guardar cambios.`, type: 'info' });
                      }}
                      className="ds-btn ds-btn-sm"
                      style={{
                        backgroundColor: (bannerInterval === sec || settings.app_banner_interval === sec) ? '#2563EB' : 'var(--ds-bg-card)',
                        color: (bannerInterval === sec || settings.app_banner_interval === sec) ? '#fff' : 'var(--ds-text-primary)',
                        border: '1px solid var(--ds-border)',
                        fontWeight: 700
                      }}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              </div>

              {/* Formulario Crear o Editar Banner de la APP */}
              <form
                ref={bannerFormRef}
                onSubmit={handleCreateAppBanner}
                style={{
                  border: editingBannerId ? '2px solid #F59E0B' : '1px solid var(--ds-border)',
                  borderRadius: '14px',
                  padding: '20px',
                  marginBottom: '28px',
                  backgroundColor: editingBannerId ? 'rgba(245, 158, 11, 0.06)' : 'rgba(37, 99, 235, 0.03)'
                }}
              >
                <div style={{ fontWeight: 700, fontSize: '15px', marginBottom: '14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {editingBannerId ? <Edit2 size={18} color="#D97706" /> : <Plus size={18} color="#2563EB" />}
                    <span>
                      {editingBannerId
                        ? `Editando Banner Promocional #${editingBannerId}`
                        : 'Agregar Nuevo Banner Promocional a la APP'}
                    </span>
                  </div>
                  {editingBannerId && (
                    <button
                      type="button"
                      onClick={resetBannerForm}
                      className="ds-btn ds-btn-sm"
                      style={{ border: '1px solid var(--ds-border)', backgroundColor: 'var(--ds-bg-card)', fontWeight: 700 }}
                    >
                      Cancelar edición
                    </button>
                  )}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px', marginBottom: '14px' }}>
                  <div className="ds-form-group">
                    <label className="ds-label">Título del Banner (Opcional)</label>
                    <input
                      type="text"
                      className="ds-input"
                      placeholder="Ej: Combos Burger Especiales"
                      value={newBanner.title}
                      onChange={(e) => setNewBanner(prev => ({ ...prev, title: e.target.value }))}
                    />
                  </div>

                  <div className="ds-form-group">
                    <label className="ds-label">Etiqueta / Tag</label>
                    <input
                      type="text"
                      className="ds-input"
                      placeholder="Ej: PROMO APP, 2X1, NUEVO"
                      value={newBanner.tag}
                      onChange={(e) => setNewBanner(prev => ({ ...prev, tag: e.target.value }))}
                    />
                  </div>

                  <div className="ds-form-group">
                    <label className="ds-label">Imagen del Banner (URL o Archivo) *</label>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <input
                        type="text"
                        className="ds-input"
                        placeholder={
                          String(newBanner.image_url || '').startsWith('data:image/')
                            ? '✓ Imagen subida desde tu dispositivo (o pega una URL)'
                            : 'https://... o pulsa Subir'
                        }
                        value={String(newBanner.image_url || '').startsWith('data:image/') ? '' : newBanner.image_url}
                        onChange={(e) => setNewBanner(prev => ({ ...prev, image_url: e.target.value }))}
                      />
                      <button
                        type="button"
                        onClick={() => bannerImageFileRef.current?.click()}
                        className="ds-btn ds-btn-sm"
                        style={{ flexShrink: 0, border: '1px solid var(--ds-border)', backgroundColor: 'var(--ds-bg-card)', display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 700 }}
                        title="Subir imagen desde tu computador"
                      >
                        <Upload size={15} /> Subir
                      </button>
                      <input
                        ref={bannerImageFileRef}
                        type="file"
                        accept="image/*"
                        onChange={handleBannerImageFileUpload}
                        style={{ display: 'none' }}
                      />
                    </div>
                  </div>

                  <div className="ds-form-group">
                    <label className="ds-label">Producto al hacer clic (Agregar al carrito)</label>
                    <select
                      className="ds-input"
                      value={newBanner.cta_link}
                      onChange={(e) => setNewBanner(prev => ({ ...prev, cta_link: e.target.value }))}
                    >
                      <option value="">-- Detectar automáticamente por título --</option>
                      {catalogProducts.map((prod) => (
                        <option key={prod.id} value={`/producto/${prod.id}`}>
                          {prod.title} ({prod.category}) — ${Number(prod.price || 0).toLocaleString('es-CO')}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {newBanner.image_url && (
                  <div style={{ marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                    <img
                      src={newBanner.image_url}
                      alt="Vista previa"
                      style={{ width: '120px', height: '68px', objectFit: 'cover', borderRadius: '8px', border: '1px solid var(--ds-border)' }}
                    />
                    <span style={{ fontSize: '12px', color: 'var(--ds-text-secondary)', fontWeight: 600 }}>
                      {String(newBanner.image_url).startsWith('data:image/')
                        ? '✓ Imagen optimizada lista para guardar'
                        : 'Vista previa de la imagen del banner'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setNewBanner((prev) => ({ ...prev, image_url: '' }))}
                      className="ds-btn ds-btn-sm"
                      style={{ padding: '3px 8px', fontSize: '11px', border: '1px solid var(--ds-border)', backgroundColor: 'var(--ds-bg-card)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                    >
                      <X size={13} /> Quitar imagen
                    </button>
                  </div>
                )}

                {bannerNotice.text && (
                  <div
                    className={`ds-banner ${bannerNotice.type === 'success' ? 'ds-banner-success' : bannerNotice.type === 'error' ? 'ds-banner-danger' : 'ds-banner-info'}`}
                    style={{ marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 14px', borderRadius: '10px', fontSize: '13px', fontWeight: 600 }}
                  >
                    {bannerNotice.type === 'success' ? <CheckCircle size={17} /> : bannerNotice.type === 'error' ? <AlertCircle size={17} /> : <Sparkles size={17} />}
                    <span>{bannerNotice.text}</span>
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                  {editingBannerId && (
                    <button
                      type="button"
                      onClick={() => {
                        resetBannerForm();
                        setBannerNotice({ text: '', type: '' });
                      }}
                      className="ds-btn"
                      style={{ border: '1px solid var(--ds-border)', backgroundColor: 'var(--ds-bg-card)' }}
                    >
                      Cancelar
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={creatingBanner}
                    className="ds-btn ds-btn-primary"
                    style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
                  >
                    {editingBannerId ? <Save size={16} /> : <Plus size={16} />}
                    {creatingBanner
                      ? 'Guardando...'
                      : (editingBannerId ? 'Guardar Cambios del Banner' : 'Agregar Banner')}
                  </button>
                </div>
              </form>

              {/* Listado de Banners Actuales de la APP */}
              <div>
                <div style={{ fontWeight: 700, fontSize: '15px', marginBottom: '14px' }}>
                  Banners Activos en la APP ({appBanners.length})
                </div>

                {appBanners.length === 0 ? (
                  <div style={{
                    padding: '30px',
                    textAlign: 'center',
                    border: '1px dashed var(--ds-border)',
                    borderRadius: '12px',
                    color: 'var(--ds-text-secondary)'
                  }}>
                    <Megaphone size={32} style={{ opacity: 0.5, marginBottom: '8px' }} />
                    <p>No hay banners configurados para la APP móvil. Agrega uno usando el formulario superior.</p>
                  </div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
                    {appBanners.map(banner => (
                      <div
                        key={banner.id}
                        style={{
                          border: editingBannerId === banner.id ? '2px solid #F59E0B' : '1px solid var(--ds-border)',
                          borderRadius: '14px',
                          overflow: 'hidden',
                          backgroundColor: 'var(--ds-bg-card)',
                          boxShadow: '0 2px 8px rgba(0,0,0,0.06)'
                        }}
                      >
                        <div style={{ height: '120px', position: 'relative', backgroundColor: '#1C1C22' }}>
                          {banner.image_url ? (
                            <img
                              src={banner.image_url}
                              alt={banner.title}
                              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            />
                          ) : (
                            <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#9CA3AF' }}>
                              <ImageIcon size={28} />
                            </div>
                          )}
                          <span style={{
                            position: 'absolute',
                            top: '8px',
                            left: '8px',
                            backgroundColor: '#F59E0B',
                            color: '#000',
                            fontSize: '10px',
                            fontWeight: 800,
                            padding: '2px 6px',
                            borderRadius: '4px'
                          }}>
                            {banner.tag || 'PROMO APP'}
                          </span>
                        </div>

                        <div style={{ padding: '12px 14px' }}>
                          <div style={{ fontWeight: 700, fontSize: '13px', marginBottom: '6px' }}>{banner.title}</div>
                          <div style={{ marginBottom: '10px' }}>
                            <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--ds-text-secondary)', marginBottom: '4px' }}>
                              Producto al darle clic:
                            </label>
                            <select
                              className="ds-input"
                              style={{ fontSize: '12px', padding: '6px 8px' }}
                              value={
                                String(banner.cta_link || banner.cta_url || '').startsWith('/producto/')
                                  ? String(banner.cta_link || banner.cta_url).replace(/^\/producto\//, '')
                                  : ''
                              }
                              onChange={(e) => handleLinkBannerProduct(banner, e.target.value)}
                            >
                              <option value="">Automático ({banner.cta_link || 'según título'})</option>
                              {catalogProducts.map((prod) => (
                                <option key={prod.id} value={prod.id}>
                                  {prod.title} — ${Number(prod.price || 0).toLocaleString('es-CO')}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '10px' }}>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', cursor: 'pointer' }}>
                              <input
                                type="checkbox"
                                checked={banner.is_active}
                                onChange={() => handleToggleBanner(banner.id)}
                              />
                              <span style={{ fontWeight: 600, color: banner.is_active ? '#10B981' : 'var(--ds-text-secondary)' }}>
                                {banner.is_active ? 'Activo' : 'Inactivo'}
                              </span>
                            </label>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <button
                                type="button"
                                onClick={() => handleStartEditBanner(banner)}
                                className="ds-btn ds-btn-sm"
                                style={{
                                  color: '#2563EB',
                                  backgroundColor: 'rgba(37, 99, 235, 0.08)',
                                  border: '1px solid rgba(37, 99, 235, 0.22)',
                                  cursor: 'pointer',
                                  padding: '4px 10px',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                  fontWeight: 700,
                                  fontSize: '12px'
                                }}
                                title="Editar banner"
                              >
                                <Edit2 size={14} /> Editar
                              </button>

                              <button
                                type="button"
                                onClick={() => handleDeleteBanner(banner.id)}
                                className="ds-btn ds-btn-sm"
                                style={{ color: '#EF4444', backgroundColor: 'transparent', border: 'none', cursor: 'pointer', padding: '4px 8px' }}
                                title="Eliminar banner"
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 6: NOTIFICACIONES PUSH */}
          {activeTab === 'push' && (
            <div className="ds-card" style={{ padding: '24px' }}>
              <div className="ds-card-header" style={{ marginBottom: '20px' }}>
                <div>
                  <h2 className="ds-card-title">Notificaciones Push para la APP</h2>
                  <p className="ds-card-subtitle">
                    Envía avisos, promociones de último momento y novedades al instante a todos los teléfonos con la app móvil instalada.
                  </p>
                </div>
              </div>

              {/* Estadísticas de Suscriptores Push */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginBottom: '24px' }}>
                <div style={{
                  padding: '16px',
                  borderRadius: '12px',
                  backgroundColor: 'rgba(37, 99, 235, 0.08)',
                  border: '1px solid rgba(37, 99, 235, 0.2)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px'
                }}>
                  <Smartphone size={28} color="#2563EB" />
                  <div>
                    <div style={{ fontSize: '12px', color: 'var(--ds-text-secondary)', fontWeight: 600 }}>Dispositivos Suscritos</div>
                    <div style={{ fontSize: '22px', fontWeight: 800, color: '#2563EB' }}>{pushStats.total || 0}</div>
                  </div>
                </div>

                <div style={{
                  padding: '16px',
                  borderRadius: '12px',
                  backgroundColor: 'rgba(16, 185, 129, 0.08)',
                  border: '1px solid rgba(16, 185, 129, 0.2)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px'
                }}>
                  <CheckCircle size={28} color="#10B981" />
                  <div>
                    <div style={{ fontSize: '12px', color: 'var(--ds-text-secondary)', fontWeight: 600 }}>Clientes Móviles</div>
                    <div style={{ fontSize: '22px', fontWeight: 800, color: '#10B981' }}>{pushStats.customers || 0}</div>
                  </div>
                </div>
              </div>

              {/* Formulario Enviar Push */}
              <form onSubmit={handleSendPush} style={{
                border: '1px solid var(--ds-border)',
                borderRadius: '14px',
                padding: '20px',
                backgroundColor: 'var(--ds-bg-card)'
              }}>
                <div style={{ fontWeight: 700, fontSize: '15px', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Send size={18} color="#2563EB" /> Redactar Notificación Push
                </div>

                <div className="ds-form-group" style={{ marginBottom: '14px' }}>
                  <label className="ds-label">Título de la Notificación *</label>
                  <input
                    type="text"
                    className="ds-input"
                    placeholder="Ej: ¡Hora de tu burger favorita! 🍔"
                    value={pushForm.title}
                    onChange={(e) => setPushForm(prev => ({ ...prev, title: e.target.value }))}
                    required
                  />
                </div>

                <div className="ds-form-group" style={{ marginBottom: '14px' }}>
                  <label className="ds-label">Mensaje / Contenido *</label>
                  <textarea
                    className="ds-input"
                    rows={3}
                    placeholder="Ej: Hoy tenemos 2x1 en combos especiales con entrega rápida a tu dirección."
                    value={pushForm.message}
                    onChange={(e) => setPushForm(prev => ({ ...prev, message: e.target.value }))}
                    required
                  />
                </div>

                <div className="ds-form-group" style={{ marginBottom: '20px' }}>
                  <label className="ds-label">URL de Destino al Tocar la Notificación</label>
                  <input
                    type="text"
                    className="ds-input"
                    placeholder="/"
                    value={pushForm.url}
                    onChange={(e) => setPushForm(prev => ({ ...prev, url: e.target.value }))}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="submit"
                    disabled={sendingPush}
                    className="ds-btn ds-btn-primary"
                    style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
                  >
                    <Send size={16} /> {sendingPush ? 'Enviando...' : 'Enviar Notificación Push Ahora'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* TAB 7: CUPONES & BENEFICIOS DE LA APP */}
          {activeTab === 'cupones' && (
            <div className="ds-card" style={{ padding: '24px' }}>
              <div className="ds-card-header" style={{ marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
                <div>
                  <h2 className="ds-card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Ticket size={22} color="#B30401" /> Cupones y Descuentos de la APP Móvil
                  </h2>
                  <p className="ds-card-subtitle">
                    Configura cupones exclusivos para la aplicación. Cada cupón se descontará autoritativamente y se desactivará automáticamente para el cliente una vez utilizado.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleOpenCreateCoupon}
                  className="ds-btn ds-btn-primary"
                  style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 18px', fontWeight: 800 }}
                >
                  <Plus size={18} /> Crear Nuevo Cupón
                </button>
              </div>

              {/* Lista de cupones */}
              {loadingCoupons ? (
                <div style={{ textAlign: 'center', padding: '40px', color: 'var(--ds-text-secondary)' }}>
                  <RefreshCw size={24} className="spin" style={{ animation: 'spin 1s linear infinite' }} />
                  <p style={{ marginTop: '10px' }}>Cargando cupones...</p>
                </div>
              ) : coupons.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '40px', border: '1.5px dashed var(--ds-border)', borderRadius: '12px' }}>
                  <Ticket size={40} style={{ opacity: 0.4, marginBottom: '12px' }} />
                  <div style={{ fontWeight: 700, fontSize: '15px' }}>No hay cupones configurados</div>
                  <p style={{ color: 'var(--ds-text-secondary)', fontSize: '13px', marginTop: '4px' }}>
                    Haz clic en "Crear Nuevo Cupón" para ofrecer descuentos y promociones en la app.
                  </p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  {coupons.map((cpn) => {
                    const isPercentage = cpn.discount_type === 'percentage';
                    const isFreeDelivery = cpn.discount_type === 'free_delivery';
                    const isFixed = cpn.discount_type === 'fixed';
                    const discountBadge = isFreeDelivery
                      ? 'Domicilio Gratis'
                      : isPercentage
                      ? `${Math.round(Number(cpn.discount_value))}% OFF`
                      : `$${Number(cpn.discount_value).toLocaleString('es-CO')} OFF`;

                    return (
                      <div
                        key={cpn.id}
                        style={{
                          border: `1.5px solid ${cpn.is_active ? 'var(--ds-border)' : 'rgba(239, 68, 68, 0.25)'}`,
                          borderRadius: '14px',
                          padding: '16px 20px',
                          backgroundColor: cpn.is_active ? 'var(--ds-bg-card)' : 'rgba(0,0,0,0.02)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: '14px',
                          transition: 'all 0.2s ease',
                          opacity: cpn.is_active ? 1 : 0.75
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', minWidth: '240px' }}>
                          <div style={{
                            padding: '8px 14px',
                            borderRadius: '10px',
                            backgroundColor: cpn.is_active ? '#FEE2E2' : '#F3F4F6',
                            color: cpn.is_active ? '#B30401' : '#6B7280',
                            fontWeight: 900,
                            letterSpacing: '1px',
                            fontSize: '15px',
                            border: `1.5px dashed ${cpn.is_active ? '#F87171' : '#D1D5DB'}`
                          }}>
                            {cpn.code}
                          </div>
                          <div>
                            <div style={{ fontWeight: 800, fontSize: '15px', color: 'var(--ds-text-primary)' }}>
                              {cpn.title}
                            </div>
                            {cpn.description && (
                              <div style={{ fontSize: '12px', color: 'var(--ds-text-secondary)', marginTop: '2px' }}>
                                {cpn.description}
                              </div>
                            )}
                            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '6px' }}>
                              <span style={{
                                fontSize: '11px',
                                fontWeight: 800,
                                padding: '2px 8px',
                                borderRadius: '6px',
                                backgroundColor: isFreeDelivery ? '#DCFCE7' : isPercentage ? '#E0E7FF' : '#FEF3C7',
                                color: isFreeDelivery ? '#15803D' : isPercentage ? '#4338CA' : '#B45309'
                              }}>
                                {discountBadge}
                              </span>
                              {Number(cpn.min_order_total) > 0 && (
                                <span style={{ fontSize: '11px', color: 'var(--ds-text-secondary)', padding: '2px 6px', backgroundColor: 'var(--ds-bg-elevated)', borderRadius: '6px' }}>
                                  Mínimo: ${Number(cpn.min_order_total).toLocaleString('es-CO')}
                                </span>
                              )}
                              <span style={{ fontSize: '11px', color: 'var(--ds-text-secondary)', padding: '2px 6px', backgroundColor: 'var(--ds-bg-elevated)', borderRadius: '6px' }}>
                                {cpn.max_uses_per_customer === 1 ? '1 uso por usuario' : `${cpn.max_uses_per_customer} usos por usuario`}
                              </span>
                              <span style={{ fontSize: '11px', fontWeight: 700, color: '#2563EB', padding: '2px 6px', backgroundColor: 'rgba(37, 99, 235, 0.1)', borderRadius: '6px' }}>
                                {cpn.total_redemptions || 0} canjes registrados
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Controles de estado y acciones */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <button
                            type="button"
                            onClick={() => handleToggleCoupon(cpn.id)}
                            className={`ds-btn ds-btn-sm ${cpn.is_active ? 'ds-btn-success' : 'ds-btn-secondary'}`}
                            style={{ fontWeight: 700, fontSize: '12px' }}
                          >
                            {cpn.is_active ? '● Activo' : '○ Inactivo'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEditCoupon(cpn)}
                            className="ds-btn ds-btn-sm ds-btn-secondary"
                            title="Editar cupón"
                            style={{ display: 'flex', alignItems: 'center', gap: '4px' }}
                          >
                            <Edit2 size={14} /> Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCoupon(cpn.id, cpn.code)}
                            className="ds-btn ds-btn-sm ds-btn-danger"
                            title="Eliminar cupón"
                            style={{ display: 'flex', alignItems: 'center', padding: '6px 8px' }}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* MODAL / OVERLAY PARA CREAR / EDITAR CUPÓN */}
              {couponModalOpen && (
                <div style={{
                  position: 'fixed',
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  backgroundColor: 'rgba(0, 0, 0, 0.65)',
                  backdropFilter: 'blur(4px)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  zIndex: 9999,
                  padding: '16px'
                }}>
                  <div style={{
                    backgroundColor: 'var(--ds-bg-card)',
                    borderRadius: '18px',
                    width: '100%',
                    maxWidth: '540px',
                    padding: '24px',
                    boxShadow: '0 20px 40px rgba(0,0,0,0.3)',
                    border: '1.5px solid var(--ds-border)',
                    maxHeight: '90vh',
                    overflowY: 'auto'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                      <h3 style={{ fontSize: '18px', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Ticket size={20} color="#B30401" />
                        {editingCoupon ? `Editar Cupón: ${editingCoupon.code}` : 'Nuevo Cupón para la APP'}
                      </h3>
                      <button
                        type="button"
                        onClick={() => setCouponModalOpen(false)}
                        style={{ background: 'none', border: 'none', fontSize: '20px', cursor: 'pointer', color: 'var(--ds-text-secondary)' }}
                      >
                        ✕
                      </button>
                    </div>

                    <form onSubmit={handleSaveCoupon}>
                      <div className="ds-form-group" style={{ marginBottom: '14px' }}>
                        <label className="ds-label">Código del Cupón * (En mayúsculas, sin espacios)</label>
                        <input
                          type="text"
                          className="ds-input"
                          placeholder="Ej: DOMIAPP, BURGER10K, PROMO15"
                          value={couponForm.code}
                          onChange={(e) => setCouponForm(prev => ({ ...prev, code: e.target.value.toUpperCase().replace(/\s/g, '') }))}
                          required
                          style={{ fontWeight: 800, letterSpacing: '1px' }}
                        />
                      </div>

                      <div className="ds-form-group" style={{ marginBottom: '14px' }}>
                        <label className="ds-label">Título descriptivo del Cupón *</label>
                        <input
                          type="text"
                          className="ds-input"
                          placeholder="Ej: Domicilio Gratis por tu primera compra"
                          value={couponForm.title}
                          onChange={(e) => setCouponForm(prev => ({ ...prev, title: e.target.value }))}
                          required
                        />
                      </div>

                      <div className="ds-form-group" style={{ marginBottom: '14px' }}>
                        <label className="ds-label">Descripción o Restricciones (Opcional)</label>
                        <textarea
                          className="ds-input"
                          rows={2}
                          placeholder="Ej: Válido para pedidos en la app oficial de Distric House."
                          value={couponForm.description}
                          onChange={(e) => setCouponForm(prev => ({ ...prev, description: e.target.value }))}
                        />
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '14px' }}>
                        <div className="ds-form-group">
                          <label className="ds-label">Tipo de Beneficio</label>
                          <select
                            className="ds-input"
                            value={couponForm.discount_type}
                            onChange={(e) => setCouponForm(prev => ({ ...prev, discount_type: e.target.value }))}
                          >
                            <option value="free_delivery">🎁 Domicilio Gratis</option>
                            <option value="percentage">Porcentaje (% Descuento)</option>
                            <option value="fixed">Valor Fijo ($ COP Descuento)</option>
                          </select>
                        </div>

                        {couponForm.discount_type !== 'free_delivery' ? (
                          <div className="ds-form-group">
                            <label className="ds-label">
                              {couponForm.discount_type === 'percentage' ? 'Porcentaje (ej: 10 para 10%)' : 'Monto Fijo COP (ej: 4.000)'}
                            </label>
                            {couponForm.discount_type === 'percentage' ? (
                              <input
                                type="number"
                                className="ds-input"
                                min="0"
                                max="100"
                                value={couponForm.discount_value}
                                onChange={(e) => setCouponForm(prev => ({ ...prev, discount_value: Number(e.target.value) }))}
                              />
                            ) : (
                              <CopMoneyInput
                                value={couponForm.discount_value ?? 0}
                                allowEmpty={false}
                                onValueChange={(_, num) => setCouponForm(prev => ({ ...prev, discount_value: num }))}
                              />
                            )}
                          </div>
                        ) : (
                          <div className="ds-form-group">
                            <label className="ds-label">Cobertura Domicilio</label>
                            <input
                              type="text"
                              className="ds-input"
                              value="100% Tarifa Domicilio"
                              disabled
                              style={{ backgroundColor: 'var(--ds-bg-elevated)', opacity: 0.8 }}
                            />
                          </div>
                        )}
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '14px' }}>
                        <div className="ds-form-group">
                          <label className="ds-label">Pedido Mínimo ($ COP, 0 = Sin mínimo)</label>
                          <CopMoneyInput
                            value={couponForm.min_order_total ?? 0}
                            allowEmpty={false}
                            onValueChange={(_, num) => setCouponForm(prev => ({ ...prev, min_order_total: num }))}
                          />
                        </div>

                        <div className="ds-form-group">
                          <label className="ds-label">Límite por Cliente (usos)</label>
                          <input
                            type="number"
                            className="ds-input"
                            min="1"
                            max="999"
                            value={couponForm.max_uses_per_customer}
                            onChange={(e) => setCouponForm(prev => ({ ...prev, max_uses_per_customer: Number(e.target.value) }))}
                          />
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '20px' }}>
                        <div className="ds-form-group">
                          <label className="ds-label">Fecha de Vencimiento (Opcional)</label>
                          <input
                            type="date"
                            className="ds-input"
                            value={couponForm.expires_at}
                            onChange={(e) => setCouponForm(prev => ({ ...prev, expires_at: e.target.value }))}
                          />
                        </div>

                        <div className="ds-form-group" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                          <label className="ds-label" style={{ marginBottom: '6px' }}>Estado Inicial</label>
                          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: 700 }}>
                            <input
                              type="checkbox"
                              checked={couponForm.is_active}
                              onChange={(e) => setCouponForm(prev => ({ ...prev, is_active: e.target.checked }))}
                              style={{ width: '18px', height: '18px', accentColor: '#B30401' }}
                            />
                            Cupón Activo en la App
                          </label>
                        </div>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
                        <button
                          type="button"
                          onClick={() => setCouponModalOpen(false)}
                          className="ds-btn ds-btn-secondary"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={savingCoupon}
                          className="ds-btn ds-btn-primary"
                          style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800 }}
                        >
                          <Save size={16} /> {savingCoupon ? 'Guardando...' : (editingCoupon ? 'Actualizar Cupón' : 'Crear Cupón')}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 8: HISTORIAS DE LA COMUNIDAD & MODERACIÓN */}
          {activeTab === 'historias' && <AdminStoriesPanel />}

          {/* TAB 9: MODO CHEF 3D & PRECIOS */}
          {activeTab === 'modo-chef' && <AdminModoChefPanel />}
        </div>

        {/* Columna Derecha: Simulador de Celular en Vivo (Live Phone Mockup 1:1 con la APP Móvil) */}
        <div>
          <div style={{ position: 'sticky', top: '24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
              <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--ds-text-secondary)' }}>
                Vista Previa en Vivo (APP)
              </span>
              <div style={{ display: 'flex', gap: '4px' }}>
                <button
                  type="button"
                  onClick={() => setPreviewMode('home')}
                  style={{
                    padding: '3px 8px',
                    fontSize: '11px',
                    fontWeight: 600,
                    borderRadius: '6px',
                    border: 'none',
                    backgroundColor: previewMode === 'home' ? '#2563EB' : 'var(--ds-bg-elevated)',
                    color: previewMode === 'home' ? '#fff' : 'var(--ds-text-secondary)',
                    cursor: 'pointer'
                  }}
                >
                  Menú
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('splash_ad')}
                  style={{
                    padding: '3px 8px',
                    fontSize: '11px',
                    fontWeight: 600,
                    borderRadius: '6px',
                    border: 'none',
                    backgroundColor: previewMode === 'splash_ad' ? '#2563EB' : 'var(--ds-bg-elevated)',
                    color: previewMode === 'splash_ad' ? '#fff' : 'var(--ds-text-secondary)',
                    cursor: 'pointer'
                  }}
                >
                  📢 Anuncio
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('maintenance')}
                  style={{
                    padding: '3px 8px',
                    fontSize: '11px',
                    fontWeight: 600,
                    borderRadius: '6px',
                    border: 'none',
                    backgroundColor: previewMode === 'maintenance' ? '#2563EB' : 'var(--ds-bg-elevated)',
                    color: previewMode === 'maintenance' ? '#fff' : 'var(--ds-text-secondary)',
                    cursor: 'pointer'
                  }}
                >
                  Pausa
                </button>
              </div>
            </div>

            {/* Chasis de Teléfono Móvil */}
            <div style={{
              width: '320px',
              height: '630px',
              backgroundColor: '#000000',
              borderRadius: '44px',
              padding: '10px',
              boxShadow: '0 20px 40px rgba(0, 0, 0, 0.45), 0 0 0 3px #27272A',
              margin: '0 auto',
              position: 'relative',
              overflow: 'hidden'
            }}>
              {/* Dynamic Island / Cámara */}
              <div style={{
                position: 'absolute',
                top: '14px',
                left: '50%',
                transform: 'translateX(-50%)',
                width: '90px',
                height: '22px',
                backgroundColor: '#000000',
                borderRadius: '12px',
                zIndex: 20,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px'
              }}>
                <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#1A1A1A' }} />
                <div style={{ width: '4px', height: '4px', borderRadius: '50%', backgroundColor: '#002B49' }} />
              </div>

              {/* Pantalla del Teléfono */}
              <div style={{
                width: '100%',
                height: '100%',
                backgroundColor: '#F8F9FA',
                borderRadius: '34px',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                position: 'relative',
                fontFamily: 'system-ui, -apple-system, sans-serif'
              }}>
                {/* Status Bar */}
                <div style={{
                  padding: '10px 18px 4px 18px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '11px',
                  fontWeight: 700,
                  color: '#111827',
                  backgroundColor: '#FFFFFF',
                  zIndex: 10
                }}>
                  <span>12:45</span>
                  <div style={{ display: 'flex', gap: '5px', alignItems: 'center' }}>
                    <span>5G</span>
                    <span>100%</span>
                  </div>
                </div>

                {previewMode === 'splash_ad' ? (
                  /* Vista Anuncio Inicial en Pantalla Completa (1:1 Móvil) */
                  <div style={{
                    flex: 1,
                    position: 'relative',
                    backgroundColor: '#000000',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    overflow: 'hidden'
                  }}>
                    {splashAd.image_url ? (
                      <img
                        src={splashAd.image_url}
                        alt="Anuncio Inicial"
                        style={{ width: '100%', height: '100%', objectFit: 'cover', position: 'absolute', inset: 0 }}
                      />
                    ) : (
                      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#9CA3AF', padding: '20px', textAlign: 'center' }}>
                        <Sparkles size={36} color="#F59E0B" style={{ marginBottom: '10px' }} />
                        <span style={{ fontSize: '13px', fontWeight: 800, color: '#fff' }}>Ventana de Anuncio Inicial</span>
                        <span style={{ fontSize: '11px', marginTop: '4px', color: '#9CA3AF' }}>Sube una imagen vertical en la pestaña "Anuncios & Banners" para verla aquí</span>
                      </div>
                    )}
                    <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to bottom, rgba(0,0,0,0.7) 0%, transparent 25%, transparent 75%, rgba(0,0,0,0.85) 100%)' }} />

                    {/* Botón Omitir Superior */}
                    <div style={{ position: 'relative', zIndex: 10, padding: '14px', display: 'flex', justifyContent: 'flex-end' }}>
                      <div style={{
                        backgroundColor: 'rgba(0,0,0,0.7)',
                        border: '1px solid rgba(255,255,255,0.4)',
                        color: '#fff',
                        borderRadius: '20px',
                        padding: '4px 10px',
                        fontSize: '10px',
                        fontWeight: 800,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}>
                        <span>Omitir {splashAd.duration || 3}s</span>
                        <ChevronRight size={12} />
                      </div>
                    </div>

                    {/* Información Inferior */}
                    <div style={{ position: 'relative', zIndex: 10, padding: '16px 14px' }}>
                      <span style={{
                        backgroundColor: '#B30401',
                        color: '#fff',
                        fontSize: '8px',
                        fontWeight: 900,
                        padding: '2px 6px',
                        borderRadius: '4px'
                      }}>
                        PROMO EXCLUSIVA APP
                      </span>
                      <div style={{ color: '#fff', fontSize: '13px', fontWeight: 800, marginTop: '4px' }}>
                        {splashAd.title || '¡Aprovecha nuestras ofertas exclusivas!'}
                      </div>
                      {splashAd.cta_url && (
                        <div style={{
                          marginTop: '8px',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          backgroundColor: '#fff',
                          color: '#000',
                          padding: '4px 10px',
                          borderRadius: '14px',
                          fontSize: '10px',
                          fontWeight: 800
                        }}>
                          <span>Ver Oferta</span>
                          <ChevronRight size={12} />
                        </div>
                      )}
                    </div>
                  </div>
                ) : previewMode === 'maintenance' || !settings.app_is_active ? (
                  /* Modo Mantenimiento */
                  <div style={{ flex: 1, padding: '30px 20px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', backgroundColor: '#FFFFFF' }}>
                    <div style={{
                      width: '64px',
                      height: '64px',
                      borderRadius: '50%',
                      backgroundColor: 'rgba(239, 68, 68, 0.15)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginBottom: '16px'
                    }}>
                      <ShieldAlert size={32} color="#EF4444" />
                    </div>
                    <div style={{ fontWeight: 800, fontSize: '18px', color: '#111827', marginBottom: '8px' }}>Volvemos Pronto</div>
                    <div style={{ fontSize: '13px', color: '#6B7280', lineHeight: 1.4 }}>
                      {settings.app_maintenance_message || 'Estamos realizando mejoras en nuestra app.'}
                    </div>
                  </div>
                ) : (
                  /* Vista Principal 1:1 con la APP Móvil */
                  <div style={{ flex: 1, overflowY: 'auto', paddingBottom: '70px' }}>
                    
                    {/* Header Móvil Blanco */}
                    <div style={{
                      backgroundColor: '#FFFFFF',
                      padding: '8px 14px 10px 14px',
                      borderBottom: '1px solid #F3F4F6'
                    }}>
                      {/* Logo y Selector de Dirección */}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          {appLogoUrl ? (
                            <img src={appLogoUrl} alt="Logo" style={{ height: '22px', objectFit: 'contain' }} />
                          ) : (
                            <span style={{
                              fontWeight: 900,
                              fontSize: '13px',
                              letterSpacing: '-0.3px',
                              color: settings.app_primary_color || '#B30401'
                            }}>
                              DISTRID HOUSE
                            </span>
                          )}
                        </div>

                        {/* Selector de Dirección Pill */}
                        <div style={{
                          backgroundColor: '#F3F4F6',
                          borderRadius: '16px',
                          padding: '3px 10px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          fontSize: '10px',
                          fontWeight: 600,
                          color: '#374151'
                        }}>
                          <span>📍 Calle 12 #4-56</span>
                          <span style={{ fontSize: '8px' }}>▼</span>
                        </div>
                      </div>

                      {/* Barra de Búsqueda */}
                      <div style={{
                        backgroundColor: '#F3F4F6',
                        borderRadius: '20px',
                        padding: '6px 12px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        fontSize: '11px',
                        color: '#9CA3AF'
                      }}>
                        <span>🔍</span>
                        <span>¿Qué se te antoja hoy?</span>
                      </div>
                    </div>

                    {/* Modo Chef Card */}
                    <div style={{
                      margin: '10px 12px 6px 12px',
                      borderRadius: '14px',
                      backgroundColor: '#1E2024',
                      padding: '12px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
                    }}>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: '9px', fontWeight: 800, color: '#F59E0B', textTransform: 'uppercase' }}>
                          MODO CHEF EXCLUSIVO
                        </div>
                        <div style={{ fontSize: '12px', fontWeight: 800, color: '#FFFFFF', marginTop: '2px' }}>
                          Arma tu hamburguesa a tu manera
                        </div>
                        <button
                          type="button"
                          style={{
                            marginTop: '6px',
                            backgroundColor: '#F59E0B',
                            color: '#000',
                            border: 'none',
                            borderRadius: '12px',
                            padding: '3px 10px',
                            fontSize: '9.5px',
                            fontWeight: 900,
                            cursor: 'pointer'
                          }}
                        >
                          ARMAR
                        </button>
                      </div>
                      <div style={{ fontSize: '28px', marginLeft: '6px' }}>
                        👨🏽‍🍳
                      </div>
                    </div>

                    {/* Banner Restaurante Cerrado Oficial (Image 1) */}
                    <div style={{
                      margin: '6px 12px 10px 12px',
                      backgroundColor: '#DC2626',
                      borderRadius: '16px',
                      padding: '11px 12px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      boxShadow: '0 4px 12px rgba(220, 38, 38, 0.25)'
                    }}>
                      {/* Círculo blanco translúcido con tienda */}
                      <div style={{
                        width: '36px',
                        height: '36px',
                        borderRadius: '50%',
                        backgroundColor: 'rgba(255, 255, 255, 0.2)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0
                      }}>
                        <Store size={18} color="#FFFFFF" />
                      </div>

                      {/* Texto Central */}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: '11.5px', fontWeight: 800, color: '#FFFFFF', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          Actualmente estamos cerrados
                        </div>
                        <div style={{ fontSize: '9px', color: 'rgba(255, 255, 255, 0.88)', marginTop: '2px', lineHeight: 1.25 }}>
                          Hoy: Cerrado (fuera del horario de pedidos). Toca para ver horarios.
                        </div>
                      </div>

                      {/* Chevron Derecho Blanco */}
                      <ChevronRight size={18} color="#FFFFFF" style={{ flexShrink: 0 }} />
                    </div>

                    {/* Banner Publicitario Auto-deslizante de la APP */}
                    {appBanners.length > 0 && (
                      <div style={{
                        margin: '6px 12px 10px 12px',
                        borderRadius: '14px',
                        overflow: 'hidden',
                        position: 'relative',
                        height: '95px',
                        backgroundColor: '#1E2024'
                      }}>
                        <img
                          src={appBanners[0]?.image_url || 'https://images.unsplash.com/photo-1550547660-d9450f859349?w=500'}
                          alt="Banner App"
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                        <div style={{
                          position: 'absolute',
                          inset: 0,
                          background: 'linear-gradient(to top, rgba(0,0,0,0.85) 0%, transparent 60%)'
                        }} />
                        <div style={{ position: 'absolute', bottom: '8px', left: '10px' }}>
                          <span style={{
                            backgroundColor: '#F59E0B',
                            color: '#000',
                            fontSize: '8px',
                            fontWeight: 900,
                            padding: '1px 5px',
                            borderRadius: '3px'
                          }}>
                            {appBanners[0]?.tag || 'PROMO APP'}
                          </span>
                          <div style={{ color: '#fff', fontSize: '11px', fontWeight: 800, marginTop: '2px' }}>
                            {appBanners[0]?.title || 'COMBOS BURGER DISTRIC'}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Sección "Lo Más Vendido" */}
                    <div style={{ padding: '0 12px', marginBottom: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '6px' }}>
                        <Flame size={14} color="#F59E0B" />
                        <span style={{ fontSize: '12px', fontWeight: 800, color: '#111827' }}>Lo más vendido</span>
                      </div>

                      {/* Card Carrusel Top */}
                      <div style={{
                        borderRadius: '14px',
                        backgroundColor: '#1C1C22',
                        height: '90px',
                        position: 'relative',
                        overflow: 'hidden'
                      }}>
                        <img
                          src="https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=500"
                          alt="Top"
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                        <div style={{
                          position: 'absolute',
                          inset: 0,
                          background: 'linear-gradient(to top, rgba(0,0,0,0.85) 0%, transparent 50%)'
                        }} />
                        <span style={{
                          position: 'absolute',
                          top: '6px',
                          left: '6px',
                          backgroundColor: '#F59E0B',
                          color: '#000',
                          fontSize: '8px',
                          fontWeight: 900,
                          padding: '1px 5px',
                          borderRadius: '3px'
                        }}>
                          #1 MÁS VENDIDO
                        </span>
                        <div style={{ position: 'absolute', bottom: '6px', left: '8px', right: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                          <div>
                            <div style={{ color: '#fff', fontSize: '10.5px', fontWeight: 800 }}>Distrito Doble Carne</div>
                            <div style={{ color: '#9CA3AF', fontSize: '8.5px' }}>Carne artesanal y queso</div>
                          </div>
                          <span style={{
                            backgroundColor: settings.app_primary_color || '#B30401',
                            color: '#fff',
                            fontSize: '9px',
                            fontWeight: 800,
                            padding: '2px 6px',
                            borderRadius: '6px'
                          }}>
                            $24.000
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Chips de Categorías */}
                    <div style={{ display: 'flex', gap: '5px', padding: '0 12px', marginBottom: '10px', overflowX: 'hidden' }}>
                      {['Todos', 'Combos Burger', 'Combo Salchipapa', 'Bebidas'].map((c, i) => (
                        <span
                          key={c}
                          style={{
                            padding: '3px 8px',
                            borderRadius: '14px',
                            fontSize: '9px',
                            fontWeight: 700,
                            backgroundColor: i === 0 ? (settings.app_primary_color || '#B30401') : '#E5E7EB',
                            color: i === 0 ? '#FFFFFF' : '#374151',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          {c}
                        </span>
                      ))}
                    </div>

                    {/* Slider Horizontal Categoría Combos Burger */}
                    <div style={{ padding: '0 12px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <div style={{ width: '3px', height: '12px', backgroundColor: settings.app_primary_color || '#B30401', borderRadius: '2px' }} />
                          <span style={{ fontSize: '11px', fontWeight: 800, color: '#111827' }}>Combos Burger</span>
                        </div>
                        <span style={{ fontSize: '8.5px', color: '#6B7280' }}>8 opciones ↔</span>
                      </div>

                      <div style={{ display: 'flex', gap: '8px', overflowX: 'hidden' }}>
                        {[
                          { title: 'Combo Distric Doble', price: '$22.900' },
                          { title: 'Combo Distric Clásica', price: '$19.900' }
                        ].map((prod, idx) => (
                          <div
                            key={idx}
                            style={{
                              width: '110px',
                              backgroundColor: '#FFFFFF',
                              borderRadius: '12px',
                              border: '1px solid #E5E7EB',
                              padding: '6px',
                              flexShrink: 0,
                              boxShadow: '0 2px 6px rgba(0,0,0,0.04)'
                            }}
                          >
                            <div style={{ height: '55px', borderRadius: '8px', backgroundColor: '#F3F4F6', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '24px' }}>
                              🍔
                            </div>
                            <div style={{ fontSize: '9px', fontWeight: 700, color: '#111827', marginTop: '4px', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>
                              {prod.title}
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px' }}>
                              <span style={{ fontSize: '9px', fontWeight: 800, color: settings.app_primary_color || '#B30401' }}>{prod.price}</span>
                              <span style={{ fontSize: '8px', backgroundColor: settings.app_primary_color || '#B30401', color: '#fff', borderRadius: '4px', padding: '1px 4px' }}>+</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                  </div>
                )}

                {/* Barra de Navegación Flotante Translúcida Ovalada con Efecto Frosted Glass */}
                <div style={{
                  position: 'absolute',
                  bottom: '12px',
                  left: '14px',
                  right: '14px',
                  height: '42px',
                  backgroundColor: 'rgba(255, 255, 255, 0.72)',
                  backdropFilter: 'blur(16px)',
                  WebkitBackdropFilter: 'blur(16px)',
                  borderRadius: '24px',
                  border: '1px solid rgba(255, 255, 255, 0.65)',
                  boxShadow: '0 6px 20px rgba(0, 0, 0, 0.1)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-around',
                  padding: '0 8px',
                  zIndex: 15
                }}>
                  <div style={{ textAlign: 'center', color: settings.app_primary_color || '#B30401', fontWeight: 800, fontSize: '9px' }}>
                    <div>🏠</div>
                    <div>Menú</div>
                  </div>
                  <div style={{ textAlign: 'center', color: '#6B7280', fontSize: '9px', fontWeight: 600 }}>
                    <div>🎮</div>
                    <div>Jugar</div>
                  </div>
                  <div style={{ textAlign: 'center', color: '#6B7280', fontSize: '9px', fontWeight: 600 }}>
                    <div>📍</div>
                    <div>Rastrear</div>
                  </div>
                  <div style={{ textAlign: 'center', color: '#6B7280', fontSize: '9px', fontWeight: 600 }}>
                    <div>👤</div>
                    <div>Cuenta</div>
                  </div>
                </div>

              </div>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
