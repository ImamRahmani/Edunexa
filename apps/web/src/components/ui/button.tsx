import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary-hover shadow-soft',
        secondary: 'bg-secondary text-secondary-foreground hover:bg-slate-200/80',
        outline: 'border border-border bg-surface text-text-primary hover:bg-slate-50',
        ghost: 'text-text-secondary hover:bg-slate-100 hover:text-text-primary',
        destructive: 'bg-destructive text-destructive-foreground hover:bg-red-700',
        soft: 'bg-brand-50 text-brand-500 hover:bg-indigo-100',
      },
      size: {
        default: 'h-10 rounded-control px-4 py-2',
        sm: 'h-9 rounded-control px-3 text-xs',
        lg: 'h-11 rounded-control px-6 text-sm',
        pill: 'h-10 rounded-full px-5 py-2',
        icon: 'h-10 w-10 rounded-control',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  },
);
Button.displayName = 'Button';
