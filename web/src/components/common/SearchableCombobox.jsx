import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Plus, X } from 'lucide-react';

/**
 * Searchable Input + Portal Autocomplete Dropdown for Customers, Suppliers, Items, and Categories.
 * Uses a React Portal so dropdowns never clip inside overflow-x tables or scroll modals.
 */
export const SearchableCombobox = ({
  options = [],
  value = '',
  inputValue,
  onInputChange,
  onSelect,
  placeholder = 'Type to search...',
  allowCreate = false,
  createPrefix = 'Use / Add new',
  className = '',
  disabled = false,
  required = false,
}) => {
  const matchedOption = options.find((o) => o.id === value || o.label === value);
  const [internalText, setInternalText] = useState(matchedOption?.label || '');
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 280, maxHeight: 200, openUp: false });

  const containerRef = useRef(null);
  const dropdownRef = useRef(null);

  const displayText = inputValue !== undefined ? inputValue : internalText;

  useEffect(() => {
    if (inputValue === undefined) {
      setInternalText(matchedOption?.label || '');
    }
  }, [value, matchedOption?.label, inputValue]);

  const updatePosition = useCallback(() => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUp = spaceBelow < 180 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(120, Math.min(220, openUp ? spaceAbove : spaceBelow));

    setCoords({
      top: openUp ? rect.top - 4 : rect.bottom + 4,
      left: rect.left,
      width: Math.max(rect.width, 220),
      maxHeight,
      openUp,
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();

    const handleOutside = (e) => {
      const inContainer = containerRef.current?.contains(e.target);
      const inDropdown = dropdownRef.current?.contains(e.target);
      if (!inContainer && !inDropdown) {
        setIsOpen(false);
      }
    };

    const handleScrollOrResize = (e) => {
      if (dropdownRef.current?.contains(e.target)) return;
      updatePosition();
    };

    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [isOpen, updatePosition]);

  const query = (displayText || '').trim().toLowerCase();
  const filtered = query
    ? options.filter(
        (o) =>
          o.label?.toLowerCase().includes(query) ||
          o.sublabel?.toLowerCase().includes(query) ||
          o.searchText?.toLowerCase().includes(query)
      )
    : options;

  const exactMatch = options.some((o) => o.label?.toLowerCase() === query);

  const handleTextChange = (val) => {
    if (inputValue === undefined) setInternalText(val);
    onInputChange?.(val);
    setIsOpen(true);
  };

  const handlePick = (opt) => {
    if (inputValue === undefined) setInternalText(opt.label);
    onInputChange?.(opt.label);
    onSelect?.(opt);
    setIsOpen(false);
  };

  const handleClear = () => {
    if (inputValue === undefined) setInternalText('');
    onInputChange?.('');
    onSelect?.(null);
    setIsOpen(true);
  };

  const menu = isOpen && !disabled && (
    <div
      ref={dropdownRef}
      style={{
        position: 'fixed',
        top: coords.openUp ? 'auto' : `${coords.top}px`,
        bottom: coords.openUp ? `${window.innerHeight - coords.top}px` : 'auto',
        left: `${Math.min(coords.left, Math.max(8, window.innerWidth - coords.width - 8))}px`,
        width: `${Math.min(coords.width, window.innerWidth - 16)}px`,
        maxHeight: `${coords.maxHeight}px`,
        zIndex: 9999,
      }}
      className="overflow-y-auto bg-white rounded-xl shadow-2xl border border-slate-200 divide-y divide-slate-100"
    >
      {filtered.length === 0 && !allowCreate && (
        <div className="p-3 text-xs text-slate-400 text-center">No matching records found.</div>
      )}

      {filtered.map((opt) => (
        <button
          key={opt.id || opt.label}
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => handlePick(opt)}
          className={`w-full px-3 py-2 text-left hover:bg-indigo-50 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
            opt.id === value ? 'bg-indigo-50/70' : ''
          }`}
        >
          <div className="min-w-0">
            <p className="font-semibold text-slate-900 text-xs truncate">{opt.label}</p>
            {opt.sublabel && <p className="text-[10px] text-slate-500 truncate">{opt.sublabel}</p>}
          </div>
          {opt.badge && (
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0">
              {opt.badge}
            </span>
          )}
        </button>
      ))}

      {allowCreate && query && !exactMatch && (
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => handlePick({ id: null, label: displayText.trim(), isNew: true })}
          className="w-full px-3 py-2.5 text-left bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
          <span>
            {createPrefix}: &ldquo;{displayText.trim()}&rdquo;
          </span>
        </button>
      )}
    </div>
  );

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative flex items-center">
        <input
          type="text"
          value={displayText}
          disabled={disabled}
          required={required}
          placeholder={placeholder}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => handleTextChange(e.target.value)}
          className="w-full p-2 pr-12 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500 transition-colors disabled:opacity-60"
        />
        <div className="absolute right-1.5 flex items-center gap-0.5">
          {displayText && !disabled && (
            <button
              type="button"
              onClick={handleClear}
              className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              title="Clear"
            >
              <X className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            disabled={disabled}
            onClick={() => setIsOpen((o) => !o)}
            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
            title="Toggle list"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {menu && typeof document !== 'undefined' ? createPortal(menu, document.body) : null}
    </div>
  );
};
