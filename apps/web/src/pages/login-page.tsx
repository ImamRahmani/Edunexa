import * as React from 'react';
import { Eye, EyeOff, GraduationCap, Lock, Mail } from 'lucide-react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { FeedbackBanner } from '@/components/shared/feedback-banner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/auth-context';
import { ApiError } from '@/lib/api-error';

/**
 * WEB-01 — Login Panel Web (Admin & Tentor).
 * Guardrail FR-020 / AC-020: Tidak ada tautan registrasi publik.
 */
export function LoginPage() {
  const { user, initializing, login, sessionNotice, clearSessionNotice } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});

  const fromPath = (location.state as { from?: string } | null)?.from || '/';

  if (!initializing && user) {
    return <Navigate to={fromPath} replace />;
  }

  const validateEmailOnBlur = () => {
    if (!email.trim()) return;
    const isValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
    setFieldErrors((prev) => {
      const next = { ...prev };
      if (!isValid) {
        next.email = 'Format alamat email tidak valid.';
      } else {
        delete next.email;
      }
      return next;
    });
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    clearSessionNotice();
    setErrorMessage(null);

    const nextFieldErrors: Record<string, string> = {};
    if (!email.trim()) {
      nextFieldErrors.email = 'Alamat email wajib diisi.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      nextFieldErrors.email = 'Format alamat email tidak valid.';
    }

    if (!password) {
      nextFieldErrors.password = 'Kata sandi wajib diisi.';
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      await login(email, password);
      navigate(fromPath, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
        if (Object.keys(err.fieldErrors).length > 0) {
          setFieldErrors(err.fieldErrors);
        }
      } else {
        setErrorMessage('Gagal masuk ke sistem. Silakan coba kembali.');
      }
      // Pertahankan input email agar pengguna tidak mengetik ulang (UI/UX Pro Max)
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-6 py-12">
      <div className="w-full max-w-[440px] space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-card bg-primary text-white shadow-soft">
            <GraduationCap className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-text-primary">Edunexa Home</h1>
          <p className="mt-1 text-sm text-text-secondary">
            Panel Web Pengelola untuk Admin &amp; Tentor
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Masuk ke Panel Web</CardTitle>
            <CardDescription>
              Gunakan akun resmi Admin atau Tentor Edunexa untuk mengelola katalog, latihan, jadwal,
              dan pengguna.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {sessionNotice ? (
              <FeedbackBanner
                variant="error"
                message={sessionNotice}
                onDismiss={clearSessionNotice}
              />
            ) : null}

            {errorMessage ? <FeedbackBanner variant="error" message={errorMessage} /> : null}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="login-email" className="block text-sm font-semibold text-text-primary">
                  Alamat Email
                </label>
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
                    aria-hidden="true"
                  />
                  <Input
                    id="login-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    placeholder="nama@edunexa.id"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onBlur={validateEmailOnBlur}
                    hasError={Boolean(fieldErrors.email)}
                    className="pl-10"
                    disabled={submitting}
                  />
                </div>
                {fieldErrors.email ? (
                  <p className="text-xs font-medium text-red-700" role="alert">
                    {fieldErrors.email}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="login-password"
                  className="block text-sm font-semibold text-text-primary"
                >
                  Kata Sandi
                </label>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
                    aria-hidden="true"
                  />
                  <Input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Masukkan kata sandi"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    hasError={Boolean(fieldErrors.password)}
                    className="pl-10 pr-10"
                    disabled={submitting}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-text-muted transition-colors hover:bg-slate-100 hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                {fieldErrors.password ? (
                  <p className="text-xs font-medium text-red-700" role="alert">
                    {fieldErrors.password}
                  </p>
                ) : null}
              </div>

              <Button
                type="submit"
                size="pill"
                className="mt-2 h-11 w-full text-sm"
                disabled={submitting}
              >
                {submitting ? 'Memverifikasi...' : 'Masuk'}
              </Button>
            </form>

            <div className="rounded-control bg-canvas px-3.5 py-2.5 text-xs text-text-secondary">
              Akun Admin dan Tentor dikelola langsung oleh Pengelola Edunexa. Lupa kata sandi?
              Hubungi Admin utama untuk reset kata sandi.
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
