export const PERMISSION_MODULES = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    permissions: [
      { id: 'view_dashboard', label: 'View Dashboard' },
    ],
  },
  {
    id: 'customers',
    label: 'Customers',
    permissions: [
      { id: 'view_customers', label: 'View Customers' },
      { id: 'add_customer', label: 'Add Customers' },
      { id: 'edit_customer', label: 'Edit Customers' },
      { id: 'delete_customer', label: 'Delete Customers' },
      { id: 'view_customer_history', label: 'View Customer History' },
      { id: 'send_reminders', label: 'Send Reminders' },
    ],
  },
  {
    id: 'inventory',
    label: 'Inventory',
    permissions: [
      { id: 'view_inventory', label: 'View Inventory' },
      { id: 'add_item', label: 'Add Items' },
      { id: 'edit_item', label: 'Edit Items' },
      { id: 'delete_item', label: 'Delete Items' },
      { id: 'view_purchase_history', label: 'View Purchase History' },
      { id: 'stock_adjustment', label: 'Stock Adjustment' },
      { id: 'stock_transfer', label: 'Stock Transfer' },
    ],
  },
  {
    id: 'sales',
    label: 'Sales',
    permissions: [
      { id: 'view_sales', label: 'View Sales' },
      { id: 'create_invoice', label: 'Create Invoice' },
      { id: 'edit_invoice', label: 'Edit Invoice' },
      { id: 'cancel_invoice', label: 'Cancel Invoice' },
    ],
  },
  {
    id: 'purchases',
    label: 'Purchases',
    permissions: [
      { id: 'view_purchases', label: 'View Purchases' },
      { id: 'create_purchase', label: 'Create Purchase' },
      { id: 'edit_purchase', label: 'Edit Purchase' },
      { id: 'cancel_purchase', label: 'Cancel Purchase' },
      { id: 'view_supplier_history', label: 'View Supplier History' },
    ],
  },
  {
    id: 'payments',
    label: 'Payments',
    permissions: [
      { id: 'view_payments', label: 'View Payments' },
      { id: 'receive_payment', label: 'Receive Payments' },
      { id: 'make_payment', label: 'Make Payments' },
    ],
  },
  {
    id: 'cash',
    label: 'Cash Management',
    permissions: [
      { id: 'view_cash_bank', label: 'View Cash & Bank' },
      { id: 'cash_adjustment', label: 'Cash Adjustment' },
    ],
  },
  {
    id: 'repairing',
    label: 'Repairing Desk',
    permissions: [
      { id: 'view_repairs', label: 'View Repair Jobs & Customers' },
      { id: 'create_repairs', label: 'Add New Repair Job' },
      { id: 'edit_repairs', label: 'Update Repair Status, Issues & Parts' },
      { id: 'manage_repair_customers', label: 'Manage Repair Customers' },
      { id: 'bill_repairs', label: 'Generate Repair Bill on Delivery' },
    ],
  },
  {
    id: 'reports',
    label: 'Reports',
    permissions: [
      { id: 'view_reports', label: 'View Reports' },
      { id: 'view_sales_report', label: 'Sales Report' },
      { id: 'view_purchase_report', label: 'Purchase Report' },
      { id: 'view_stock_report', label: 'Stock Report' },
      { id: 'view_outstanding_report', label: 'Outstanding Report' },
      { id: 'view_profit_loss', label: 'Profit & Loss Report' },
      { id: 'view_activity_report', label: 'Employee Activity Report' },
    ],
  },
  {
    id: 'employees',
    label: 'Employees',
    permissions: [
      { id: 'view_employees', label: 'View Employees' },
      { id: 'add_employee', label: 'Add Employees' },
      { id: 'edit_employee', label: 'Edit Employees' },
      { id: 'manage_permissions', label: 'Manage Permissions' },
    ],
  },
  {
    id: 'shops',
    label: 'Shops',
    permissions: [
      { id: 'view_shops', label: 'View Shops' },
      { id: 'manage_shops', label: 'Manage Shops' },
    ],
  },
];

// Helper to gather all permission IDs
export const ALL_PERMISSIONS = PERMISSION_MODULES.flatMap((m) => m.permissions.map((p) => p.id));

// Dedicated preset for Repair Technician / Repair-Only Employees (only Repair section visible)
export const REPAIR_ONLY_PERMISSIONS = [
  'view_repairs',
  'create_repairs',
  'edit_repairs',
  'manage_repair_customers',
  'bill_repairs',
];

// Default role permissions (ONLY Admin and Staff)
export const DEFAULT_ROLE_PERMISSIONS = {
  Admin: ALL_PERMISSIONS,
  Staff: [
    'view_dashboard',
    'view_customers',
    'add_customer',
    'send_reminders',
    'view_inventory',
    'view_purchase_history',
    'view_sales',
    'create_invoice',
    'view_purchases',
    'view_payments',
    'receive_payment',
    'view_cash_bank',
    'view_repairs',
    'create_repairs',
    'edit_repairs',
    'manage_repair_customers',
    'bill_repairs',
    'view_reports',
    'view_sales_report',
    'view_purchase_report',
    'view_stock_report',
    'view_outstanding_report',
    'view_shops',
    // Specifically NOT in default staff list:
    // - stock_adjustment (unchecked by default)
    // - cash_adjustment (unchecked by default)
    // - view_profit_loss (unchecked by default - mandatory hide!)
    // - delete_customer, delete_item, cancel_invoice, cancel_purchase
    // - manage_permissions, manage_shops
  ],
};
