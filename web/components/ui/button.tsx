"use client";

import React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center rounded-xl text-sm font-semibold transition-all duration-200 ease-out focus:outline-none focus:ring-4 focus:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98]",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-sm hover:shadow-md hover:bg-primary-hover " +
          "focus:ring-ring/20 focus:ring-offset-2 " +
          "disabled:bg-primary/50 disabled:text-primary-foreground/50",
        destructive:
          "bg-destructive text-destructive-foreground shadow-sm hover:shadow-md hover:bg-destructive/90 " +
          "focus:ring-destructive/20 focus:ring-offset-2",
        outline:
          "border border-input bg-background hover:bg-accent hover:text-accent-foreground " +
          "focus:ring-ring/20 focus:ring-offset-2 shadow-sm",
        ghost:
          "hover:bg-muted hover:text-muted-foreground " +
          "focus:ring-ring/20 focus:ring-offset-2",
        link:
          "text-primary underline-offset-4 hover:underline " +
          "focus:ring-ring/20 focus:ring-offset-2",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/80 " +
          "focus:ring-secondary/20 focus:ring-offset-2 shadow-sm",
        gradient:
          "bg-gradient-to-r from-teal to-teal-dark text-white shadow-lg hover:shadow-xl hover:from-teal-light hover:to-teal " +
          "focus:ring-teal/30 focus:ring-offset-2 ",
      },
      size: {
        default: "h-11 px-5 py-2.5",
        sm: "h-9 rounded-lg px-3 text-xs",
        lg: "h-12 rounded-lg px-8 text-base",
        xl: "h-14 rounded-2xl px-8 text-lg font-bold",
        icon: "h-10 w-10 rounded-lg",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ 
    className, 
    variant, 
    size, 
    asChild = false,
    loading,
    leftIcon,
    rightIcon,
    children,
    disabled,
    ...props 
  }, ref) => {
    const actualDisabled = disabled || loading;
    
    return (
      <button
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={actualDisabled}
        {...props}
      >
        {loading && (
          <div className="mr-2">
            <div className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          </div>
        )}
        {!loading && leftIcon && (
          <span className="mr-2">{leftIcon}</span>
        )}
        {children}
        {!loading && rightIcon && (
          <span className="ml-2">{rightIcon}</span>
        )}
      </button>
    );
  }
);

Button.displayName = "Button";

export { Button, buttonVariants };
