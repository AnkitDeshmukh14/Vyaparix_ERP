import React from 'react';
import { useAppSelector } from '../../app/hooks';
import { selectCurrentUser } from '../../features/auth/authSlice';
import { selectRolesPermissions } from '../../features/employees/employeeSlice';
import { hasPermission } from '../../utils/permissionUtils';
import { Lock } from 'lucide-react';

export const PermissionGate = ({
  permission,
  children,
  fallback = null,
  showNotice = false,
}) => {
  const currentUser = useAppSelector(selectCurrentUser);
  const rolesPermissions = useAppSelector(selectRolesPermissions);

  const isAllowed = hasPermission(currentUser, permission, rolesPermissions);

  if (isAllowed) {
    return <>{children}</>;
  }

  if (showNotice) {
    return (
      <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-amber-800 text-xs flex items-center gap-2">
        <Lock className="w-4 h-4 shrink-0 text-amber-600" />
        <span>
          Access restricted: Your role (<strong>{currentUser?.role || 'Staff'}</strong>) does not have the <strong>{permission}</strong> privilege. Please switch to Admin to test.
        </span>
      </div>
    );
  }

  return fallback;
};
