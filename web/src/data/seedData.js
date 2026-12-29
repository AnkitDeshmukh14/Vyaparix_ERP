import { ALL_PERMISSIONS, DEFAULT_ROLE_PERMISSIONS } from '../constants/permissions';

const daysAgo = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const d0 = daysAgo(0);
const d2 = daysAgo(2);
const d4 = daysAgo(4);
const d8 = daysAgo(8);

export const initialShops = [
  {
    id: 'shop-1',
    name: 'Lamington Wholesale Hub (Shop A)',
    code: 'SHOP-A',
    address: 'Shop 14, Tara Temple Lane, Lamington Road, Mumbai 400007',
    city: 'Mumbai',
    phone: '9820011223',
    email: 'wholesale@vyaparix.com',
    isPrimary: true,
    openingCash: 45000,
    openingBank: 185000,
    openingUpi: 28000,
    status: 'Active',
  },
  {
    id: 'shop-2',
    name: 'Andheri Retail & Repair (Shop B)',
    code: 'SHOP-B',
    address: 'G-8, Crystal Plaza, Andheri West, Mumbai 400053',
    city: 'Mumbai',
    phone: '9820011224',
    email: 'andheri@vyaparix.com',
    isPrimary: false,
    openingCash: 22000,
    openingBank: 92000,
    openingUpi: 16500,
    status: 'Active',
  },
];

export const initialCategories = [
  { id: 'cat-1', name: 'Displays & Folders', itemCount: 4 },
  { id: 'cat-2', name: 'Batteries & Charging', itemCount: 3 },
  { id: 'cat-3', name: 'Spare Parts & ICs', itemCount: 2 },
  { id: 'cat-4', name: 'Chargers, Cables & Audio', itemCount: 2 },
  { id: 'cat-5', name: 'Tempered Glass & Covers', itemCount: 1 },
];

export const initialUnits = [
  { id: 'unit-1', name: 'Pieces', shortName: 'Pcs', precision: 0 },
  { id: 'unit-2', name: 'Box Pack', shortName: 'Box', precision: 0 },
  { id: 'unit-3', name: 'Set / Kit', shortName: 'Set', precision: 0 },
];

export const initialCustomers = [
  { id: 'cust-1', name: 'Shree Ram Mobile Gallery', phone: '9819011001', email: 'shreeram@gmail.com', address: 'Dadar East, Mumbai', customerType: 'Wholesaler', openingBalance: 12000, creditLimit: 150000, notes: 'Weekly wholesale folder buyer' },
  { id: 'cust-2', name: 'Metro Telecom World', phone: '9821022002', email: 'metrotelecom@yahoo.com', address: 'Thane Station Road', customerType: 'Wholesaler', openingBalance: 8500, creditLimit: 120000, notes: 'Buys displays & batteries in bulk' },
  { id: 'cust-3', name: 'A1 Mobile Care & Parts', phone: '9833033003', email: 'a1care@gmail.com', address: 'Vashi Sector 17, Navi Mumbai', customerType: 'Retailer', openingBalance: 0, creditLimit: 80000, notes: 'Counter spare parts dealer' },
  { id: 'cust-4', name: 'Patel Communication', phone: '9867044004', email: 'patelcomm@gmail.com', address: 'Borivali West, Mumbai', customerType: 'Wholesaler', openingBalance: 15000, creditLimit: 200000, notes: '15 days credit cycle' },
  { id: 'cust-5', name: 'Kalyani Electronics', phone: '9769055005', email: 'kalyani@gmail.com', address: 'Kalyan West, Thane', customerType: 'Retailer', openingBalance: 3500, creditLimit: 60000, notes: 'Accessories & tempered glass dealer' },
  { id: 'cust-6', name: 'Sagar Gadgets Hub', phone: '9892066006', email: 'sagargadgets@gmail.com', address: 'Ghatkopar East, Mumbai', customerType: 'Wholesaler', openingBalance: 0, creditLimit: 100000, notes: 'Fast UPI payer' },
  { id: 'cust-7', name: 'Rohan Deshmukh', phone: '9870112233', email: '', address: 'Andheri West, Mumbai', customerType: 'Consumer', openingBalance: 0, creditLimit: 25000, notes: 'Retail display replacement customer' },
  { id: 'cust-8', name: 'Priya Nair', phone: '9820778899', email: '', address: 'Versova, Andheri West', customerType: 'Consumer', openingBalance: 0, creditLimit: 25000, notes: 'iPhone battery & OLED service' },
  { id: 'cust-9', name: 'Sameer Kulkarni', phone: '9765443322', email: '', address: 'Jogeshwari East, Mumbai', customerType: 'Consumer', openingBalance: 0, creditLimit: 25000, notes: 'Walk-in charger + repair' },
  { id: 'cust-10', name: 'Ayesha Khan', phone: '9920556677', email: '', address: 'Bandra West, Mumbai', customerType: 'Consumer', openingBalance: 0, creditLimit: 25000, notes: 'OnePlus back glass job' },
  { id: 'cust-11', name: 'Vikram Joshi', phone: '9811887766', email: '', address: 'Malad West, Mumbai', customerType: 'Consumer', openingBalance: 0, creditLimit: 25000, notes: 'Walk-in retail buyer' },
];

