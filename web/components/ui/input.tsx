"use client";

import React, { useMemo } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const inputVariants = cva(
  "flex h-11 w-full rounded-xl border bg-background px-4 py-2.5 text-sm transition-all duration-200 ease-out",
  {
    variants: {
      variant: {
        default:
          "border-input bg-background shadow-sm " +
          "placeholder:text-muted-foreground " +
          "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/20 focus-visible:border-ring/60 focus-visible:bg-background/95 " +
          "disabled:pointer-events-none disabled:opacity-50 disabled:cursor-not-allowed",
        outline:
          "border-input bg-background " +
          "placeholder:text-muted-foreground " +
          "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/20 focus-visible:border-ring/60 " +
          "disabled:pointer-events-none disabled:opacity-50 disabled:cursor-not-allowed",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface InputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'>,
    VariantProps<typeof inputVariants> {
  label?: string;
  error?: string;
  success?: string;
  loading?: boolean;
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({
    className,
    variant,
    label,
    error,
    success,
    loading,
    id: propId,
    name,
    ...props
  }, ref) => {
    // Use useMemo to generate a stable ID if none is provided
    // Use a combination of name and propId for consistency
    // Note: Only use crypto.randomUUID() if absolutely necessary, prefer explicit IDs
    const inputId = useMemo(() => {
      if (propId) return propId;
      if (name) return name;
      // Only generate random ID if no name or propId provided
      // This should be avoided in production for hydration consistency
      return crypto.randomUUID();
    }, [name, propId]);

    return (
      <div className="w-full">
        {label && (
          <label
            htmlFor={inputId}
            className="block text-sm font-medium text-foreground mb-1.5 flex items-center gap-1.5"
          >
            {label}
            {error && (
              <span className="text-destructive text-xs" title={error}>
                !
              </span>
            )}
          </label>
        )}
        <div className="relative">
          <input
            id={inputId}
            className={cn(inputVariants({ variant, className }))}
            ref={ref}
            disabled={loading || props.disabled}
            {...props}
          />
          {loading && (
            <div className="absolute right-3 top-1/2 -translate-y-1/2">
              <div className="h-4 w-4 border-2 border-ring/30 border-t-ring rounded-full animate-spin" />
            </div>
          )}
        </div>
        {(error || success) && (
          <p className={cn(
            "mt-1.5 text-xs font-medium transition-all duration-200",
            error ? "text-destructive" : "text-green-600"
          )}>
            {error || success}
          </p>
        )}
      </div>
    );
  }
);

Input.displayName = "Input";

export { Input, inputVariants };
