import * as React from 'react';
import {
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  Power,
  RefreshCw,
  Search,
  UserCheck,
  UserX,
  XCircle,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { FeedbackBanner } from '@/components/shared/feedback-banner';
import { SoftCardTable, type SoftCardTableColumn } from '@/components/shared/soft-card-table';
import { StatusBadge, type StatusBadgeVariant } from '@/components/shared/status-badge';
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
import { authApi, type ProgramSummary, type UserStatus } from '@/lib/auth-api';
import { usersApi, type StudentItem, type StudentsListResponse } from '@/lib/users-api';
import { cn } from '@/lib/utils';

type StatusTab = 'ALL' | UserStatus;

const STATUS_TABS: { key: StatusTab; label: string }[] = [
  { key: 'ALL', label: 'Semua' },
  { key: 'PENDING', label: 'Menunggu Persetujuan' },
  { key: 'ACTIVE', label: 'Aktif' },
  { key: 'REJECTED', label: 'Ditolak' },
  { key: 'DEACTIVATED', label: 'Dinonaktifkan' },
];

const STATUS_META: Record<UserStatus, { label: string; variant: StatusBadgeVariant }> = {
  PENDING: { label: 'Menunggu Persetujuan', variant: 'warning' },
  ACTIVE: { label: 'Aktif', variant: 'success' },
  REJECTED: { label: 'Ditolak', variant: 'danger' },
  DEACTIVATED: { label: 'Dinonaktifkan', variant: 'neutral' },
};

type ActiveModal =
  | { type: 'approve'; student: StudentItem }
  | { type: 'reject'; student: StudentItem }
  | { type: 'programs'; student: StudentItem }
  | { type: 'status'; student: StudentItem; nextStatus: 'ACTIVE' | 'DEACTIVATED' }
  | { type: 'resetPassword'; student: StudentItem }
  | null;

/**
 * WEB-11 — Manajemen Akun Murid (Eksklusif Admin).
 * Ref: FR-028, FR-029, AC-004, AC-028, AC-029.
 */
export function StudentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialStatusParam = searchParams.get('status') as UserStatus | null;
  const initialTab: StatusTab =
    initialStatusParam && ['PENDING', 'ACTIVE', 'REJECTED', 'DEACTIVATED'].includes(initialStatusParam)
      ? initialStatusParam
      : 'ALL';

  const [activeTab, setActiveTab] = React.useState<StatusTab>(initialTab);
  const [searchInput, setSearchInput] = React.useState('');
  const [appliedSearch, setAppliedSearch] = React.useState('');

  const [studentsData, setStudentsData] = React.useState<StudentsListResponse | null>(null);
  const [programs, setPrograms] = React.useState<ProgramSummary[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<{ variant: 'success' | 'error'; message: string } | null>(null);

  const [modal, setModal] = React.useState<ActiveModal>(null);
  const [selectedProgramIds, setSelectedProgramIds] = React.useState<string[]>([]);
  const [rejectReason, setRejectReason] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [modalSubmitting, setModalSubmitting] = React.useState(false);
  const [modalError, setModalError] = React.useState<string | null>(null);
  const [modalFieldErrors, setModalFieldErrors] = React.useState<Record<string, string>>({});

  const loadPrograms = React.useCallback(async () => {
    try {
      const items = await authApi.getPrograms();
      setPrograms(items);
    } catch {
      // Program akan dicoba dimuat ulang saat modal dibuka
    }
  }, []);

  const loadStudents = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await usersApi.listStudents({
        status: activeTab === 'ALL' ? undefined : activeTab,
        search: appliedSearch || undefined,
      });
      setStudentsData(res);
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [activeTab, appliedSearch]);

  React.useEffect(() => {
    void loadPrograms();
  }, [loadPrograms]);

  React.useEffect(() => {
    void loadStudents();
  }, [loadStudents]);

  const handleSelectTab = (tab: StatusTab) => {
    setActiveTab(tab);
    if (tab === 'ALL') {
      searchParams.delete('status');
    } else {
      searchParams.set('status', tab);
    }
    setSearchParams(searchParams, { replace: true });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedSearch(searchInput.trim());
  };

  const openModal = (next: ActiveModal) => {
    setModalError(null);
    setModalFieldErrors({});
    setShowPassword(false);

    if (next?.type === 'approve') {
      const initialIds =
        next.student.activePrograms.length > 0
          ? next.student.activePrograms.map((p) => p.id)
          : next.student.requestedProgram
            ? [next.student.requestedProgram.id]
            : [];
      setSelectedProgramIds(initialIds);
      if (programs.length === 0) void loadPrograms();
    } else if (next?.type === 'programs') {
      setSelectedProgramIds(next.student.activePrograms.map((p) => p.id));
      if (programs.length === 0) void loadPrograms();
    } else if (next?.type === 'reject') {
      setRejectReason('');
    } else if (next?.type === 'resetPassword') {
      setNewPassword('');
    }

    setModal(next);
  };

  const closeModal = () => {
    if (modalSubmitting) return;
    setModal(null);
    setModalError(null);
    setModalFieldErrors({});
  };

  const toggleProgramSelection = (programId: string) => {
    setSelectedProgramIds((prev) =>
      prev.includes(programId) ? prev.filter((id) => id !== programId) : [...prev, programId],
    );
  };

  const handleModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modal) return;

    setModalError(null);
    setModalFieldErrors({});

    if (modal.type === 'approve' || modal.type === 'programs') {
      if (selectedProgramIds.length === 0) {
        setModalFieldErrors({
          programIds: 'Pilih minimal 1 Program aktif untuk Murid ini.',
        });
        return;
      }
    }

    if (modal.type === 'reject') {
      if (rejectReason.trim().length < 5) {
        setModalFieldErrors({
          reason: 'Alasan penolakan wajib diisi minimal 5 karakter.',
        });
        return;
      }
    }

    if (modal.type === 'resetPassword') {
      if (newPassword.length < 8) {
        setModalFieldErrors({
          newPassword: 'Kata sandi baru minimal terdiri dari 8 karakter.',
        });
        return;
      }
    }

    setModalSubmitting(true);
    try {
      let successMessage = 'Perubahan berhasil disimpan.';

      if (modal.type === 'approve') {
        const res = await usersApi.approveStudent(modal.student.id, selectedProgramIds);
        successMessage = res.message;
      } else if (modal.type === 'reject') {
        const res = await usersApi.rejectStudent(modal.student.id, rejectReason.trim());
        successMessage = res.message;
      } else if (modal.type === 'programs') {
        const res = await usersApi.updateStudentPrograms(modal.student.id, selectedProgramIds);
        successMessage = res.message;
      } else if (modal.type === 'status') {
        const res = await usersApi.updateStudentStatus(modal.student.id, modal.nextStatus);
        successMessage = res.message;
      } else if (modal.type === 'resetPassword') {
        const res = await usersApi.resetStudentPassword(modal.student.id, newPassword);
        successMessage = res.message;
      }

      setModal(null);
      setFeedback({ variant: 'success', message: successMessage });
      await loadStudents();
    } catch (err) {
      const apiErr = parseApiError(err);
      setModalError(apiErr.message);
      setModalFieldErrors(apiErr.fieldErrors);
    } finally {
      setModalSubmitting(false);
    }
  };

  const summary = studentsData?.summary ?? {
    total: 0,
    pending: 0,
    active: 0,
    rejected: 0,
    deactivated: 0,
  };

  const summaryCards: {
    tab: StatusTab;
    label: string;
    count: number;
    icon: React.ComponentType<{ className?: string }>;
    iconBg: string;
    iconColor: string;
  }[] = [
    {
      tab: 'PENDING',
      label: 'Menunggu Persetujuan',
      count: summary.pending,
      icon: Clock,
      iconBg: 'bg-status-warningBg',
      iconColor: 'text-status-warningIcon',
    },
    {
      tab: 'ACTIVE',
      label: 'Murid Aktif',
      count: summary.active,
      icon: CheckCircle2,
      iconBg: 'bg-status-successBg',
      iconColor: 'text-status-successIcon',
    },
    {
      tab: 'REJECTED',
      label: 'Ditolak',
      count: summary.rejected,
      icon: XCircle,
      iconBg: 'bg-status-dangerBg',
      iconColor: 'text-status-dangerIcon',
    },
    {
      tab: 'DEACTIVATED',
      label: 'Dinonaktifkan',
      count: summary.deactivated,
      icon: UserX,
      iconBg: 'bg-status-neutralBg',
      iconColor: 'text-status-neutralIcon',
    },
  ];

  const columns = React.useMemo<SoftCardTableColumn<StudentItem>[]>(
    () => [
      {
        key: 'identity',
        header: 'Nama & Kontak',
        render: (row) => (
          <div className="min-w-[200px]">
            <p className="font-semibold text-text-primary">{row.fullName}</p>
            <p className="text-xs text-text-secondary">{row.email}</p>
            <p className="mt-0.5 text-xs text-text-muted">WA: {row.phone || '—'}</p>
          </div>
        ),
      },
      {
        key: 'requestedProgram',
        header: 'Program Diminati',
        render: (row) =>
          row.requestedProgram ? (
            <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-text-secondary">
              {row.requestedProgram.name}
            </span>
          ) : (
            <span className="text-xs text-text-muted">—</span>
          ),
      },
      {
        key: 'activePrograms',
        header: 'Program Aktif',
        render: (row) =>
          row.activePrograms.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {row.activePrograms.map((prog) => (
                <span
                  key={prog.id}
                  className="inline-flex rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-500"
                >
                  {prog.name}
                </span>
              ))}
            </div>
          ) : (
            <span className="text-xs text-text-muted">Belum ditetapkan</span>
          ),
      },
      {
        key: 'status',
        header: 'Status',
        render: (row) => {
          const meta = STATUS_META[row.status];
          return (
            <div className="space-y-1">
              <div title={row.status === 'REJECTED' && row.rejectionReason ? `Alasan: ${row.rejectionReason}` : undefined}>
                <StatusBadge variant={meta.variant} label={meta.label} />
              </div>
              {row.status === 'REJECTED' && row.rejectionReason ? (
                <p
                  className="max-w-[220px] truncate text-xs text-status-dangerText"
                  title={row.rejectionReason}
                >
                  Alasan: {row.rejectionReason}
                </p>
              ) : null}
            </div>
          );
        },
      },
      {
        key: 'actions',
        header: 'Aksi',
        className: 'text-right',
        render: (row) => (
          <div className="flex flex-wrap justify-end gap-1.5">
            {row.status === 'PENDING' ? (
              <>
                <Button size="sm" onClick={() => openModal({ type: 'approve', student: row })}>
                  <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Setujui
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => openModal({ type: 'reject', student: row })}
                >
                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  Tolak
                </Button>
              </>
            ) : null}

            {row.status === 'REJECTED' ? (
              <Button size="sm" onClick={() => openModal({ type: 'approve', student: row })}>
                <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Setujui
              </Button>
            ) : null}

            {row.status === 'ACTIVE' || row.status === 'DEACTIVATED' ? (
              <>
                <Button
                  size="sm"
                  variant="soft"
                  onClick={() => openModal({ type: 'programs', student: row })}
                >
                  <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                  Program
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    openModal({
                      type: 'status',
                      student: row,
                      nextStatus: row.status === 'ACTIVE' ? 'DEACTIVATED' : 'ACTIVE',
                    })
                  }
                >
                  <Power className="h-3.5 w-3.5" aria-hidden="true" />
                  {row.status === 'ACTIVE' ? 'Nonaktifkan' : 'Aktifkan'}
                </Button>
              </>
            ) : null}

            <Button
              size="sm"
              variant="ghost"
              onClick={() => openModal({ type: 'resetPassword', student: row })}
              title="Reset Kata Sandi Murid"
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              Reset Sandi
            </Button>
          </div>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [programs.length],
  );

  return (
    <BackofficeLayout
      title="Manajemen Murid"
      subtitle="Persetujuan pendaftaran, akses multi-program, status akun, dan reset kata sandi (WEB-11)"
      actions={
        <Button variant="outline" size="sm" onClick={loadStudents} disabled={loading}>
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Muat Ulang
        </Button>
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

        {/* 4 Kartu Ringkasan Status */}
        <section
          aria-label="Ringkasan status akun murid"
          className="grid grid-cols-2 gap-4 xl:grid-cols-4"
        >
          {summaryCards.map((item) => {
            const Icon = item.icon;
            const isSelected = activeTab === item.tab;
            return (
              <button
                key={item.tab}
                type="button"
                onClick={() => handleSelectTab(isSelected ? 'ALL' : item.tab)}
                className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 rounded-card"
              >
                <Card
                  className={cn(
                    'transition-all hover:shadow-md',
                    isSelected ? 'border-brand-500 ring-2 ring-brand-500/20' : '',
                  )}
                >
                  <CardContent className="flex items-center justify-between p-5">
                    <div>
                      <p className="text-xs font-semibold text-text-secondary">{item.label}</p>
                      <p className="mt-1.5 text-2xl font-bold text-text-primary">{item.count}</p>
                    </div>
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-control ${item.iconBg} ${item.iconColor}`}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                  </CardContent>
                </Card>
              </button>
            );
          })}
        </section>

        {/* Tab Filter + Pencarian */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div role="tablist" aria-label="Filter status murid" className="flex flex-wrap gap-2">
            {STATUS_TABS.map((tab) => {
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => handleSelectTab(tab.key)}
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

          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
            <div className="relative w-64">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
                aria-hidden="true"
              />
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Cari nama atau email..."
                aria-label="Cari murid berdasarkan nama atau email"
                className="h-9 pl-9 text-sm"
              />
            </div>
            <Button type="submit" size="sm" variant="secondary">
              Cari
            </Button>
            {appliedSearch ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setSearchInput('');
                  setAppliedSearch('');
                }}
              >
                Reset
              </Button>
            ) : null}
          </form>
        </div>

        {/* Tabel Soft-Card Murid */}
        <SoftCardTable
          columns={columns}
          data={studentsData?.items ?? []}
          rowKey={(row) => row.id}
          loading={loading}
          error={error}
          onRetry={loadStudents}
          emptyTitle="Belum ada data murid"
          emptyDescription={
            activeTab === 'ALL'
              ? 'Belum ada murid yang mendaftar melalui Aplikasi Android.'
              : 'Tidak ada murid pada filter status yang dipilih.'
          }
        />
      </div>

      {/* Modal Aksi Murid */}
      <Dialog open={modal !== null} onOpenChange={(open) => (!open ? closeModal() : undefined)}>
        <DialogContent>
          {modal?.type === 'approve' || modal?.type === 'programs' ? (
            <form onSubmit={handleModalSubmit}>
              <DialogHeader>
                <DialogTitle>
                  {modal.type === 'approve'
                    ? 'Setujui & Aktifkan Akun Murid'
                    : 'Ubah Daftar Program Aktif'}
                </DialogTitle>
                <DialogDescription>
                  Pilih 1 atau lebih Program yang dapat diakses oleh{' '}
                  <strong className="text-text-primary">{modal.student.fullName}</strong> (
                  {modal.student.email}).
                </DialogDescription>
              </DialogHeader>

              <div className="mt-4 space-y-4">
                {modalError ? <FeedbackBanner variant="error" message={modalError} /> : null}

                {modal.student.requestedProgram ? (
                  <p className="rounded-control bg-canvas px-3 py-2 text-xs text-text-secondary">
                    Program yang diminati saat pendaftaran:{' '}
                    <strong className="text-text-primary">
                      {modal.student.requestedProgram.name}
                    </strong>
                  </p>
                ) : null}

                <fieldset className="space-y-2">
                  <legend className="text-sm font-semibold text-text-primary">
                    Daftar Program Aktif (pilih minimal 1)
                  </legend>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {programs.map((program) => {
                      const checked = selectedProgramIds.includes(program.id);
                      return (
                        <label
                          key={program.id}
                          className={cn(
                            'flex cursor-pointer items-center gap-3 rounded-control border px-3.5 py-2.5 text-sm font-medium transition-colors',
                            checked
                              ? 'border-brand-500 bg-brand-50 text-brand-600'
                              : 'border-border bg-surface text-text-primary hover:bg-slate-50',
                          )}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleProgramSelection(program.id)}
                            className="h-4 w-4 rounded border-border text-brand-500 focus:ring-primary/50"
                          />
                          <span>{program.name}</span>
                        </label>
                      );
                    })}
                  </div>
                  {modalFieldErrors.programIds ? (
                    <p className="text-xs font-medium text-red-700" role="alert">
                      {modalFieldErrors.programIds}
                    </p>
                  ) : null}
                </fieldset>
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={closeModal} disabled={modalSubmitting}>
                  Batal
                </Button>
                <Button type="submit" disabled={modalSubmitting}>
                  {modalSubmitting
                    ? 'Menyimpan...'
                    : modal.type === 'approve'
                      ? 'Setujui & Aktifkan'
                      : 'Simpan Program'}
                </Button>
              </DialogFooter>
            </form>
          ) : null}

          {modal?.type === 'reject' ? (
            <form onSubmit={handleModalSubmit}>
              <DialogHeader>
                <DialogTitle>Tolak Pendaftaran Murid</DialogTitle>
                <DialogDescription>
                  Masukkan alasan penolakan untuk{' '}
                  <strong className="text-text-primary">{modal.student.fullName}</strong>. Alasan ini
                  akan ditampilkan kepada Murid di Aplikasi Android (minimal 5 karakter).
                </DialogDescription>
              </DialogHeader>

              <div className="mt-4 space-y-3">
                {modalError ? <FeedbackBanner variant="error" message={modalError} /> : null}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="reject-reason" className="text-sm font-semibold text-text-primary">
                      Alasan Penolakan
                    </label>
                    <span
                      className={cn(
                        'text-xs font-medium',
                        rejectReason.trim().length >= 5 ? 'text-status-successText' : 'text-text-muted',
                      )}
                    >
                      {rejectReason.trim().length}/5 min. karakter
                    </span>
                  </div>
                  <textarea
                    id="reject-reason"
                    rows={3}
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Contoh: Belum terdaftar sebagai peserta kelas aktif Edunexa."
                    className={cn(
                      'w-full rounded-control border bg-surface px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
                      modalFieldErrors.reason ? 'border-red-500' : 'border-border',
                    )}
                    disabled={modalSubmitting}
                  />
                  {modalFieldErrors.reason ? (
                    <p className="text-xs font-medium text-red-700" role="alert">
                      {modalFieldErrors.reason}
                    </p>
                  ) : null}
                </div>
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={closeModal} disabled={modalSubmitting}>
                  Batal
                </Button>
                <Button type="submit" variant="destructive" disabled={modalSubmitting}>
                  {modalSubmitting ? 'Memproses...' : 'Tolak Pendaftaran'}
                </Button>
              </DialogFooter>
            </form>
          ) : null}

          {modal?.type === 'status' ? (
            <form onSubmit={handleModalSubmit}>
              <DialogHeader>
                <DialogTitle>
                  {modal.nextStatus === 'DEACTIVATED'
                    ? 'Nonaktifkan Akun Murid'
                    : 'Aktifkan Kembali Akun Murid'}
                </DialogTitle>
                <DialogDescription>
                  {modal.nextStatus === 'DEACTIVATED'
                    ? `Akun ${modal.student.fullName} akan dinonaktifkan dan sesi login aktifnya di Android akan langsung diputus pada permintaan berikutnya.`
                    : `Akun ${modal.student.fullName} akan diaktifkan kembali beserta Program aktif yang sudah ditetapkan.`}
                </DialogDescription>
              </DialogHeader>

              {modalError ? (
                <div className="mt-4">
                  <FeedbackBanner variant="error" message={modalError} />
                </div>
              ) : null}

              <DialogFooter>
                <Button type="button" variant="outline" onClick={closeModal} disabled={modalSubmitting}>
                  Batal
                </Button>
                <Button
                  type="submit"
                  variant={modal.nextStatus === 'DEACTIVATED' ? 'destructive' : 'default'}
                  disabled={modalSubmitting}
                >
                  {modalSubmitting
                    ? 'Memproses...'
                    : modal.nextStatus === 'DEACTIVATED'
                      ? 'Ya, Nonaktifkan'
                      : 'Ya, Aktifkan'}
                </Button>
              </DialogFooter>
            </form>
          ) : null}

          {modal?.type === 'resetPassword' ? (
            <form onSubmit={handleModalSubmit}>
              <DialogHeader>
                <DialogTitle>Reset Kata Sandi Murid</DialogTitle>
                <DialogDescription>
                  Tetapkan kata sandi baru minimal 8 karakter untuk{' '}
                  <strong className="text-text-primary">{modal.student.fullName}</strong>. Sesi login
                  lama akan langsung dihentikan.
                </DialogDescription>
              </DialogHeader>

              <div className="mt-4 space-y-3">
                {modalError ? <FeedbackBanner variant="error" message={modalError} /> : null}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="student-new-pass" className="text-sm font-semibold text-text-primary">
                      Kata Sandi Baru
                    </label>
                    <span
                      className={cn(
                        'text-xs font-medium',
                        newPassword.length >= 8 ? 'text-status-successText' : 'text-text-muted',
                      )}
                    >
                      {newPassword.length}/8 min. karakter
                    </span>
                  </div>
                  <div className="relative">
                    <Input
                      id="student-new-pass"
                      type={showPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimal 8 karakter"
                      hasError={Boolean(modalFieldErrors.newPassword)}
                      className="pr-10"
                      disabled={modalSubmitting}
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
                  {modalFieldErrors.newPassword ? (
                    <p className="text-xs font-medium text-red-700" role="alert">
                      {modalFieldErrors.newPassword}
                    </p>
                  ) : null}
                </div>
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={closeModal} disabled={modalSubmitting}>
                  Batal
                </Button>
                <Button type="submit" disabled={modalSubmitting}>
                  {modalSubmitting ? 'Menyimpan...' : 'Simpan Kata Sandi'}
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </BackofficeLayout>
  );
}