export const initialSuppliers = [
  { id: 'supp-1', name: 'Kesar Mobile Spares Pvt Ltd', phone: '9820990011', email: 'orders@kesarspares.in', address: 'Manish Market, CST, Mumbai', paymentTerms: '15 Days Net', openingBalance: 24000, notes: 'Primary OLED & OG folder importer' },
  { id: 'supp-2', name: 'Mahavir Telecom Imports', phone: '9821880022', email: 'billing@mahavirtelecom.in', address: 'Gaffar Market, Karol Bagh, Delhi', paymentTerms: '30 Days Net', openingBalance: 18000, notes: 'Batteries & sub-board specialist' },
  { id: 'supp-3', name: 'Bajaj Accessories Distributor', phone: '9833770033', email: 'sales@bajajacc.com', address: 'Lamington Road, Mumbai', paymentTerms: 'Immediate / UPI', openingBalance: 0, notes: 'Chargers, cables & audio' },
  { id: 'supp-4', name: 'Global IC & Flex House', phone: '9867660044', email: 'globalflex@gmail.com', address: 'Grant Road East, Mumbai', paymentTerms: '7 Days Net', openingBalance: 6500, notes: 'ICs, flex cables & BGA tools' },
  { id: 'supp-5', name: 'SuperShield Glass Mfg', phone: '9892550055', email: 'dispatch@supershield.in', address: 'Bhiwandi Warehouse, Thane', paymentTerms: '15 Days Net', openingBalance: 4000, notes: '11D & UV Tempered Glass supplier' },
];

export const initialItems = [
  {
    id: 'item-1', name: 'Samsung Galaxy A15 OLED Folder OG', sku: 'DSP-SAM-A15', barcode: '8901001000011',
    categoryId: 'cat-1', categoryName: 'Displays & Folders', brand: 'Samsung', unit: 'Pcs',
    mrp: 3499, wholesalePrice: 1950, retailPrice: 2750, salePrice: 1950, purchasePrice: 1650,
    minWholesaleQty: 3, minStock: 5, stockByShop: { 'shop-1': 28, 'shop-2': 7 },
    description: 'Original quality Super AMOLED display combo',
    purchaseBatches: [
      { batchId: 'BATCH-101-A', supplierId: 'supp-1', supplierName: 'Kesar Mobile Spares Pvt Ltd', invoiceNo: 'PUR-2026-0101', purchaseDate: d8, purchaseTime: '10:30 AM', quantity: 25, purchasePrice: 1620, shopId: 'shop-1' },
      { batchId: 'BATCH-104-A', supplierId: 'supp-1', supplierName: 'Kesar Mobile Spares Pvt Ltd', invoiceNo: 'PUR-2026-0104', purchaseDate: d2, purchaseTime: '04:40 PM', quantity: 10, purchasePrice: 1650, shopId: 'shop-1' },
    ],
  },
  {
    id: 'item-2', name: 'iPhone 13 Soft OLED Display Assembly', sku: 'DSP-APL-13', barcode: '8901001000028',
    categoryId: 'cat-1', categoryName: 'Displays & Folders', brand: 'Apple', unit: 'Pcs',
    mrp: 6499, wholesalePrice: 3850, retailPrice: 5200, salePrice: 3850, purchasePrice: 3400,
    minWholesaleQty: 2, minStock: 4, stockByShop: { 'shop-1': 14, 'shop-2': 3 },
    description: 'TrueTone programmable Soft OLED assembly',
    purchaseBatches: [
      { batchId: 'BATCH-101-B', supplierId: 'supp-1', supplierName: 'Kesar Mobile Spares Pvt Ltd', invoiceNo: 'PUR-2026-0101', purchaseDate: d8, purchaseTime: '10:30 AM', quantity: 10, purchasePrice: 3200, shopId: 'shop-1' },
    ],
  },
  {
    id: 'item-3', name: 'Redmi Note 12 5G Incell Folder', sku: 'DSP-XIA-RN12', barcode: '8901001000035',
    categoryId: 'cat-1', categoryName: 'Displays & Folders', brand: 'Xiaomi', unit: 'Pcs',
    mrp: 2299, wholesalePrice: 1180, retailPrice: 1850, salePrice: 1180, purchasePrice: 960,
    minWholesaleQty: 5, minStock: 6, stockByShop: { 'shop-1': 32, 'shop-2': 11 },
    description: 'High brightness replacement folder', purchaseBatches: [],
  },
  {
    id: 'item-4', name: 'OnePlus Nord CE 3 Display Combo', sku: 'DSP-ONP-CE3', barcode: '8901001000042',
    categoryId: 'cat-1', categoryName: 'Displays & Folders', brand: 'OnePlus', unit: 'Pcs',
    mrp: 4499, wholesalePrice: 2450, retailPrice: 3400, salePrice: 2450, purchasePrice: 2100,
    minWholesaleQty: 3, minStock: 5, stockByShop: { 'shop-1': 4, 'shop-2': 6 },
    description: 'Fingerprint supported AMOLED folder', purchaseBatches: [],
  },
  {
    id: 'item-5', name: 'iPhone 11 Zero-Cycle High Cap Battery', sku: 'BAT-APL-11', barcode: '8901001000059',
    categoryId: 'cat-2', categoryName: 'Batteries & Charging', brand: 'Apple', unit: 'Pcs',
    mrp: 1899, wholesalePrice: 820, retailPrice: 1450, salePrice: 820, purchasePrice: 640,
    minWholesaleQty: 5, minStock: 8, stockByShop: { 'shop-1': 22, 'shop-2': 9 },
    description: '3110mAh zero-cycle battery with adhesive',
    purchaseBatches: [
      { batchId: 'BATCH-102-A', supplierId: 'supp-2', supplierName: 'Mahavir Telecom Imports', invoiceNo: 'PUR-2026-0102', purchaseDate: d8, purchaseTime: '02:15 PM', quantity: 20, purchasePrice: 630, shopId: 'shop-2' },
    ],
  },
  {
    id: 'item-6', name: 'Samsung M31 / F41 6000mAh Battery OG', sku: 'BAT-SAM-M31', barcode: '8901001000066',
    categoryId: 'cat-2', categoryName: 'Batteries & Charging', brand: 'Samsung', unit: 'Pcs',
    mrp: 1499, wholesalePrice: 590, retailPrice: 1050, salePrice: 590, purchasePrice: 440,
    minWholesaleQty: 5, minStock: 8, stockByShop: { 'shop-1': 25, 'shop-2': 5 },
    description: 'Original capacity EB-BM207ABY battery',
    purchaseBatches: [
      { batchId: 'BATCH-102-B', supplierId: 'supp-2', supplierName: 'Mahavir Telecom Imports', invoiceNo: 'PUR-2026-0102', purchaseDate: d8, purchaseTime: '02:15 PM', quantity: 20, purchasePrice: 440, shopId: 'shop-2' },
    ],
  },
  {
    id: 'item-7', name: 'Redmi Note 10 Pro Type-C Sub Board', sku: 'CHG-XIA-N10P', barcode: '8901001000073',
    categoryId: 'cat-2', categoryName: 'Batteries & Charging', brand: 'Xiaomi', unit: 'Pcs',
    mrp: 599, wholesalePrice: 195, retailPrice: 450, salePrice: 195, purchasePrice: 135,
    minWholesaleQty: 10, minStock: 12, stockByShop: { 'shop-1': 45, 'shop-2': 14 },
    description: 'Fast charging IC + mic sub board', purchaseBatches: [],
  },
  {
    id: 'item-8', name: 'iPhone 14 Pro Max Camera Lens Glass Ring', sku: 'SPR-APL-14CAM', barcode: '8901001000080',
    categoryId: 'cat-3', categoryName: 'Spare Parts & ICs', brand: 'Apple', unit: 'Set',
    mrp: 499, wholesalePrice: 140, retailPrice: 350, salePrice: 140, purchasePrice: 90,
    minWholesaleQty: 10, minStock: 10, stockByShop: { 'shop-1': 30, 'shop-2': 12 },
    description: 'Sapphire coated triple lens set', purchaseBatches: [],
  },
  {
    id: 'item-9', name: 'Samsung S23 Back Glass Housing OG', sku: 'SPR-SAM-S23BG', barcode: '8901001000097',
    categoryId: 'cat-3', categoryName: 'Spare Parts & ICs', brand: 'Samsung', unit: 'Pcs',
    mrp: 1299, wholesalePrice: 480, retailPrice: 950, salePrice: 480, purchasePrice: 340,
    minWholesaleQty: 4, minStock: 5, stockByShop: { 'shop-1': 16, 'shop-2': 3 },
    description: 'Pre-installed camera frame & adhesive', purchaseBatches: [],
  },
  {
    id: 'item-10', name: '20W USB-C PD Fast Adapter (Box)', sku: 'ACC-PD-20W', barcode: '8901001000103',
    categoryId: 'cat-4', categoryName: 'Chargers, Cables & Audio', brand: 'Universal', unit: 'Box',
    mrp: 999, wholesalePrice: 320, retailPrice: 599, salePrice: 320, purchasePrice: 240,
    minWholesaleQty: 10, minStock: 15, stockByShop: { 'shop-1': 55, 'shop-2': 18 },
    description: 'BIS certified 20W PD fast wall charger',
    purchaseBatches: [
      { batchId: 'BATCH-103-A', supplierId: 'supp-3', supplierName: 'Bajaj Accessories Distributor', invoiceNo: 'PUR-2026-0103', purchaseDate: d4, purchaseTime: '11:45 AM', quantity: 50, purchasePrice: 235, shopId: 'shop-1' },
    ],
  },
  {
    id: 'item-11', name: '65W Type-C Braided Data Cable 1.2M', sku: 'ACC-CBL-65W', barcode: '8901001000110',
    categoryId: 'cat-4', categoryName: 'Chargers, Cables & Audio', brand: 'Universal', unit: 'Pcs',
    mrp: 399, wholesalePrice: 110, retailPrice: 249, salePrice: 110, purchasePrice: 75,
    minWholesaleQty: 20, minStock: 20, stockByShop: { 'shop-1': 70, 'shop-2': 24 },
    description: 'VOOC/Warp fast charging nylon cable', purchaseBatches: [],
  },
  {
    id: 'item-12', name: '11D Edge-to-Edge Tempered Glass Pack', sku: 'GLS-11D-MIX', barcode: '8901001000127',
    categoryId: 'cat-5', categoryName: 'Tempered Glass & Covers', brand: 'SuperShield', unit: 'Box',
    mrp: 299, wholesalePrice: 48, retailPrice: 150, salePrice: 48, purchasePrice: 28,
    minWholesaleQty: 25, minStock: 15, stockByShop: { 'shop-1': 110, 'shop-2': 40 },
    description: 'Multi-model 9H anti-oil edge tempered glass',
    purchaseBatches: [
      { batchId: 'BATCH-105-A', supplierId: 'supp-5', supplierName: 'SuperShield Glass Mfg', invoiceNo: 'PUR-2026-0105', purchaseDate: d0, purchaseTime: '09:50 AM', quantity: 200, purchasePrice: 28, shopId: 'shop-2' },
    ],
  },
];

