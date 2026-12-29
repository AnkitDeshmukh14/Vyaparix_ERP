import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  UserCheck,
  Phone,
  Mail,
  Building2,
  Shield,
  KeyRound,
  LogOut,
  CheckCircle,
  Lock,
  Camera,
  X,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { selectCurrentUser, updateCurrentUserProfile, logout } from '../../features/auth/authSlice';
import { selectAllShops } from '../../features/shops/shopSlice';
import { updateEmployee } from '../../features/employees/employeeSlice';
import { logActivity } from '../../features/activity/activitySlice';
import { apiUpdateProfile, getAuthToken } from '../../services/api';
import { Button } from '../../components/common/Button';
import { OtpPasswordResetModal } from '../../components/auth/OtpPasswordResetModal';
import { toast } from 'sonner';

const compressAvatarToDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result;
      if (typeof dataUrl !== 'string') {
        reject(new Error('Could not read file'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 200;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.8));
        } else {
          resolve(dataUrl);
        }
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    };
    reader.onerror = () => reject(new Error('File reading failed'));
    reader.readAsDataURL(file);
  });

export const Profile = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const currentUser = useAppSelector(selectCurrentUser);
  const shops = useAppSelector(selectAllShops);

  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const [isSavingAvatar, setIsSavingAvatar] = useState(false);

  const assignedShop = shops.find((s) => s.id === currentUser?.assignedShopId);

  const persistAvatar = async (nextAvatarUrl) => {
    setIsSavingAvatar(true);
    try {
      if (getAuthToken()) {
        await apiUpdateProfile({
          name: currentUser?.name || 'User',
          mobile: currentUser?.mobile || currentUser?.phone || '',
          email: currentUser?.email || '',
          avatarUrl: nextAvatarUrl,
        });
      }
      dispatch(updateCurrentUserProfile({ avatarUrl: nextAvatarUrl }));
      if (currentUser?.id) {
        dispatch(
          updateEmployee({
            id: currentUser.id,
            role: currentUser.role,
            avatarUrl: nextAvatarUrl,
          })
        );
      }
      dispatch(
        logActivity({
          userName: currentUser?.name || 'User',
          action: nextAvatarUrl ? 'Updated Profile Picture' : 'Removed Profile Picture',
          details: `Profile picture updated for @${currentUser?.username}`,
          type: 'profile',
        })
      );
      toast.success(nextAvatarUrl ? 'Profile picture saved!' : 'Profile picture removed.');
    } catch (err) {
      toast.error(err.message || 'Could not update profile picture.');
    } finally {
      setIsSavingAvatar(false);
    }
  };

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please upload a valid image file (PNG, JPG, WEBP).');
      return;
    }
    try {
      const compressed = await compressAvatarToDataUrl(file);
      await persistAvatar(compressed);
    } catch {
      toast.error('Failed to process selected image.');
    }
    e.target.value = '';
  };

  const handleSignOut = () => {
    dispatch(logout());
    navigate('/login');
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">My Account Profile</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Read-only account identity details, profile picture &amp; OTP-verified password change
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button icon={KeyRound} onClick={() => setIsChangePasswordOpen(true)}>
            Change Password
          </Button>
          <Button variant="danger" icon={LogOut} onClick={handleSignOut}>
            Sign Out
          </Button>
        </div>
      </div>

      {/* Profile Header + Read-Only Account Information */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="p-5 sm:p-6 bg-gradient-to-r from-indigo-600 to-indigo-800 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-white/15 border-2 border-white/40 flex items-center justify-center font-black text-xl uppercase overflow-hidden shrink-0">
              {currentUser?.avatarUrl ? (
                <img src={currentUser.avatarUrl} alt={currentUser?.name} className="w-full h-full object-cover" />
              ) : (
                currentUser?.name?.slice(0, 2) || 'AD'
              )}
            </div>
            <div>
              <h2 className="text-xl font-bold">{currentUser?.name || 'User'}</h2>
              <p className="text-xs text-indigo-100 font-mono mt-0.5">
                Login ID: @{currentUser?.username || '—'}
              </p>
              <div className="flex flex-wrap items-center gap-2 mt-2">
                <span className="px-2.5 py-0.5 rounded-full bg-white text-indigo-800 text-[11px] font-bold">
                  {currentUser?.role || 'Staff'}
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-100 border border-emerald-300/40 text-[11px] font-semibold">
                  <CheckCircle className="w-3 h-3" /> Active Account
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-indigo-800 hover:bg-indigo-50 text-xs font-bold cursor-pointer shadow-xs transition-colors">
              <Camera className="w-3.5 h-3.5" />
              <span>{isSavingAvatar ? 'Saving...' : currentUser?.avatarUrl ? 'Change Photo' : 'Add Profile Photo'}</span>
              <input
                type="file"
                accept="image/*"
                disabled={isSavingAvatar}
                onChange={handleAvatarUpload}
                className="hidden"
              />
            </label>
            {currentUser?.avatarUrl && (
              <button
                type="button"
                disabled={isSavingAvatar}
                onClick={() => persistAvatar('')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-300/40 text-white text-xs font-semibold cursor-pointer"
              >
                <X className="w-3.5 h-3.5" /> Remove
              </button>
            )}
          </div>
        </div>

        {/* Read-Only Info Grid */}
        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Account Details (Read-Only)
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 font-medium">
              <Lock className="w-3 h-3" /> Managed by Admin
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                <UserCheck className="w-3.5 h-3.5 text-indigo-500" /> Full Name
              </span>
              <p className="text-sm font-bold text-slate-900 mt-1">{currentUser?.name || '—'}</p>
            </div>

            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                <Shield className="w-3.5 h-3.5 text-indigo-500" /> Login ID &amp; Role
              </span>
              <p className="text-sm font-bold text-slate-900 mt-1 font-mono">
                @{currentUser?.username || '—'} ({currentUser?.role || 'Staff'})
              </p>
            </div>

            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                <Phone className="w-3.5 h-3.5 text-indigo-500" /> Registered Mobile Number
              </span>
              <p className="text-sm font-bold text-slate-900 mt-1 font-mono">
                {currentUser?.mobile || currentUser?.phone || 'Not linked'}
              </p>
            </div>

            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                <Mail className="w-3.5 h-3.5 text-indigo-500" /> Email Address
              </span>
              <p className="text-sm font-bold text-slate-900 mt-1">
                {currentUser?.email || 'Not specified'}
              </p>
            </div>

            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 sm:col-span-2">
              <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                <Building2 className="w-3.5 h-3.5 text-indigo-500" /> Assigned Shop / Branch
              </span>
              <p className="text-sm font-bold text-slate-900 mt-1">
                {currentUser?.role === 'Admin'
                  ? `Primary: ${assignedShop?.name || 'All Branches'} (Full Multi-Branch Access)`
                  : assignedShop?.name || 'Assigned Branch'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Change Password Popup (Current Password -> 3 tries -> Free Email OTP) */}
      <OtpPasswordResetModal
        isOpen={isChangePasswordOpen}
        onClose={() => setIsChangePasswordOpen(false)}
        initialEmail={currentUser?.email || ''}
        mode="change"
      />
    </div>
  );
};
