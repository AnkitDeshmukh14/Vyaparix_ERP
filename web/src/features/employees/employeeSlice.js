import { createSlice } from '@reduxjs/toolkit';
import { initialEmployees } from '../../data/seedData';
import { DEFAULT_ROLE_PERMISSIONS } from '../../constants/permissions';

const initialState = {
  employees: initialEmployees,
  rolesPermissions: { ...DEFAULT_ROLE_PERMISSIONS },
  roles: ['Admin', 'Staff'],
};

export const employeeSlice = createSlice({
  name: 'employees',
  initialState,
  reducers: {
    addEmployee: (state, action) => {
      const payload = action.payload;
      const role = payload.role === 'Admin' ? 'Admin' : 'Staff';
      const permissions =
        role === 'Admin'
          ? [...DEFAULT_ROLE_PERMISSIONS.Admin]
          : payload.permissions || [...DEFAULT_ROLE_PERMISSIONS.Staff];

      const newEmp = {
        id: `emp-${Date.now()}`,
        status: payload.status || 'Active',
        pin: payload.pin || '1234',
        name: payload.name,
        mobile: payload.mobile,
        email: payload.email || '',
        username: payload.username || payload.name.toLowerCase().replace(/\s+/g, ''),
        assignedShopId: payload.assignedShopId || 'shop-1',
        role,
        permissions,
        notes: payload.notes || '',
      };
      state.employees.push(newEmp);
    },
    updateEmployee: (state, action) => {
      const index = state.employees.findIndex((e) => e.id === action.payload.id);
      if (index !== -1) {
        const role = action.payload.role === 'Admin' ? 'Admin' : 'Staff';
        const permissions =
          role === 'Admin'
            ? [...DEFAULT_ROLE_PERMISSIONS.Admin]
            : action.payload.permissions || state.employees[index].permissions || [...DEFAULT_ROLE_PERMISSIONS.Staff];

        state.employees[index] = {
          ...state.employees[index],
          ...action.payload,
          role,
          permissions,
        };
      }
    },
    deleteEmployee: (state, action) => {
      state.employees = state.employees.filter((e) => e.id !== action.payload);
    },
    updateRolePermissions: (state, action) => {
      const { role, permissions } = action.payload;
      if (role === 'Staff') {
        state.rolesPermissions.Staff = permissions;
      }
    },
  },
});

export const {
  addEmployee,
  updateEmployee,
  deleteEmployee,
  updateRolePermissions,
} = employeeSlice.actions;

export const selectAllEmployees = (state) => state.employees.employees;
export const selectRolesPermissions = (state) => state.employees.rolesPermissions;
export const selectAvailableRoles = (state) => state.employees.roles;

export default employeeSlice.reducer;
