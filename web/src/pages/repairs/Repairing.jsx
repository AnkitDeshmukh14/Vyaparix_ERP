import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Wrench,
  Plus,
  Search,
  Trash2,
  Smartphone,
  Camera,
  X,
  Receipt,
  Printer,
  Image as ImageIcon,
  MessageSquare,
  Send,
  Tag,
  CheckCircle,
  Bell,
  Clock,
  Building2,
  Users,
  Edit2,
  Eye,
  Phone,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import {
  selectAllRepairs,
  selectAllRepairCustomers,
  addRepairJob,
  updateRepairStatus,
  deleteRepairJob,
  addRepairCustomer,
  updateRepairCustomer,
  deleteRepairCustomer,
} from '../../features/repairs/repairSlice';
import { selectAllShops, selectActiveShopId } from '../../features/shops/shopSlice';
import { selectCurrentUser } from '../../features/auth/authSlice';
import { selectRolesPermissions } from '../../features/employees/employeeSlice';
import { selectAllItems } from '../../features/inventory/inventorySlice';
import { selectAllInvoices } from '../../features/sales/salesSlice';
import { selectSettings } from '../../features/settings/settingsSlice';
import { logActivity } from '../../features/activity/activitySlice';
import { hasPermission } from '../../utils/permissionUtils';
import { formatCurrency, formatDate, getRetailPrice } from '../../utils/formatters';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { SearchableCombobox } from '../../components/common/SearchableCombobox';
import { BarcodeDisplay } from '../../components/common/BarcodeDisplay';
import { PrintableInvoice } from '../../components/invoices/PrintableInvoice';
import { toast } from 'sonner';

const REPAIR_STATUSES = ['Pending', 'In Progress', 'Ready for Pickup', 'Delivered', 'Cancelled'];

const MOBILE_BRANDS = [
  'Apple',
  'Samsung',
  'OnePlus',
  'Xiaomi / Redmi',
  'Realme',
  'Vivo',
  'OPPO',
  'Nothing',
  'Google Pixel',
  'Motorola',
  'iQOO',
  'Poco',
  'Nokia',
  'Other',
];

const COMMON_ISSUES = [
  'Cracked / Broken Display',
  'Touch / Ghost Touch Issue',
  'Battery Draining / Swollen',
  'Charging Port / Flex Issue',
  'Charging IC / Dead Board',
  'Water / Liquid Damage',
  'Speaker / Ear Piece Low',
  'Mic Not Working',
  'Camera Glass / Module',
  'Back Panel Replacement',
  'Software / Bootloop',
  'Network / Wi-Fi IC Fault',
];