export const initialSalesInvoices = [
  {
    id: 'inv-1', invoiceNumber: 'INV-2026-0101', barcodeNumber: 'INV20260101', invoiceDate: d8, invoiceTime: '11:15 AM',
    shopId: 'shop-1', shopName: 'Lamington Wholesale Hub (Shop A)', customerId: 'cust-1', customerName: 'Shree Ram Mobile Gallery', customerPhone: '9819011001',
    priceMode: 'Wholesale', subtotal: 29250, totalDiscount: 750, grandTotal: 28500,
    paymentBreakdown: { cash: 10000, upi: 8500, bank: 0, card: 0 }, paidAmount: 18500, pendingAmount: 10000,
    paymentStatus: 'Partial', status: 'Active', notes: '15 pcs Samsung A15 wholesale lot',
    items: [{ itemId: 'item-1', itemName: 'Samsung Galaxy A15 OLED Folder OG', sku: 'DSP-SAM-A15', barcode: '8901001000011', mrp: 3499, salePrice: 1950, costPrice: 1650, quantity: 15, unit: 'Pcs', discountPercent: 2.56, total: 28500 }],
  },
  {
    id: 'inv-2', invoiceNumber: 'INV-2026-0102', barcodeNumber: 'INV20260102', invoiceDate: d8, invoiceTime: '03:20 PM',
    shopId: 'shop-2', shopName: 'Andheri Retail & Repair (Shop B)', customerId: 'cust-7', customerName: 'Rohan Deshmukh', customerPhone: '9870112233',
    priceMode: 'Retail', subtotal: 3200, totalDiscount: 0, grandTotal: 3200,
    paymentBreakdown: { cash: 1200, upi: 2000, bank: 0, card: 0 }, paidAmount: 3200, pendingAmount: 0,
    paymentStatus: 'Paid', status: 'Active', notes: 'Retail walk-in display + tempered glass',
    items: [
      { itemId: 'item-1', itemName: 'Samsung Galaxy A15 OLED Folder OG', sku: 'DSP-SAM-A15', barcode: '8901001000011', mrp: 3499, salePrice: 2750, costPrice: 1650, quantity: 1, unit: 'Pcs', discountPercent: 0, total: 2750 },
      { itemId: 'item-12', itemName: '11D Edge-to-Edge Tempered Glass Pack', sku: 'GLS-11D-MIX', barcode: '8901001000127', mrp: 299, salePrice: 150, costPrice: 28, quantity: 3, unit: 'Box', discountPercent: 0, total: 450 },
    ],
  },
  {
    id: 'inv-3', invoiceNumber: 'INV-2026-0103', barcodeNumber: 'INV20260103', invoiceDate: d4, invoiceTime: '12:40 PM',
    shopId: 'shop-1', shopName: 'Lamington Wholesale Hub (Shop A)', customerId: 'cust-2', customerName: 'Metro Telecom World', customerPhone: '9821022002',
    priceMode: 'Wholesale', subtotal: 23800, totalDiscount: 0, grandTotal: 23800,
    paymentBreakdown: { cash: 0, upi: 0, bank: 15000, card: 0 }, paidAmount: 15000, pendingAmount: 8800,
    paymentStatus: 'Partial', status: 'Active', notes: 'iPhone 13 OLED wholesale batch',
    items: [
      { itemId: 'item-2', itemName: 'iPhone 13 Soft OLED Display Assembly', sku: 'DSP-APL-13', barcode: '8901001000028', mrp: 6499, salePrice: 3850, costPrice: 3400, quantity: 4, unit: 'Pcs', discountPercent: 0, total: 15400 },
      { itemId: 'item-4', itemName: 'OnePlus Nord CE 3 Display Combo', sku: 'DSP-ONP-CE3', barcode: '8901001000042', mrp: 4499, salePrice: 2450, costPrice: 2100, quantity: 3, unit: 'Pcs', discountPercent: 0, total: 7350 },
      { itemId: 'item-6', itemName: 'Samsung M31 / F41 6000mAh Battery OG', sku: 'BAT-SAM-M31', barcode: '8901001000066', mrp: 1499, salePrice: 525, costPrice: 440, quantity: 2, unit: 'Pcs', discountPercent: 0, total: 1050 },
    ],
  },
  {
    id: 'inv-4', invoiceNumber: 'INV-2026-0104', barcodeNumber: 'INV20260104', invoiceDate: d4, invoiceTime: '05:10 PM',
    shopId: 'shop-2', shopName: 'Andheri Retail & Repair (Shop B)', customerId: 'cust-8', customerName: 'Priya Nair', customerPhone: '9820778899',
    priceMode: 'Retail', subtotal: 6650, totalDiscount: 150, grandTotal: 6500,
    paymentBreakdown: { cash: 0, upi: 6500, bank: 0, card: 0 }, paidAmount: 6500, pendingAmount: 0,
    paymentStatus: 'Paid', status: 'Active', notes: 'Repair Bill for REP-2026-004 (iPhone 13 OLED + Battery)',
    items: [
      { itemId: 'item-2', itemName: 'iPhone 13 Soft OLED Display Assembly', sku: 'DSP-APL-13', barcode: '8901001000028', mrp: 6499, salePrice: 5200, costPrice: 3400, quantity: 1, unit: 'Pcs', discountPercent: 0, total: 5200 },
      { itemId: 'item-5', itemName: 'iPhone 11 Zero-Cycle High Cap Battery', sku: 'BAT-APL-11', barcode: '8901001000059', mrp: 1899, salePrice: 1450, costPrice: 640, quantity: 1, unit: 'Pcs', discountPercent: 10.34, total: 1300 },
    ],
  },
  {
    id: 'inv-5', invoiceNumber: 'INV-2026-0105', barcodeNumber: 'INV20260105', invoiceDate: d2, invoiceTime: '01:05 PM',
    shopId: 'shop-1', shopName: 'Lamington Wholesale Hub (Shop A)', customerId: 'cust-4', customerName: 'Patel Communication', customerPhone: '9867044004',
    priceMode: 'Wholesale', subtotal: 19400, totalDiscount: 400, grandTotal: 19000,
    paymentBreakdown: { cash: 5000, upi: 0, bank: 0, card: 0 }, paidAmount: 5000, pendingAmount: 14000,
    paymentStatus: 'Partial', status: 'Active', notes: 'Mix chargers & display order',
    items: [
      { itemId: 'item-10', itemName: '20W USB-C PD Fast Adapter (Box)', sku: 'ACC-PD-20W', barcode: '8901001000103', mrp: 999, salePrice: 320, costPrice: 240, quantity: 20, unit: 'Box', discountPercent: 0, total: 6400 },
      { itemId: 'item-1', itemName: 'Samsung Galaxy A15 OLED Folder OG', sku: 'DSP-SAM-A15', barcode: '8901001000011', mrp: 3499, salePrice: 1950, costPrice: 1650, quantity: 6, unit: 'Pcs', discountPercent: 0, total: 11700 },
      { itemId: 'item-11', itemName: '65W Type-C Braided Data Cable 1.2M', sku: 'ACC-CBL-65W', barcode: '8901001000110', mrp: 399, salePrice: 110, costPrice: 75, quantity: 12, unit: 'Pcs', discountPercent: 29, total: 900 },
    ],
  },
  {
    id: 'inv-6', invoiceNumber: 'INV-2026-0106', barcodeNumber: 'INV20260106', invoiceDate: d2, invoiceTime: '06:25 PM',
    shopId: 'shop-2', shopName: 'Andheri Retail & Repair (Shop B)', customerId: 'cust-9', customerName: 'Sameer Kulkarni', customerPhone: '9765443322',
    priceMode: 'Retail', subtotal: 1849, totalDiscount: 49, grandTotal: 1800,
    paymentBreakdown: { cash: 1800, upi: 0, bank: 0, card: 0 }, paidAmount: 1800, pendingAmount: 0,
    paymentStatus: 'Paid', status: 'Active', notes: '20W Charger + Cable + Glass',
    items: [
      { itemId: 'item-10', itemName: '20W USB-C PD Fast Adapter (Box)', sku: 'ACC-PD-20W', barcode: '8901001000103', mrp: 999, salePrice: 600, costPrice: 240, quantity: 2, unit: 'Box', discountPercent: 0, total: 1200 },
      { itemId: 'item-11', itemName: '65W Type-C Braided Data Cable 1.2M', sku: 'ACC-CBL-65W', barcode: '8901001000110', mrp: 399, salePrice: 300, costPrice: 75, quantity: 2, unit: 'Pcs', discountPercent: 0, total: 600 },
    ],
  },
  {
    id: 'inv-7', invoiceNumber: 'INV-2026-0107', barcodeNumber: 'INV20260107', invoiceDate: d0, invoiceTime: '10:50 AM',
    shopId: 'shop-1', shopName: 'Lamington Wholesale Hub (Shop A)', customerId: 'cust-6', customerName: 'Sagar Gadgets Hub', customerPhone: '9892066006',
    priceMode: 'Wholesale', subtotal: 26100, totalDiscount: 0, grandTotal: 26100,
    paymentBreakdown: { cash: 6100, upi: 20000, bank: 0, card: 0 }, paidAmount: 26100, pendingAmount: 0,
    paymentStatus: 'Paid', status: 'Active', notes: 'Today dispatch wholesale order',
    items: [
      { itemId: 'item-1', itemName: 'Samsung Galaxy A15 OLED Folder OG', sku: 'DSP-SAM-A15', barcode: '8901001000011', mrp: 3499, salePrice: 1950, costPrice: 1650, quantity: 8, unit: 'Pcs', discountPercent: 0, total: 15600 },
      { itemId: 'item-3', itemName: 'Redmi Note 12 5G Incell Folder', sku: 'DSP-XIA-RN12', barcode: '8901001000035', mrp: 2299, salePrice: 1180, costPrice: 960, quantity: 5, unit: 'Pcs', discountPercent: 0, total: 5900 },
      { itemId: 'item-5', itemName: 'iPhone 11 Zero-Cycle High Cap Battery', sku: 'BAT-APL-11', barcode: '8901001000059', mrp: 1899, salePrice: 920, costPrice: 640, quantity: 5, unit: 'Pcs', discountPercent: 0, total: 4600 },
    ],
  },
  {
    id: 'inv-8', invoiceNumber: 'INV-2026-0108', barcodeNumber: 'INV20260108', invoiceDate: d0, invoiceTime: '11:35 AM',
    shopId: 'shop-2', shopName: 'Andheri Retail & Repair (Shop B)', customerId: 'cust-11', customerName: 'Vikram Joshi', customerPhone: '9811887766',
    priceMode: 'Retail', subtotal: 4150, totalDiscount: 0, grandTotal: 4150,
    paymentBreakdown: { cash: 1500, upi: 0, bank: 0, card: 2650 }, paidAmount: 4150, pendingAmount: 0,
    paymentStatus: 'Paid', status: 'Active', notes: 'Today counter retail billing',
    items: [
      { itemId: 'item-4', itemName: 'OnePlus Nord CE 3 Display Combo', sku: 'DSP-ONP-CE3', barcode: '8901001000042', mrp: 4499, salePrice: 3400, costPrice: 2100, quantity: 1, unit: 'Pcs', discountPercent: 0, total: 3400 },
      { itemId: 'item-12', itemName: '11D Edge-to-Edge Tempered Glass Pack', sku: 'GLS-11D-MIX', barcode: '8901001000127', mrp: 299, salePrice: 150, costPrice: 28, quantity: 5, unit: 'Box', discountPercent: 0, total: 750 },
    ],
  },
];

