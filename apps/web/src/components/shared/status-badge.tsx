import { AlertCircle, CheckCircle2, Clock, MinusCircle, Radio } from 'lucide-react';
import { cn } from '@/lib/utils';

export type StatusBadgeVariant = 'success' | 'danger' | 'live' | 'warning' | 'neutral';

const VARIANT_STYLES: Record<
  StatusBadgeVariant,
  { container: string; iconColor: string; Icon: typeof CheckCircle2 }
> = {
  success: {
    container: 'bg-status-successBg text-status-successText',
    iconColor: 'text-status-successIcon',
    Icon: CheckCircle2,
  },
  danger: {
    container: 'bg-status-dangerBg text-status-dangerText',
    iconColor: 'text-status-dangerIcon',
    Icon: AlertCircle,
  },
  live: {
    container: 'bg-[#DC2626] text-white',
    iconColor: 'text-white',
    Icon: Radio,
  },
  warning: {
    container: 'bg-status-warningBg text-status-warningText',
    iconColor: 'text-status-warningIcon',
    Icon: Clock,
  },
  neutral: {
    container: 'bg-status-neutralBg text-status-neutralText',
    iconColor: 'text-status-neutralIcon',
    Icon: MinusCircle,
  },
};

export interface StatusBadgeProps {
  variant: StatusBadgeVariant;
  label: string;
  className?: string;
}

export function StatusBadge({ variant, label, className }: StatusBadgeProps) {
  const { container, iconColor, Icon } = VARIANT_STYLES[variant];

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium leading-[1.3]',
        container,
        className,
      )}
    >
      <Icon className={cn('h-3.5 w-3.5 shrink-0', iconColor)} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
