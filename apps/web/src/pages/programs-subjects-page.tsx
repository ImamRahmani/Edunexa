import * as React from 'react';
import {
  BookOpen,
  Layers,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Users,
} from 'lucide-react';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorState } from '@/components/shared/error-state';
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
import { CardSkeleton } from '@/components/ui/skeleton';
import { BackofficeLayout } from '@/layouts/backoffice-layout';
import { parseApiError } from '@/lib/api-error';
import {
  catalogApi,
  type CatalogProgram,
  type CatalogSubject,
} from '@/lib/catalog-api';
import { cn } from '@/lib/utils';

const PROGRAM_ACCENTS = [
  { bg: 'bg-accent-blueBg', icon: 'text-accent-blueIcon' },
  { bg: 'bg-accent-pinkBg', icon: 'text-accent-pinkIcon' },
  { bg: 'bg-accent-yellowBg', icon: 'text-accent-yellowIcon' },
  { bg: 'bg-accent-purpleBg', icon: 'text-accent-purpleIcon' },
  { bg: 'bg-brand-50', icon: 'text-brand-500' },
];

type ActiveModal =
  | { type: 'createProgram' }
  | { type: 'editProgram'; program: CatalogProgram }
  | { type: 'deleteProgram'; program: CatalogProgram }
  | { type: 'createSubject' }
  | { type: 'editSubject'; subject: CatalogSubject }
  | { type: 'deleteSubject'; subject: CatalogSubject }
  | null;

/**
 * WEB-03 — Manajemen Program & Mata Pelajaran (Eksklusif Admin).
 * Ref: FR-021, BR-003, BR-004, AC-021.
 */