export const initialPurchaseBills = [
  {
    id: 'pur-1', billNumber: 'PUR-2026-0101', billDate: d8, billTime: '10:30 AM', shopId: 'shop-1',
    supplierId: 'supp-1', supplierName: 'Kesar Mobile Spares Pvt Ltd', grandTotal: 72500, paidAmount: 57500, pendingAmount: 15000,
    paymentBreakdown: { cash: 22500, upi: 0, bank: 35000, card: 0, cheque: 0 }, paymentMethod: 'Split', paymentStatus: 'Partial', status: 'Active',
    notes: 'Samsung & Apple display lot',
    items: [
      { itemId: 'item-1', itemName: 'Samsung Galaxy A15 OLED Folder OG', quantity: 25, purchasePrice: 1620, total: 40500 },
      { itemId: 'item-2', itemName: 'iPhone 13 Soft OLED Display Assembly', quantity: 10, purchasePrice: 3200, total: 32000 },
    ],
  },
  {
    id: 'pur-2', billNumber: 'PUR-2026-0102', billDate: d8, billTime: '02:15 PM', shopId: 'shop-2',
    supplierId: 'supp-2', supplierName: 'Mahavir Telecom Imports', grandTotal: 21400, paidAmount: 21400, pendingAmount: 0,
    paymentBreakdown: { cash: 10000, upi: 11400, bank: 0, card: 0, cheque: 0 }, paymentMethod: 'Split', paymentStatus: 'Paid', status: 'Active',
    notes: 'Andheri branch batteries & sub boards',
    items: [
      { itemId: 'item-5', itemName: 'iPhone 11 Zero-Cycle High Cap Battery', quantity: 20, purchasePrice: 630, total: 12600 },
      { itemId: 'item-6', itemName: 'Samsung M31 / F41 6000mAh Battery OG', quantity: 20, purchasePrice: 440, total: 8800 },
    ],
  },
  {
    id: 'pur-3', billNumber: 'PUR-2026-0103', billDate: d4, billTime: '11:45 AM', shopId: 'shop-1',
    supplierId: 'supp-3', supplierName: 'Bajaj Accessories Distributor', grandTotal: 19450, paidAmount: 19450, pendingAmount: 0,
    paymentBreakdown: { cash: 0, upi: 19450, bank: 0, card: 0, cheque: 0 }, paymentMethod: 'UPI', paymentStatus: 'Paid', status: 'Active',
    notes: '20W PD chargers & cables carton',
    items: [
      { itemId: 'item-10', itemName: '20W USB-C PD Fast Adapter (Box)', quantity: 50, purchasePrice: 235, total: 11750 },
      { itemId: 'item-11', itemName: '65W Type-C Braided Data Cable 1.2M', quantity: 100, purchasePrice: 77, total: 7700 },
    ],
  },
  {
    id: 'pur-4', billNumber: 'PUR-2026-0104', billDate: d2, billTime: '04:40 PM', shopId: 'shop-1',
    supplierId: 'supp-1', supplierName: 'Kesar Mobile Spares Pvt Ltd', grandTotal: 34000, paidAmount: 24000, pendingAmount: 10000,
    paymentBreakdown: { cash: 14000, upi: 10000, bank: 0, card: 0, cheque: 0 }, paymentMethod: 'Split', paymentStatus: 'Partial', status: 'Active',
    notes: 'Fresh OLED stock replenishment',
    items: [
      { itemId: 'item-1', itemName: 'Samsung Galaxy A15 OLED Folder OG', quantity: 10, purchasePrice: 1650, total: 16500 },
      { itemId: 'item-4', itemName: 'OnePlus Nord CE 3 Display Combo', quantity: 8, purchasePrice: 2187.5, total: 17500 },
    ],
  },
  {
    id: 'pur-5', billNumber: 'PUR-2026-0105', billDate: d0, billTime: '09:50 AM', shopId: 'shop-2',
    supplierId: 'supp-5', supplierName: 'SuperShield Glass Mfg', grandTotal: 5600, paidAmount: 5600, pendingAmount: 0,
    paymentBreakdown: { cash: 5600, upi: 0, bank: 0, card: 0, cheque: 0 }, paymentMethod: 'Cash', paymentStatus: 'Paid', status: 'Active',
    notes: 'Tempered glass bulk boxes',
    items: [{ itemId: 'item-12', itemName: '11D Edge-to-Edge Tempered Glass Pack', quantity: 200, purchasePrice: 28, total: 5600 }],
  },
];

