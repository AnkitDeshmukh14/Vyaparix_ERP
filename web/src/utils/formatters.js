export const formatCurrency = (amount, includeDecimals = true) => {
  const num = Number(amount) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: includeDecimals ? 2 : 0,
    maximumFractionDigits: includeDecimals ? 2 : 0,
  }).format(num);
};

export const formatDate = (dateStr) => {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
};

export const formatDateTime = (dateStr, timeStr) => {
  const dateFormatted = formatDate(dateStr);
  if (!timeStr) return dateFormatted;
  return `${dateFormatted} at ${timeStr}`;
};

export const formatPhone = (phone) => {
  if (!phone) return '-';
  const clean = phone.replace(/\D/g, '');
  if (clean.length === 10) {
    return `+91 ${clean.slice(0, 5)} ${clean.slice(5)}`;
  }
  return phone;
};

export const formatNumber = (num) => {
  return new Intl.NumberFormat('en-IN').format(Number(num) || 0);
};

export const getWholesalePrice = (item) => Number(item?.wholesalePrice ?? item?.salePrice) || 0;

export const getRetailPrice = (item) => {
  if (!item) return 0;
  if (item.retailPrice !== undefined && item.retailPrice !== null && item.retailPrice !== '') {
    return Number(item.retailPrice) || 0;
  }
  const wholesale = getWholesalePrice(item);
  const mrp = Number(item.mrp) || 0;
  const computed = Math.round(wholesale * 1.15);
  return mrp > 0 ? Math.min(mrp, computed) : computed;
};
