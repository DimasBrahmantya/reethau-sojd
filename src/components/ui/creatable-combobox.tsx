"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Loader2, Plus, Search, X } from "lucide-react";
import { cn } from "@/lib/utils/cn";

export interface ComboboxOption {
  value: string;
  label: string;
  sublabel?: string;
}

interface CreatableComboboxProps {
  id?: string;
  options: ComboboxOption[];
  value: string;
  onChange: (value: string) => void;
  /**
   * Optional callback when user clicks "+ Tambah & simpan ke dropdown".
   * If omitted, falls back to selecting the typed text directly as the value.
   */
  onCreateOption?: (label: string) => void | Promise<void>;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  allowClear?: boolean;
  clearLabel?: string;
  allowCreate?: boolean;
  disabled?: boolean;
  className?: string;
}

/**
 * Creatable Combobox matching docs/design.md §4.3.
 * Supports searching existing options and creating/saving new values inline.
 */
export function CreatableCombobox({
  id,
  options,
  value,
  onChange,
  onCreateOption,
  placeholder = "Pilih atau ketik...",
  searchPlaceholder = "Ketik untuk mencari atau tambah baru...",
  emptyText = "Tidak ada data yang cocok.",
  allowClear = false,
  clearLabel = "Kosongkan pilihan",
  allowCreate = true,
  disabled = false,
  className,
}: CreatableComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value]
  );

  const displayLabel = selectedOption?.label ?? (value || "");

  const trimmedQuery = query.trim();

  const filteredOptions = useMemo(() => {
    if (!trimmedQuery) return options;
    const lower = trimmedQuery.toLowerCase();
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(lower) ||
        opt.sublabel?.toLowerCase().includes(lower)
    );
  }, [options, trimmedQuery]);

  const exactMatchExists = useMemo(() => {
    if (!trimmedQuery) return true;
    const lower = trimmedQuery.toLowerCase();
    return options.some((opt) => opt.label.trim().toLowerCase() === lower);
  }, [options, trimmedQuery]);

  function closePopover() {
    setOpen(false);
    setQuery("");
  }

  useEffect(() => {
    if (!open) return;

    function handleClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        closePopover();
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        closePopover();
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  async function handleCreate() {
    if (!trimmedQuery || creating) return;
    if (onCreateOption) {
      setCreating(true);
      try {
        await onCreateOption(trimmedQuery);
        closePopover();
      } finally {
        setCreating(false);
      }
    } else {
      onChange(trimmedQuery);
      closePopover();
    }
  }

  return (
    <div ref={containerRef} className={cn("relative", className)}>
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => {
          if (open) {
            closePopover();
          } else {
            setOpen(true);
          }
        }}
        className={cn(
          "flex h-[38px] w-full cursor-pointer items-center justify-between gap-2 rounded-lg border bg-card px-3 text-left text-[13px] transition-colors outline-none disabled:cursor-not-allowed disabled:opacity-50",
          open
            ? "border-primary ring-2 ring-primary/15"
            : "border-input hover:border-slate-400"
        )}
      >
        <span
          className={cn(
            "truncate",
            displayLabel ? "text-foreground" : "text-muted-foreground"
          )}
        >
          {displayLabel || placeholder}
        </span>

        <span className="flex shrink-0 items-center gap-1 text-slate-400">
          {allowClear && value && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              aria-label={clearLabel}
              onClick={(e) => {
                e.stopPropagation();
                onChange("");
                closePopover();
              }}
              className="rounded p-0.5 hover:bg-secondary hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </span>
          )}
          <ChevronDown
            className={cn(
              "h-4 w-4 transition-transform",
              open && "rotate-180 text-primary"
            )}
          />
        </span>
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute z-40 mt-1.5 w-full overflow-hidden rounded-lg border border-primary bg-card shadow-md"
        >
          {/* Search input */}
          <div className="flex items-center gap-2 border-b border-border px-2.5 py-2">
            <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && allowCreate && trimmedQuery && !exactMatchExists) {
                  e.preventDefault();
                  void handleCreate();
                }
              }}
              placeholder={searchPlaceholder}
              className="w-full bg-transparent text-xs text-foreground placeholder:text-slate-500 outline-none"
            />
          </div>

          {/* Options list */}
          <div className="max-h-44 overflow-y-auto p-1.5">
            {allowClear && (
              <button
                type="button"
                onClick={() => {
                  onChange("");
                  closePopover();
                }}
                className={cn(
                  "flex w-full cursor-pointer items-center justify-between rounded-md px-2.5 py-2 text-left text-xs transition-colors",
                  value === ""
                    ? "bg-brand-soft font-semibold text-brand-dark"
                    : "text-slate-600 hover:bg-secondary"
                )}
              >
                <span className="truncate">{clearLabel}</span>
                {value === "" && <Check className="h-3.5 w-3.5 shrink-0 text-primary" />}
              </button>
            )}

            {filteredOptions.length === 0 ? (
              <p className="px-2.5 py-3 text-center text-xs text-muted-foreground">
                {emptyText}
              </p>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      onChange(opt.value);
                      closePopover();
                    }}
                    className={cn(
                      "flex min-h-[34px] w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-[13px] transition-colors",
                      isSelected
                        ? "bg-brand-soft font-semibold text-brand-dark"
                        : "text-slate-700 hover:bg-secondary"
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{opt.label}</span>
                      {opt.sublabel && (
                        <span className="block truncate text-[11px] font-normal text-muted-foreground">
                          {opt.sublabel}
                        </span>
                      )}
                    </span>
                    {isSelected && (
                      <Check className="h-3.5 w-3.5 shrink-0 text-primary" />
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Creatable action footer */}
          {allowCreate && trimmedQuery && !exactMatchExists && (
            <div className="border-t border-border p-1.5">
              <button
                type="button"
                disabled={creating}
                onClick={() => void handleCreate()}
                className="flex w-full cursor-pointer items-center gap-1.5 rounded-md border border-brand-secondary/35 bg-brand-tint px-2.5 py-2 text-left text-xs font-semibold text-primary transition-colors hover:bg-brand-soft disabled:opacity-60"
              >
                {creating ? (
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5 shrink-0" />
                )}
                <span className="truncate">
                  Tambah &amp; simpan ke dropdown: &ldquo;{trimmedQuery}&rdquo;
                </span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