const PRIORITY_OPTIONS = [
  { value: 'Low', label: 'Low', color: 'bg-slate-100 text-slate-700 border-slate-200' },
  { value: 'Normal', label: 'Normal', color: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  { value: 'High', label: 'High', color: 'bg-amber-50 text-amber-800 border-amber-200' },
  { value: 'Urgent', label: 'Urgent', color: 'bg-rose-50 text-rose-700 border-rose-200' },
];

const getStatusBadgeVariant = (status) => {
  switch (status) {
    case 'Pending':
      return 'warning';
    case 'In Progress':
      return 'primary';
    case 'Ready for Pickup':
      return 'info';
    case 'Delivered':
      return 'success';
    case 'Cancelled':
      return 'danger';
    default:
      return 'neutral';
  }
};

const getPriorityBadgeClass = (priority) => {
  const found = PRIORITY_OPTIONS.find((p) => p.value === priority);
  return found?.color || PRIORITY_OPTIONS[1].color;
};

const compressImageToDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result;
      if (typeof dataUrl !== 'string') {
        reject(new Error('Could not read image'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxDim = 640;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    };
    reader.onerror = () => reject(new Error('File reading failed'));
    reader.readAsDataURL(file);
  });

export const Repairing = ({ initialView = 'jobs' }) => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();

  const repairs = useAppSelector(selectAllRepairs);
  const repairCustomers = useAppSelector(selectAllRepairCustomers);
  const shops = useAppSelector(selectAllShops);
  const activeShopId = useAppSelector(selectActiveShopId);
  const currentUser = useAppSelector(selectCurrentUser);
  const rolesPermissions = useAppSelector(selectRolesPermissions);
  const items = useAppSelector(selectAllItems);
  const invoices = useAppSelector(selectAllInvoices);
  const settings = useAppSelector(selectSettings);

  const canCreateRepairs = hasPermission(currentUser, 'create_repairs', rolesPermissions);
  const canEditRepairs = hasPermission(currentUser, 'edit_repairs', rolesPermissions);
  const canManageRepairCustomers = hasPermission(currentUser, 'manage_repair_customers', rolesPermissions);
  const canBillRepairs = hasPermission(currentUser, 'bill_repairs', rolesPermissions);

  const [activeView, setActiveView] = useState(initialView);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);

  // Repair Customers section state
  const [custSearch, setCustSearch] = useState('');
  const [isCustModalOpen, setIsCustModalOpen] = useState(false);
  const [editingCust, setEditingCust] = useState(null);
  const [viewingCustHistory, setViewingCustHistory] = useState(null);
  const [confirmDeleteCust, setConfirmDeleteCust] = useState(null);
  const [custForm, setCustForm] = useState({ name: '', phone: '', email: '', address: '', notes: '' });

  // Ticket Summary Popup (right after creating OR clicking "View Ticket")
  const [ticketSummaryJob, setTicketSummaryJob] = useState(null);
  // Print Mode inside Receipt/Label Print Preview ('receipt' | 'label' | null)
  const [printMode, setPrintMode] = useState(null);
  // Ready for Pickup -> Notify Customer Popup
  const [notifyJob, setNotifyJob] = useState(null);
  // Existing invoice preview + Photo preview + Confirm delete
  const [viewingInvoice, setViewingInvoice] = useState(null);
  const [previewImageJob, setPreviewImageJob] = useState(null);
  const [confirmDeleteJob, setConfirmDeleteJob] = useState(null);

  const defaultShopId = activeShopId === 'all' ? shops[0]?.id || 'shop-1' : activeShopId;

  const [formData, setFormData] = useState({
    customerId: '',
    customerName: '',
    customerPhone: '',
    brand: 'Samsung',
    deviceModel: '',
    priority: 'Normal',
    estimatedCost: '',
    advancePaid: '',
    shopId: defaultShopId,
    deviceImage: '',
    notes: '',
  });

  const [selectedIssues, setSelectedIssues] = useState([]);
  const [customIssueInput, setCustomIssueInput] = useState('');
  const [selectedParts, setSelectedParts] = useState([]);
  const [partSearchInput, setPartSearchInput] = useState('');

  const isShopMatch = (shopId) => activeShopId === 'all' || shopId === activeShopId;

  const filteredRepairs = useMemo(() => {
    return repairs.filter((r) => {
      const matchesShop = isShopMatch(r.shopId);
      const matchesStatus = statusFilter === 'All' || r.status === statusFilter;
      const issuesText = Array.isArray(r.selectedIssues) ? r.selectedIssues.join(' ') : '';
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        (r.ticketNumber || '').toLowerCase().includes(q) ||
        (r.customerName || '').toLowerCase().includes(q) ||
        (r.customerPhone || '').toLowerCase().includes(q) ||
        (r.brand || '').toLowerCase().includes(q) ||
        (r.deviceModel || '').toLowerCase().includes(q) ||
        issuesText.toLowerCase().includes(q);
      return matchesShop && matchesStatus && matchesSearch;
    });
  }, [repairs, activeShopId, statusFilter, search]);

  const scopedRepairs = repairs.filter((r) => isShopMatch(r.shopId));
  const pendingCount = scopedRepairs.filter((r) => r.status === 'Pending' || r.status === 'In Progress').length;
  const readyCount = scopedRepairs.filter((r) => r.status === 'Ready for Pickup').length;
  const deliveredCount = scopedRepairs.filter((r) => r.status === 'Delivered').length;

  const resetCreateForm = () => {
    setFormData({
      customerId: '',
      customerName: '',
      customerPhone: '',
      brand: 'Samsung',
      deviceModel: '',
      priority: 'Normal',
      estimatedCost: '',
      advancePaid: '',
      shopId: activeShopId === 'all' ? shops[0]?.id || 'shop-1' : activeShopId,
      deviceImage: '',
      notes: '',
    });
    setSelectedIssues([]);
    setCustomIssueInput('');
    setSelectedParts([]);
    setPartSearchInput('');
  };

  const handleOpenNewModal = () => {
    resetCreateForm();
    setIsNewModalOpen(true);
  };

  useEffect(() => {
    setActiveView(initialView);
    if (initialView === 'new') {
      resetCreateForm();
    }
  }, [initialView]);

  const filteredRepairCustomers = useMemo(() => {
    const q = custSearch.trim().toLowerCase();
    return repairCustomers.filter(
      (c) =>
        !q ||
        (c.name || '').toLowerCase().includes(q) ||
        (c.phone || '').includes(q) ||
        (c.address || '').toLowerCase().includes(q)
    );
  }, [repairCustomers, custSearch]);

  const openCustModal = (cust = null) => {
    if (cust) {
      setEditingCust(cust);
      setCustForm({
        name: cust.name || '',
        phone: cust.phone || '',
        email: cust.email || '',
        address: cust.address || '',
        notes: cust.notes || '',
      });
    } else {
      setEditingCust(null);
      setCustForm({ name: '', phone: '', email: '', address: '', notes: '' });
    }
    setIsCustModalOpen(true);
  };

  const handleSaveRepairCustomer = (e) => {
    e.preventDefault();
    if (!custForm.name.trim() || !custForm.phone.trim()) {
      toast.error('Repair customer name and mobile number are required.');
      return;
    }
    if (editingCust) {
      dispatch(updateRepairCustomer({ id: editingCust.id, ...custForm, name: custForm.name.trim(), phone: custForm.phone.trim() }));
      toast.success(`Updated repair customer ${custForm.name.trim()}`);
    } else {
      dispatch(
        addRepairCustomer({
          id: `rep-cust-${Date.now()}`,
          ...custForm,
          name: custForm.name.trim(),
          phone: custForm.phone.trim(),
        })
      );
      toast.success(`Added repair customer ${custForm.name.trim()}`);
    }
    setIsCustModalOpen(false);
    setEditingCust(null);
  };

  const toggleCommonIssue = (issue) => {
    setSelectedIssues((prev) =>
      prev.includes(issue) ? prev.filter((x) => x !== issue) : [...prev, issue]
    );
  };

  const handleAddCustomIssue = () => {
    const clean = customIssueInput.trim();
    if (!clean) return;
    if (!selectedIssues.includes(clean)) {
      setSelectedIssues((prev) => [...prev, clean]);
    }
    setCustomIssueInput('');
  };

  const handleAddPart = (opt) => {
    if (!opt?.raw) return;
    const item = opt.raw;
    const unitRate = getRetailPrice(item);
    setSelectedParts((prev) => {
      const existing = prev.find((p) => p.itemId === item.id);
      if (existing) {
        return prev.map((p) => (p.itemId === item.id ? { ...p, quantity: p.quantity + 1 } : p));
      }
      return [
        ...prev,
        {
          itemId: item.id,
          itemName: item.name,
          barcode: item.barcode || '',
          quantity: 1,
          price: unitRate,
        },
      ];
    });
    setPartSearchInput('');
  };

  const updatePartField = (idx, field, val) => {
    setSelectedParts((prev) =>
      prev.map((p, i) =>
        i === idx
          ? {
            ...p,
            [field]: field === 'quantity' ? Math.max(1, Number(val) || 1) : Math.max(0, Number(val) || 0),
          }
          : p
      )
    );
  };

  const removePart = (idx) => {
    setSelectedParts((prev) => prev.filter((_, i) => i !== idx));
  };

  const partsTotal = selectedParts.reduce((sum, p) => sum + Number(p.quantity || 1) * Number(p.price || 0), 0);

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please upload a valid image (PNG, JPG, WEBP).');
      return;
    }
    try {
      const compressed = await compressImageToDataUrl(file);
      setFormData((prev) => ({ ...prev, deviceImage: compressed }));
    } catch {
      toast.error('Could not load selected image.');
    }
  };

  const handleCreateRepair = (e) => {
    e.preventDefault();
    const customerName = formData.customerName.trim();
    const customerPhone = formData.customerPhone.trim();
    const brand = formData.brand.trim();
    const deviceModel = formData.deviceModel.trim();

    if (!customerName || !customerPhone) {
      toast.error('Customer Name and Mobile Number are required.');
      return;
    }
    if (!brand || !deviceModel) {
      toast.error('Please enter both Device Brand and Model.');
      return;
    }
    if (selectedIssues.length === 0 && selectedParts.length === 0) {
      toast.error('Select at least one Issue or Spare Part needed.');
      return;
    }

    const est = Math.max(0, Number(formData.estimatedCost) || partsTotal || 0);
    const adv = Math.max(0, Number(formData.advancePaid) || 0);
    const targetShopId = formData.shopId || shops[0]?.id || 'shop-1';

    // Reuse existing or auto-create isolated Repair Customer (NEVER mixed with Sales Customers)
    let resolvedCustomerId = formData.customerId;
    const matchedCust = repairCustomers.find(
      (c) =>
        (resolvedCustomerId && c.id === resolvedCustomerId) ||
        (c.name || '').toLowerCase() === customerName.toLowerCase() ||
        (customerPhone && c.phone === customerPhone)
    );
    if (matchedCust) {
      resolvedCustomerId = matchedCust.id;
    } else {
      resolvedCustomerId = `rep-cust-${Date.now()}`;
      dispatch(
        addRepairCustomer({
          id: resolvedCustomerId,
          name: customerName,
          phone: customerPhone,
          email: '',
          address: '',
          notes: `Registered at Repair Desk (${brand} ${deviceModel})`,
        })
      );
    }

    const serial = (repairs.length + 101).toString();
    const newJob = {
      id: `rep-${Date.now()}`,
      ticketNumber: `REP-2026-${serial}`,
      date: new Date().toISOString().split('T')[0],
      shopId: targetShopId,
      customerId: resolvedCustomerId,
      customerName,
      customerPhone,
      brand,
      deviceModel,
      selectedIssues,
      selectedParts,
      priority: formData.priority,
      issueDescription: selectedIssues.join(', '),
      estimatedCost: est,
      advancePaid: adv,
      status: 'Pending',
      deviceImage: formData.deviceImage,
      notes: formData.notes.trim(),
    };

    dispatch(addRepairJob(newJob));
    dispatch(
      logActivity({
        userName: currentUser?.name || 'Admin',
        action: `Created Repair Ticket ${newJob.ticketNumber}`,
        details: `${brand} ${deviceModel} (${formData.priority}) for ${customerName} • Est: ${formatCurrency(est)}`,
        type: 'repair',
      })
    );

    toast.success(`Repair Ticket ${newJob.ticketNumber} created in Pending queue!`);
    setIsNewModalOpen(false);
    setTicketSummaryJob(newJob);
    if (activeView === 'new') {
      navigate('/repairing');
    }
  };

  // Status Transition Handler (Requirement #18)
  const handleStatusChange = (job, nextStatus) => {
    if (job.status === nextStatus) return;
    if (!canEditRepairs) {
      toast.error('You do not have permission to modify repair status.');
      return;
    }
    const updatedJob = { ...job, status: nextStatus };
    dispatch(updateRepairStatus({ id: job.id, status: nextStatus }));
    setTicketSummaryJob((prev) => (prev && prev.id === job.id ? updatedJob : prev));
    dispatch(
      logActivity({
        userName: currentUser?.name || 'Admin',
        action: `Repair ${job.ticketNumber} → ${nextStatus}`,
        details: `${job.brand} ${job.deviceModel} for ${job.customerName}`,
        type: 'repair',
      })
    );

    if (nextStatus === 'Ready for Pickup') {
      toast.success(`${job.ticketNumber} marked Ready for Pickup!`);
      setNotifyJob(updatedJob);
    } else if (nextStatus === 'Delivered') {
      if (!canBillRepairs) {
        toast.success(`${job.ticketNumber} marked Delivered.`);
        return;
      }
      toast.info(`Opening Invoice Generator for ${job.ticketNumber}...`);
      setTicketSummaryJob(null);
      navigate('/sales/invoices/new', { state: { repairJob: updatedJob } });
    } else {
      toast.success(`Status updated to ${nextStatus}`);
    }
  };

  const handleSendWhatsAppTicket = (job, type = 'receipt') => {
    const cleanPhone = (job.customerPhone || '').replace(/\D/g, '');
    const shopName = shops.find((s) => s.id === job.shopId)?.name || settings.businessName || 'Repair Center';
    const issuesText = (job.selectedIssues || []).join(', ') || job.issueDescription || 'Inspection';
    const balance = Math.max(0, Number(job.estimatedCost || 0) - Number(job.advancePaid || 0));

    const text =
      type === 'ready'
        ? `Hello ${job.customerName}, great news! Your ${job.brand} ${job.deviceModel} (Repair ID: ${job.ticketNumber}) is *READY FOR PICKUP* at ${shopName}.\nEstimated Bill: ${formatCurrency(job.estimatedCost)}\nAdvance Paid: ${formatCurrency(job.advancePaid)}\nBalance Due: ${formatCurrency(balance)}\nThank you!`
        : `Hello ${job.customerName}, your repair job has been registered at ${shopName}.\n*Repair ID:* ${job.ticketNumber}\n*Device:* ${job.brand} ${job.deviceModel}\n*Issues:* ${issuesText}\n*Priority:* ${job.priority || 'Normal'}\n*Estimated Cost:* ${formatCurrency(job.estimatedCost)}\n*Advance Paid:* ${formatCurrency(job.advancePaid)}\nThank you for trusting us!`;

    const url = cleanPhone
      ? `https://wa.me/91${cleanPhone.slice(-10)}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank');

    dispatch(
      logActivity({
        userName: currentUser?.name || 'Admin',
        action: `Sent WhatsApp ${type === 'ready' ? 'Pickup Alert' : 'Repair Receipt'}`,
        details: `${job.ticketNumber} to ${job.customerName} (${job.customerPhone})`,
        type: 'repair',
      })
    );
  };

  const handleSendSmsReady = (job) => {
    dispatch(
      logActivity({
        userName: currentUser?.name || 'Admin',
        action: `Sent SMS Ready Alert (${job.ticketNumber})`,
        details: `SMS notification dispatched to ${job.customerName} on ${job.customerPhone}`,
        type: 'repair',
      })
    );
    toast.success(`SMS Pickup Notification sent to ${job.customerName} (${job.customerPhone})!`);
    setNotifyJob(null);
  };

  const executeDeleteRepair = () => {
    if (!confirmDeleteJob) return;
    dispatch(deleteRepairJob(confirmDeleteJob.id));
    dispatch(
      logActivity({
        userName: currentUser?.name || 'Admin',
        action: `Deleted Repair Ticket ${confirmDeleteJob.ticketNumber}`,
        details: `${confirmDeleteJob.brand} ${confirmDeleteJob.deviceModel}`,
        type: 'repair',
      })
    );
    toast.success(`Repair job ${confirmDeleteJob.ticketNumber} removed.`);
    setConfirmDeleteJob(null);
  };

  const renderCreateRepairFormBody = () => (
    <form id="create-repair-form" onSubmit={handleCreateRepair} className="space-y-4 text-xs">
      {/* Row 1: Shop, Customer Name, Mobile */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Shop / Branch *</label>
          <select
            value={formData.shopId}
            disabled={activeShopId !== 'all'}
            onChange={(e) => setFormData({ ...formData, shopId: e.target.value })}
            className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-medium"
          >
            {shops.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">Repair Customer Name (Search or Type New) *</label>
          <SearchableCombobox
            options={repairCustomers.map((c) => ({
              id: c.id,
              label: c.name,
              sublabel: `${c.phone || 'No mobile'} • Repair Client`,
              raw: c,
            }))}
            value={formData.customerId}
            inputValue={formData.customerName}
            allowCreate
            createPrefix="New Repair Customer"
            onInputChange={(val) => setFormData((prev) => ({ ...prev, customerName: val, customerId: '' }))}
            onSelect={(opt) => {
              if (!opt) return;
              if (opt.raw) {
                setFormData((prev) => ({
                  ...prev,
                  customerId: opt.raw.id,
                  customerName: opt.raw.name,
                  customerPhone: opt.raw.phone || prev.customerPhone,
                }));
              } else {
                setFormData((prev) => ({
                  ...prev,
                  customerId: '',
                  customerName: opt.label,
                }));
              }
            }}
            placeholder="Search repair customer or type new name..."
            required
          />
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">Customer Mobile *</label>
          <input
            type="tel"
            required
            placeholder="98XXXXXXXX"
            value={formData.customerPhone}
            onChange={(e) => setFormData({ ...formData, customerPhone: e.target.value })}
            className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-medium"
          />
        </div>
      </div>

      {/* Row 2: Brand, Model (No IMEI), Priority */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3 bg-indigo-50/40 rounded-xl border border-indigo-100">
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Brand *</label>
          <SearchableCombobox
            options={MOBILE_BRANDS.map((b) => ({ id: b, label: b }))}
            value={formData.brand}
            inputValue={formData.brand}
            allowCreate
            createPrefix="Use Brand"
            onInputChange={(val) => setFormData((prev) => ({ ...prev, brand: val }))}
            onSelect={(opt) => opt && setFormData((prev) => ({ ...prev, brand: opt.label }))}
            placeholder="Select or type mobile brand..."
            required
          />
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">Device Model *</label>
          <input
            type="text"
            required
            placeholder="e.g. Galaxy A55, iPhone 15 Pro, Nord CE4"
            value={formData.deviceModel}
            onChange={(e) => setFormData({ ...formData, deviceModel: e.target.value })}
            className="w-full p-2 bg-white border border-slate-200 rounded-lg font-medium"
          />
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">Priority *</label>
          <div className="grid grid-cols-4 gap-1.5">
            {PRIORITY_OPTIONS.map((p) => (
              <button
                key={p.value}
                type="button"
                onClick={() => setFormData({ ...formData, priority: p.value })}
                className={`py-2 px-1.5 rounded-lg border text-[11px] font-bold transition-all cursor-pointer ${formData.priority === p.value
                  ? `${p.color} ring-2 ring-indigo-500`
                  : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                  }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Row 3: Select Issue & Parts */}
      <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
        <div className="flex items-center justify-between">
          <label className="font-bold text-slate-900 text-xs">Select Issues & Custom Faults *</label>
          <span className="text-[11px] text-indigo-600 font-semibold">{selectedIssues.length} selected</span>
        </div>

        {/* Common issues chips */}
        <div className="flex flex-wrap gap-1.5">
          {COMMON_ISSUES.map((issue) => {
            const active = selectedIssues.includes(issue);
            return (
              <button
                key={issue}
                type="button"
                onClick={() => toggleCommonIssue(issue)}
                className={`px-2.5 py-1 rounded-full border text-[11px] font-medium transition-colors cursor-pointer ${active
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                  }`}
              >
                {active ? '✓ ' : '+ '}
                {issue}
              </button>
            );
          })}
        </div>

        {/* Add custom issue */}
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            placeholder="Add custom issue (e.g. Face ID Flex damaged)..."
            value={customIssueInput}
            onChange={(e) => setCustomIssueInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddCustomIssue();
              }
            }}
            className="flex-1 p-2 bg-white border border-slate-200 rounded-lg"
          />
          <Button type="button" size="sm" variant="secondary" icon={Plus} onClick={handleAddCustomIssue}>
            Add Custom Issue
          </Button>
        </div>

        {selectedIssues.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {selectedIssues.map((iss) => (
              <span
                key={iss}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-800 text-[11px] font-semibold"
              >
                {iss}
                <button
                  type="button"
                  onClick={() => toggleCommonIssue(iss)}
                  className="hover:text-rose-700 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        {/* Add Parts Needed */}
        <div className="pt-3 border-t border-slate-200 space-y-2">
          <div className="flex items-center justify-between">
            <label className="font-bold text-slate-900">Add Replacement Parts (Optional — from Inventory)</label>
            {partsTotal > 0 && (
              <span className="text-[11px] font-bold text-emerald-700">
                Parts Subtotal: {formatCurrency(partsTotal)}
              </span>
            )}
          </div>

          <SearchableCombobox
            options={items.map((i) => ({
              id: i.id,
              label: i.name,
              sublabel: `BC: ${i.barcode || '—'} • Stock: ${i.stockByShop?.[formData.shopId] || 0}`,
              badge: `₹${getRetailPrice(i)}`,
              raw: i,
            }))}
            value=""
            inputValue={partSearchInput}
            onInputChange={setPartSearchInput}
            onSelect={handleAddPart}
            placeholder="Search part by name or scan barcode to add..."
          />

          {selectedParts.length > 0 && (
            <div className="space-y-1.5 mt-2">
              {selectedParts.map((part, idx) => (
                <div
                  key={part.itemId}
                  className="flex flex-wrap sm:flex-nowrap items-center gap-2 p-2 bg-white border border-slate-200 rounded-lg"
                >
                  <div className="flex-1 min-w-[160px]">
                    <p className="font-bold text-slate-900">{part.itemName}</p>
                    {part.barcode && <p className="text-[10px] font-mono text-slate-400">BC: {part.barcode}</p>}
                  </div>
                  <div className="w-20">
                    <label className="text-[10px] text-slate-400 block">Qty</label>
                    <input
                      type="number"
                      min="1"
                      value={part.quantity}
                      onChange={(e) => updatePartField(idx, 'quantity', e.target.value)}
                      className="w-full p-1 bg-slate-50 border border-slate-200 rounded text-center font-bold"
                    />
                  </div>
                  <div className="w-24">
                    <label className="text-[10px] text-slate-400 block">Price (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={part.price}
                      onChange={(e) => updatePartField(idx, 'price', e.target.value)}
                      className="w-full p-1 bg-slate-50 border border-slate-200 rounded text-right font-bold"
                    />
                  </div>
                  <div className="w-24 text-right font-bold text-slate-900 pt-3">
                    {formatCurrency(part.quantity * part.price)}
                  </div>
                  <button
                    type="button"
                    onClick={() => removePart(idx)}
                    className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer pt-3"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Row 4: Estimates, Advance & Device Photo */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="font-semibold text-slate-700">Estimated Cost (₹)</label>
            {partsTotal > 0 && (
              <button
                type="button"
                onClick={() => setFormData({ ...formData, estimatedCost: String(partsTotal) })}
                className="text-[10px] font-bold text-indigo-600 hover:underline cursor-pointer"
              >
                Use Parts Total (₹{partsTotal})
              </button>
            )}
          </div>
          <input
            type="number"
            min="0"
            placeholder="0"
            value={formData.estimatedCost}
            onChange={(e) =>
              setFormData({ ...formData, estimatedCost: e.target.value === '' ? '' : String(Math.max(0, Number(e.target.value) || 0)) })
            }
            className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-bold text-slate-900"
          />
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">Advance Paid (₹)</label>
          <input
            type="number"
            min="0"
            placeholder="0"
            value={formData.advancePaid}
            onChange={(e) =>
              setFormData({ ...formData, advancePaid: e.target.value === '' ? '' : String(Math.max(0, Number(e.target.value) || 0)) })
            }
            className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-bold text-emerald-700"
          />
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">Device Photo (Optional)</label>
          <div className="flex items-center gap-2">
            <label className="flex-1 flex items-center justify-center gap-1.5 p-2 bg-slate-50 hover:bg-slate-100 border border-dashed border-slate-300 rounded-lg cursor-pointer text-slate-600 font-medium">
              <Camera className="w-4 h-4 text-indigo-600" />
              <span>{formData.deviceImage ? 'Change Photo' : 'Upload Photo'}</span>
              <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
            </label>
            {formData.deviceImage && (
              <button
                type="button"
                onClick={() => setFormData({ ...formData, deviceImage: '' })}
                className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg border border-rose-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {formData.deviceImage && (
        <div className="flex items-center gap-3 p-2.5 bg-slate-50 rounded-lg border border-slate-200">
          <img src={formData.deviceImage} alt="Preview" className="w-16 h-16 rounded-lg object-cover border" />
          <p className="text-[11px] text-slate-500 flex items-center gap-1">
            <ImageIcon className="w-3.5 h-3.5 text-emerald-600" /> Compressed intake photo attached to ticket
          </p>
        </div>
      )}

      <div>
        <label className="block font-semibold text-slate-700 mb-1">Technician / Intake Notes (Optional)</label>
        <input
          type="text"
          placeholder="SIM tray received / Dead on arrival / No lock pattern shared..."
          value={formData.notes}
          onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
          className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg"
        />
      </div>
    </form>
  );

  return (
    <div className="space-y-4 lg:h-[calc(100vh-7rem)] lg:flex lg:flex-col lg:overflow-hidden">
      {/* Header + Sub-Section Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Mobile Repairing Desk</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Dedicated repair jobs, spare parts intake &amp; isolated repair customer database
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => navigate('/repairing')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${activeView === 'jobs' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
            >
              Repair Jobs
            </button>
            {canCreateRepairs && (
              <button
                type="button"
                onClick={() => navigate('/repairing/new')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${activeView === 'new' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
              >
                Add New Job
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/repairing/customers')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${activeView === 'customers' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
            >
              Repair Customers ({repairCustomers.length})
            </button>
          </div>
          {activeView === 'jobs' && canCreateRepairs && (
            <Button icon={Plus} onClick={handleOpenNewModal}>
              New Repair Job
            </Button>
          )}
          {activeView === 'customers' && canManageRepairCustomers && (
            <Button icon={Plus} onClick={() => openCustModal()}>
              Add Repair Customer
            </Button>
          )}
        </div>
      </div>

      {/* VIEW 1: ADD NEW REPAIR JOB PAGE */}
      {activeView === 'new' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-5 overflow-y-auto lg:flex-1 lg:min-h-0 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <div>
              <h2 className="text-base font-bold text-slate-900">Register New Repair Ticket</h2>
              <p className="text-xs text-slate-500">Customer added here is stored strictly inside Repair Customers</p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => navigate('/repairing')}>
              View All Jobs
            </Button>
          </div>
          {renderCreateRepairFormBody()}
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <Button variant="secondary" onClick={() => navigate('/repairing')}>
              Cancel
            </Button>
            <Button type="submit" form="create-repair-form" icon={Wrench}>
              Submit Repair Job
            </Button>
          </div>
        </div>
      )}

      {/* VIEW 2: ISOLATED REPAIR CUSTOMERS PAGE */}
      {activeView === 'customers' && (
        <div className="space-y-4 lg:flex-1 lg:min-h-0 lg:flex lg:flex-col">
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
            <div className="relative w-full sm:w-96">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search repair customers by name, mobile, or city..."
                value={custSearch}
                onChange={(e) => setCustSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-indigo-500"
              />
            </div>
            <span className="text-xs font-semibold text-slate-500">
              Showing {filteredRepairCustomers.length} isolated repair client{filteredRepairCustomers.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden lg:flex-1 lg:min-h-0 lg:flex lg:flex-col">
            <div className="overflow-auto lg:flex-1 lg:min-h-0">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 z-10 bg-slate-50 shadow-[inset_0_-1px_0_#e2e8f0]">
                  <tr className="text-slate-600 font-semibold">
                    <th className="py-3 px-4">Repair Customer</th>
                    <th className="py-3 px-4">Mobile Number</th>
                    <th className="py-3 px-4">Address / Notes</th>
                    <th className="py-3 px-4 text-center">Total Jobs</th>
                    <th className="py-3 px-4 text-right">Est / Billed Value</th>
                    <th className="py-3 px-4 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRepairCustomers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400">
                        <Users className="w-10 h-10 mx-auto text-slate-200 mb-2" />
                        <p className="font-medium text-slate-600">No repair customers found</p>
                      </td>
                    </tr>
                  ) : (
                    filteredRepairCustomers.map((rc) => {
                      const jobsForCust = repairs.filter(
                        (r) =>
                          r.repairCustomerId === rc.id ||
                          r.customerId === rc.id ||
                          (rc.phone && r.customerPhone === rc.phone) ||
                          (r.customerName || '').toLowerCase() === (rc.name || '').toLowerCase()
                      );
                      const totalAmt = jobsForCust.reduce(
                        (s, j) => s + Number(j.finalAmount ?? j.estimatedCost ?? 0),
                        0
                      );
                      return (
                        <tr key={rc.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-full bg-amber-50 text-amber-700 flex items-center justify-center font-bold text-xs">
                                {(rc.name || '?').slice(0, 1).toUpperCase()}
                              </div>
                              <div>
                                <p className="font-bold text-slate-900">{rc.name}</p>
                                {rc.email && <p className="text-[10px] text-slate-400">{rc.email}</p>}
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-700">
                            <span className="inline-flex items-center gap-1">
                              <Phone className="w-3 h-3 text-slate-400" /> {rc.phone || '—'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-slate-600 max-w-xs truncate">
                            {rc.address || rc.notes || '—'}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <Badge variant="info" size="xs">{jobsForCust.length} jobs</Badge>
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-slate-900">
                            {formatCurrency(totalAmt)}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                title="View Repair Job History"
                                onClick={() => setViewingCustHistory(rc)}
                                className="p-1.5 rounded-md text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              {canManageRepairCustomers && (
                                <>
                                  <button
                                    type="button"
                                    title="Edit Repair Customer"
                                    onClick={() => openCustModal(rc)}
                                    className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    title="Delete Repair Customer"
                                    onClick={() => setConfirmDeleteCust(rc)}
                                    className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 3: REPAIR JOBS QUEUE */}
      {activeView === 'jobs' && (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500">Total Tickets</p>
                <h3 className="text-xl font-bold text-slate-900 mt-1">{scopedRepairs.length}</h3>
              </div>
              <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
                <Wrench className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500">Pending / In Progress</p>
                <h3 className="text-xl font-bold text-amber-600 mt-1">{pendingCount}</h3>
              </div>
              <div className="p-2.5 bg-amber-50 text-amber-600 rounded-xl">
                <Clock className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500">Ready for Pickup</p>
                <h3 className="text-xl font-bold text-cyan-600 mt-1">{readyCount}</h3>
              </div>
              <div className="p-2.5 bg-cyan-50 text-cyan-600 rounded-xl">
                <Bell className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500">Delivered & Billed</p>
                <h3 className="text-xl font-bold text-emerald-600 mt-1">{deliveredCount}</h3>
              </div>
              <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl">
                <CheckCircle className="w-5 h-5" />
              </div>
            </div>
          </div>

          {/* Filters */}
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-3 shrink-0">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search ticket ID, customer, mobile, brand, model or issue..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {['All', ...REPAIR_STATUSES].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${statusFilter === st
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {/* Tickets Table (single internal scroll on desktop, fixed header/filters above) */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden lg:flex-1 lg:min-h-0 lg:flex lg:flex-col">
            <div className="overflow-auto lg:flex-1 lg:min-h-0">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 z-10 bg-slate-50 shadow-[inset_0_-1px_0_#e2e8f0]">
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-3 px-4">Repair ID</th>
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-4">Device (Brand & Model)</th>
                    <th className="py-3 px-4">Issues & Parts</th>
                    <th className="py-3 px-4 text-center">Priority</th>
                    <th className="py-3 px-4 text-right">Estimate / Adv</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRepairs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        <Wrench className="w-10 h-10 mx-auto text-slate-200 mb-2" />
                        <p className="font-medium text-slate-600">No repair tickets found for this branch</p>
                        <p className="text-[11px] mt-0.5">Click "New Repair Job" to create a service ticket.</p>
                      </td>
                    </tr>
                  ) : (
                    filteredRepairs.map((job) => {
                      const shopObj = shops.find((s) => s.id === job.shopId);

                      return (
                        <tr
                          key={job.id}
                          onClick={() => {
                            setPrintMode(null);
                            setTicketSummaryJob(job);
                          }}
                          className="hover:bg-indigo-50/40 transition-colors align-top cursor-pointer"
                          title="Click to view repair details and actions"
                        >
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="font-mono font-bold text-indigo-700">
                              {job.ticketNumber}
                            </span>
                            <p className="text-[10px] text-slate-400 mt-0.5">{formatDate(job.date)}</p>
                            {shopObj && (
                              <span className="inline-flex items-center gap-1 text-[10px] text-slate-500 mt-1">
                                <Building2 className="w-2.5 h-2.5" /> {shopObj.name}
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-4">
                            <p className="font-bold text-slate-900">{job.customerName}</p>
                            <p className="text-[11px] text-slate-500 font-mono">{job.customerPhone}</p>
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="flex items-start gap-2">
                              {job.deviceImage ? (
                                <div className="w-9 h-9 rounded-lg border border-slate-200 overflow-hidden shrink-0">
                                  <img src={job.deviceImage} alt={job.deviceModel} className="w-full h-full object-cover" />
                                </div>
                              ) : (
                                <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-400 flex items-center justify-center shrink-0">
                                  <Smartphone className="w-4 h-4" />
                                </div>
                              )}
                              <div>
                                <p className="font-bold text-slate-900">
                                  {[job.brand, job.deviceModel].filter(Boolean).join(' ')}
                                </p>
                                {job.billedInvoiceNumber ? (
                                  <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                                    Bill: {job.billedInvoiceNumber}
                                  </span>
                                ) : (
                                  <span className="text-[10px] text-indigo-600 font-medium block mt-0.5">
                                    Click to open details →
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 max-w-xs">
                            <div className="flex flex-wrap gap-1">
                              {(job.selectedIssues?.length ? job.selectedIssues : [job.issueDescription]).filter(Boolean).map((iss, i) => (
                                <span
                                  key={i}
                                  className="px-1.5 py-0.5 bg-slate-100 text-slate-700 rounded text-[10px] font-medium"
                                >
                                  {iss}
                                </span>
                              ))}
                            </div>
                            {job.selectedParts?.length > 0 && (
                              <p className="text-[10px] text-indigo-600 font-semibold mt-1">
                                Parts: {job.selectedParts.map((p) => `${p.itemName} (×${p.quantity})`).join(', ')}
                              </p>
                            )}
                          </td>

                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${getPriorityBadgeClass(job.priority)}`}>
                              {job.priority || 'Normal'}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <p className="font-bold text-slate-900">{formatCurrency(job.estimatedCost)}</p>
                            {Number(job.advancePaid) > 0 && (
                              <p className="text-[10px] text-emerald-600 font-semibold">
                                Adv: {formatCurrency(job.advancePaid)}
                              </p>
                            )}
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <Badge variant={getStatusBadgeVariant(job.status)}>{job.status}</Badge>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* 1. CREATE NEW REPAIRING JOB MODAL (Requirement #18) */}
      <Modal
        isOpen={isNewModalOpen}
        onClose={() => setIsNewModalOpen(false)}
        title="Create New Repair Job"
        size="xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsNewModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="create-repair-form" icon={Wrench}>
              Submit Repair Job
            </Button>
          </>
        }
      >
        {renderCreateRepairFormBody()}
      </Modal>

      {/* 2. REPAIR JOB DETAILS & ALL WORKFLOW ACTIONS MODAL */}
      {ticketSummaryJob && (() => {
        const linkedInvoice = invoices.find((inv) => inv.id === ticketSummaryJob.billedInvoiceId);
        const canModify = activeShopId === 'all' || ticketSummaryJob.shopId === activeShopId;
        const balanceDue = Math.max(0, Number(ticketSummaryJob.estimatedCost || 0) - Number(ticketSummaryJob.advancePaid || 0));

        return (
          <Modal
            isOpen={true}
            onClose={() => {
              setTicketSummaryJob(null);
              setPrintMode(null);
            }}
            title={`Repair Job Details • ${ticketSummaryJob.ticketNumber}`}
            size="lg"
            footer={
              <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={Printer}
                    onClick={() => {
                      setPrintMode('receipt');
                      setTimeout(() => window.print(), 150);
                    }}
                  >
                    Print Receipt
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={Tag}
                    onClick={() => {
                      setPrintMode('label');
                      setTimeout(() => window.print(), 150);
                    }}
                  >
                    Print Label
                  </Button>
                  <Button
                    size="sm"
                    variant="success"
                    icon={Send}
                    onClick={() => handleSendWhatsAppTicket(ticketSummaryJob, 'receipt')}
                  >
                    Send Receipt
                  </Button>
                  {activeShopId !== 'all' && (
                    <Button
                      size="sm"
                      variant="danger"
                      icon={Trash2}
                      onClick={() => {
                        setConfirmDeleteJob(ticketSummaryJob);
                        setTicketSummaryJob(null);
                      }}
                    >
                      Delete
                    </Button>
                  )}
                </div>
                <Button
                  size="sm"
                  icon={CheckCircle}
                  onClick={() => {
                    setTicketSummaryJob(null);
                    setPrintMode(null);
                  }}
                >
                  Done
                </Button>
              </div>
            }
          >
            {printMode === 'label' ? (
              <div className="p-4 border-2 border-dashed border-slate-300 rounded-xl bg-white max-w-xs mx-auto text-center space-y-2 print:border-black">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  {shops.find((s) => s.id === ticketSummaryJob.shopId)?.name || settings.businessName}
                </p>
                <p className="text-lg font-black text-slate-900 font-mono">{ticketSummaryJob.ticketNumber}</p>
                <BarcodeDisplay value={ticketSummaryJob.ticketNumber} height={36} width={1.4} showDownload={false} />
                <div className="text-xs text-left pt-1 border-t border-slate-200 space-y-0.5">
                  <p><strong>Customer:</strong> {ticketSummaryJob.customerName}</p>
                  <p><strong>Mobile:</strong> {ticketSummaryJob.customerPhone}</p>
                  <p><strong>Device:</strong> {ticketSummaryJob.brand} {ticketSummaryJob.deviceModel}</p>
                  <p><strong>Priority:</strong> {ticketSummaryJob.priority || 'Normal'}</p>
                </div>
              </div>
            ) : (
              <div className="space-y-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-indigo-50 border border-indigo-200 rounded-xl">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-indigo-600">Repair ID</span>
                    <p className="text-lg font-black font-mono text-indigo-900">{ticketSummaryJob.ticketNumber}</p>
                    <p className="text-[11px] text-slate-600">{formatDate(ticketSummaryJob.date)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={getStatusBadgeVariant(ticketSummaryJob.status)}>{ticketSummaryJob.status}</Badge>
                    <span className={`px-2.5 py-1 rounded-full border font-bold ${getPriorityBadgeClass(ticketSummaryJob.priority)}`}>
                      {ticketSummaryJob.priority || 'Normal'} Priority
                    </span>
                  </div>
                </div>

                {/* Workflow Status & Billing Actions inside Detail View */}
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-2 no-print">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-700">Job Status:</span>
                    <select
                      value={ticketSummaryJob.status}
                      disabled={!canModify || !canEditRepairs}
                      onChange={(e) => handleStatusChange(ticketSummaryJob, e.target.value)}
                      className="p-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 cursor-pointer disabled:opacity-60"
                    >
                      {REPAIR_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {ticketSummaryJob.status === 'Pending' && canModify && canEditRepairs && (
                      <Button size="xs" variant="secondary" onClick={() => handleStatusChange(ticketSummaryJob, 'In Progress')}>
                        Start Repair
                      </Button>
                    )}
                    {(ticketSummaryJob.status === 'Pending' || ticketSummaryJob.status === 'In Progress') && canModify && canEditRepairs && (
                      <Button size="xs" variant="secondary" icon={Bell} onClick={() => handleStatusChange(ticketSummaryJob, 'Ready for Pickup')}>
                        Mark Ready for Pickup
                      </Button>
                    )}
                    {ticketSummaryJob.status === 'Ready for Pickup' && (
                      <>
                        <Button size="xs" variant="secondary" icon={Bell} onClick={() => setNotifyJob(ticketSummaryJob)}>
                          Notify Customer
                        </Button>
                        {canModify && canEditRepairs && (
                          <Button size="xs" variant="success" icon={Receipt} onClick={() => handleStatusChange(ticketSummaryJob, 'Delivered')}>
                            Deliver &amp; Generate Bill
                          </Button>
                        )}
                      </>
                    )}
                    {linkedInvoice ? (
                      <Button size="xs" icon={Receipt} onClick={() => setViewingInvoice(linkedInvoice)}>
                        View Bill ({linkedInvoice.invoiceNumber})
                      </Button>
                    ) : (
                      ticketSummaryJob.status === 'Delivered' && canBillRepairs && (
                        <Button
                          size="xs"
                          icon={Receipt}
                          onClick={() => {
                            const targetJob = ticketSummaryJob;
                            setTicketSummaryJob(null);
                            navigate('/sales/invoices/new', { state: { repairJob: targetJob } });
                          }}
                        >
                          Generate Bill
                        </Button>
                      )
                    )}
                  </div>
                </div>

                {ticketSummaryJob.deviceImage && (
                  <div className="p-2 bg-slate-50 border border-slate-200 rounded-xl">
                    <span className="text-[10px] text-slate-400 uppercase font-bold block mb-1.5">Device Intake Photo</span>
                    <img
                      src={ticketSummaryJob.deviceImage}
                      alt={ticketSummaryJob.deviceModel}
                      onClick={() => setPreviewImageJob(ticketSummaryJob)}
                      className="w-full max-h-56 object-contain rounded-lg bg-white border cursor-pointer"
                    />
                  </div>
                )}

                <BarcodeDisplay value={ticketSummaryJob.ticketNumber} label="Ticket Barcode" height={38} showDownload />

                <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-bold">Customer Details</span>
                    <p className="font-bold text-slate-900 text-sm mt-0.5">{ticketSummaryJob.customerName}</p>
                    <p className="text-slate-600 font-mono">{ticketSummaryJob.customerPhone}</p>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-bold">Device Details</span>
                    <p className="font-bold text-slate-900 text-sm mt-0.5">
                      {ticketSummaryJob.brand} {ticketSummaryJob.deviceModel}
                    </p>
                    <p className="text-slate-500">
                      {shops.find((s) => s.id === ticketSummaryJob.shopId)?.name}
                    </p>
                  </div>
                </div>

                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-bold block mb-1">Reported Issues</span>
                  <div className="flex flex-wrap gap-1.5">
                    {(ticketSummaryJob.selectedIssues?.length
                      ? ticketSummaryJob.selectedIssues
                      : [ticketSummaryJob.issueDescription]
                    )
                      .filter(Boolean)
                      .map((iss, idx) => (
                        <span key={idx} className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-semibold">
                          {iss}
                        </span>
                      ))}
                  </div>
                </div>

                {ticketSummaryJob.selectedParts?.length > 0 && (
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-bold block mb-1">Parts Allocated</span>
                    <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                      {ticketSummaryJob.selectedParts.map((p, idx) => (
                        <div key={idx} className="flex justify-between p-2">
                          <span>{p.itemName} (×{p.quantity})</span>
                          <span className="font-bold">{formatCurrency(p.price * p.quantity)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2 p-3 bg-emerald-50 border border-emerald-200 rounded-xl font-bold">
                  <div>
                    <span className="text-[10px] text-emerald-700 uppercase block">Estimated Total</span>
                    <span className="text-base text-slate-900">{formatCurrency(ticketSummaryJob.estimatedCost)}</span>
                  </div>
                  <div className="text-center">
                    <span className="text-[10px] text-emerald-700 uppercase block">Advance Paid</span>
                    <span className="text-base text-emerald-700">-{formatCurrency(ticketSummaryJob.advancePaid)}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-rose-700 uppercase block">Balance Due</span>
                    <span className="text-base text-rose-700">{formatCurrency(balanceDue)}</span>
                  </div>
                </div>
              </div>
            )}
          </Modal>
        );
      })()}

      {/* 3. READY FOR PICKUP -> NOTIFY CUSTOMER POPUP */}
      {notifyJob && (
        <Modal
          isOpen={true}
          onClose={() => setNotifyJob(null)}
          title="Notify Customer — Ready for Pickup"
          size="sm"
          footer={
            <Button variant="secondary" onClick={() => setNotifyJob(null)}>
              Close
            </Button>
          }
        >
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-cyan-50 border border-cyan-200 rounded-xl space-y-1">
              <p className="font-bold text-cyan-900 text-sm">
                {notifyJob.brand} {notifyJob.deviceModel} ({notifyJob.ticketNumber})
              </p>
              <p className="text-cyan-800">
                Customer: <strong>{notifyJob.customerName}</strong> ({notifyJob.customerPhone})
              </p>
              <p className="text-cyan-800">
                Balance Due:{' '}
                <strong>
                  {formatCurrency(Math.max(0, Number(notifyJob.estimatedCost || 0) - Number(notifyJob.advancePaid || 0)))}
                </strong>
              </p>
            </div>

            <p className="text-slate-600">
              Choose how you want to alert the customer that their device is repaired and ready for pickup:
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Button
                variant="success"
                icon={MessageSquare}
                className="w-full"
                onClick={() => {
                  handleSendWhatsAppTicket(notifyJob, 'ready');
                  setNotifyJob(null);
                }}
              >
                Notify via WhatsApp
              </Button>
              <Button
                variant="primary"
                icon={Send}
                className="w-full"
                onClick={() => handleSendSmsReady(notifyJob)}
              >
                Notify via SMS
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Photo Preview Modal */}
      {previewImageJob && (
        <Modal
          isOpen={true}
          onClose={() => setPreviewImageJob(null)}
          title={`Device Photo • ${previewImageJob.ticketNumber}`}
          size="md"
        >
          <img
            src={previewImageJob.deviceImage}
            alt={previewImageJob.deviceModel}
            className="w-full max-h-[65vh] object-contain rounded-lg bg-slate-100"
          />
        </Modal>
      )}

      {/* Linked Sales Invoice Modal */}
      {viewingInvoice && <PrintableInvoice invoice={viewingInvoice} onClose={() => setViewingInvoice(null)} />}

      {/* Add / Edit Repair Customer Modal */}
      <Modal
        isOpen={isCustModalOpen}
        onClose={() => setIsCustModalOpen(false)}
        title={editingCust ? 'Edit Repair Customer' : 'Add Repair Customer'}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsCustModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="repair-cust-form">
              {editingCust ? 'Save Changes' : 'Create Repair Customer'}
            </Button>
          </>
        }
      >
        <form id="repair-cust-form" onSubmit={handleSaveRepairCustomer} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Customer Name *</label>
            <input
              type="text"
              required
              value={custForm.name}
              onChange={(e) => setCustForm({ ...custForm, name: e.target.value })}
              className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Mobile Number *</label>
            <input
              type="tel"
              required
              value={custForm.phone}
              onChange={(e) => setCustForm({ ...custForm, phone: e.target.value })}
              className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Email (Optional)</label>
            <input
              type="email"
              value={custForm.email}
              onChange={(e) => setCustForm({ ...custForm, email: e.target.value })}
              className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Address / Notes</label>
            <textarea
              rows={2}
              value={custForm.address}
              onChange={(e) => setCustForm({ ...custForm, address: e.target.value })}
              className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg"
            />
          </div>
        </form>
      </Modal>

      {/* Repair Customer History Modal */}
      {viewingCustHistory && (() => {
        const custJobs = repairs.filter(
          (r) =>
            r.repairCustomerId === viewingCustHistory.id ||
            r.customerId === viewingCustHistory.id ||
            (viewingCustHistory.phone && r.customerPhone === viewingCustHistory.phone) ||
            (r.customerName || '').toLowerCase() === (viewingCustHistory.name || '').toLowerCase()
        );
        return (
          <Modal
            isOpen={true}
            onClose={() => setViewingCustHistory(null)}
            title={`Repair History • ${viewingCustHistory.name}`}
            subtitle={`${viewingCustHistory.phone || ''} • Isolated Repair Customer Record`}
            size="lg"
            footer={<Button variant="secondary" onClick={() => setViewingCustHistory(null)}>Close</Button>}
          >
            <div className="border border-slate-200 rounded-lg overflow-x-auto text-xs">
              <table className="w-full text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="p-2.5">Ticket #</th>
                    <th className="p-2.5">Date</th>
                    <th className="p-2.5">Device &amp; Issues</th>
                    <th className="p-2.5 text-right">Amount</th>
                    <th className="p-2.5 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {custJobs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-6 text-center text-slate-400">No repair tickets recorded yet.</td>
                    </tr>
                  ) : (
                    custJobs.map((j) => (
                      <tr key={j.id} className="hover:bg-slate-50">
                        <td className="p-2.5 font-mono font-bold text-indigo-700">{j.ticketNumber}</td>
                        <td className="p-2.5 text-slate-500">{formatDate(j.date)}</td>
                        <td className="p-2.5">
                          <p className="font-semibold text-slate-900">{[j.brand, j.deviceModel].filter(Boolean).join(' ')}</p>
                          <p className="text-[10px] text-slate-500">
                            {(j.selectedIssues?.length ? j.selectedIssues.join(', ') : j.issueDescription) || 'Repair'}
                          </p>
                        </td>
                        <td className="p-2.5 text-right font-bold">{formatCurrency(j.finalAmount ?? j.estimatedCost)}</td>
                        <td className="p-2.5 text-center"><Badge size="xs">{j.status}</Badge></td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Modal>
        );
      })()}

      {/* Delete Repair Customer Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(confirmDeleteCust)}
        onClose={() => setConfirmDeleteCust(null)}
        onConfirm={() => {
          dispatch(deleteRepairCustomer(confirmDeleteCust.id));
          toast.success(`Deleted repair customer ${confirmDeleteCust.name}`);
          setConfirmDeleteCust(null);
        }}
        title={`Delete Repair Customer ${confirmDeleteCust?.name}?`}
        message="This deletes the repair customer from Repair Customers (does not touch Sales Customers)."
        confirmLabel="Delete"
        variant="danger"
      />

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(confirmDeleteJob)}
        onClose={() => setConfirmDeleteJob(null)}
        onConfirm={executeDeleteRepair}
        title={`Delete Repair Ticket ${confirmDeleteJob?.ticketNumber}?`}
        message={`This removes ticket ${confirmDeleteJob?.ticketNumber} (${confirmDeleteJob?.brand} ${confirmDeleteJob?.deviceModel}) from history.`}
        confirmLabel="Delete Ticket"
        variant="danger"
      />
    </div>
  );
};
