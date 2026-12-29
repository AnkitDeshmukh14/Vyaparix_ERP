import React, { useState, useEffect } from 'react';
import {
  Settings as SettingsIcon,
  Building2,
  Receipt,
  CreditCard,
  RefreshCw,
  Check,
  ShieldCheck,
  FileText,
  Sliders,
  Upload,
  X,
  Boxes,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { selectSettings, updateSettings } from '../../features/settings/settingsSlice';
import { logActivity } from '../../features/activity/activitySlice';
import { selectCurrentUser } from '../../features/auth/authSlice';
import { Button } from '../../components/common/Button';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { apiResetDemo, apiFetchBootstrap, getAuthToken } from '../../services/api';
import { toast } from 'sonner';

export const Settings = () => {
  const dispatch = useAppDispatch();
  const settings = useAppSelector(selectSettings);
  const currentUser = useAppSelector(selectCurrentUser);

  const [activeTab, setActiveTab] = useState('business');
  const [formData, setFormData] = useState({ ...settings });
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  useEffect(() => {
    setFormData({ ...settings });
  }, [settings]);

  const handleChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleLogoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please upload a valid image file (PNG, JPG, SVG, WEBP).');
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result;
      if (typeof dataUrl !== 'string') return;
      const img = new Image();
      img.onload = () => {
        const maxDim = 256;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          handleChange('logoUrl', dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        handleChange('logoUrl', canvas.toDataURL('image/png'));
      };
      img.onerror = () => handleChange('logoUrl', dataUrl);
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleSave = (e) => {
    e.preventDefault();
    dispatch(updateSettings(formData));
    dispatch(
      logActivity({
        userName: currentUser?.name || 'Admin',
        action: 'Updated Business Settings',
        details: 'Configured business profile and invoice defaults',
        type: 'settings',
      })
    );
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  const handleResetDemoData = () => {
    setConfirmResetOpen(true);
  };

  const executeResetData = async () => {
    setConfirmResetOpen(false);
    if (getAuthToken() && currentUser?.role === 'Admin') {
      try {
        await apiResetDemo();
        const data = await apiFetchBootstrap('all');
        dispatch({ type: 'HYDRATE_FROM_BACKEND', payload: data });
        toast.success('Database reset to clean initial state!');
        return;
      } catch (err) {
        toast.error(err.message || 'MySQL reset failed.');
      }
    }
    dispatch({ type: 'RESET_DEMO_DATA' });
    toast.success('Local storage cleared cleanly.');
    window.location.reload();
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Application Settings</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure business identity, invoice serial numbers, and demo storage
          </p>
        </div>

        {savedSuccess && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 text-emerald-800 text-xs font-bold rounded-lg border border-emerald-200 animate-in fade-in">
            <Check className="w-4 h-4 text-emerald-600" /> Settings Saved!
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 gap-6 text-xs font-semibold text-slate-500">
        {[
          { id: 'business', label: 'Business Profile' },
          { id: 'invoices', label: 'Invoice Customization' },
          { id: 'data', label: 'Demo Data Management' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`pb-2.5 transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'text-indigo-600 border-b-2 border-indigo-600 font-bold'
                : 'hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Business Profile Tab */}
      {activeTab === 'business' && (
        <form onSubmit={handleSave} className="bg-white p-6 rounded-xl border border-slate-200 shadow-2xs space-y-5 text-xs">
          {/* Dynamic Software Name & Logo Branding */}
          <div className="p-4 bg-indigo-50/60 border border-indigo-100 rounded-xl space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h3 className="text-sm font-bold text-indigo-950">Software Branding (Dynamic Logo &amp; Name)</h3>
                <p className="text-[11px] text-indigo-700">
                  Changes made here update Sidebar, Login Screen, Browser Title, and Printable Invoices immediately.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-indigo-600 text-white flex items-center justify-center overflow-hidden border border-indigo-200 shadow-sm shrink-0">
                {formData.logoUrl ? (
                  <img src={formData.logoUrl} alt="Brand Logo" className="w-full h-full object-contain bg-white p-1" />
                ) : (
                  <Boxes className="w-8 h-8 text-white" />
                )}
              </div>

              <div className="flex-1 flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-indigo-200 hover:border-indigo-400 rounded-lg font-semibold text-indigo-700 cursor-pointer shadow-2xs transition">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Custom Logo</span>
                  <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                </label>

                {formData.logoUrl && (
                  <button
                    type="button"
                    onClick={() => handleChange('logoUrl', '')}
                    className="inline-flex items-center gap-1 px-2.5 py-2 bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 rounded-lg font-semibold cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" /> Reset Logo
                  </button>
                )}
                <span className="text-[10px] text-slate-500 block w-full">
                  Recommended: Square PNG/JPG/SVG (auto-resized for fast saving)
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Software / App Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Vyaparix"
                  value={formData.appName ?? 'Vyaparix'}
                  onChange={(e) => handleChange('appName', e.target.value)}
                  className="w-full p-2 bg-white border border-indigo-200 rounded-lg font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Brand Badge</label>
                <input
                  type="text"
                  placeholder="e.g. OS / ERP / PRO"
                  value={formData.appBadge ?? 'OS'}
                  onChange={(e) => handleChange('appBadge', e.target.value)}
                  className="w-full p-2 bg-white border border-indigo-200 rounded-lg font-semibold"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Sidebar Tagline</label>
                <input
                  type="text"
                  placeholder="e.g. Mobile Parts & Repair ERP"
                  value={formData.appSubtitle ?? 'Business & Inventory ERP'}
                  onChange={(e) => handleChange('appSubtitle', e.target.value)}
                  className="w-full p-2 bg-white border border-indigo-200 rounded-lg"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Legal Business Name *</label>
              <input
                type="text"
                required
                value={formData.businessName}
                onChange={(e) => handleChange('businessName', e.target.value)}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Trade / Brand Name</label>
              <input
                type="text"
                value={formData.tradeName}
                onChange={(e) => handleChange('tradeName', e.target.value)}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Company Tagline</label>
              <input
                type="text"
                value={formData.tagline}
                onChange={(e) => handleChange('tagline', e.target.value)}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Official Email</label>
              <input
                type="email"
                value={formData.email}
                onChange={(e) => handleChange('email', e.target.value)}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Business Mobile / Hotline</label>
              <input
                type="text"
                value={formData.phone}
                onChange={(e) => handleChange('phone', e.target.value)}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Website URL</label>
              <input
                type="text"
                value={formData.website}
                onChange={(e) => handleChange('website', e.target.value)}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex justify-end">
            <Button type="submit">Save Business Profile</Button>
          </div>
        </form>
      )}

      {/* Invoice Customization Tab */}
      {activeTab === 'invoices' && (
        <form onSubmit={handleSave} className="bg-white p-6 rounded-xl border border-slate-200 shadow-2xs space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Invoice Number Prefix</label>
              <input
                type="text"
                value={formData.invoicePrefix}
                onChange={(e) => handleChange('invoicePrefix', e.target.value)}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-mono font-bold"
              />
              <span className="text-[10px] text-slate-400">e.g. INV-2026- will generate INV-2026-0101</span>
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.enableSplitPayments}
                  onChange={(e) => handleChange('enableSplitPayments', e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span className="font-semibold text-slate-800">Enable Split Payment Options (Cash + UPI + Credit)</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.enableWhatsAppAlerts}
                  onChange={(e) => handleChange('enableWhatsAppAlerts', e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span className="font-semibold text-slate-800">Enable 1-Click WhatsApp Invoicing Link</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.enableThermalPrinting}
                  onChange={(e) => handleChange('enableThermalPrinting', e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span className="font-semibold text-slate-800">Include Code-128 Barcodes on Printable Invoices</span>
              </label>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex justify-end">
            <Button type="submit">Save Invoicing Settings</Button>
          </div>
        </form>
      )}

      {/* Demo Data Management Tab */}
      {activeTab === 'data' && (
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-2xs space-y-4 text-xs">
          <div>
            <h3 className="font-bold text-slate-900 text-sm">LocalStorage Demo State Management</h3>
            <p className="text-slate-500 mt-1">
              Your modifications (new invoices, customers, stock transfers, and payments) are continuously preserved
              in your browser's LocalStorage under key <code className="text-indigo-600 font-mono">vyaparix_demo_state_v4</code>.
            </p>
          </div>

          <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl space-y-3">
            <h4 className="font-bold text-rose-900">Reset / Clear All Business Data</h4>
            <p className="text-rose-800 text-xs leading-relaxed">
              Clicking the button below clears all transactions, items, parties, and resets the workspace to clean factory defaults (keeping your Admin login and 2 empty branches).
            </p>
            <Button variant="danger" icon={RefreshCw} onClick={handleResetDemoData}>
              Reset Workspace Data
            </Button>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        onConfirm={executeResetData}
        title="Reset Workspace Data?"
        message="This will erase all created invoices, purchases, items, repairs, and parties and reset to a clean initial database."
        confirmLabel="Yes, Reset Everything"
        variant="danger"
      />
    </div>
  );
};
