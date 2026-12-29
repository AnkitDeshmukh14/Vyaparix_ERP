/**
 * Strip sensitive cost/profit fields when responding to Staff users so
 * neither Web nor Mobile API inspection leaks Admin financials.
 */
export const sanitizeItemForRole = (item, role) => {
  if (role === 'Admin') return item;
  const { purchase_price: _pp, purchasePrice: _ppCamel, ...safe } = item;
  return safe;
};
