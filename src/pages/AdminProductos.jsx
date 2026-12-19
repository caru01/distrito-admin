import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, Boxes, CheckCircle, ChevronLeft, ChevronRight, Copy,
  Eye, Image as ImageIcon, Package, Pencil, Percent, Plus, RefreshCw, Search,
  Star, Tag, Trash2, Upload, X, XCircle,
  ChevronUp, ChevronDown, GripVertical, ArrowUpDown
} from 'lucide-react';
import { API_URL } from '../config/api';
import { formatCurrency, formatNumber } from '../utils/formatters';
import { smartTitleCase, smartSentenceCase } from '../utils/textFormat';
import { optimizeImageFile } from '../utils/imageOptimizer';
import { authFetch } from '../utils/http';
import CopMoneyInput from '../components/CopMoneyInput';

const PAGE_SIZE = 10;
const QUICK_DISCOUNT_PERCENTS = [5, 10, 15, 20, 25, 30, 50];
const EMPTY_PRODUCT = {
  id: null, title: '', description: '', price: '', category: '', image: '',
  status: 'Activo', is_featured: false, stock: 0, barcode: '', track_stock: false,
  low_stock_threshold: 5, inventory_unit: 'unidad', inventory_unit_cost: 0,
  adicionales_ids: [], units_count: 1,
  has_discount: false, original_price: '', discount_type: 'percentage', discount_value: '',
};

function computeProductDiscountPreview(prod) {
  const wantDiscount = Boolean(prod?.has_discount);
  const rawBase = wantDiscount
    ? (prod?.original_price !== '' && prod?.original_price !== null && prod?.original_price !== undefined ? prod.original_price : prod?.price)
    : prod?.price;
  const basePrice = Math.max(0, Math.round(Number(rawBase) || 0));
  if (!wantDiscount || basePrice <= 0) {
    return {
      hasDiscount: false,
      basePrice,
      finalPrice: basePrice,
      savings: 0,
      percent: 0,
      isValid: false,
    };
  }

  const type = prod?.discount_type || 'percentage';
  const rawVal = Math.max(0, Number(prod?.discount_value) || 0);
  let finalPrice = basePrice;

  if (type === 'percentage') {
    const pct = Math.min(99, Math.max(0, rawVal));
    finalPrice = Math.max(0, Math.round(basePrice * (1 - pct / 100)));
  } else if (type === 'amount') {
    const amt = Math.min(basePrice, Math.round(rawVal));
    finalPrice = Math.max(0, basePrice - amt);
  } else if (type === 'fixed_price') {
    finalPrice = rawVal > 0 ? Math.max(0, Math.round(rawVal)) : basePrice;
  }

  const savings = Math.max(0, basePrice - finalPrice);
  const isValid = rawVal > 0 && finalPrice < basePrice;
  const percent = isValid ? Math.min(99, Math.max(1, Math.round((savings / basePrice) * 100))) : 0;

  return {
    hasDiscount: isValid,
    basePrice,
    finalPrice: isValid ? finalPrice : basePrice,
    savings: isValid ? savings : 0,
    percent,
    isValid,
  };
}

function productStockState(product) {
  if (!product.track_stock) return { label: 'Sin control', tone: 'neutral' };
  const stock = Number(product.stock || 0);
  if (stock <= 0) return { label: 'Agotado', tone: 'danger' };
  if (stock <= Number(product.low_stock_threshold || 5)) return { label: `${formatNumber(stock)} · Bajo`, tone: 'warning' };
  return { label: `${formatNumber(stock)} ${product.inventory_unit || 'unid.'}`, tone: 'success' };
}

function ProductImage({ product, size = 'table' }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [product.image]);
  return product.image && !failed
    ? <img className={`product-image product-image-${size}`} src={product.image} alt={product.title} loading="lazy" decoding="async" onError={() => setFailed(true)} />
    : <span className={`product-image product-image-${size} product-image-empty`}><ImageIcon size={size === 'preview' ? 42 : 20} /></span>;
}

