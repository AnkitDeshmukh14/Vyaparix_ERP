import React, { useState } from 'react';
import {
  UserCheck,
  Plus,
  Shield,
  Lock,
  Check,
  CheckSquare,
  Square,
  KeyRound,
  Edit2,
  Trash2,
  Sliders,
  AlertCircle,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  UserPlus,
  Building2,
  Sparkles,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import {
  selectAllEmployees,
  selectRolesPermissions,
  addEmployee,
  updateEmployee,
  deleteEmployee,
  updateRolePermissions,
} from '../../features/employees/employeeSlice';
import { selectCurrentUser, switchUser, syncCurrentUserWithEmployee } from '../../features/auth/authSlice';
import { selectAllShops } from '../../features/shops/shopSlice';
import { PERMISSION_MODULES, ALL_PERMISSIONS, DEFAULT_ROLE_PERMISSIONS, REPAIR_ONLY_PERMISSIONS } from '../../constants/permissions';
import { logActivity } from '../../features/activity/activitySlice';
import { formatPhone } from '../../utils/formatters';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { toast } from 'sonner';

export const Employees = () => {
  const dispatch = useAppDispatch();
  const employees = useAppSelector(selectAllEmployees);
  const rolesPermissions = useAppSelector(selectRolesPermissions);
  const currentUser = useAppSelector(selectCurrentUser);
  const shops = useAppSelector(selectAllShops);

  const [isEmployeeModalOpen, setIsEmployeeModalOpen] = useState(false);
  const [editingEmp, setEditingEmp] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const generateEmployeeId = () => `EMP-${String(employees.length + 1).padStart(3, '0')}`;

  // Form Data State
  const [formData, setFormData] = useState({
    name: '',
    mobile: '',
    email: '',
    username: '',
    pin: '1234',
    role: 'Staff', // STRICTLY 'Admin' or 'Staff'
    assignedShopId: 'shop-1',
    status: 'Active',
    notes: '',
  });

  // Selected permissions state inside the form
  const [selectedPermissions, setSelectedPermissions] = useState([...DEFAULT_ROLE_PERMISSIONS.Staff]);

  // Expandable section states for permission matrix in form
  const [expandedSections, setExpandedSections] = useState({
    dashboard: true,
    customers: true,
    inventory: true,
    sales: true,
    purchases: true,
    payments: true,
    cash: true,
    repairing: true,
    reports: true,
    employees: true,
    shops: true,
  });

  const toggleSection = (moduleId) => {
    setExpandedSections((prev) => ({ ...prev, [moduleId]: !prev[moduleId] }));
  };

  const expandAllSections = () => {
    const allExpanded = {};
    PERMISSION_MODULES.forEach((m) => {
      allExpanded[m.id] = true;
    });
    setExpandedSections(allExpanded);
  };

  const collapseAllSections = () => {
    const allCollapsed = {};
    PERMISSION_MODULES.forEach((m) => {
      allCollapsed[m.id] = false;
    });
    setExpandedSections(allCollapsed);
  };

  const resetForm = () => {
    setFormData({
      name: '',
      mobile: '',
      email: '',
      username: generateEmployeeId(),
      pin: '1234',
      role: 'Staff',
      assignedShopId: 'shop-1',
      status: 'Active',
      notes: '',
    });
    // Staff defaults: stock_adjustment, cash_adjustment, view_profit_loss are unchecked by default
    setSelectedPermissions([...DEFAULT_ROLE_PERMISSIONS.Staff]);
    setEditingEmp(null);
  };

  // When changing role in the form:
  const handleRoleChange = (newRole) => {
    setFormData((prev) => ({ ...prev, role: newRole }));
    if (newRole === 'Admin') {
      setSelectedPermissions([...ALL_PERMISSIONS]);
    } else {
      // Revert to Staff defaults if switching from Admin
      setSelectedPermissions([...DEFAULT_ROLE_PERMISSIONS.Staff]);
    }
  };

  // Toggle single permission for Staff
  const handleToggleFormPermission = (permId) => {
    if (formData.role === 'Admin') return; // Admin is non-editable
    setSelectedPermissions((prev) =>
      prev.includes(permId) ? prev.filter((p) => p !== permId) : [...prev, permId]
    );
  };

  // Select all permissions for Staff
  const handleSelectAllPermissions = () => {
    setSelectedPermissions([...ALL_PERMISSIONS]);
  };

  // Clear all permissions for Staff
  const handleClearAllPermissions = () => {
    setSelectedPermissions([]);
  };

  // Reset to default staff permissions
  const handleResetToStaffDefaults = () => {
    setSelectedPermissions([...DEFAULT_ROLE_PERMISSIONS.Staff]);
  };

  // Preset: Repair Staff Only (hides all other software sections)
  const handleSetRepairOnlyPreset = () => {
    setSelectedPermissions([...REPAIR_ONLY_PERMISSIONS]);
    toast.success('Repair Staff Only permissions selected (only Repairing section visible).');
  };

  // Toggle all permissions for an entire category
  const handleToggleCategory = (module) => {
    if (formData.role === 'Admin') return;
    const modulePermIds = module.permissions.map((p) => p.id);
    const hasAll = modulePermIds.every((id) => selectedPermissions.includes(id));

    if (hasAll) {
      // Deselect all in this module
      setSelectedPermissions((prev) => prev.filter((id) => !modulePermIds.includes(id)));
    } else {
      // Add all missing in this module
      const toAdd = modulePermIds.filter((id) => !selectedPermissions.includes(id));
      setSelectedPermissions((prev) => [...prev, ...toAdd]);
    }
  };

  const handleSaveEmployee = (e) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.mobile.trim()) {
      toast.error('Please fill employee full name and mobile number.');
      return;
    }

    const role = formData.role === 'Admin' ? 'Admin' : 'Staff';
    const permissions = role === 'Admin' ? [...ALL_PERMISSIONS] : [...selectedPermissions];
    const username = formData.username.trim() || generateEmployeeId();

    if (editingEmp) {
      const updatedData = {
        id: editingEmp.id,
        ...formData,
        username,
        role,
        permissions,
      };

      dispatch(updateEmployee(updatedData));

      // If updating the currently logged-in user, sync auth state immediately
      if (currentUser?.id === editingEmp.id) {
        dispatch(syncCurrentUserWithEmployee(updatedData));
      }

      dispatch(
        logActivity({
          userName: currentUser?.name || 'Admin',
          action: `Updated Employee ${formData.name}`,
          details: `Role: ${role}, Permissions: ${permissions.length} active`,
          type: 'employee',
        })
      );
    } else {
      const newEmployeeData = {
        name: formData.name.trim(),
        mobile: formData.mobile.trim(),
        email: formData.email.trim(),
        username,
        pin: formData.pin.trim() || '1234',
        role,
        assignedShopId: formData.assignedShopId,
        status: formData.status,
        notes: formData.notes.trim(),
        permissions,
      };

      dispatch(addEmployee(newEmployeeData));

      dispatch(
        logActivity({
          userName: currentUser?.name || 'Admin',
          action: `Added Employee ${formData.name}`,
          details: `Role: ${role}, Shop: ${formData.assignedShopId}, Permissions: ${permissions.length}`,
          type: 'employee',
        })
      );
    }

    setIsEmployeeModalOpen(false);
    resetForm();
  };

  const handleDelete = (emp) => {
    if (emp.id === currentUser?.id) {
      toast.error('You cannot delete your own logged-in account.');
      return;
    }
    setDeleteTarget(emp);
  };

  const confirmDeleteEmp = () => {
    if (!deleteTarget) return;
    dispatch(deleteEmployee(deleteTarget.id));
    toast.success(`Deleted employee ${deleteTarget.name}`);
    dispatch(
      logActivity({
        userName: currentUser?.name || 'Admin',
        action: `Deleted Employee ${deleteTarget.name}`,
        details: `Removed user account and associated credentials`,
        type: 'employee',
      })
    );
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Employees & Role-Based Permissions</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure employee credentials, assigned branches, and granular permission access controls (Admin & Staff)
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            icon={Plus}
            size="sm"
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold shadow-xs"
            onClick={() => {
              resetForm();
              setIsEmployeeModalOpen(true);
            }}
          >
            Add Employee
          </Button>
        </div>
      </div>

      {/* Employee Directory */}
      <div className="space-y-6">
        {/* Quick Demo Switcher Card */}
        <div className="p-4 bg-indigo-50/70 border border-indigo-200 rounded-xl flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <div>
            <span className="font-bold text-indigo-950 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-indigo-600" />
              Live Demo Role Switcher:
            </span>
            <p className="text-indigo-800 text-[11px] mt-0.5">
              Switch instantly between Admin and Staff accounts to verify that Staff cannot view Profit & Loss,
              adjust stock, or adjust cash by default.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {employees.map((emp) => (
              <button
                key={emp.id}
                onClick={() => dispatch(switchUser(emp))}
                className={`px-3 py-1.5 rounded-lg font-bold text-xs transition-colors cursor-pointer ${currentUser?.id === emp.id
                  ? 'bg-indigo-600 text-white shadow-xs ring-2 ring-indigo-300'
                  : 'bg-white text-indigo-900 border border-indigo-200 hover:bg-indigo-100'
                  }`}
              >
                {emp.role}: {emp.name.split(' ')[0]}
              </button>
            ))}
          </div>
        </div>

        {/* Employee Directory Table */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto vy-table-scroll-compact">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-3 px-4">Employee Name</th>
                  <th className="py-3 px-4">Username / Mobile</th>
                  <th className="py-3 px-4">Assigned Branch</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Permissions Active</th>
                  <th className="py-3 px-4">Demo PIN</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {employees.map((emp) => {
                  const permCount =
                    emp.role === 'Admin'
                      ? ALL_PERMISSIONS.length
                      : (emp.permissions?.length ?? DEFAULT_ROLE_PERMISSIONS.Staff.length);
                  const canDoPL = emp.role === 'Admin' || emp.permissions?.includes('view_profit_loss');

                  return (
                    <tr key={emp.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs text-white ${emp.role === 'Admin' ? 'bg-indigo-600' : 'bg-slate-700'
                              }`}
                          >
                            {emp.name.slice(0, 1)}
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900">{emp.name}</p>
                            <p className="text-[10px] text-slate-400">{emp.email || 'No email'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        <p className="font-mono font-bold text-slate-800">@{emp.username}</p>
                        <p className="text-[10px] text-slate-500">{formatPhone(emp.mobile)}</p>
                      </td>
                      <td className="py-3 px-4 text-slate-700 font-medium">
                        {shops.find((s) => s.id === emp.assignedShopId)?.name || 'Mumbai Flagship (HQ)'}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2.5 py-0.5 rounded text-[11px] font-bold ${emp.role === 'Admin'
                            ? 'bg-indigo-100 text-indigo-700 border border-indigo-200'
                            : 'bg-slate-100 text-slate-700 border border-slate-200'
                            }`}
                        >
                          {emp.role}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-slate-800">
                            {emp.role === 'Admin' ? 'Full Access' : `${permCount} of ${ALL_PERMISSIONS.length}`}
                          </span>
                          {!canDoPL && (
                            <span className="text-[10px] text-rose-600 bg-rose-50 px-1.5 py-0.2 rounded font-bold" title="Profit & Loss strictly hidden">
                              P&L Hidden
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-slate-600">
                        {emp.pin || '1234'}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <Badge size="xs" variant={emp.status === 'Active' ? 'success' : 'secondary'}>
                          {emp.status}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            title="Edit Employee & Permissions"
                            onClick={() => {
                              setEditingEmp(emp);
                              setFormData({
                                name: emp.name,
                                mobile: emp.mobile,
                                email: emp.email || '',
                                username: emp.username || '',
                                pin: emp.pin || '1234',
                                role: emp.role === 'Admin' ? 'Admin' : 'Staff',
                                assignedShopId: emp.assignedShopId || 'shop-1',
                                status: emp.status || 'Active',
                                notes: emp.notes || '',
                              });
                              setSelectedPermissions(
                                emp.role === 'Admin'
                                  ? [...ALL_PERMISSIONS]
                                  : emp.permissions
                                    ? [...emp.permissions]
                                    : [...DEFAULT_ROLE_PERMISSIONS.Staff]
                              );
                              setIsEmployeeModalOpen(true);
                            }}
                            className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 rounded cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          {emp.role !== 'Admin' && (
                            <button
                              title="Delete Employee"
                              onClick={() => handleDelete(emp)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* FULL-SIZE ADD / EDIT EMPLOYEE MODAL WITH INTEGRATED PERMISSION MATRIX (Requirement 2) */}
      <Modal
        isOpen={isEmployeeModalOpen}
        onClose={() => {
          setIsEmployeeModalOpen(false);
          resetForm();
        }}
        title={editingEmp ? `Edit Employee: ${editingEmp.name}` : 'Add New Employee'}
        subtitle="Configure employee credentials, assigned branch, and complete granular permission matrix"
        maxWidth="max-w-4xl"
        footer={
          <div className="flex items-center justify-between w-full">
            <span className="text-xs text-slate-500">
              Role: <strong className="text-indigo-600">{formData.role}</strong> • Active Permissions:{' '}
              <strong className="text-slate-800">
                {formData.role === 'Admin' ? 'All (Full Access)' : `${selectedPermissions.length} selected`}
              </strong>
            </span>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                onClick={() => {
                  setIsEmployeeModalOpen(false);
                  resetForm();
                }}
              >
                Cancel
              </Button>
              <Button
                onClick={handleSaveEmployee}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
              >
                {editingEmp ? 'Save Employee & Permissions' : 'Create Employee Account'}
              </Button>
            </div>
          </div>
        }
      >
        <form onSubmit={handleSaveEmployee} className="space-y-6 text-xs max-h-[75vh] overflow-y-auto pr-1">
          {/* Section 1: Employee Details */}
          <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                1. Authentication & Store Assignment
              </span>
              <span className="text-[11px] text-slate-400">All fields marked with * are required</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Employee Full Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Pooja Kulkarni"
                  value={formData.name}
                  onChange={(e) => {
                    setFormData({
                      ...formData,
                      name: e.target.value,
                    });
                  }}
                  className="w-full p-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-600"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Mobile Number <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="10 digit Indian number"
                  value={formData.mobile}
                  onChange={(e) => setFormData({ ...formData, mobile: e.target.value })}
                  className="w-full p-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-600 font-medium"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Email Address</label>
                <input
                  type="email"
                  placeholder="staff@vyaparix.com"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="w-full p-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-600"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Auto-Generated Employee Login ID
                </label>
                <input
                  type="text"
                  readOnly={!editingEmp}
                  value={formData.username}
                  onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                  className={`w-full p-2 border border-slate-200 rounded-lg font-mono font-bold ${!editingEmp ? 'bg-slate-100 text-indigo-700 cursor-not-allowed' : 'bg-white text-slate-900'
                    }`}
                />
                <span className="text-[10px] text-slate-400">Generated automatically for staff sign-in</span>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Password / Demo PIN</label>
                <input
                  type="text"
                  placeholder="1234"
                  value={formData.pin}
                  onChange={(e) => setFormData({ ...formData, pin: e.target.value })}
                  className="w-full p-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-600 font-mono font-bold"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Assigned Branch / Shop</label>
                <select
                  value={formData.assignedShopId}
                  onChange={(e) => setFormData({ ...formData, assignedShopId: e.target.value })}
                  className="w-full p-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-600 font-medium"
                >
                  {shops.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.code})
                    </option>
                  ))}
                </select>
              </div>

              {/* ROLE RESTRICTION: ONLY TWO ROLES (Admin and Staff) */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Employee Role <span className="text-rose-500">*</span>
                </label>
                <select
                  value={formData.role}
                  onChange={(e) => handleRoleChange(e.target.value)}
                  className="w-full p-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-600 font-bold text-slate-900"
                >
                  <option value="Staff">Staff (Granular Permission Checkboxes)</option>
                  <option value="Admin">Admin (Unrestricted Full Access)</option>
                </select>
                <span className="text-[10px] text-slate-500 mt-0.5 block">
                  {formData.role === 'Admin'
                    ? 'Administrator has non-editable full access to all system modules.'
                    : 'Staff permissions can be customized granularly below.'}
                </span>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Account Status</label>
                <select
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                  className="w-full p-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-600 font-medium"
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive / Suspended</option>
                </select>
              </div>
            </div>
          </div>

          {/* Section 2: Complete Expandable Permission Matrix (Requirement 2) */}
          <div className="border border-slate-200 rounded-xl p-4 bg-white space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-2">
                  <Shield className="w-4 h-4 text-indigo-600" />
                  2. Role Permission Matrix (10 Expandable Modules)
                </span>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {formData.role === 'Admin'
                    ? 'Administrator role automatically enables all permissions. Admin permissions are locked.'
                    : 'Check or uncheck individual module permissions. Stock/Cash adjustments & Profit/Loss are unchecked by default.'}
                </p>
              </div>

              {formData.role === 'Staff' && (
                <div className="flex items-center gap-1.5 self-start sm:self-auto flex-wrap">
                  <button
                    type="button"
                    onClick={handleSelectAllPermissions}
                    className="px-2.5 py-1 rounded bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-bold text-[11px] cursor-pointer"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={handleClearAllPermissions}
                    className="px-2.5 py-1 rounded bg-slate-100 text-slate-700 hover:bg-slate-200 font-semibold text-[11px] cursor-pointer"
                  >
                    Clear All
                  </button>
                  <button
                    type="button"
                    onClick={handleResetToStaffDefaults}
                    className="px-2.5 py-1 rounded bg-amber-50 text-amber-800 hover:bg-amber-100 font-medium text-[11px] cursor-pointer"
                  >
                    Staff Defaults
                  </button>
                  <button
                    type="button"
                    onClick={handleSetRepairOnlyPreset}
                    className="px-2.5 py-1 rounded bg-amber-600 text-white hover:bg-amber-700 font-bold text-[11px] cursor-pointer"
                    title="Grants access ONLY to the Repairing section"
                  >
                    Repair Staff Only
                  </button>
                  <button
                    type="button"
                    onClick={expandAllSections}
                    className="px-2 py-1 text-[11px] text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    Expand All
                  </button>
                  <button
                    type="button"
                    onClick={collapseAllSections}
                    className="px-2 py-1 text-[11px] text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    Collapse
                  </button>
                </div>
              )}
            </div>

            {formData.role === 'Admin' && (
              <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-lg text-indigo-900 text-xs flex items-center gap-2">
                <Lock className="w-4 h-4 text-indigo-600 shrink-0" />
                <span>
                  <strong>Admin Privileges Locked:</strong> All {ALL_PERMISSIONS.length} system permissions are permanently enabled
                  for Administrator accounts to ensure full business control.
                </span>
              </div>
            )}

            {/* 10 Expandable Permission Sections */}
            <div className="space-y-3">
              {PERMISSION_MODULES.map((module) => {
                const isExpanded = expandedSections[module.id];
                const modulePermIds = module.permissions.map((p) => p.id);
                const activeInModule = modulePermIds.filter((id) =>
                  formData.role === 'Admin' || selectedPermissions.includes(id)
                ).length;
                const isAllSelected = modulePermIds.length === activeInModule;

                return (
                  <div
                    key={module.id}
                    className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50/40"
                  >
                    {/* Module Accordion Header */}
                    <div className="flex items-center justify-between p-3 bg-slate-100/70 hover:bg-slate-100 transition-colors">
                      <div
                        className="flex items-center gap-2.5 flex-1 cursor-pointer select-none"
                        onClick={() => toggleSection(module.id)}
                      >
                        {isExpanded ? (
                          <ChevronDown className="w-4 h-4 text-slate-500" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-slate-500" />
                        )}
                        <span className="font-bold text-slate-900 text-xs">{module.label}</span>
                        <span className="text-[10px] font-semibold text-slate-500 bg-white px-2 py-0.5 rounded border border-slate-200">
                          {activeInModule} / {modulePermIds.length} enabled
                        </span>
                      </div>

                      {formData.role === 'Staff' && (
                        <button
                          type="button"
                          onClick={() => handleToggleCategory(module)}
                          className="text-[11px] text-indigo-600 hover:text-indigo-800 font-semibold cursor-pointer px-2 py-0.5"
                        >
                          {isAllSelected ? 'Deselect Section' : 'Select Section'}
                        </button>
                      )}
                    </div>

                    {/* Module Checkbox Grid */}
                    {isExpanded && (
                      <div className="p-3 bg-white border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 animate-in fade-in">
                        {module.permissions.map((perm) => {
                          const isChecked =
                            formData.role === 'Admin' || selectedPermissions.includes(perm.id);
                          const isRestrictedStock = perm.id === 'stock_adjustment';
                          const isRestrictedCash = perm.id === 'cash_adjustment';
                          const isRestrictedPL = perm.id === 'view_profit_loss';

                          return (
                            <label
                              key={perm.id}
                              className={`flex items-start gap-2.5 p-2 rounded-lg border text-xs select-none transition-all ${isChecked
                                ? 'bg-indigo-50/40 border-indigo-200 shadow-2xs'
                                : 'bg-slate-50 border-slate-200 text-slate-400'
                                } ${formData.role === 'Admin' ? 'cursor-not-allowed opacity-80' : 'cursor-pointer hover:border-indigo-300'}`}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                disabled={formData.role === 'Admin'}
                                onChange={() => handleToggleFormPermission(perm.id)}
                                className="mt-0.5 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                              />
                              <div className="flex-1 min-w-0">
                                <span
                                  className={`font-semibold block truncate ${isChecked ? 'text-slate-900' : 'text-slate-500'
                                    }`}
                                >
                                  {perm.label}
                                </span>
                                {isRestrictedPL && (
                                  <span className="inline-block text-[10px] text-rose-700 bg-rose-50 px-1 py-0.2 rounded font-bold mt-0.5">
                                    [Hidden from Staff by Default]
                                  </span>
                                )}
                                {isRestrictedStock && (
                                  <span className="inline-block text-[10px] text-amber-700 bg-amber-50 px-1 py-0.2 rounded font-bold mt-0.5">
                                    [Unchecked by Default]
                                  </span>
                                )}
                                {isRestrictedCash && (
                                  <span className="inline-block text-[10px] text-amber-700 bg-amber-50 px-1 py-0.2 rounded font-bold mt-0.5">
                                    [Unchecked by Default]
                                  </span>
                                )}
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDeleteEmp}
        title="Delete Employee"
        message={`Are you sure you want to delete employee "${deleteTarget?.name}"?`}
        confirmLabel="Delete Employee"
      />
    </div>
  );
};
