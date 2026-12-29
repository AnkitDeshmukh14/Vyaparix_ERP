import { DEFAULT_ROLE_PERMISSIONS } from '../constants/permissions';

export const hasPermission = (currentUser, permissionId, customRoles = {}) => {
  if (!currentUser) return false;

  // Super Admin always has full access
  if (currentUser.role === 'Admin') return true;

  // Check employee-specific explicit permissions first (saved from Employee form)
  if (currentUser.permissions && Array.isArray(currentUser.permissions)) {
    return currentUser.permissions.includes(permissionId);
  }

  if (currentUser.customPermissions && Array.isArray(currentUser.customPermissions)) {
    return currentUser.customPermissions.includes(permissionId);
  }

  // Fallback to role definition
  const rolePermissions = customRoles[currentUser.role] || DEFAULT_ROLE_PERMISSIONS[currentUser.role] || [];
  return rolePermissions.includes(permissionId);
};

export const isRepairOnlyUser = (currentUser, customRoles = {}) => {
  if (!currentUser || currentUser.role === 'Admin' || currentUser.role === 'SuperAdmin') return false;
  return (
    hasPermission(currentUser, 'view_repairs', customRoles) &&
    !hasPermission(currentUser, 'view_dashboard', customRoles) &&
    !hasPermission(currentUser, 'view_sales', customRoles) &&
    !hasPermission(currentUser, 'view_inventory', customRoles) &&
    !hasPermission(currentUser, 'view_customers', customRoles)
  );
};