export function ProgramsSubjectsPage() {
  const [programs, setPrograms] = React.useState<CatalogProgram[]>([]);
  const [subjects, setSubjects] = React.useState<CatalogSubject[]>([]);
  const [selectedProgramId, setSelectedProgramId] = React.useState<string>('');

  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);

  const [modal, setModal] = React.useState<ActiveModal>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [modalError, setModalError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});

  // Form states (dipertahankan saat validasi gagal)
  const [programName, setProgramName] = React.useState('');
  const [programSlug, setProgramSlug] = React.useState('');
  const [programDesc, setProgramDesc] = React.useState('');
  const [programOrder, setProgramOrder] = React.useState('');

  const [subjectProgramId, setSubjectProgramId] = React.useState('');
  const [subjectName, setSubjectName] = React.useState('');
  const [subjectDesc, setSubjectDesc] = React.useState('');
  const [subjectOrder, setSubjectOrder] = React.useState('');

  const loadData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [progs, subjs] = await Promise.all([
        catalogApi.listPrograms(),
        catalogApi.listSubjects(),
      ]);
      setPrograms(progs);
      setSubjects(subjs);
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredSubjects = React.useMemo(() => {
    if (!selectedProgramId) return subjects;
    return subjects.filter((s) => s.programId === selectedProgramId);
  }, [subjects, selectedProgramId]);

  const selectedProgram = React.useMemo(
    () => programs.find((p) => p.id === selectedProgramId) ?? null,
    [programs, selectedProgramId],
  );

  const openModal = (next: ActiveModal) => {
    setModalError(null);
    setFieldErrors({});
    if (next?.type === 'createProgram') {
      setProgramName('');
      setProgramSlug('');
      setProgramDesc('');
      setProgramOrder(String(programs.length + 1));
    } else if (next?.type === 'editProgram') {
      setProgramName(next.program.name);
      setProgramSlug(next.program.slug);
      setProgramDesc(next.program.description ?? '');
      setProgramOrder(String(next.program.displayOrder));
    } else if (next?.type === 'createSubject') {
      setSubjectProgramId(selectedProgramId || programs[0]?.id || '');
      setSubjectName('');
      setSubjectDesc('');
      setSubjectOrder('');
    } else if (next?.type === 'editSubject') {
      setSubjectProgramId(next.subject.programId);
      setSubjectName(next.subject.name);
      setSubjectDesc(next.subject.description ?? '');
      setSubjectOrder(String(next.subject.displayOrder));
    }
    setModal(next);
  };

  const closeModal = () => {
    if (submitting) return;
    setModal(null);
    setModalError(null);
    setFieldErrors({});
  };

  const handleSubmitProgram = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    setFieldErrors({});

    const nextErrors: Record<string, string> = {};
    if (!programName.trim()) {
      nextErrors.name = 'Nama program wajib diisi.';
    }
    if (programOrder.trim() !== '' && (!Number.isInteger(Number(programOrder)) || Number(programOrder) < 0)) {
      nextErrors.displayOrder = 'Urutan tampilan harus bilangan bulat minimal 0.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: programName.trim(),
        ...(programSlug.trim() ? { slug: programSlug.trim().toLowerCase() } : {}),
        description: programDesc.trim(),
        ...(programOrder.trim() !== '' ? { displayOrder: Number(programOrder) } : {}),
      };

      const res =
        modal?.type === 'editProgram'
          ? await catalogApi.updateProgram(modal.program.id, payload)
          : await catalogApi.createProgram(payload);

      setFeedback({ variant: 'success', message: res.message });
      setModal(null);
      await loadData();
    } catch (err) {
      const parsed = parseApiError(err);
      setModalError(parsed.message);
      setFieldErrors(parsed.fieldErrors);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteProgram = async () => {
    if (modal?.type !== 'deleteProgram') return;
    setSubmitting(true);
    setModalError(null);
    try {
      const res = await catalogApi.deleteProgram(modal.program.id);
      if (selectedProgramId === modal.program.id) {
        setSelectedProgramId('');
      }
      setFeedback({ variant: 'success', message: res.message });
      setModal(null);
      await loadData();
    } catch (err) {
      setModalError(parseApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    setFieldErrors({});

    const nextErrors: Record<string, string> = {};
    if (!subjectProgramId) {
      nextErrors.programId = 'Program wajib dipilih.';
    }
    if (!subjectName.trim()) {
      nextErrors.name = 'Nama mata pelajaran wajib diisi.';
    }
    if (subjectOrder.trim() !== '' && (!Number.isInteger(Number(subjectOrder)) || Number(subjectOrder) < 0)) {
      nextErrors.displayOrder = 'Urutan tampilan harus bilangan bulat minimal 0.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        programId: subjectProgramId,
        name: subjectName.trim(),
        description: subjectDesc.trim(),
        ...(subjectOrder.trim() !== '' ? { displayOrder: Number(subjectOrder) } : {}),
      };

      const res =
        modal?.type === 'editSubject'
          ? await catalogApi.updateSubject(modal.subject.id, payload)
          : await catalogApi.createSubject(payload);

      setFeedback({ variant: 'success', message: res.message });
      setModal(null);
      await loadData();
    } catch (err) {
      const parsed = parseApiError(err);
      setModalError(parsed.message);
      setFieldErrors(parsed.fieldErrors);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteSubject = async () => {
    if (modal?.type !== 'deleteSubject') return;
    setSubmitting(true);
    setModalError(null);
    try {
      const res = await catalogApi.deleteSubject(modal.subject.id);
      setFeedback({ variant: 'success', message: res.message });
      setModal(null);
      await loadData();
    } catch (err) {
      setModalError(parseApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  const subjectColumns: SoftCardTableColumn<CatalogSubject>[] = [
    {
      key: 'name',
      header: 'Mata Pelajaran / Kategori',
      render: (subj) => (
        <div className="min-w-[200px]">
          <p className="font-semibold text-text-primary">{subj.name}</p>
          {subj.description ? (
            <p className="mt-0.5 line-clamp-1 text-xs text-text-muted">{subj.description}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'program',
      header: 'Program',
      render: (subj) => (
        <span className="inline-flex rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-500">
          {subj.program.name}
        </span>
      ),
    },
    {
      key: 'displayOrder',
      header: 'Urutan',
      render: (subj) => <span className="font-medium text-text-secondary">#{subj.displayOrder}</span>,
    },
    {
      key: 'topics',
      header: 'Jumlah Bab/Topik',
      render: (subj) => (
        <StatusBadge
          variant={subj.topicCount > 0 ? 'success' : 'neutral'}
          label={`${subj.topicCount} Topik`}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      className: 'text-right',
      render: (subj) => {
        const hasTopics = subj.topicCount > 0;
        return (
          <div className="flex items-center justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => openModal({ type: 'editSubject', subject: subj })}
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Ubah
            </Button>
            <span
              className="inline-flex"
              title={
                hasTopics
                  ? `Tidak dapat dihapus karena masih memiliki ${subj.topicCount} bab/topik terhubung.`
                  : 'Hapus mata pelajaran'
              }
            >
              <Button
                variant="outline"
                size="sm"
                disabled={hasTopics}
                className={cn(
                  'text-red-700 hover:bg-red-50 hover:text-red-800',
                  hasTopics && 'cursor-not-allowed opacity-50',
                )}
                onClick={() => openModal({ type: 'deleteSubject', subject: subj })}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Hapus
              </Button>
            </span>
          </div>
        );
      },
    },
  ];

  return (
    <BackofficeLayout
      title="Program & Mata Pelajaran"
      subtitle="Kelola struktur kurikulum tingkat Program dan Mata Pelajaran/Kategori (Eksklusif Admin — WEB-03)"
      actions={
        <div className="flex items-center gap-2.5">
          <Button variant="outline" size="sm" onClick={loadData} disabled={loading}>
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} aria-hidden="true" />
            Muat Ulang
          </Button>
          <Button variant="outline" size="sm" onClick={() => openModal({ type: 'createProgram' })}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Tambah Program
          </Button>
          <Button
            size="sm"
            onClick={() => openModal({ type: 'createSubject' })}
            disabled={programs.length === 0}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Tambah Mata Pelajaran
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

        {error ? (
          <ErrorState
            title="Gagal memuat data Program & Mata Pelajaran"
            message={error}
            onRetry={loadData}
          />
        ) : (
          <>
            {/* Kartu Visual Program */}
            <section aria-label="Daftar Program Pembelajaran" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-text-primary">
                    Daftar Program ({programs.length})
                  </h2>
                  <p className="text-xs text-text-secondary">
                    Klik kartu Program untuk memfilter daftar Mata Pelajaran di bawahnya.
                  </p>
                </div>
                {selectedProgramId ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedProgramId('')}
                  >
                    Tampilkan Semua Program
                  </Button>
                ) : null}
              </div>

              {loading ? (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3 xl:grid-cols-5">
                  <CardSkeleton />
                  <CardSkeleton />
                  <CardSkeleton />
                  <CardSkeleton />
                  <CardSkeleton />
                </div>
              ) : programs.length === 0 ? (
                <EmptyState
                  icon={<Layers className="h-6 w-6" aria-hidden="true" />}
                  title="Belum ada program pembelajaran"
                  description="Tambahkan program pertama untuk mulai menyusun mata pelajaran dan katalog materi."
                  action={
                    <Button size="sm" onClick={() => openModal({ type: 'createProgram' })}>
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Tambah Program
                    </Button>
                  }
                />
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3 xl:grid-cols-5">
                  {programs.map((program, idx) => {
                    const accent = PROGRAM_ACCENTS[idx % PROGRAM_ACCENTS.length];
                    const isSelected = selectedProgramId === program.id;
                    const linkedTotal =
                      program.counts.subjects +
                      program.counts.students +
                      program.counts.quizPackages +
                      program.counts.liveClasses;

                    return (
                      <Card
                        key={program.id}
                        className={cn(
                          'transition-all',
                          isSelected
                            ? 'border-brand-500 ring-2 ring-brand-500/20'
                            : 'hover:border-slate-300 hover:shadow-md',
                        )}
                      >
                        <CardContent className="flex h-full flex-col justify-between p-4">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedProgramId((prev) => (prev === program.id ? '' : program.id))
                            }
                            className="w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 rounded-control"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div
                                className={cn(
                                  'flex h-10 w-10 shrink-0 items-center justify-center rounded-control',
                                  accent.bg,
                                  accent.icon,
                                )}
                              >
                                <Layers className="h-5 w-5" aria-hidden="true" />
                              </div>
                              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-text-muted">
                                #{program.displayOrder}
                              </span>
                            </div>

                            <h3 className="mt-3 text-base font-bold text-text-primary">
                              {program.name}
                            </h3>
                            <p className="mt-0.5 line-clamp-2 min-h-[32px] text-xs text-text-secondary">
                              {program.description || `Slug: ${program.slug}`}
                            </p>

                            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-text-secondary">
                              <span className="inline-flex items-center gap-1 rounded-full bg-canvas px-2 py-0.5 font-medium">
                                <BookOpen className="h-3 w-3 text-brand-500" aria-hidden="true" />
                                {program.counts.subjects} Mapel
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-full bg-canvas px-2 py-0.5 font-medium">
                                <Users className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                                {program.counts.students} Murid
                              </span>
                            </div>
                          </button>

                          <div className="mt-4 flex items-center justify-end gap-1.5 border-t border-border pt-3">
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label={`Ubah program ${program.name}`}
                              onClick={() => openModal({ type: 'editProgram', program })}
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              Ubah
                            </Button>
                            <span
                              className="inline-flex"
                              title={
                                linkedTotal > 0
                                  ? 'Program tidak dapat dihapus selama masih memiliki mapel, murid, paket, atau jadwal terhubung.'
                                  : `Hapus program ${program.name}`
                              }
                            >
                              <Button
                                variant="ghost"
                                size="sm"
                                disabled={linkedTotal > 0}
                                aria-label={`Hapus program ${program.name}`}
                                className={cn(
                                  'text-red-700 hover:bg-red-50 hover:text-red-800',
                                  linkedTotal > 0 && 'cursor-not-allowed opacity-45',
                                )}
                                onClick={() => openModal({ type: 'deleteProgram', program })}
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </Button>
                            </span>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Daftar Mata Pelajaran */}
            <section aria-label="Daftar Mata Pelajaran" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-text-primary">
                    Mata Pelajaran{' '}
                    {selectedProgram ? `— Program ${selectedProgram.name}` : '(Semua Program)'}
                  </h2>
                  <p className="text-xs text-text-secondary">
                    Menampilkan {filteredSubjects.length} mata pelajaran/kategori terurut berdasarkan katalog.
                  </p>
                </div>
              </div>

              <SoftCardTable
                columns={subjectColumns}
                data={filteredSubjects}
                rowKey={(item) => item.id}
                loading={loading}
                emptyTitle={
                  selectedProgram
                    ? `Belum ada mata pelajaran pada Program ${selectedProgram.name}`
                    : 'Belum ada mata pelajaran terdaftar'
                }
                emptyDescription="Tambahkan mata pelajaran/kategori agar Admin dan Tentor dapat menyusun Bab/Topik di dalamnya."
                emptyAction={
                  programs.length > 0 ? (
                    <Button size="sm" onClick={() => openModal({ type: 'createSubject' })}>
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Tambah Mata Pelajaran
                    </Button>
                  ) : undefined
                }
              />
            </section>
          </>
        )}
      </div>

      {/* Modal Tambah / Ubah Program */}
      <Dialog
        open={modal?.type === 'createProgram' || modal?.type === 'editProgram'}
        onOpenChange={(open) => {
          if (!open) closeModal();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {modal?.type === 'editProgram' ? 'Ubah Program' : 'Tambah Program Baru'}
            </DialogTitle>
            <DialogDescription>
              Program menjadi tingkat tertinggi dalam katalog belajar dan akses multi-program murid.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmitProgram} className="mt-4 space-y-4" noValidate>
            {modalError ? <FeedbackBanner variant="error" message={modalError} /> : null}

            <div className="space-y-1.5">
              <label htmlFor="program-name" className="block text-sm font-medium text-text-primary">
                Nama Program <span className="text-red-600">*</span>
              </label>
              <Input
                id="program-name"
                value={programName}
                onChange={(e) => setProgramName(e.target.value)}
                placeholder="Contoh: SMA, Bahasa Inggris, IELTS"
                hasError={Boolean(fieldErrors.name)}
              />
              {fieldErrors.name ? (
                <p className="text-xs text-red-700">{fieldErrors.name}</p>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="program-slug" className="block text-sm font-medium text-text-primary">
                  Slug (Opsional)
                </label>
                <Input
                  id="program-slug"
                  value={programSlug}
                  onChange={(e) => setProgramSlug(e.target.value)}
                  placeholder="otomatis dari nama"
                  hasError={Boolean(fieldErrors.slug)}
                />
                {fieldErrors.slug ? (
                  <p className="text-xs text-red-700">{fieldErrors.slug}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="program-order" className="block text-sm font-medium text-text-primary">
                  Urutan Tampilan
                </label>
                <Input
                  id="program-order"
                  type="number"
                  min={0}
                  value={programOrder}
                  onChange={(e) => setProgramOrder(e.target.value)}
                  hasError={Boolean(fieldErrors.displayOrder)}
                />
                {fieldErrors.displayOrder ? (
                  <p className="text-xs text-red-700">{fieldErrors.displayOrder}</p>
                ) : null}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="program-desc" className="block text-sm font-medium text-text-primary">
                Deskripsi Singkat (Opsional)
              </label>
              <textarea
                id="program-desc"
                rows={3}
                value={programDesc}
                onChange={(e) => setProgramDesc(e.target.value)}
                placeholder="Deskripsi program belajar Edunexa..."
                className="flex w-full rounded-control border border-border bg-surface px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={closeModal} disabled={submitting}>
                Batal
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Menyimpan...' : 'Simpan Program'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Konfirmasi Hapus Program */}
      <Dialog
        open={modal?.type === 'deleteProgram'}
        onOpenChange={(open) => {
          if (!open) closeModal();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Program?</DialogTitle>
            <DialogDescription>
              Anda akan menghapus Program{' '}
              <strong className="text-text-primary">
                {modal?.type === 'deleteProgram' ? modal.program.name : ''}
              </strong>
              . Tindakan ini tidak dapat dibatalkan.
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
              type="button"
              variant="destructive"
              onClick={handleDeleteProgram}
              disabled={submitting}
            >
              {submitting ? 'Menghapus...' : 'Ya, Hapus Program'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Tambah / Ubah Mata Pelajaran */}
      <Dialog
        open={modal?.type === 'createSubject' || modal?.type === 'editSubject'}
        onOpenChange={(open) => {
          if (!open) closeModal();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {modal?.type === 'editSubject'
                ? 'Ubah Mata Pelajaran'
                : 'Tambah Mata Pelajaran Baru'}
            </DialogTitle>
            <DialogDescription>
              Mata pelajaran/kategori mengelompokkan Bab/Topik di dalam sebuah Program.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmitSubject} className="mt-4 space-y-4" noValidate>
            {modalError ? <FeedbackBanner variant="error" message={modalError} /> : null}

            <div className="space-y-1.5">
              <label
                htmlFor="subject-program"
                className="block text-sm font-medium text-text-primary"
              >
                Program <span className="text-red-600">*</span>
              </label>
              <select
                id="subject-program"
                value={subjectProgramId}
                onChange={(e) => setSubjectProgramId(e.target.value)}
                className={cn(
                  'flex h-11 w-full rounded-control border bg-surface px-3.5 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
                  fieldErrors.programId ? 'border-red-500' : 'border-border',
                )}
              >
                <option value="">-- Pilih Program --</option>
                {programs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              {fieldErrors.programId ? (
                <p className="text-xs text-red-700">{fieldErrors.programId}</p>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor="subject-name"
                  className="block text-sm font-medium text-text-primary"
                >
                  Nama Mata Pelajaran <span className="text-red-600">*</span>
                </label>
                <Input
                  id="subject-name"
                  value={subjectName}
                  onChange={(e) => setSubjectName(e.target.value)}
                  placeholder="Contoh: Matematika Wajib, IELTS Reading"
                  hasError={Boolean(fieldErrors.name)}
                />
                {fieldErrors.name ? (
                  <p className="text-xs text-red-700">{fieldErrors.name}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="subject-order"
                  className="block text-sm font-medium text-text-primary"
                >
                  Urutan
                </label>
                <Input
                  id="subject-order"
                  type="number"
                  min={0}
                  value={subjectOrder}
                  onChange={(e) => setSubjectOrder(e.target.value)}
                  placeholder="Otomatis"
                  hasError={Boolean(fieldErrors.displayOrder)}
                />
                {fieldErrors.displayOrder ? (
                  <p className="text-xs text-red-700">{fieldErrors.displayOrder}</p>
                ) : null}
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="subject-desc"
                className="block text-sm font-medium text-text-primary"
              >
                Deskripsi Singkat (Opsional)
              </label>
              <textarea
                id="subject-desc"
                rows={3}
                value={subjectDesc}
                onChange={(e) => setSubjectDesc(e.target.value)}
                placeholder="Ringkasan cakupan mata pelajaran..."
                className="flex w-full rounded-control border border-border bg-surface px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={closeModal} disabled={submitting}>
                Batal
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Menyimpan...' : 'Simpan Mata Pelajaran'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Konfirmasi Hapus Mata Pelajaran */}
      <Dialog
        open={modal?.type === 'deleteSubject'}
        onOpenChange={(open) => {
          if (!open) closeModal();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Mata Pelajaran?</DialogTitle>
            <DialogDescription>
              Anda akan menghapus Mata Pelajaran{' '}
              <strong className="text-text-primary">
                {modal?.type === 'deleteSubject' ? modal.subject.name : ''}
              </strong>
              . Tindakan ini tidak dapat dibatalkan.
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
              type="button"
              variant="destructive"
              onClick={handleDeleteSubject}
              disabled={submitting}
            >
              {submitting ? 'Menghapus...' : 'Ya, Hapus Mata Pelajaran'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </BackofficeLayout>
  );
}
