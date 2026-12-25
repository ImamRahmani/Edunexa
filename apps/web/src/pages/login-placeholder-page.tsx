import { GraduationCap } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

/**
 * Placeholder WEB-01 untuk verifikasi routing & Design System di TASK-004.
 * Autentikasi nyata (POST /api/v1/auth/login + RBAC Admin/Tentor) diimplementasikan pada TASK-008.
 */
export function LoginPlaceholderPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas p-6">
      <Card className="w-full max-w-md shadow-card">
        <CardHeader className="items-center text-center">
          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-card bg-primary text-white shadow-soft">
            <GraduationCap className="h-6 w-6" aria-hidden="true" />
          </div>
          <CardTitle className="text-xl">Masuk Panel Web Edunexa</CardTitle>
          <CardDescription>
            Khusus Admin dan Tentor Edunexa Home. Tidak tersedia pendaftaran publik.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="email" className="text-sm font-medium text-text-primary">
              Email
            </label>
            <Input id="email" type="email" placeholder="admin@edunexa.local" disabled />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="password" className="text-sm font-medium text-text-primary">
              Kata Sandi
            </label>
            <Input id="password" type="password" placeholder="Minimal 8 karakter" disabled />
          </div>
          <p className="rounded-control bg-brand-50 px-3.5 py-2.5 text-xs text-brand-600">
            Alur autentikasi penuh dan isolasi peran Admin/Tentor akan diaktifkan pada{' '}
            <strong>Milestone 2 (TASK-008)</strong>.
          </p>
          <Button asChild size="pill" className="w-full">
            <Link to="/">Kembali ke Fondasi Panel Web</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