export const initialPayments = [
  { id: 'pay-1', receiptNo: 'REC-2026-0101', type: 'Payment In', partyType: 'Customer', partyId: 'cust-1', partyName: 'Shree Ram Mobile Gallery', shopId: 'shop-1', amount: 7000, paymentMethod: 'UPI', isOnline: true, reference: 'UTR43219876501', date: d4, notes: 'Received against opening & INV-0101 dues' },
  { id: 'pay-2', receiptNo: 'REC-2026-0102', type: 'Payment In', partyType: 'Customer', partyId: 'cust-4', partyName: 'Patel Communication', shopId: 'shop-1', amount: 5000, paymentMethod: 'Cash', isOnline: false, reference: 'CASH-REG-02', date: d2, notes: 'Cash collected by delivery boy' },
  { id: 'pay-3', receiptNo: 'REC-2026-0103', type: 'Payment In', partyType: 'Customer', partyId: 'cust-5', partyName: 'Kalyani Electronics', shopId: 'shop-2', amount: 3500, paymentMethod: 'Bank Transfer', isOnline: true, reference: 'NEFT261211991', date: d0, notes: 'Cleared old accessories balance' },
  { id: 'pay-4', receiptNo: 'VOU-2026-0101', type: 'Payment Out', partyType: 'Supplier', partyId: 'supp-1', partyName: 'Kesar Mobile Spares Pvt Ltd', shopId: 'shop-1', amount: 15000, paymentMethod: 'Bank Transfer', isOnline: true, reference: 'RTGS882210045', date: d2, notes: 'Partial settlement of PUR-2026-0101' },
  { id: 'pay-5', receiptNo: 'VOU-2026-0102', type: 'Payment Out', partyType: 'Supplier', partyId: 'supp-4', partyName: 'Global IC & Flex House', shopId: 'shop-2', amount: 4000, paymentMethod: 'UPI', isOnline: true, reference: 'UPI991002348', date: d0, notes: 'Paid for IC kit batch' },
];

