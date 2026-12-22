import { useRef } from "react";
import { Calendar } from "lucide-react";

import { formatDateRussian } from "../formatters";

interface RussianDateInputProps {
  value: string;
  onChange: (isoDate: string) => void;
  ariaLabel: string;
  required?: boolean;
  compact?: boolean;
  min?: string;
  max?: string;
}

/**
 * Displays calendar dates consistently in Russian DD.MM.YYYY format across all browser locales
 * while preserving the native browser date picker via a full-area native input overlay.
 */
export function RussianDateInput({
  value,
  onChange,
  ariaLabel,
  required = false,
  compact = false,
  min,
  max,
}: RussianDateInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const openPicker = () => {
    const element = inputRef.current;
    if (!element) {
      return;
    }
    if (typeof element.showPicker === "function") {
      try {
        element.showPicker();
      } catch {
        // Native browser focus handles fallback automatically
      }
    }
  };

  return (
    <div
      className={`relative inline-flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white text-slate-900 transition focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-600/20 hover:border-slate-300 ${
        compact
          ? "min-h-[40px] px-3 py-1.5 text-xs font-medium"
          : "min-h-[42px] w-full px-3 py-2 text-sm"
      }`}
    >
      <span className="numeric pointer-events-none select-none whitespace-nowrap">
        {value ? formatDateRussian(value) : "дд.мм.гггг"}
      </span>
      <Calendar className="pointer-events-none h-3.5 w-3.5 shrink-0 text-slate-400" />
      <input
        ref={inputRef}
        type="date"
        aria-label={ariaLabel}
        required={required}
        min={min}
        max={max}
        value={value}
        onClick={openPicker}
        onChange={(event) => {
          if (event.target.value) {
            onChange(event.target.value);
          }
        }}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </div>
  );
}
