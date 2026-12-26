import * as React from 'react';
import { ImageOff } from 'lucide-react';
import { quizApi } from '@/lib/quiz-api';
import { cn } from '@/lib/utils';

export interface AuthenticatedImageProps {
  imagePath: string;
  alt: string;
  className?: string;
}

/**
 * ADR-006: Merender gambar privat (/api/v1/media/images/:key) menggunakan Bearer token
 * melalui Blob URL agar file tidak pernah disajikan secara publik.
 */
export function AuthenticatedImage({ imagePath, alt, className }: AuthenticatedImageProps) {
  const [objectUrl, setObjectUrl] = React.useState<string | null>(null);
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    setFailed(false);
    setObjectUrl(null);

    quizApi
      .fetchAuthenticatedImageBlob(imagePath)
      .then((blob) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setObjectUrl(createdUrl);
      })
      .catch(() => {
        if (!active) return;
        setFailed(true);
      });

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [imagePath]);

  if (failed) {
    return (
      <div
        className={cn(
          'flex h-36 w-full flex-col items-center justify-center gap-1.5 rounded-control border border-border bg-canvas text-xs text-text-muted',
          className,
        )}
      >
        <ImageOff className="h-5 w-5" aria-hidden="true" />
        <span>Gagal memuat pratinjau gambar</span>
      </div>
    );
  }

  if (!objectUrl) {
    return (
      <div
        aria-label="Memuat gambar..."
        className={cn('h-36 w-full animate-pulse rounded-control bg-slate-200/70', className)}
      />
    );
  }

  return (
    <img
      src={objectUrl}
      alt={alt}
      className={cn(
        'max-h-56 w-auto rounded-control border border-border bg-white object-contain',
        className,
      )}
    />
  );
}
