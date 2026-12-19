const numberFormatter = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 });

export function formatCurrency(value) {
  const num = Math.round(Number(value) || 0);
  return num < 0 ? `-$${Math.abs(num).toLocaleString('es-CO')}` : `$${num.toLocaleString('es-CO')}`;
}

export const copCurrencyFormatter = {
  format: (value) => formatCurrency(value),
};

export function formatNumber(value) {
  return numberFormatter.format(Number(value) || 0);
}

export function formatDateTime(value) {
  if (!value) return 'Sin fecha';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Sin fecha';
  return date.toLocaleString('es-CO', {
    timeZone: 'America/Bogota',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function formatDateOnly(value) {
  if (!value) return '—';
  const str = String(value).trim();
  const match = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  const date = new Date(str);
  if (Number.isFinite(date.getTime())) {
    return date.toLocaleDateString('es-CO', {
      timeZone: 'America/Bogota',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  }
  return str;
}