export const initialExpenses = [
  { id: 'exp-1', expenseNumber: 'EXP-2026-0101', shopId: 'shop-1', category: 'Shop Rent', amount: 6500, paymentMethod: 'Bank Transfer', isOnline: true, date: d8, description: 'Weekly showroom rent share for Lamington Hub' },
  { id: 'exp-2', expenseNumber: 'EXP-2026-0102', shopId: 'shop-1', category: 'Courier & Transport', amount: 1450, paymentMethod: 'Cash', isOnline: false, date: d4, description: 'Porter & BlueDart parcels dispatch' },
  { id: 'exp-3', expenseNumber: 'EXP-2026-0103', shopId: 'shop-2', category: 'Electricity Bill', amount: 2200, paymentMethod: 'UPI', isOnline: true, date: d2, description: 'Adani Electricity bill for Andheri Shop B' },
  { id: 'exp-4', expenseNumber: 'EXP-2026-0104', shopId: 'shop-2', category: 'Tea & Packaging', amount: 650, paymentMethod: 'Cash', isOnline: false, date: d0, description: 'Counter tea, bubble wrap & anti-static bags' },
];

export const initialCashAdjustments = [
  { id: 'cadj-1', adjustmentNumber: 'CADJ-2026-0101', shopId: 'shop-1', type: 'Increase', amount: 10000, reason: 'Owner Capital Added', notes: 'Morning counter float top-up', adjustedBy: 'Ankit Sharma', date: d4 },
  { id: 'cadj-2', adjustmentNumber: 'CADJ-2026-0102', shopId: 'shop-2', type: 'Decrease', amount: 2500, reason: 'Personal Withdrawal', notes: 'Owner drawing from Shop B cash drawer', adjustedBy: 'Ankit Sharma', date: d0 },
];

