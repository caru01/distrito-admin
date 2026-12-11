import React, { useEffect, useRef, useState } from 'react';
import { Download, ExternalLink, FileText, Loader2, ZoomIn, ZoomOut } from 'lucide-react';

export function isPdfSource(src) {
  if (!src || typeof src !== 'string') return false;
  const trimmed = src.trim().toLowerCase();
  return trimmed.startsWith('data:application/pdf') || /\.pdf(\?|#|$)/i.test(trimmed);
}

export function decodePdfBytes(src) {
  if (!src || typeof src !== 'string') return null;
  if (src.startsWith('data:')) {
    const commaIdx = src.indexOf(',');
    if (commaIdx === -1) return null;
    const base64 = src.slice(commaIdx + 1).replace(/\s/g, '');
    const binary = window.atob(base64);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
  return null;
}

export async function resolvePdfBlobAndBytes(src) {
  const inlineBytes = decodePdfBytes(src);
  if (inlineBytes) {
    const blob = new Blob([inlineBytes], { type: 'application/pdf' });
    return { blob, bytes: inlineBytes };
  }
  const res = await fetch(src);
  const buf = await res.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const blob = new Blob([bytes], { type: 'application/pdf' });
  return { blob, bytes };
}

export async function openPdfInNewTab(src) {
  try {
    const { blob } = await resolvePdfBlobAndBytes(src);
    const url = URL.createObjectURL(blob);
    const win = window.open(url, '_blank', 'noopener,noreferrer');
    if (!win) {
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
    setTimeout(() => URL.revokeObjectURL(url), 120_000);
  } catch (err) {
    console.error('Error abriendo PDF:', err);
  }
}

export async function downloadPdfFile(src, fileName = 'comprobante.pdf') {
  try {
    const { blob } = await resolvePdfBlobAndBytes(src);
    const url = URL.createObjectURL(blob);
    const safeName = fileName.toLowerCase().endsWith('.pdf') ? fileName : `${fileName}.pdf`;
    const a = document.createElement('a');
    a.href = url;
    a.download = safeName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  } catch (err) {
    console.error('Error descargando PDF:', err);
  }
}

function PdfPageCanvas({ pdfDoc, pageNumber, targetWidth, zoom }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    let renderTask = null;

    (async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled || !canvasRef.current) return;

        const unscaledViewport = page.getViewport({ scale: 1 });
        const baseScale = Math.max(0.5, (targetWidth - 24) / Math.max(1, unscaledViewport.width));
        const cssScale = baseScale * zoom;
        const dpr = Math.min(2.5, window.devicePixelRatio || 1);

        const cssViewport = page.getViewport({ scale: cssScale });
        const renderViewport = page.getViewport({ scale: cssScale * dpr });

        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        canvas.width = Math.floor(renderViewport.width);
        canvas.height = Math.floor(renderViewport.height);
        canvas.style.width = `${Math.floor(cssViewport.width)}px`;
        canvas.style.height = `${Math.floor(cssViewport.height)}px`;

        renderTask = page.render({
          canvasContext: ctx,
          viewport: renderViewport
        });
        await renderTask.promise;
      } catch (err) {
        if (err?.name !== 'RenderingCancelledException') {
          console.error(`Error renderizando página ${pageNumber} del PDF:`, err);
        }
      }
    })();

    return () => {
      cancelled = true;
      if (renderTask && typeof renderTask.cancel === 'function') {
        try { renderTask.cancel(); } catch (_) {}
      }
    };
  }, [pdfDoc, pageNumber, targetWidth, zoom]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        display: 'block',
        margin: '0 auto',
        background: '#ffffff',
        borderRadius: '6px',
        boxShadow: '0 2px 10px rgba(15, 23, 42, 0.16)'
      }}
    />
  );
}

