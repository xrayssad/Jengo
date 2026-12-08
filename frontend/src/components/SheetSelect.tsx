"use client";

import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import BottomSheet from "./BottomSheet";

export type SheetSelectOption = { value: string; label: string };

/** A select field that opens a bottom sheet of choices instead of the browser's dropdown. */
export default function SheetSelect({
  id,
  value,
  options,
  title,
  onChange,
  className = "",
}: {
  id?: string;
  value: string;
  options: SheetSelectOption[];
  title: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find((item) => item.value === value);
  return (
    <>
      <button
        id={id}
        type="button"
        className={`sheet-select ${className}`.trim()}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <span>{current?.label ?? ""}</span>
        <ChevronDown size={16} aria-hidden />
      </button>
      <BottomSheet open={open} title={title} onClose={() => setOpen(false)}>
        <div role="listbox" aria-label={title}>
          {options.map((item) => {
            const on = item.value === value;
            return (
              <button
                key={item.value}
                type="button"
                role="option"
                aria-selected={on}
                className={on ? "sheet-option is-on" : "sheet-option"}
                onClick={() => {
                  onChange(item.value);
                  if (window.history.state?.jengoSheet) window.history.back();
                  else setOpen(false);
                }}
              >
                <span className="sheet-option-label">{item.label}</span>
                {on ? <Check size={16} aria-hidden /> : null}
              </button>
            );
          })}
        </div>
      </BottomSheet>
    </>
  );
}