export const initialStockTransfers = [
  {
    id: 'trf-1', transferNumber: 'TRF-2026-0101', fromShopId: 'shop-1', toShopId: 'shop-2', transferDate: d4, status: 'Completed',
    notes: 'Moved displays & batteries to Andheri branch',
    items: [
      { itemId: 'item-1', itemName: 'Samsung Galaxy A15 OLED Folder OG', barcode: '8901001000011', sku: 'DSP-SAM-A15', unit: 'Pcs', quantity: 5 },
      { itemId: 'item-5', itemName: 'iPhone 11 Zero-Cycle High Cap Battery', barcode: '8901001000059', sku: 'BAT-APL-11', unit: 'Pcs', quantity: 6 },
    ],
  },
  {
    id: 'trf-2', transferNumber: 'TRF-2026-0102', fromShopId: 'shop-1', toShopId: 'shop-2', transferDate: d0, status: 'In Transit',
    notes: 'Today evening van dispatch for Shop B',
    items: [{ itemId: 'item-2', itemName: 'iPhone 13 Soft OLED Display Assembly', barcode: '8901001000028', sku: 'DSP-APL-13', unit: 'Pcs', quantity: 2 }],
  },
];

export const initialStockAdjustments = [
  {
    id: 'sadj-1', adjustmentNumber: 'SADJ-2026-0101', shopId: 'shop-1', itemId: 'item-12', itemName: '11D Edge-to-Edge Tempered Glass Pack',
    sku: 'GLS-11D-MIX', adjustmentType: 'Decrease', quantity: 5, reason: 'Damaged', notes: '5 glass pieces cracked during transit inspection',
    adjustedBy: 'Ankit Sharma', date: d4,
  },
];

export const initialRepairs = [
  {
    id: 'rep-1', ticketNumber: 'REP-2026-001', date: d0, shopId: 'shop-2',
    customerId: 'cust-7', customerName: 'Rohan Deshmukh', customerPhone: '9870112233',
    brand: 'Samsung', deviceModel: 'Galaxy A54 5G',
    selectedIssues: ['Cracked / Broken Display', 'Touch / Ghost Touch Issue'],
    selectedParts: [{ itemId: 'item-1', itemName: 'Samsung Galaxy A15 OLED Folder OG', barcode: '8901001000011', quantity: 1, price: 2750 }],
    priority: 'Urgent', issueDescription: 'Cracked / Broken Display, Touch / Ghost Touch Issue',
    estimatedCost: 3250, advancePaid: 1000, status: 'Pending', assignedTechnician: 'Neha Patel', billedInvoiceId: null, billedInvoiceNumber: '',
  },
  {
    id: 'rep-2', ticketNumber: 'REP-2026-002', date: d2, shopId: 'shop-2',
    customerId: 'cust-9', customerName: 'Sameer Kulkarni', customerPhone: '9765443322',
    brand: 'Xiaomi / Redmi', deviceModel: 'Redmi Note 12 5G',
    selectedIssues: ['Charging Port / Flex Issue', 'Charging IC check'],
    selectedParts: [{ itemId: 'item-7', itemName: 'Redmi Note 10 Pro Type-C Sub Board', barcode: '8901001000073', quantity: 1, price: 450 }],
    priority: 'Normal', issueDescription: 'Charging Port / Flex Issue, Charging IC check',
    estimatedCost: 950, advancePaid: 300, status: 'In Progress', assignedTechnician: 'Neha Patel', billedInvoiceId: null, billedInvoiceNumber: '',
  },
  {
    id: 'rep-3', ticketNumber: 'REP-2026-003', date: d2, shopId: 'shop-2',
    customerId: 'cust-10', customerName: 'Ayesha Khan', customerPhone: '9920556677',
    brand: 'OnePlus', deviceModel: 'OnePlus 11R',
    selectedIssues: ['Back Panel Replacement', 'Camera Glass / Module'],
    selectedParts: [],
    priority: 'High', issueDescription: 'Back Panel Replacement, Camera Glass / Module',
    estimatedCost: 1850, advancePaid: 500, status: 'Ready for Pickup', assignedTechnician: 'Ankit Sharma', billedInvoiceId: null, billedInvoiceNumber: '',
  },
  {
    id: 'rep-4', ticketNumber: 'REP-2026-004', date: d4, shopId: 'shop-2',
    customerId: 'cust-8', customerName: 'Priya Nair', customerPhone: '9820778899',
    brand: 'Apple', deviceModel: 'iPhone 13',
    selectedIssues: ['Cracked / Broken Display', 'Battery Draining / Swollen'],
    selectedParts: [
      { itemId: 'item-2', itemName: 'iPhone 13 Soft OLED Display Assembly', barcode: '8901001000028', quantity: 1, price: 5200 },
      { itemId: 'item-5', itemName: 'iPhone 11 Zero-Cycle High Cap Battery', barcode: '8901001000059', quantity: 1, price: 1450 },
    ],
    priority: 'Normal', issueDescription: 'Cracked / Broken Display, Battery Draining / Swollen',
    estimatedCost: 6500, advancePaid: 2000, finalAmount: 6500, status: 'Delivered', assignedTechnician: 'Ankit Sharma',
    billedInvoiceId: 'inv-4', billedInvoiceNumber: 'INV-2026-0104',
  },
];

