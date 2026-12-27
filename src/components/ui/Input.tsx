import { useId } from 'react';
import type { InputHTMLAttributes } from 'react';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  helperText?: string;
  error?: string;
}

/**
 * Accessible labelled input with linked helper and plain-language error messaging.
 */
export function Input({
  label,
  helperText,
  error,
  id,
  className = '',
  ...rest
}: InputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const helperId = helperText ? `${inputId}-helper` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = [helperId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className="flex flex-col gap-1.5 w-full">
      <label htmlFor={inputId} className="text-sm font-medium text-[#0C1E28] dark:text-[#D7E6EE]">
        {label}
      </label>
      <input
        id={inputId}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        className={`min-h-12 w-full rounded-xl bg-white/70 dark:bg-[#08151E]/56 backdrop-blur-md px-4 py-2.5 text-sm text-[#0C1E28] dark:text-[#F4F8FB] placeholder:text-[#5B7888] dark:placeholder:text-[#7F9CAC] border transition-colors duration-150 ${
          error
            ? 'border-[#DC2626] dark:border-[#EF4444] focus-visible:outline-[#EF4444]'
            : 'border-[#0C1E28]/14 dark:border-white/16 hover:border-[#0C1E28]/28 dark:hover:border-white/30 focus:border-[#C97D00] dark:focus:border-[#F5B700]'
        } disabled:opacity-55 disabled:cursor-not-allowed ${className}`}
        {...rest}
      />
      {helperText && !error && (
        <p id={helperId} className="text-xs text-[#456272] dark:text-[#A9C0CD]">
          {helperText}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-xs font-medium text-[#B91C1C] dark:text-[#F87171]">
          {error}
        </p>
      )}
    </div>
  );
}
