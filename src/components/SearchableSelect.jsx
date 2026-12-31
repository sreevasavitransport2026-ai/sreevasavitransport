import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Search, Plus, X, ChevronDown } from 'lucide-react';

/**
 * Lightweight searchable dropdown designed for low-spec PCs.
 * Caps visible results to `maxItems` (default 30) so even 2,000+ options stay instant.
 */
export function SearchableSelect({
  value = '',
  onChange,
  options = [], // [{ value, label, sublabel? }]
  placeholder = 'Search...',
  allowCustom = false,
  onAddNew,
  addNewLabel = 'Add New',
  maxItems = 30,
  className = '',
  inputClassName = '',
  name = '',
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapRef = useRef(null);

  const selectedOption = useMemo(
    () => options.find((o) => String(o.value) === String(value)) || null,
    [options, value]
  );

  // Sync display text when closed
  const displayValue = open ? query : (selectedOption?.label || (allowCustom ? value : ''));

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out = [];
    for (let i = 0; i < options.length; i++) {
      const opt = options[i];
      if (!q) {
        out.push(opt);
      } else {
        const hay = `${opt.label || ''} ${opt.sublabel || ''}`.toLowerCase();
        if (hay.includes(q)) out.push(opt);
      }
      if (out.length >= maxItems) break;
    }
    return out;
  }, [options, query, maxItems]);

  const exactExists = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return options.some((o) => String(o.label || '').trim().toLowerCase() === q);
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        if (allowCustom && query.trim()) {
          onChange(query.trim());
        }
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open, allowCustom, query, onChange]);

  const handleSelect = (val) => {
    onChange(val);
    setOpen(false);
    setQuery('');
  };

  const handleClear = (e) => {
    e.stopPropagation();
    onChange('');
    setQuery('');
    setOpen(false);
  };

  return (
    <div ref={wrapRef} className={`relative w-full ${className}`}>
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          name={name}
          value={displayValue}
          placeholder={placeholder}
          onFocus={() => {
            setOpen(true);
            setQuery(allowCustom ? (value || '') : '');
          }}
          onChange={(e) => {
            const next = e.target.value;
            setQuery(next);
            if (!open) setOpen(true);
            if (allowCustom) onChange(next);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setOpen(false);
              setQuery('');
            } else if (e.key === 'Enter' && open) {
              if (filtered.length > 0 && !exactExists && allowCustom && query.trim()) {
                e.preventDefault();
                if (onAddNew) onAddNew(query.trim());
                handleSelect(query.trim());
              } else if (filtered.length === 1) {
                e.preventDefault();
                handleSelect(filtered[0].value);
              }
            }
          }}
          autoComplete="off"
          className={`w-full pl-9 pr-12 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-navy focus:bg-white ${inputClassName}`}
        />
        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center space-x-1">
          {(value || query) && (
            <button
              type="button"
              onClick={handleClear}
              className="p-0.5 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
              tabIndex={-1}
              title="Clear"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none" />
        </div>
      </div>

      {open && (
        <div className="absolute z-40 mt-1 w-full bg-white border border-slate-200 rounded-xl shadow-lg max-h-60 overflow-y-auto divide-y divide-slate-100">
          {filtered.map((opt) => {
            const isSelected = String(opt.value) === String(value);
            return (
              <button
                key={String(opt.value)}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSelect(opt.value);
                }}
                className={`w-full text-left px-3 py-2 text-xs transition cursor-pointer flex items-center justify-between gap-2 ${
                  isSelected
                    ? 'bg-brand-navy/10 text-brand-navy font-bold'
                    : 'hover:bg-slate-50 text-slate-800'
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate font-semibold">{opt.label}</div>
                  {opt.sublabel && (
                    <div className="text-[10px] text-slate-500 truncate">{opt.sublabel}</div>
                  )}
                </div>
                {isSelected && <span className="text-[10px] font-black text-brand-navy shrink-0">✓</span>}
              </button>
            );
          })}

          {filtered.length === 0 && (
            <div className="px-3 py-3 text-xs text-slate-400 text-center">
              No matches found
            </div>
          )}

          {onAddNew && (query.trim() ? !exactExists : true) && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                const qTrim = query.trim();
                onAddNew(qTrim);
                if (allowCustom && qTrim) handleSelect(qTrim);
                else {
                  setOpen(false);
                  setQuery('');
                }
              }}
              className="w-full text-left px-3 py-2.5 text-xs font-bold text-emerald-700 bg-emerald-50/70 hover:bg-emerald-100 flex items-center space-x-1.5 cursor-pointer sticky bottom-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{query.trim() ? `${addNewLabel}: "${query.trim()}"` : addNewLabel}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