export const initialSalesOrders = [
  { id: 'so-1', orderNumber: 'SO-2026-0101', date: d2, deliveryDate: d0, customerId: 'cust-1', customerName: 'Shree Ram Mobile Gallery', shopId: 'shop-1', grandTotal: 19500, advancePaid: 5000, status: 'Confirmed', items: [{ itemId: 'item-1', itemName: 'Samsung Galaxy A15 OLED Folder OG', quantity: 10, rate: 1950 }] },
  { id: 'so-2', orderNumber: 'SO-2026-0102', date: d0, deliveryDate: daysAgo(-2), customerId: 'cust-2', customerName: 'Metro Telecom World', shopId: 'shop-1', grandTotal: 12250, advancePaid: 0, status: 'Pending', items: [{ itemId: 'item-4', itemName: 'OnePlus Nord CE 3 Display Combo', quantity: 5, rate: 2450 }] },
];

export const initialSalesReturns = [
  { id: 'sr-1', returnNumber: 'SR-2026-0101', invoiceNumber: 'INV-2026-0105', date: d0, customerId: 'cust-4', customerName: 'Patel Communication', shopId: 'shop-1', totalRefund: 1950, status: 'Approved', items: [{ itemId: 'item-1', itemName: 'Samsung Galaxy A15 OLED Folder OG', quantity: 1, rate: 1950 }] },
];

export const initialDeliveryChallans = [
  { id: 'dc-1', challanNumber: 'DC-2026-0101', date: d0, customerId: 'cust-2', customerName: 'Metro Telecom World', shopId: 'shop-1', transporter: 'Local Tempo Dispatch', lrNumber: 'LR-MH01-8841', status: 'Dispatched', items: [{ itemId: 'item-10', itemName: '20W USB-C PD Fast Adapter (Box)', quantity: 15, rate: 320 }] },
];

export const initialPurchaseOrders = [
  { id: 'po-1', orderNumber: 'PO-2026-0101', date: d0, expectedDate: daysAgo(-3), supplierId: 'supp-1', supplierName: 'Kesar Mobile Spares Pvt Ltd', shopId: 'shop-1', grandTotal: 21000, status: 'Pending', isReceived: false, notes: 'Urgent OnePlus & Samsung displays', items: [{ itemId: 'item-4', itemName: 'OnePlus Nord CE 3 Display Combo', barcode: '8901001000042', quantity: 10, purchasePrice: 2100, total: 21000 }] },
];

export const initialEmployees = [
  { id: 'emp-admin', name: 'Ankit Sharma', mobile: '9820011223', email: 'admin@vyaparix.com', username: 'admin', role: 'Admin', assignedShopId: 'shop-1', status: 'Active', permissions: [...ALL_PERMISSIONS], notes: 'Owner & Primary Administrator' },
  { id: 'emp-101', name: 'Rahul Verma', mobile: '9820044551', email: 'rahul@vyaparix.com', username: 'EMP-101', role: 'Staff', assignedShopId: 'shop-1', status: 'Active', permissions: [...DEFAULT_ROLE_PERMISSIONS.Staff], notes: 'Lamington Wholesale Billing Desk' },
  { id: 'emp-102', name: 'Neha Patel', mobile: '9820044552', email: 'neha@vyaparix.com', username: 'EMP-102', role: 'Staff', assignedShopId: 'shop-2', status: 'Active', permissions: [...DEFAULT_ROLE_PERMISSIONS.Staff], notes: 'Andheri Retail & Repair Counter' },
];

export const initialActivities = [
  { id: 'act-1', timestamp: new Date().toISOString(), userName: 'Ankit Sharma', action: 'Generated Invoice INV-2026-0107', details: 'Wholesale dispatch to Sagar Gadgets Hub (₹26,100)', type: 'sales', shopId: 'shop-1' },
  { id: 'act-2', timestamp: new Date().toISOString(), userName: 'Neha Patel', action: 'Generated Invoice INV-2026-0108', details: 'Retail counter billing for Vikram Joshi (₹4,150)', type: 'sales', shopId: 'shop-2' },
  { id: 'act-3', timestamp: new Date().toISOString(), userName: 'Ankit Sharma', action: 'Repair REP-2026-003 Ready for Pickup', details: 'OnePlus 11R back panel job completed for Ayesha Khan', type: 'repair', shopId: 'shop-2' },
  { id: 'act-4', timestamp: new Date().toISOString(), userName: 'Ankit Sharma', action: 'Stock Transfer TRF-2026-0101', details: 'Completed transfer of 11 units from Shop A to Shop B', type: 'transfer', shopId: 'shop-1' },
];

export const initialSettings = {
  appName: 'Vyaparix',
  appBadge: 'ERP',
  appSubtitle: 'Mobile Parts, Wholesale & Repairing',
  logoUrl: '',
  businessName: 'Shree Ganesh Telecom & Spares',
  tradeName: 'Vyaparix Mobile ERP',
  tagline: 'Wholesale Spares, Retail Accessories & Repair Desk',
  phone: '9820011223',
  email: 'care@ganeshtelecom.in',
  website: 'www.ganeshtelecom.in',
  address: 'Lamington Road & Andheri West, Mumbai',
  currency: 'INR',
  currencySymbol: '₹',
  financialYear: '2026-2027',
  allowNegativeStock: false,
  dateFormat: 'DD/MM/YYYY',
  enableBarcodeScanner: true,
  autoBatchGeneration: true,
  invoicePrefix: 'INV-2026-',
  purchasePrefix: 'PUR-2026-',
  transferPrefix: 'TRF-2026-',
  enableThermalPrinting: true,
  enableSplitPayments: true,
  enableWhatsAppAlerts: true,
  notes: '',
};