export default function PdfDocumentPreview({
  src,
  fileName = 'factura.pdf',
  height = '420px',
  compact = false
}) {
  const containerRef = useRef(null);
  const [pdfDoc, setPdfDoc] = useState(null);
  const [numPages, setNumPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [renderError, setRenderError] = useState(false);
  const [blobUrl, setBlobUrl] = useState('');
  const [zoom, setZoom] = useState(1);
  const [containerWidth, setContainerWidth] = useState(440);

  useEffect(() => {
    const measure = () => {
      if (containerRef.current && containerRef.current.clientWidth > 120) {
        setContainerWidth(containerRef.current.clientWidth);
      }
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  useEffect(() => {
    let active = true;
    let currentObjectUrl = '';
    let loadedDoc = null;

    setLoading(true);
    setRenderError(false);
    setPdfDoc(null);
    setNumPages(0);

    (async () => {
      try {
        const { blob, bytes } = await resolvePdfBlobAndBytes(src);
        if (!active) return;

        currentObjectUrl = URL.createObjectURL(blob);
        setBlobUrl(currentObjectUrl);

        const [pdfjsMod, workerUrlMod] = await Promise.all([
          import('pdfjs-dist'),
          import('pdfjs-dist/build/pdf.worker.min.js?url')
        ]);
        const pdfjsLib = pdfjsMod.default || pdfjsMod;
        if (pdfjsLib.GlobalWorkerOptions && workerUrlMod?.default) {
          pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrlMod.default;
        }

        const loadingTask = pdfjsLib.getDocument({ data: bytes.slice(0) });
        loadedDoc = await loadingTask.promise;
        if (!active) {
          loadedDoc.destroy?.();
          return;
        }

        setPdfDoc(loadedDoc);
        setNumPages(loadedDoc.numPages || 1);
        if (containerRef.current && containerRef.current.clientWidth > 120) {
          setContainerWidth(containerRef.current.clientWidth);
        }
      } catch (err) {
        console.error('Error cargando vista previa de PDF:', err);
        if (active) setRenderError(true);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
      if (currentObjectUrl) URL.revokeObjectURL(currentObjectUrl);
      if (loadedDoc && typeof loadedDoc.destroy === 'function') {
        try { loadedDoc.destroy(); } catch (_) {}
      }
    };
  }, [src]);

  const pagesToRender = compact ? Math.min(1, numPages) : Math.min(15, numPages);

  return (
    <div
      ref={containerRef}
      style={{
        width: '100%',
        border: '1px solid var(--ds-border, #E2E8F0)',
        borderRadius: '10px',
        overflow: 'hidden',
        background: 'var(--ds-bg-elevated, #F1F5F9)',
        display: 'flex',
        flexDirection: 'column'
      }}
    >
      {/* Barra superior de acciones del PDF */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '8px',
          flexWrap: 'wrap',
          padding: compact ? '6px 10px' : '8px 12px',
          background: 'var(--ds-bg-surface, #FFFFFF)',
          borderBottom: '1px solid var(--ds-border, #E2E8F0)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: 'var(--ds-text-primary, #0F172A)' }}>
          <FileText size={14} color="#EF4444" />
          <span>
            {numPages > 0 ? `PDF (${numPages} ${numPages === 1 ? 'pág.' : 'págs.'})` : 'Documento PDF'}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {!compact && pdfDoc && (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '2px', marginRight: '4px' }}>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.75, Math.round((z - 0.25) * 100) / 100))}
                className="ds-btn ds-btn-ghost ds-btn-sm"
                style={{ padding: '3px 6px', height: '26px' }}
                title="Alejar"
              >
                <ZoomOut size={13} />
              </button>
              <span style={{ fontSize: '11px', fontWeight: 700, minWidth: '38px', textAlign: 'center', color: 'var(--ds-text-secondary)' }}>
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.25, Math.round((z + 0.25) * 100) / 100))}
                className="ds-btn ds-btn-ghost ds-btn-sm"
                style={{ padding: '3px 6px', height: '26px' }}
                title="Acercar"
              >
                <ZoomIn size={13} />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => openPdfInNewTab(src)}
            className="ds-btn ds-btn-secondary ds-btn-sm"
            style={{ padding: '3px 8px', height: '26px', fontSize: '11.5px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
            title="Abrir PDF en nueva pestaña"
          >
            <ExternalLink size={12} /> Abrir
          </button>

          <button
            type="button"
            onClick={() => downloadPdfFile(src, fileName)}
            className="ds-btn ds-btn-secondary ds-btn-sm"
            style={{ padding: '3px 8px', height: '26px', fontSize: '11.5px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
            title="Descargar archivo PDF"
          >
            <Download size={12} /> Descargar
          </button>
        </div>
      </div>

      {/* Área de visualización de páginas */}
      <div
        style={{
          width: '100%',
          height,
          overflow: 'auto',
          padding: '12px',
          background: '#CBD5E1',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '12px'
        }}
      >
        {loading && (
          <div style={{ margin: 'auto', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', color: '#334155', fontSize: '12.5px', fontWeight: 600 }}>
            <Loader2 size={22} className="animate-spin" />
            <span>Cargando factura PDF…</span>
          </div>
        )}

        {!loading && pdfDoc && pagesToRender > 0 && (
          Array.from({ length: pagesToRender }, (_, idx) => (
            <PdfPageCanvas
              key={idx + 1}
              pdfDoc={pdfDoc}
              pageNumber={idx + 1}
              targetWidth={containerWidth}
              zoom={zoom}
            />
          ))
        )}

        {!loading && renderError && blobUrl && (
          <iframe
            src={blobUrl}
            title={fileName}
            style={{ width: '100%', height: '100%', border: 'none', borderRadius: '6px', background: '#ffffff' }}
          />
        )}
      </div>
    </div>
  );
}
