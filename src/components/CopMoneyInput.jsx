import React from 'react';

/**
 * Campo numérico de Pesos Colombianos ($ COP) con signo "$" fijo a la izquierda
 * y separadores de miles automáticos en vivo (ej: 25.000), evitando errores
 * por puntos decimales (25.000 -> 25) o ceros faltantes.
 */
export default function CopMoneyInput({
  id,
  value,
  onValueChange,
  placeholder = '0',
  className = 'ds-input',
  style = {},
  wrapperStyle = {},
  prefixColor,
  required = false,
  disabled = false,
  readOnly = false,
  allowEmpty = true,
  allowZero = true,
  ariaLabel,
}) {
  const rawStr = value === null || value === undefined ? '' : String(value).trim();
  const hasContent = rawStr !== '';
  const numericVal = hasContent ? Math.max(0, Math.round(Number(rawStr.replace(/[^\d.-]/g, '')) || 0)) : 0;

  let displayValue = '';
  if (hasContent) {
    if (numericVal === 0) {
      displayValue = allowZero && (rawStr === '0' || value === 0) ? '0' : '';
    } else {
      displayValue = numericVal.toLocaleString('es-CO');
    }
  }

  const handleInputChange = (e) => {
    if (readOnly || disabled) return;
    const rawDigits = String(e.target.value || '').replace(/\D/g, '');
    if (!rawDigits) {
      if (allowEmpty) {
        onValueChange?.('', 0);
      } else {
        onValueChange?.('0', 0);
      }
      return;
    }
    const cleanDigits = rawDigits.replace(/^0+(?=\d)/, '');
    const parsed = parseInt(cleanDigits, 10) || 0;
    onValueChange?.(String(parsed), parsed);
  };

  return (
    <div style={{ position: 'relative', display: 'flex', alignItems: 'center', width: '100%', ...wrapperStyle }}>
      <span
        aria-hidden="true"
        style={{
          position: 'absolute',
          left: '12px',
          fontWeight: 800,
          fontSize: '13.5px',
          color: prefixColor || (displayValue ? 'var(--ds-text-primary, #0F172A)' : 'var(--ds-text-muted, #94A3B8)'),
          pointerEvents: 'none',
          userSelect: 'none',
          zIndex: 1,
        }}
      >
        $
      </span>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        className={className}
        placeholder={placeholder}
        value={displayValue}
        onChange={handleInputChange}
        required={required}
        disabled={disabled}
        readOnly={readOnly}
        aria-label={ariaLabel}
        style={{
          paddingLeft: '28px',
          fontVariantNumeric: 'tabular-nums',
          fontWeight: 700,
          ...style,
        }}
      />
    </div>
  );
}
