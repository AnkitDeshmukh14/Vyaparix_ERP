import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { selectAllUnits, addUnit, deleteUnit } from '../../features/inventory/inventorySlice';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { toast } from 'sonner';

export const Units = () => {
  const dispatch = useAppDispatch();
  const units = useAppSelector(selectAllUnits);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [formData, setFormData] = useState({ name: '', shortName: '', precision: '0' });

  const handleSave = (e) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.shortName.trim()) return;
    dispatch(addUnit({ name: formData.name.trim(), shortName: formData.shortName.trim(), precision: Number(formData.precision) }));
    toast.success(`Unit "${formData.name.trim()}" added.`);
    setIsModalOpen(false);
    setFormData({ name: '', shortName: '', precision: '0' });
  };

  const handleDelete = (unit) => {
    setDeleteTarget(unit);
  };

  const confirmDeleteUnit = () => {
    if (!deleteTarget) return;
    dispatch(deleteUnit(deleteTarget.id));
    toast.success(`Unit "${deleteTarget.name}" deleted.`);
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Units of Measurement (UOM)</h1>
          <p className="text-xs text-slate-500 mt-0.5">Measurement units for packaging, loose sales, and billing</p>
        </div>
        <Button icon={Plus} onClick={() => setIsModalOpen(true)}>
          Add Unit
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {units.map((unit) => (
          <div key={unit.id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-400">Unit</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-xs font-bold bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded">
                    {unit.shortName}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDelete(unit)}
                    title={`Delete ${unit.name}`}
                    className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <p className="text-base font-bold text-slate-900 mt-2">{unit.name}</p>
              <p className="text-[11px] text-slate-400 mt-1">Decimal precision: {unit.precision} places</p>
            </div>
          </div>
        ))}
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Add Unit of Measurement"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSave}>Create Unit</Button>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Unit Full Name *</label>
            <input
              type="text"
              required
              placeholder="e.g. Roll, Kilogram, Pieces"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Short Symbol / Abbreviation *</label>
            <input
              type="text"
              required
              placeholder="e.g. Rol, Kg, Pcs"
              value={formData.shortName}
              onChange={(e) => setFormData({ ...formData, shortName: e.target.value })}
              className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500 font-mono"
            />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDeleteUnit}
        title="Delete Unit"
        message={`Are you sure you want to delete unit "${deleteTarget?.name} (${deleteTarget?.shortName})"?`}
        confirmLabel="Delete Unit"
      />
    </div>
  );
};
