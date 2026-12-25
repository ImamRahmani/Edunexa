import * as React from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  UserCheck,
  UserX,
} from 'lucide-react';
import { FeedbackBanner } from '@/components/shared/feedback-banner';
import { SoftCardTable, type SoftCardTableColumn } from '@/components/shared/soft-card-table';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { BackofficeLayout } from '@/layouts/backoffice-layout';
import { parseApiError } from '@/lib/api-error';
import { usersApi, type TentorItem, type TentorsListResponse } from '@/lib/users-api';
import { cn } from '@/lib/utils';

type TentorFilter = 'ALL' | 'ACTIVE' | 'DEACTIVATED';

type ActiveModal =
  | { type: 'create' }
  | { type: 'edit'; tentor: TentorItem }
  | { type: 'status'; tentor: TentorItem; nextStatus: 'ACTIVE' | 'DEACTIVATED' }
  | { type: 'resetPassword'; tentor: TentorItem }
  | null;

/**
 * WEB-12 — Manajemen Akun Tentor (Eksklusif Admin).
 * Ref: FR-027, FR-029, AC-027, AC-029.
 */
export function TentorsPage() {
  const [filter, setFilter] = React.useState<TentorFilter>('ALL');
  const [data, setData] = React.useState<TentorsListResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<{ variant: 'success' | 'error'; message: string } | null>(null);

  const [modal, setModal] = React.useState<ActiveModal>(null);
  const [fullName, setFullName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [modalError, setModalError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});

  const loadTentors = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await usersApi.listTentors(filter === 'ALL' ? undefined : filter);
      setData(res);
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [filter]);

  React.useEffect(() => {
    void loadTentors();
  }, [loadTentors]);

  const openModal = (next: ActiveModal) => {
    setModalError(null);
    setFieldErrors({});
    setShowPassword(false);

    if (next?.type === 'create') {
      setFullName('');
      setEmail('');
      setPassword('');
    } else if (next?.type === 'edit') {
      setFullName(next.tentor.fullName);
      setEmail(next.tentor.email);
    } else if (next?.type === 'resetPassword') {
      setPassword('');
    }

    setModal(next);
  };

  const closeModal = () => {
    if (submitting) return;
    setModal(null);
    setModalError(null);
    setFieldErrors({});
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modal) return;

    setModalError(null);
    const nextFieldErrors: Record<string, string> = {};

    if (modal.type === 'create' || modal.type === 'edit') {
      if (fullName.trim().length < 2) {
        nextFieldErrors.fullName = 'Nama lengkap minimal terdiri dari 2 karakter.';
      }
      if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        nextFieldErrors.email = 'Format alamat email tidak valid.';
      }
    }

    if (modal.type === 'create' && password.length < 8) {
      nextFieldErrors.password = 'Kata sandi minimal terdiri dari 8 karakter.';
    }

    if (modal.type === 'resetPassword' && password.length < 8) {
      nextFieldErrors.newPassword = 'Kata sandi baru minimal terdiri dari 8 karakter.';
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      let message = 'Perubahan berhasil disimpan.';

      if (modal.type === 'create') {
        const res = await usersApi.createTentor({
          fullName: fullName.trim(),
          email: email.trim().toLowerCase(),
          password,
        });
        message = res.message;
      } else if (modal.type === 'edit') {
        const res = await usersApi.updateTentor(modal.tentor.id, {
          fullName: fullName.trim(),
          email: email.trim().toLowerCase(),
        });
        message = res.message;
      } else if (modal.type === 'status') {
        const res = await usersApi.updateTentorStatus(modal.tentor.id, modal.nextStatus);
        message = res.message;
      } else if (modal.type === 'resetPassword') {
        const res = await usersApi.resetTentorPassword(modal.tentor.id, password);
        message = res.message;
      }

      setModal(null);
      setFeedback({ variant: 'success', message });
      await loadTentors();
    } catch (err) {
      const apiErr = parseApiError(err);
      setModalError(apiErr.message);
      setFieldErrors(apiErr.fieldErrors);
    } finally {
      setSubmitting(false);
    }
  };

  const summary = data?.summary ?? { total: 0, active: 0, deactivated: 0 };

  const columns = React.useMemo<SoftCardTableColumn<TentorItem>[]>(
    () => [
      {
        key: 'fullName',
        header: 'Nama Lengkap',
        render: (row) => <span className="font-semibold text-text-primary">{row.fullName}</span>,
      },
      {
        key: 'email',
        header: 'Email',
        render: (row) => <span className="text-text-secondary">{row.email}</span>,
      },
      {
        key: 'status',
        header: 'Status',
        render: (row) =>
          row.status === 'ACTIVE' ? (
            <StatusBadge variant="success" label="Aktif" />
          ) : (
            <StatusBadge variant="neutral" label="Dinonaktifkan" />
          ),
      },
      {
        key: 'actions',
        header: 'Aksi',
        className: 'text-right',
        render: (row) => (
          <div className="flex flex-wrap justify-end gap-1.5">
            <Button size="sm" variant="outline" onClick={() => openModal({ type: 'edit', tentor: row })}>
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Ubah
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                openModal({
                  type: 'status',
                  tentor: row,
                  nextStatus: row.status === 'ACTIVE' ? 'DEACTIVATED' : 'ACTIVE',
                })
              }
            >
              <Power className="h-3.5 w-3.5" aria-hidden="true" />
              {row.status === 'ACTIVE' ? 'Nonaktifkan' : 'Aktifkan'}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => openModal({ type: 'resetPassword', tentor: row })}
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              Reset Sandi
            </Button>
          </div>
        ),
      },
    ],
    [],
  );

  return (
    <BackofficeLayout
      title="Manajemen Tentor"
      subtitle="Kelola akun pengajar resmi Edunexa untuk pengisian materi, bank soal, dan jadwal Live Class (WEB-12)"
      actions={
        <div className="flex items-center gap-2.5">
          <Button variant="outline" size="sm" onClick={loadTentors} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Muat Ulang
          </Button>
          <Button size="pill" onClick={() => openModal({ type: 'create' })}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Tambah Tentor
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        {feedback ? (
          <FeedbackBanner
            variant={feedback.variant}
            message={feedback.message}
            onDismiss={() => setFeedback(null)}
          />
        ) : null}

        {/* Ringkasan Status Tentor */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Card>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-semibold text-text-secondary">Total Tentor</p>
                <p className="mt-1.5 text-2xl font-bold text-text-primary">{summary.total}</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-control bg-brand-50 text-brand-500">
                <UserCheck className="h-5 w-5" aria-hidden="true" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-semibold text-text-secondary">Tentor Aktif</p>
                <p className="mt-1.5 text-2xl font-bold text-text-primary">{summary.active}</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-control bg-status-successBg text-status-successIcon">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-semibold text-text-secondary">Dinonaktifkan</p>
                <p className="mt-1.5 text-2xl font-bold text-text-primary">{summary.deactivated}</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-control bg-status-neutralBg text-status-neutralIcon">
                <UserX className="h-5 w-5" aria-hidden="true" />
              </div>
            </CardContent>
          </Card>
        </section>

        {/* Tab Filter */}
        <div role="tablist" aria-label="Filter status tentor" className="flex flex-wrap gap-2">
          {(
            [
              { key: 'ALL', label: 'Semua' },
              { key: 'ACTIVE', label: 'Aktif' },
              { key: 'DEACTIVATED', label: 'Dinonaktifkan' },
            ] as const
          ).map((tab) => {
            const isActive = filter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setFilter(tab.key)}
                className={cn(
                  'rounded-full px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60',
                  isActive
                    ? 'bg-primary text-white shadow-soft'
                    : 'border border-border bg-surface text-text-secondary hover:bg-slate-50 hover:text-text-primary',
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <SoftCardTable
          columns={columns}
          data={data?.items ?? []}
          rowKey={(row) => row.id}
          loading={loading}
          error={error}
          onRetry={loadTentors}
          emptyTitle="Belum ada akun Tentor"
          emptyDescription="Tambahkan akun Tentor baru agar pengajar dapat mengelola materi, bank soal, dan jadwal Live Class."
          emptyAction={
            <Button size="pill" onClick={() => openModal({ type: 'create' })}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Tambah Tentor Pertama
            </Button>
          }
        />
      </div>

      <Dialog open={modal !== null} onOpenChange={(open) => (!open ? closeModal() : undefined)}>
        <DialogContent>
          {modal?.type === 'create' || modal?.type === 'edit' ? (
            <form onSubmit={handleSubmit} noValidate>
              <DialogHeader>
                <DialogTitle>
                  {modal.type === 'create' ? 'Tambah Akun Tentor Baru' : 'Ubah Data Tentor'}
                </DialogTitle>
                <DialogDescription>
                  {modal.type === 'create'
                    ? 'Akun Tentor baru langsung berstatus Aktif dan dapat masuk ke Panel Web.'
                    : `Perbarui nama atau alamat email untuk ${modal.tentor.fullName}.`}
                </DialogDescription>
              </DialogHeader>

              <div className="mt-4 space-y-4">
                {modalError ? <FeedbackBanner variant="error" message={modalError} /> : null}

                <div className="space-y-1.5">
                  <label htmlFor="tentor-name" className="text-sm font-semibold text-text-primary">
                    Nama Lengkap
                  </label>
                  <Input
                    id="tentor-name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Contoh: Rina Kartika, S.Pd."
                    hasError={Boolean(fieldErrors.fullName)}
                    disabled={submitting}
                  />
                  {fieldErrors.fullName ? (
                    <p className="text-xs font-medium text-red-700" role="alert">
                      {fieldErrors.fullName}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="tentor-email" className="text-sm font-semibold text-text-primary">
                    Alamat Email
                  </label>
                  <Input
                    id="tentor-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="tentor@edunexa.id"
                    hasError={Boolean(fieldErrors.email)}
                    disabled={submitting}
                  />
                  {fieldErrors.email ? (
                    <p className="text-xs font-medium text-red-700" role="alert">
                      {fieldErrors.email}
                    </p>
                  ) : null}
                </div>

                {modal.type === 'create' ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label htmlFor="tentor-pass" className="text-sm font-semibold text-text-primary">
                        Kata Sandi Awal
                      </label>
                      <span
                        className={cn(
                          'text-xs font-medium',
                          password.length >= 8 ? 'text-status-successText' : 'text-text-muted',
                        )}
                      >
                        {password.length}/8 min. karakter
                      </span>
                    </div>
                    <div className="relative">
                      <Input
                        id="tentor-pass"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minimal 8 karakter"
                        hasError={Boolean(fieldErrors.password)}
                        className="pr-10"
                        disabled={submitting}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-text-muted hover:bg-slate-100 hover:text-text-primary"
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
                ) : null}
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={closeModal} disabled={submitting}>
                  Batal
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting
                    ? 'Menyimpan...'
                    : modal.type === 'create'
                      ? 'Buat Akun Tentor'
                      : 'Simpan Perubahan'}
                </Button>
              </DialogFooter>
            </form>
          ) : null}

          {modal?.type === 'status' ? (
            <form onSubmit={handleSubmit}>
              <DialogHeader>
                <DialogTitle>
                  {modal.nextStatus === 'DEACTIVATED'
                    ? 'Nonaktifkan Akun Tentor'
                    : 'Aktifkan Kembali Akun Tentor'}
                </DialogTitle>
                <DialogDescription>
                  {modal.nextStatus === 'DEACTIVATED'
                    ? `Akun ${modal.tentor.fullName} tidak akan dapat masuk ke Panel Web dan sesi login aktifnya langsung diputus.`
                    : `Akun ${modal.tentor.fullName} akan diaktifkan kembali sehingga dapat masuk ke Panel Web.`}
                </DialogDescription>
              </DialogHeader>

              {modalError ? (
                <div className="mt-4">
                  <FeedbackBanner variant="error" message={modalError} />
                </div>
              ) : null}

              <DialogFooter>
                <Button type="button" variant="outline" onClick={closeModal} disabled={submitting}>
                  Batal
                </Button>
                <Button
                  type="submit"
                  variant={modal.nextStatus === 'DEACTIVATED' ? 'destructive' : 'default'}
                  disabled={submitting}
                >
                  {submitting
                    ? 'Memproses...'
                    : modal.nextStatus === 'DEACTIVATED'
                      ? 'Ya, Nonaktifkan'
                      : 'Ya, Aktifkan'}
                </Button>
              </DialogFooter>
            </form>
          ) : null}

          {modal?.type === 'resetPassword' ? (
            <form onSubmit={handleSubmit}>
              <DialogHeader>
                <DialogTitle>Reset Kata Sandi Tentor</DialogTitle>
                <DialogDescription>
                  Tetapkan kata sandi baru minimal 8 karakter untuk{' '}
                  <strong className="text-text-primary">{modal.tentor.fullName}</strong>. Sesi login
                  lama akan langsung dihentikan.
                </DialogDescription>
              </DialogHeader>

              <div className="mt-4 space-y-3">
                {modalError ? <FeedbackBanner variant="error" message={modalError} /> : null}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="tentor-reset-pass" className="text-sm font-semibold text-text-primary">
                      Kata Sandi Baru
                    </label>
                    <span
                      className={cn(
                        'text-xs font-medium',
                        password.length >= 8 ? 'text-status-successText' : 'text-text-muted',
                      )}
                    >
                      {password.length}/8 min. karakter
                    </span>
                  </div>
                  <div className="relative">
                    <Input
                      id="tentor-reset-pass"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimal 8 karakter"
                      hasError={Boolean(fieldErrors.newPassword)}
                      className="pr-10"
                      disabled={submitting}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-text-muted hover:bg-slate-100 hover:text-text-primary"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {fieldErrors.newPassword ? (
                    <p className="text-xs font-medium text-red-700" role="alert">
                      {fieldErrors.newPassword}
                    </p>
                  ) : null}
                </div>
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={closeModal} disabled={submitting}>
                  Batal
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? 'Menyimpan...' : 'Simpan Kata Sandi'}
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </BackofficeLayout>
  );
}