export default function AdminProductos() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [filters, setFilters] = useState({ search: '', category: '', status: '', featured: '', discount: '', stock: '', sort: 'custom' });
  const [page, setPage] = useState(1);
  const [currentProduct, setCurrentProduct] = useState(EMPTY_PRODUCT);
  const [previewProduct, setPreviewProduct] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [optimizingImage, setOptimizingImage] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState(null);
  const [draggedProduct, setDraggedProduct] = useState(null);
  const [reordering, setReordering] = useState(false);

  const saveReorderedProducts = async (newProductsList) => {
    setReordering(true);
    try {
      const res = await authFetch(`${API_URL}/admin/products/reorder`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ orderedIds: newProductsList.map((p) => p.id) }),
      });
      const data = await res.json();
      if (data.status !== 'ok') {
        fetchData({ silent: true });
      }
    } catch (err) {
      console.error(err);
      fetchData({ silent: true });
    } finally {
      setReordering(false);
    }
  };

  const handleMoveProduct = async (product, direction) => {
    const currentIndex = filteredProducts.findIndex((p) => p.id === product.id);
    if (currentIndex === -1) return;
    const targetIndex = currentIndex + direction;
    if (targetIndex < 0 || targetIndex >= filteredProducts.length) return;

    const targetProduct = filteredProducts[targetIndex];

    const newProducts = [...products];
    const fromIdx = newProducts.findIndex((p) => p.id === product.id);
    const toIdx = newProducts.findIndex((p) => p.id === targetProduct.id);
    if (fromIdx === -1 || toIdx === -1) return;

    const [moved] = newProducts.splice(fromIdx, 1);
    newProducts.splice(toIdx, 0, moved);

    const updatedWithOrder = newProducts.map((p, idx) => ({ ...p, sort_order: idx + 1 }));
    setProducts(updatedWithOrder);
    await saveReorderedProducts(updatedWithOrder);
  };

  const handleDragStart = (e, product) => {
    setDraggedProduct(product);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(product.id));
  };

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const handleDrop = async (e, targetProduct) => {
    e.preventDefault();
    const sourceId = e.dataTransfer.getData('text/plain') || draggedProduct?.id;
    setDraggedProduct(null);
    if (!sourceId || String(sourceId) === String(targetProduct.id)) return;

    const newProducts = [...products];
    const fromIdx = newProducts.findIndex((p) => String(p.id) === String(sourceId));
    const toIdx = newProducts.findIndex((p) => String(p.id) === String(targetProduct.id));
    if (fromIdx === -1 || toIdx === -1) return;

    const [moved] = newProducts.splice(fromIdx, 1);
    newProducts.splice(toIdx, 0, moved);

    const updatedWithOrder = newProducts.map((p, idx) => ({ ...p, sort_order: idx + 1 }));
    setProducts(updatedWithOrder);
    await saveReorderedProducts(updatedWithOrder);
  };

  const fetchData = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    setNotice(null);
    try {
      const [productsResponse, categoriesResponse] = await Promise.all([
        authFetch(`${API_URL}/admin/products`),
        authFetch(`${API_URL}/admin/categories`),
      ]);
      const [productsData, categoriesData] = await Promise.all([productsResponse.json(), categoriesResponse.json()]);
      if (!productsResponse.ok || productsData.status !== 'ok') throw new Error(productsData.error || 'No fue posible cargar los productos.');
      if (!categoriesResponse.ok || categoriesData.status !== 'ok') throw new Error(categoriesData.error || 'No fue posible cargar las categorías.');
      setProducts(productsData.products || []);
      setCategories(categoriesData.categories || []);
    } catch (error) {
      setNotice({ type: 'error', text: error.message || 'No fue posible cargar el catálogo.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const filteredProducts = useMemo(() => {
    const query = filters.search.trim().toLocaleLowerCase('es');
    return products.filter((product) => {
      if (query && ![product.title, product.description, product.barcode, product.category].some((value) => String(value || '').toLocaleLowerCase('es').includes(query))) return false;
      if (filters.category && product.category !== filters.category) return false;
      if (filters.status && product.status !== filters.status) return false;
      if (filters.featured === 'yes' && !product.is_featured) return false;
      if (filters.featured === 'no' && product.is_featured) return false;
      const isDiscounted = Boolean(product.has_discount) && Number(product.original_price) > Number(product.price);
      if (filters.discount === 'yes' && !isDiscounted) return false;
      if (filters.discount === 'no' && isDiscounted) return false;
      const stock = Number(product.stock || 0);
      const threshold = Number(product.low_stock_threshold || 5);
      if (filters.stock === 'out' && (!product.track_stock || stock > 0)) return false;
      if (filters.stock === 'low' && (!product.track_stock || stock <= 0 || stock > threshold)) return false;
      if (filters.stock === 'controlled' && !product.track_stock) return false;
      return true;
    }).sort((a, b) => {
      if (filters.sort === 'custom') return (a.sort_order ?? 0) - (b.sort_order ?? 0);
      if (filters.sort === 'name_asc') return a.title.localeCompare(b.title, 'es');
      if (filters.sort === 'name_desc') return b.title.localeCompare(a.title, 'es');
      if (filters.sort === 'price_asc') return Number(a.price) - Number(b.price);
      if (filters.sort === 'price_desc') return Number(b.price) - Number(a.price);
      if (filters.sort === 'stock_asc') return Number(a.stock || 0) - Number(b.stock || 0);
      return new Date(b.updated_at || b.created_at || 0) - new Date(a.updated_at || a.created_at || 0);
    });
  }, [filters, products]);

  useEffect(() => { setPage(1); }, [filters]);
  const pageCount = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  useEffect(() => { if (page > pageCount) setPage(pageCount); }, [page, pageCount]);
  const visibleProducts = filteredProducts.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const allAdicionales = useMemo(() => {
    return products.filter((p) => p.category === 'Adicionales' && p.id !== currentProduct.id && p.status === 'Activo');
  }, [products, currentProduct.id]);

  const stats = useMemo(() => ({
    total: products.length,
    active: products.filter((product) => product.status === 'Activo').length,
    discounted: products.filter((product) => product.has_discount && Number(product.original_price) > Number(product.price)).length,
    low: products.filter((product) => product.track_stock && Number(product.stock || 0) > 0 && Number(product.stock || 0) <= Number(product.low_stock_threshold || 5)).length,
    out: products.filter((product) => product.track_stock && Number(product.stock || 0) <= 0).length,
  }), [products]);

  const openProduct = (product = null, duplicate = false) => {
    if (!product) setCurrentProduct(EMPTY_PRODUCT);
    else {
      const hasActiveDiscount = Boolean(product.has_discount) && Number(product.original_price) > Number(product.price);
      setCurrentProduct({
        ...EMPTY_PRODUCT,
        ...product,
        id: duplicate ? null : product.id,
        title: duplicate ? `${product.title} (copia)` : product.title,
        barcode: duplicate ? '' : (product.barcode || ''),
        adicionales_ids: Array.isArray(product.adicionales_ids) ? product.adicionales_ids : [],
        has_discount: hasActiveDiscount,
        original_price: hasActiveDiscount ? Number(product.original_price) : Number(product.price || 0),
        discount_type: product.discount_type || 'percentage',
        discount_value: hasActiveDiscount ? Number(product.discount_value || 0) : '',
      });
    }
    setIsModalOpen(true);
  };

  const updateProduct = (field, value) => setCurrentProduct((current) => ({ ...current, [field]: value }));

  const toggleDiscount = (enabled) => {
    setCurrentProduct((current) => {
      if (enabled) {
        const baseOrig = Number(current.original_price) > 0
          ? Number(current.original_price)
          : (Number(current.price) > 0 ? Number(current.price) : '');
        return {
          ...current,
          has_discount: true,
          original_price: baseOrig,
          discount_type: current.discount_type || 'percentage',
          discount_value: Number(current.discount_value) > 0 ? current.discount_value : 10,
        };
      }
      const restoredPrice = Number(current.original_price) > 0 ? Number(current.original_price) : current.price;
      return {
        ...current,
        has_discount: false,
        price: restoredPrice,
        original_price: '',
        discount_value: '',
      };
    });
  };

  const uploadImage = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return setNotice({ type: 'error', text: 'Selecciona una imagen válida (JPG, PNG o WebP).' });
    if (file.size > 15 * 1024 * 1024) return setNotice({ type: 'error', text: 'La imagen supera el máximo permitido de 15 MB.' });
    try {
      setOptimizingImage(true);
      setNotice(null);
      const optimizedDataUrl = await optimizeImageFile(file, {
        maxWidth: 1000,
        maxHeight: 1000,
        quality: 0.82,
      });
      updateProduct('image', optimizedDataUrl);
    } catch (err) {
      setNotice({ type: 'error', text: err.message || 'Error al procesar y optimizar la imagen.' });
    } finally {
      setOptimizingImage(false);
      event.target.value = '';
    }
  };

  const handleSave = async (event) => {
    event.preventDefault();
    setNotice(null);
    const discountPreview = computeProductDiscountPreview(currentProduct);
    const effectiveBasePrice = currentProduct.has_discount
      ? Number(currentProduct.original_price)
      : Number(currentProduct.price);
    if (!currentProduct.title.trim() || !Number.isFinite(effectiveBasePrice) || effectiveBasePrice < 0 || !currentProduct.category) {
      setNotice({ type: 'error', text: 'Completa nombre, categoría y un precio válido.' });
      return;
    }
    if (currentProduct.has_discount && !discountPreview.isValid) {
      setNotice({ type: 'error', text: 'Ingresa un descuento válido menor al precio normal (o desactiva la opción de descuento).' });
      return;
    }
    const finalPriceToSend = currentProduct.has_discount ? discountPreview.finalPrice : Math.round(effectiveBasePrice);
    setSaving(true);
    try {
      const response = await authFetch(currentProduct.id ? `${API_URL}/admin/products/${currentProduct.id}` : `${API_URL}/admin/products`, {
        method: currentProduct.id ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...currentProduct,
          title: smartTitleCase(currentProduct.title),
          description: smartSentenceCase(currentProduct.description),
          price: finalPriceToSend,
          has_discount: Boolean(currentProduct.has_discount && discountPreview.isValid),
          original_price: currentProduct.has_discount && discountPreview.isValid ? discountPreview.basePrice : null,
          discount_type: currentProduct.discount_type || 'percentage',
          discount_value: currentProduct.has_discount && discountPreview.isValid ? Number(currentProduct.discount_value) : 0,
          stock: Number(currentProduct.stock || 0),
          low_stock_threshold: Number(currentProduct.low_stock_threshold || 0),
          inventory_unit_cost: Number(currentProduct.inventory_unit_cost || 0),
          barcode: currentProduct.barcode.trim(),
          adicionales_ids: Array.isArray(currentProduct.adicionales_ids) ? currentProduct.adicionales_ids : [],
          units_count: Number(currentProduct.units_count) >= 0 ? Number(currentProduct.units_count) : 1,
        }),
      });

      const contentType = response.headers.get('content-type') || '';
      let data = {};
      if (contentType.includes('application/json')) {
        data = await response.json();
      } else {
        if (!response.ok) {
          if (response.status === 413) {
            throw new Error('La imagen es demasiado pesada para el servidor (Error 413). Selecciona otra imagen.');
          }
          throw new Error(`Error en el servidor (HTTP ${response.status}).`);
        }
      }

      if (!response.ok || data.status !== 'ok') throw new Error(data.error || 'No fue posible guardar el producto.');
      setProducts((current) => currentProduct.id ? current.map((product) => product.id === data.product.id ? data.product : product) : [data.product, ...current]);
      setIsModalOpen(false);
      setNotice({ type: 'success', text: `${currentProduct.title} se guardó correctamente.` });
    } catch (error) {
      setNotice({ type: 'error', text: error.message || 'No fue posible guardar el producto.' });
    } finally {
      setSaving(false);
    }
  };

  const quickUpdate = async (product, changes) => {
    setBusyId(product.id);
    setNotice(null);
    try {
      const response = await authFetch(`${API_URL}/admin/products/${product.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...product, ...changes }),
      });
      const data = await response.json();
      if (!response.ok || data.status !== 'ok') throw new Error(data.error || 'No fue posible actualizar el producto.');
      setProducts((current) => current.map((item) => item.id === product.id ? data.product : item));
    } catch (error) {
      setNotice({ type: 'error', text: error.message || 'No fue posible actualizar el producto.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (product) => {
    if (!window.confirm(`¿Eliminar “${product.title}”? Esta acción no se puede deshacer.`)) return;
    setBusyId(product.id);
    try {
      const response = await authFetch(`${API_URL}/admin/products/${product.id}`, { method: 'DELETE' });
      const data = await response.json();
      if (!response.ok || data.status !== 'ok') throw new Error(data.error || 'No fue posible eliminar el producto.');
      setProducts((current) => current.filter((item) => item.id !== product.id));
      setNotice({ type: 'success', text: `${product.title} fue eliminado.` });
    } catch (error) {
      setNotice({ type: 'error', text: error.message || 'No fue posible eliminar el producto.' });
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <div className="ds-loader-container"><div className="ds-loader" /><p>Cargando catálogo…</p></div>;

  const start = filteredProducts.length ? (page - 1) * PAGE_SIZE + 1 : 0;
  const end = Math.min(page * PAGE_SIZE, filteredProducts.length);
  const hasFilters = Object.entries(filters).some(([key, value]) => key !== 'sort' && value);

  return (
    <div className="ds-page products-page">
      <header className="ds-page-header">
        <div><span className="ds-page-kicker">Catálogo e inventario</span><h1 className="ds-page-title">Productos</h1><p className="ds-page-subtitle">Administra disponibilidad, precios, imágenes y existencias desde un solo lugar.</p></div>
        <div className="ds-page-actions"><button className="ds-btn ds-btn-secondary" onClick={() => fetchData({ silent: true })}><RefreshCw size={18} /> Actualizar</button><button className="ds-btn ds-btn-primary" onClick={() => openProduct()}><Plus size={19} /> Nuevo producto</button></div>
      </header>

      {notice && <div className={`ds-inline-alert ds-inline-alert-${notice.type === 'success' ? 'success' : 'danger'}`} role="alert">{notice.type === 'success' ? <CheckCircle size={19} /> : <XCircle size={19} />}<span>{notice.text}</span></div>}

      <section className="product-kpi-grid">
        <article><Package size={21} /><div><strong>{stats.total}</strong><span>Total</span></div></article>
        <article><CheckCircle size={21} /><div><strong>{stats.active}</strong><span>Activos</span></div></article>
        <article style={stats.discounted > 0 ? { borderColor: 'rgba(16, 185, 129, 0.45)' } : undefined}><Tag size={21} color={stats.discounted > 0 ? '#10B981' : undefined} /><div><strong>{stats.discounted}</strong><span>Con descuento</span></div></article>
        <article className={stats.low ? 'warning' : ''}><AlertTriangle size={21} /><div><strong>{stats.low}</strong><span>Stock bajo</span></div></article>
        <article className={stats.out ? 'danger' : ''}><Boxes size={21} /><div><strong>{stats.out}</strong><span>Agotados</span></div></article>
      </section>

      <section className="ds-card product-catalog-card">
        <div className="product-toolbar">
          <div className="ds-search product-search"><Search className="ds-search-icon" size={18} /><input className="ds-search-input" value={filters.search} onChange={(event) => setFilters({ ...filters, search: event.target.value })} placeholder="Buscar por nombre, categoría o código…" /></div>
          <select className="ds-select" value={filters.category} onChange={(event) => setFilters({ ...filters, category: event.target.value })}><option value="">Todas las categorías</option>{categories.map((category) => <option key={category.id} value={category.name}>{category.name}</option>)}</select>
          <select className="ds-select" value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}><option value="">Todos los estados</option><option value="Activo">Activos</option><option value="Inactivo">Inactivos</option></select>
          <select className="ds-select" value={filters.discount} onChange={(event) => setFilters({ ...filters, discount: event.target.value })}><option value="">Todas las tarifas</option><option value="yes">Con descuento</option><option value="no">Precio normal</option></select>
          <select className="ds-select" value={filters.stock} onChange={(event) => setFilters({ ...filters, stock: event.target.value })}><option value="">Cualquier inventario</option><option value="controlled">Con control</option><option value="low">Stock bajo</option><option value="out">Agotados</option></select>
          <select className="ds-select" value={filters.featured} onChange={(event) => setFilters({ ...filters, featured: event.target.value })}><option value="">Todos</option><option value="yes">Destacados</option><option value="no">No destacados</option></select>
          <select className="ds-select" value={filters.sort} onChange={(event) => setFilters({ ...filters, sort: event.target.value })}><option value="custom">Orden personalizado (Tienda Web)</option><option value="updated_desc">Actualizados recientemente</option><option value="name_asc">Nombre A–Z</option><option value="name_desc">Nombre Z–A</option><option value="price_asc">Menor precio</option><option value="price_desc">Mayor precio</option><option value="stock_asc">Menor existencia</option></select>
          {hasFilters && <button className="ds-btn ds-btn-ghost" onClick={() => setFilters({ search: '', category: '', status: '', featured: '', discount: '', stock: '', sort: 'custom' })}><X size={17} /> Limpiar</button>}
        </div>

        <div className="ds-table-container product-table-container">
          <table className="ds-table product-table">
            <thead><tr><th style={{ width: '80px', textAlign: 'center' }}>Posición</th><th>Producto</th><th>Categoría</th><th>Precio</th><th>Inventario</th><th>Visible</th><th>Destacado</th><th className="product-actions-heading">Acciones</th></tr></thead>
            <tbody>{visibleProducts.map((product, visibleIdx) => { 
              const stockState = productStockState(product); 
              const overallIdx = (page - 1) * PAGE_SIZE + visibleIdx;
              const canMoveUp = overallIdx > 0;
              const canMoveDown = overallIdx < filteredProducts.length - 1;
              const isReorderDisabled = Boolean(filters.search.trim()) || filters.sort !== 'custom';

              return <tr key={product.id}>
                <td>
                  <div 
                    draggable={!isReorderDisabled}
                    onDragStart={(e) => handleDragStart(e, product)}
                    onDragOver={handleDragOver}
                    onDrop={(e) => handleDrop(e, product)}
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px', cursor: isReorderDisabled ? 'default' : 'grab' }}
                  >
                    <GripVertical size={16} style={{ color: isReorderDisabled ? '#444' : '#888' }} />
                    <button 
                      type="button"
                      className="ds-btn-icon ds-btn-secondary" 
                      style={{ width: '26px', height: '26px', padding: 0 }}
                      disabled={!canMoveUp || isReorderDisabled || reordering}
                      onClick={() => handleMoveProduct(product, -1)}
                      title="Mover arriba"
                    >
                      <ChevronUp size={15} />
                    </button>
                    <button 
                      type="button"
                      className="ds-btn-icon ds-btn-secondary" 
                      style={{ width: '26px', height: '26px', padding: 0 }}
                      disabled={!canMoveDown || isReorderDisabled || reordering}
                      onClick={() => handleMoveProduct(product, 1)}
                      title="Mover abajo"
                    >
                      <ChevronDown size={15} />
                    </button>
                  </div>
                </td>
                <td><div className="product-name-cell"><ProductImage product={product} /><div><strong>{product.title}</strong><span>{product.description || 'Sin descripción'}</span>{product.barcode && <small>Cod. {product.barcode}</small>}</div></div></td>
                <td><span className="ds-badge ds-badge-neutral">{product.category || 'Sin categoría'}</span></td>
                <td>
                  {product.has_discount && Number(product.original_price) > Number(product.price) ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        <strong style={{ color: '#10B981' }}>{formatCurrency(product.price)}</strong>
                        <span style={{
                          fontSize: '10.5px',
                          fontWeight: 800,
                          padding: '1px 6px',
                          borderRadius: '999px',
                          background: 'rgba(239, 68, 68, 0.14)',
                          color: '#EF4444'
                        }}>
                          -{product.discount_percent || Math.round(((Number(product.original_price) - Number(product.price)) / Number(product.original_price)) * 100)}%
                        </span>
                      </div>
                      <small style={{ textDecoration: 'line-through', color: 'var(--ds-text-muted)', fontSize: '11.5px' }}>
                        {formatCurrency(product.original_price)}
                      </small>
                    </div>
                  ) : (
                    <strong>{formatCurrency(product.price)}</strong>
                  )}
                  {Number(product.inventory_unit_cost) > 0 && <small className="product-cost">Costo {formatCurrency(product.inventory_unit_cost)}</small>}
                </td>
                <td><span className={`ds-badge ds-badge-${stockState.tone}`}><Boxes size={13} /> {stockState.label}</span></td>
                <td><button className={`ds-switch ${product.status === 'Activo' ? 'active' : ''}`} disabled={busyId === product.id} onClick={() => quickUpdate(product, { status: product.status === 'Activo' ? 'Inactivo' : 'Activo' })} aria-label={`${product.status === 'Activo' ? 'Ocultar' : 'Publicar'} ${product.title}`} aria-pressed={product.status === 'Activo'}><i /></button></td>
                <td><button className={`product-feature-button ${product.is_featured ? 'active' : ''}`} disabled={busyId === product.id} onClick={() => quickUpdate(product, { is_featured: !product.is_featured })} aria-label={`${product.is_featured ? 'Quitar de' : 'Agregar a'} destacados`} aria-pressed={product.is_featured}><Star size={21} fill={product.is_featured ? 'currentColor' : 'none'} /></button></td>
                <td><div className="product-row-actions"><button className="ds-btn-icon ds-btn-secondary" onClick={() => setPreviewProduct(product)} aria-label={`Ver ${product.title}`}><Eye size={16} /></button><button className="ds-btn-icon ds-btn-secondary" onClick={() => openProduct(product)} aria-label={`Editar ${product.title}`}><Pencil size={16} /></button><button className="ds-btn-icon ds-btn-secondary" onClick={() => openProduct(product, true)} aria-label={`Duplicar ${product.title}`}><Copy size={16} /></button><button className="ds-btn-icon ds-btn-danger" disabled={busyId === product.id} onClick={() => handleDelete(product)} aria-label={`Eliminar ${product.title}`}><Trash2 size={16} /></button></div></td>
              </tr>; 
            })}</tbody>
          </table>
          {!visibleProducts.length && <div className="ds-empty-state"><Package size={38} /><strong>No encontramos productos</strong><span>Ajusta los filtros o crea un producto nuevo.</span></div>}
        </div>

        <div className="product-mobile-list">{visibleProducts.map((product, visibleIdx) => { 
          const stockState = productStockState(product); 
          const overallIdx = (page - 1) * PAGE_SIZE + visibleIdx;
          const canMoveUp = overallIdx > 0;
          const canMoveDown = overallIdx < filteredProducts.length - 1;
          const isReorderDisabled = Boolean(filters.search.trim()) || filters.sort !== 'custom';

          return <article key={product.id} className="product-mobile-card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px', borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: '8px' }}>
              <span style={{ fontSize: '13px', color: '#BDBDBD', fontWeight: '500' }}>Posición #{overallIdx + 1}</span>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button 
                  type="button" 
                  className="ds-btn-icon ds-btn-secondary" 
                  style={{ width: '30px', height: '30px', padding: 0 }}
                  disabled={!canMoveUp || isReorderDisabled || reordering} 
                  onClick={() => handleMoveProduct(product, -1)} 
                  title="Mover arriba"
                >
                  <ChevronUp size={16} />
                </button>
                <button 
                  type="button" 
                  className="ds-btn-icon ds-btn-secondary" 
                  style={{ width: '30px', height: '30px', padding: 0 }}
                  disabled={!canMoveDown || isReorderDisabled || reordering} 
                  onClick={() => handleMoveProduct(product, 1)} 
                  title="Mover abajo"
                >
                  <ChevronDown size={16} />
                </button>
              </div>
            </div>
            <div className="product-mobile-heading"><ProductImage product={product} /><div><strong>{product.title}</strong><span>{product.category || 'Sin categoría'}</span></div><div style={{ textAlign: 'right' }}>{product.has_discount && Number(product.original_price) > Number(product.price) ? (<><strong style={{ color: '#10B981', display: 'block' }}>{formatCurrency(product.price)}</strong><small style={{ textDecoration: 'line-through', color: 'var(--ds-text-muted)', fontSize: '11px' }}>{formatCurrency(product.original_price)}</small></>) : <strong>{formatCurrency(product.price)}</strong>}</div></div><div className="product-mobile-meta"><span className={`ds-badge ds-badge-${product.status === 'Activo' ? 'success' : 'neutral'}`}>{product.status}</span>{product.has_discount && Number(product.original_price) > Number(product.price) && <span className="ds-badge ds-badge-danger">-{product.discount_percent || Math.round(((Number(product.original_price) - Number(product.price)) / Number(product.original_price)) * 100)}% OFF</span>}<span className={`ds-badge ds-badge-${stockState.tone}`}>{stockState.label}</span>{product.is_featured && <span className="ds-badge ds-badge-primary"><Star size={12} /> Destacado</span>}</div><div className="product-mobile-actions"><button className="ds-btn ds-btn-secondary" onClick={() => setPreviewProduct(product)}><Eye size={16} /> Ver</button><button className="ds-btn ds-btn-secondary" onClick={() => openProduct(product)}><Pencil size={16} /> Editar</button><button className="ds-btn ds-btn-danger" onClick={() => handleDelete(product)}><Trash2 size={16} /></button></div></article>; 
        })}{!visibleProducts.length && <div className="ds-empty-state"><Package size={38} /><strong>No encontramos productos</strong></div>}</div>

        <footer className="product-pagination"><span>Mostrando {start}–{end} de {filteredProducts.length}</span><div><button className="ds-btn-icon ds-btn-secondary" disabled={page === 1} onClick={() => setPage((value) => value - 1)} aria-label="Página anterior"><ChevronLeft size={18} /></button><strong>Página {page} de {pageCount}</strong><button className="ds-btn-icon ds-btn-secondary" disabled={page === pageCount} onClick={() => setPage((value) => value + 1)} aria-label="Página siguiente"><ChevronRight size={18} /></button></div></footer>
      </section>

      {isModalOpen && <div className="ds-modal-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setIsModalOpen(false); }}><div className="ds-modal ds-modal-xl product-modal" role="dialog" aria-modal="true" aria-labelledby="product-modal-title"><form onSubmit={handleSave}>
        <div className="ds-modal-header"><div><span className="ds-page-kicker">{currentProduct.id ? 'Edición' : 'Nuevo registro'}</span><h2 id="product-modal-title" className="ds-modal-title">{currentProduct.id ? currentProduct.title : 'Crear producto'}</h2></div><button type="button" className="ds-modal-close" disabled={saving} onClick={() => setIsModalOpen(false)} aria-label="Cerrar"><X size={22} /></button></div>
        <div className="ds-modal-body"><div className="product-form-layout">
          <section className="ds-form"><div className="product-form-section"><strong>Información de venta</strong><span>Datos visibles en la tienda.</span></div><div className="ds-form-group"><label className="ds-form-label" htmlFor="product-name">Nombre</label><input id="product-name" className="ds-input" required maxLength={255} value={currentProduct.title} onChange={(event) => updateProduct('title', event.target.value)} /></div><div className="ds-form-group"><label className="ds-form-label" htmlFor="product-description">Descripción</label><textarea id="product-description" className="ds-textarea" maxLength={1000} value={currentProduct.description} onChange={(event) => updateProduct('description', event.target.value)} /></div><div className="ds-form-grid"><div className="ds-form-group"><label className="ds-form-label" htmlFor="product-price">{currentProduct.has_discount ? 'Precio normal (antes del dcto.)' : 'Precio'}</label><CopMoneyInput id="product-price" required placeholder="Ej: 25.000" value={currentProduct.has_discount ? currentProduct.original_price : currentProduct.price} onValueChange={(raw) => updateProduct(currentProduct.has_discount ? 'original_price' : 'price', raw)} /></div><div className="ds-form-group"><label className="ds-form-label" htmlFor="product-category">Categoría</label><select id="product-category" className="ds-select" required value={currentProduct.category} onChange={(event) => updateProduct('category', event.target.value)}><option value="">Selecciona…</option>{categories.map((category) => <option key={category.id} value={category.name}>{category.name}</option>)}</select></div></div>
            {(() => {
              const dp = computeProductDiscountPreview(currentProduct);
              return (
                <div style={{
                  padding: '12px 14px',
                  borderRadius: '12px',
                  border: currentProduct.has_discount ? '1.5px solid rgba(16, 185, 129, 0.45)' : '1px solid var(--ds-border, #E2E8F0)',
                  background: currentProduct.has_discount ? 'rgba(16, 185, 129, 0.06)' : 'var(--ds-bg-elevated, rgba(148,163,184,0.06))',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}>
                  <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', cursor: 'pointer' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Percent size={17} color={currentProduct.has_discount ? '#10B981' : 'var(--ds-text-secondary)'} />
                      <div>
                        <strong style={{ display: 'block', fontSize: '13.5px', color: 'var(--ds-text-primary)' }}>
                          Aplicar descuento a este producto
                        </strong>
                        <small style={{ fontSize: '11.5px', color: 'var(--ds-text-muted)' }}>
                          Muestra el precio anterior tachado y la oferta en la tienda
                        </small>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(currentProduct.has_discount)}
                      onChange={(e) => toggleDiscount(e.target.checked)}
                      style={{ width: '18px', height: '18px', accentColor: '#10B981', cursor: 'pointer' }}
                    />
                  </label>

                  {currentProduct.has_discount && (
                    <>
                      <div className="ds-form-grid" style={{ marginTop: '2px' }}>
                        <div className="ds-form-group" style={{ marginBottom: 0 }}>
                          <label className="ds-form-label" htmlFor="product-discount-type">Tipo de descuento</label>
                          <select
                            id="product-discount-type"
                            className="ds-select"
                            value={currentProduct.discount_type || 'percentage'}
                            onChange={(e) => updateProduct('discount_type', e.target.value)}
                          >
                            <option value="percentage">Porcentaje (%)</option>
                            <option value="amount">Descontar valor ($ COP)</option>
                            <option value="fixed_price">Fijar precio final de oferta ($)</option>
                          </select>
                        </div>
                        <div className="ds-form-group" style={{ marginBottom: 0 }}>
                          <label className="ds-form-label" htmlFor="product-discount-value">
                            {currentProduct.discount_type === 'amount'
                              ? 'Valor a descontar ($)'
                              : currentProduct.discount_type === 'fixed_price'
                                ? 'Precio final en oferta ($)'
                                : 'Porcentaje de dcto. (%)'}
                          </label>
                          {(currentProduct.discount_type || 'percentage') === 'percentage' ? (
                            <input
                              id="product-discount-value"
                              type="number"
                              min="1"
                              max="99"
                              step="1"
                              className="ds-input"
                              placeholder="Ej: 15"
                              value={currentProduct.discount_value}
                              onChange={(e) => updateProduct('discount_value', e.target.value)}
                            />
                          ) : (
                            <CopMoneyInput
                              id="product-discount-value"
                              placeholder="Ej: 3.000"
                              value={currentProduct.discount_value}
                              onValueChange={(raw) => updateProduct('discount_value', raw)}
                            />
                          )}
                        </div>
                      </div>

                      {(currentProduct.discount_type || 'percentage') === 'percentage' && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                          {QUICK_DISCOUNT_PERCENTS.map((pct) => {
                            const active = Number(currentProduct.discount_value) === pct;
                            return (
                              <button
                                key={pct}
                                type="button"
                                onClick={() => updateProduct('discount_value', pct)}
                                style={{
                                  padding: '3px 9px',
                                  borderRadius: '999px',
                                  fontSize: '11.5px',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  border: active ? '1.5px solid #10B981' : '1px solid var(--ds-border, #CBD5E1)',
                                  background: active ? '#10B981' : 'var(--ds-bg-surface, #FFFFFF)',
                                  color: active ? '#FFFFFF' : 'var(--ds-text-secondary)'
                                }}
                              >
                                -{pct}%
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {dp.basePrice > 0 && (
                        <div style={{
                          padding: '8px 11px',
                          borderRadius: '8px',
                          background: 'var(--ds-bg-surface, #FFFFFF)',
                          border: '1px solid var(--ds-border, #E2E8F0)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: '8px',
                          fontSize: '12.5px'
                        }}>
                          {dp.isValid ? (
                            <>
                              <div>
                                <span style={{ color: 'var(--ds-text-muted)', textDecoration: 'line-through', marginRight: '8px' }}>
                                  {formatCurrency(dp.basePrice)}
                                </span>
                                <strong style={{ color: '#10B981', fontSize: '15px' }}>
                                  {formatCurrency(dp.finalPrice)}
                                </strong>
                              </div>
                              <span style={{
                                padding: '2px 8px',
                                borderRadius: '999px',
                                background: 'rgba(239, 68, 68, 0.14)',
                                color: '#EF4444',
                                fontWeight: 800,
                                fontSize: '11.5px'
                              }}>
                                -{dp.percent}% OFF · Ahorra {formatCurrency(dp.savings)}
                              </span>
                            </>
                          ) : (
                            <span style={{ color: '#D97706', fontWeight: 600 }}>
                              Ingresa un descuento menor al precio normal ({formatCurrency(dp.basePrice)}) para activar la oferta.
                            </span>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })()}
            <div className="ds-form-grid"><div className="ds-form-group"><label className="ds-form-label" htmlFor="product-units-count">Unidades de comida</label><input id="product-units-count" type="number" min="0" step="1" className="ds-input" value={currentProduct.units_count ?? 1} onChange={(event) => updateProduct('units_count', event.target.value)} placeholder="1 (combos: 2, 3...)" /><small style={{ color: 'var(--ds-text-muted)', fontSize: '11px', marginTop: '2px', display: 'block' }}>Unidades que cocina prepara (ej: 1 simple, 3 para un Trío).</small></div><div className="ds-form-group"><label className="ds-form-label" htmlFor="product-status">Estado</label><select id="product-status" className="ds-select" value={currentProduct.status} onChange={(event) => updateProduct('status', event.target.value)}><option value="Activo">Activo</option><option value="Inactivo">Inactivo</option></select></div></div><div className="ds-form-group"><label className="product-feature-field"><input type="checkbox" checked={currentProduct.is_featured} onChange={(event) => updateProduct('is_featured', event.target.checked)} /><Star size={20} fill={currentProduct.is_featured ? 'currentColor' : 'none'} /><span><strong>Producto destacado</strong><small>Aparece primero en la tienda.</small></span></label></div>
          </section>
          <section className="ds-form"><div className="product-form-section"><strong>Imagen</strong><span>Archivo o URL del producto.</span></div><div className="product-image-editor">{currentProduct.image ? <img key={currentProduct.image} src={currentProduct.image} alt="Vista previa" /> : <div><ImageIcon size={40} /><span>Sin imagen</span></div>}<div><label className="ds-btn ds-btn-secondary" style={{ opacity: optimizingImage ? 0.7 : 1, pointerEvents: optimizingImage ? 'none' : 'auto' }}>{optimizingImage ? <RefreshCw size={17} className="ds-spin" /> : <Upload size={17} />} {optimizingImage ? 'Optimizando…' : 'Subir imagen'}<input type="file" accept="image/*" onChange={uploadImage} disabled={optimizingImage} /></label>{currentProduct.image && <button type="button" className="ds-btn ds-btn-ghost" disabled={optimizingImage} onClick={() => updateProduct('image', '')}><Trash2 size={17} /> Quitar</button>}</div></div><div className="ds-form-group"><label className="ds-form-label" htmlFor="product-image-url">URL de imagen</label><input id="product-image-url" className="ds-input" value={currentProduct.image?.startsWith('data:') ? '' : currentProduct.image} onChange={(event) => updateProduct('image', event.target.value)} placeholder="https://…" /></div>
          </section>
          {allAdicionales.length > 0 && currentProduct.category !== 'Adicionales' && (
            <section className="ds-form product-adicionales-section" style={{ gridColumn: '1 / -1', borderTop: '1px solid var(--ds-border, #333)', paddingTop: '12px', marginTop: '4px' }}>
              <div className="product-form-section">
                <strong>🏷️ Adicionales y Salsas permitidos</strong>
                <span>Elige qué adicionales o salsas deseas ofrecer al cliente al agregar este producto. Si dejas todos desmarcados, se ofrecerán todos los adicionales activos disponibles.</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: '8px', maxHeight: '180px', overflowY: 'auto', padding: '6px 2px' }}>
                {allAdicionales.map((adicion) => {
                  const isChecked = Array.isArray(currentProduct.adicionales_ids) && currentProduct.adicionales_ids.includes(adicion.id);
                  return (
                    <label
                      key={adicion.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '8px 12px',
                        borderRadius: '10px',
                        border: isChecked ? '1px solid var(--ds-primary, #B30401)' : '1px solid var(--ds-border, #333)',
                        backgroundColor: isChecked ? 'rgba(179, 4, 1, 0.12)' : 'var(--ds-bg-elevated, #1E1E1E)',
                        cursor: 'pointer',
                        fontSize: '13px'
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={(e) => {
                          const cur = Array.isArray(currentProduct.adicionales_ids) ? [...currentProduct.adicionales_ids] : [];
                          const next = e.target.checked ? [...cur, adicion.id] : cur.filter((i) => i !== adicion.id);
                          updateProduct('adicionales_ids', next);
                        }}
                      />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: '600', color: 'var(--ds-text-primary, #FFF)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{adicion.title}</div>
                        <div style={{ fontSize: '11px', color: 'var(--ds-text-muted, #AAA)' }}>{formatCurrency(adicion.price)}</div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </section>
          )}
          <section className="ds-form product-inventory-section"><div className="product-form-section"><strong>Inventario</strong><span>La misma información usada por el módulo de existencias.</span></div><label className="announcement-publish-toggle"><input type="checkbox" checked={currentProduct.track_stock} onChange={(event) => updateProduct('track_stock', event.target.checked)} /><span className="ds-switch" aria-hidden="true"><i /></span><span><strong>Controlar existencias</strong><small>Impide vender cuando no hay stock.</small></span></label>{currentProduct.track_stock && <><div className="ds-form-grid-3"><div className="ds-form-group"><label className="ds-form-label" htmlFor="product-stock">Existencia</label><input id="product-stock" type="number" min="0" step="0.01" className="ds-input" value={currentProduct.stock} onChange={(event) => updateProduct('stock', event.target.value)} /></div><div className="ds-form-group"><label className="ds-form-label" htmlFor="product-threshold">Alerta mínima</label><input id="product-threshold" type="number" min="0" step="0.01" className="ds-input" value={currentProduct.low_stock_threshold} onChange={(event) => updateProduct('low_stock_threshold', event.target.value)} /></div><div className="ds-form-group"><label className="ds-form-label" htmlFor="product-unit">Unidad</label><select id="product-unit" className="ds-select" value={currentProduct.inventory_unit} onChange={(event) => updateProduct('inventory_unit', event.target.value)}><option value="unidad">Unidad</option><option value="porción">Porción</option><option value="gramo">Gramo</option><option value="mililitro">Mililitro</option></select></div></div><div className="ds-form-grid"><div className="ds-form-group"><label className="ds-form-label" htmlFor="product-cost">Costo unitario</label><input id="product-cost" type="number" min="0" step="1" className="ds-input" value={currentProduct.inventory_unit_cost} onChange={(event) => updateProduct('inventory_unit_cost', event.target.value)} /></div><div className="ds-form-group"><label className="ds-form-label" htmlFor="product-barcode">Código de barras</label><input id="product-barcode" inputMode="numeric" className="ds-input" value={currentProduct.barcode} onChange={(event) => updateProduct('barcode', event.target.value.replace(/\D/g, '').slice(0, 14))} placeholder="8 a 14 dígitos" /></div></div></>}
          </section>
        </div></div>
        <div className="ds-modal-footer"><button type="button" className="ds-btn ds-btn-secondary" disabled={saving} onClick={() => setIsModalOpen(false)}>Cancelar</button><button className="ds-btn ds-btn-primary" disabled={saving}>{saving ? 'Guardando…' : 'Guardar producto'}</button></div>
      </form></div></div>}

      {previewProduct && <div className="ds-modal-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setPreviewProduct(null); }}><div className="ds-modal product-preview-modal" role="dialog" aria-modal="true" aria-labelledby="product-preview-title"><div className="ds-modal-header"><h2 id="product-preview-title" className="ds-modal-title">Vista en tienda</h2><button className="ds-modal-close" onClick={() => setPreviewProduct(null)} aria-label="Cerrar"><X size={22} /></button></div><div className="ds-modal-body"><div className="product-store-preview"><ProductImage product={previewProduct} size="preview" /><div style={{ display: 'flex', gap: '6px', justifyContent: 'center', flexWrap: 'wrap' }}><span className="ds-badge ds-badge-neutral">{previewProduct.category}</span>{previewProduct.is_featured && <span className="ds-badge ds-badge-primary"><Star size={12} /> Destacado</span>}{previewProduct.has_discount && Number(previewProduct.original_price) > Number(previewProduct.price) && <span className="ds-badge ds-badge-danger">-{previewProduct.discount_percent || Math.round(((Number(previewProduct.original_price) - Number(previewProduct.price)) / Number(previewProduct.original_price)) * 100)}% OFF</span>}</div><h3>{previewProduct.title}</h3><p>{previewProduct.description || 'Sin descripción'}</p>{previewProduct.has_discount && Number(previewProduct.original_price) > Number(previewProduct.price) ? (<div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}><span style={{ textDecoration: 'line-through', color: 'var(--ds-text-muted)', fontSize: '15px' }}>{formatCurrency(previewProduct.original_price)}</span><strong style={{ color: '#10B981' }}>{formatCurrency(previewProduct.price)}</strong></div>) : <strong>{formatCurrency(previewProduct.price)}</strong>}<button className="ds-btn ds-btn-primary" type="button">Agregar al pedido</button></div></div></div></div>}
    </div>
  );
}
