import React from 'react';

export const Badge = ({ children, variant = 'default', size = 'sm', className = '' }) => {
  const variantStyles = {
    default: 'bg-slate-100 text-slate-700 border-slate-200',
    primary: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    warning: 'bg-amber-50 text-amber-700 border-amber-200',
    danger: 'bg-rose-50 text-rose-700 border-rose-200',
    info: 'bg-sky-50 text-sky-700 border-sky-200',
    purple: 'bg-purple-50 text-purple-700 border-purple-200',
  };

  const sizeStyles = {
    xs: 'text-[10px] px-1.5 py-0.5 font-medium',
    sm: 'text-xs px-2 py-0.5 font-medium',
    md: 'text-sm px-2.5 py-1 font-medium',
  };

  // Automatic variant detection for common status words
  let computedVariant = variant;
  const text = typeof children === 'string' ? children.toLowerCase() : '';
  if (variant === 'default') {
    if (['paid', 'active', 'completed', 'received', 'approved', 'settled'].includes(text)) {
      computedVariant = 'success';
    } else if (['partial', 'in transit', 'in progress', 'open', 'ordered'].includes(text)) {
      computedVariant = 'warning';
    } else if (['unpaid', 'cancelled', 'inactive', 'damaged', 'low stock'].includes(text)) {
      computedVariant = 'danger';
    } else if (['draft', 'wholesaler', 'admin'].includes(text)) {
      computedVariant = 'primary';
    } else if (['retailer', 'manager'].includes(text)) {
      computedVariant = 'purple';
    }
  }

  return (
    <span
      className={`inline-flex items-center justify-center rounded-md border ${variantStyles[computedVariant] || variantStyles.default} ${sizeStyles[size]} ${className}`}
    >
      {children}
    </span>
  );
};
