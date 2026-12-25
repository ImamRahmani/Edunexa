import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface FeedbackBannerProps {
  variant: 'success' | 'error';
  message: string;
  onDismiss?: () => void;
  className?: string;
}

export function FeedbackBanner({ variant, message, onDismiss, className }: FeedbackBannerProps) {
  const isSuccess = variant === 'success';

  return (
    <div
      role={isSuccess ? 'status' : 'alert'}
      className={cn(
        'flex items-start justify-between gap-3 rounded-control border px-4 py-3 text-sm',
        isSuccess
          ? 'border-emerald-200 bg-status-successBg text-status-successText'
          : 'border-red-200 bg-status-dangerBg text-status-dangerText',
        className,
      )}
    >
      <div className="flex items-start gap-2.5">
        {isSuccess ? (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-status-successIcon" aria-hidden="true" />
        ) : (
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-status-dangerIcon" aria-hidden="true" />
        )}
        <span className="font-medium">{message}</span>
      </div>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Tutup pemberitahuan"
          className="rounded p-0.5 opacity-75 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
