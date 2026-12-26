import * as React from 'react';
import {
  FileQuestion,
  FileText,
  Filter,
  Pencil,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Video,
} from 'lucide-react';
import { ErrorState } from '@/components/shared/error-state';
import { FeedbackBanner } from '@/components/shared/feedback-banner';
import { SoftCardTable, type SoftCardTableColumn } from '@/components/shared/soft-card-table';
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
import {
  catalogApi,
  type CatalogProgram,
  type CatalogSubject,
  type CatalogTopic,
} from '@/lib/catalog-api';
import { cn } from '@/lib/utils';

type ActiveModal =
  | { type: 'create' }
  | { type: 'edit'; topic: CatalogTopic }
  | { type: 'delete'; topic: CatalogTopic }
  | null;

const OWNERSHIP_TOOLTIP = 'Hanya pembuat atau Admin yang dapat mengubah/menghapus';

/**
 * WEB-04 — Manajemen Bab/Topik (Admin & Tentor).
 * Ref: FR-022, BR-003, BR-005, AC-022.
 */
export function TopicsPage() {
  const [programs, setPrograms] = React.useState<CatalogProgram[]>([]);
  const [subjects, setSubjects] = React.useState<CatalogSubject[]>([]);
  const [topics, setTopics] = React.useState<CatalogTopic[]>([]);

  const [filterProgramId, setFilterProgramId] = React.useState('');
  const [filterSubjectId, setFilterSubjectId] = React.useState('');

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
  const [formProgramId, setFormProgramId] = React.useState('');
  const [formSubjectId, setFormSubjectId] = React.useState('');
  const [formTitle, setFormTitle] = React.useState('');
  const [formDesc, setFormDesc] = React.useState('');
  const [formOrder, setFormOrder] = React.useState('');

  const loadReferenceData = React.useCallback(async () => {
    const [progs, subjs] = await Promise.all([
      catalogApi.listPrograms(),
      catalogApi.listSubjects(),
    ]);
    setPrograms(progs);
    setSubjects(subjs);
  }, []);

  const loadTopics = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const items = await catalogApi.listTopics({
        programId: filterProgramId || undefined,
        subjectId: filterSubjectId || undefined,
      });
      setTopics(items);
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [filterProgramId, filterSubjectId]);

  React.useEffect(() => {
    void loadReferenceData().catch(() => {
      // Ditangani oleh loadTopics jika API bermasalah
    });
  }, [loadReferenceData]);

  React.useEffect(() => {
    void loadTopics();
  }, [loadTopics]);

  const filterSubjects = React.useMemo(() => {
    if (!filterProgramId) return subjects;
    return subjects.filter((s) => s.programId === filterProgramId);
  }, [subjects, filterProgramId]);

  const formSubjects = React.useMemo(() => {
    if (!formProgramId) return subjects;
    return subjects.filter((s) => s.programId === formProgramId);
  }, [subjects, formProgramId]);

  const handleFilterProgramChange = (nextProgramId: string) => {
    setFilterProgramId(nextProgramId);
    setFilterSubjectId('');
  };

  const openModal = (next: ActiveModal) => {
    setModalError(null);
    setFieldErrors({});
    if (next?.type === 'create') {
      const defaultProgramId = filterProgramId || subjects[0]?.programId || '';
      const matchingSubjects = defaultProgramId
        ? subjects.filter((s) => s.programId === defaultProgramId)
        : subjects;
      setFormProgramId(defaultProgramId);
      setFormSubjectId(filterSubjectId || matchingSubjects[0]?.id || '');
      setFormTitle('');
      setFormDesc('');
      setFormOrder('');
    } else if (next?.type === 'edit') {
      setFormProgramId(next.topic.subject.programId);
      setFormSubjectId(next.topic.subjectId);
      setFormTitle(next.topic.title);
      setFormDesc(next.topic.description ?? '');
      setFormOrder(String(next.topic.displayOrder));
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
    setModalError(null);
    setFieldErrors({});

    const nextErrors: Record<string, string> = {};
    if (!formSubjectId) {
      nextErrors.subjectId = 'Mata pelajaran wajib dipilih.';
    }
    if (!formTitle.trim()) {
      nextErrors.title = 'Judul bab/topik wajib diisi.';
    }
    if (formOrder.trim() !== '' && (!Number.isInteger(Number(formOrder)) || Number(formOrder) < 0)) {
      nextErrors.displayOrder = 'Urutan tampilan harus bilangan bulat minimal 0.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        subjectId: formSubjectId,
        title: formTitle.trim(),
        description: formDesc.trim(),
        ...(formOrder.trim() !== '' ? { displayOrder: Number(formOrder) } : {}),
      };

      const res =
        modal?.type === 'edit'
          ? await catalogApi.updateTopic(modal.topic.id, payload)
          : await catalogApi.createTopic(payload);

      setFeedback({ variant: 'success', message: res.message });
      setModal(null);
      await loadTopics();
    } catch (err) {
      const parsed = parseApiError(err);
      setModalError(parsed.message);
      setFieldErrors(parsed.fieldErrors);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (modal?.type !== 'delete') return;
    setSubmitting(true);
    setModalError(null);
    try {
      const res = await catalogApi.deleteTopic(modal.topic.id);
      setFeedback({ variant: 'success', message: res.message });
      setModal(null);
      await loadTopics();
    } catch (err) {
      setModalError(parseApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  const columns: SoftCardTableColumn<CatalogTopic>[] = [
    {
      key: 'title',
      header: 'Bab / Topik',
      render: (topic) => (
        <div className="min-w-[220px]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-text-primary">{topic.title}</span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-text-muted">
              #{topic.displayOrder}
            </span>
          </div>
          {topic.description ? (
            <p className="mt-0.5 line-clamp-1 text-xs text-text-muted">{topic.description}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'hierarchy',
      header: 'Program & Mapel',
      render: (topic) => (
        <div className="space-y-1">
          <span className="inline-flex rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-500">
            {topic.subject.program.name}
          </span>
          <p className="text-xs font-medium text-text-secondary">{topic.subject.name}</p>
        </div>
      ),
    },
    {
      key: 'counts',
      header: 'Materi & Soal Terhubung',
      render: (topic) => (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="inline-flex items-center gap-1 rounded-full bg-accent-blueBg px-2.5 py-0.5 font-medium text-accent-blueIcon">
            <Video className="h-3 w-3" aria-hidden="true" />
            {topic.counts.videos} Video
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-accent-pinkBg px-2.5 py-0.5 font-medium text-accent-pinkIcon">
            <FileText className="h-3 w-3" aria-hidden="true" />
            {topic.counts.pdfModules} PDF
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-accent-purpleBg px-2.5 py-0.5 font-medium text-accent-purpleIcon">
            <FileQuestion className="h-3 w-3" aria-hidden="true" />
            {topic.counts.questions} Soal
          </span>
        </div>
      ),
    },
    {
      key: 'creator',
      header: 'Pembuat',
      render: (topic) => (
        <div className="space-y-1">
          <p className="text-xs font-medium text-text-primary">{topic.createdBy.fullName}</p>
          <div className="flex items-center gap-1.5">
            {topic.isOwnedByMe ? (
              <span className="inline-flex rounded-full bg-status-successBg px-2 py-0.5 text-[11px] font-semibold text-status-successText">
                Milik Anda
              </span>
            ) : (
              <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-text-muted">
                {topic.createdBy.role === 'ADMIN' ? 'Admin' : 'Tentor'}
              </span>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      className: 'text-right',
      render: (topic) => (
        <div className="flex items-center justify-end gap-2">
          <span
            className="inline-flex"
            title={topic.canEdit ? 'Ubah bab/topik' : OWNERSHIP_TOOLTIP}
          >
            <Button
              variant="outline"
              size="sm"
              disabled={!topic.canEdit}
              className={cn(!topic.canEdit && 'cursor-not-allowed opacity-50')}
              onClick={() => openModal({ type: 'edit', topic })}
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Ubah
            </Button>
          </span>

          <span
            className="inline-flex"
            title={
              topic.canDelete
                ? 'Hapus bab/topik'
                : (topic.deleteBlockedReason ?? OWNERSHIP_TOOLTIP)
            }
          >
            <Button
              variant="outline"
              size="sm"
              disabled={!topic.canDelete}
              className={cn(
                'text-red-700 hover:bg-red-50 hover:text-red-800',
                !topic.canDelete && 'cursor-not-allowed opacity-50',
              )}
              onClick={() => openModal({ type: 'delete', topic })}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Hapus
            </Button>
          </span>
        </div>
      ),
    },
  ];

  return (
    <BackofficeLayout
      title="Manajemen Bab / Topik"
      subtitle="Kelola Bab/Topik sebagai poros pemetaan Video YouTube, Modul PDF, dan Bank Soal (WEB-04)"
      actions={
        <div className="flex items-center gap-2.5">
          <Button variant="outline" size="sm" onClick={loadTopics} disabled={loading}>
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} aria-hidden="true" />
            Muat Ulang
          </Button>
          <Button
            size="sm"
            onClick={() => openModal({ type: 'create' })}
            disabled={subjects.length === 0}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Tambah Bab / Topik
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        {feedback ? (
          <FeedbackBanner
            variant={feedback.variant}
            message={feedback.message}
            onDismiss={() => setFeedback(null)}
          />
        ) : null}

        {/* Info Proteksi Hapus Topik (BR-005) */}
        <Card className="border-amber-200 bg-amber-50/60 shadow-none">
          <CardContent className="flex items-start gap-3 p-4 text-xs text-amber-900">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            <p>
              <strong>Proteksi Integritas Topik:</strong> Bab/Topik yang masih memiliki minimal 1
              Video, 1 PDF, atau 1 Butir Soal terhubung tidak dapat dihapus oleh peran mana pun
              termasuk Admin. Tentor hanya dapat mengubah atau menghapus Topik yang dibuatnya
              sendiri.
            </p>
          </CardContent>
        </Card>

        {/* Filter Program & Mapel */}
        <Card>
          <CardContent className="flex flex-wrap items-end gap-4 p-4">
            <div className="flex items-center gap-2 self-center text-sm font-semibold text-text-primary">
              <Filter className="h-4 w-4 text-brand-500" aria-hidden="true" />
              Filter:
            </div>

            <div className="min-w-[200px] flex-1 space-y-1">
              <label htmlFor="filter-program" className="block text-xs font-medium text-text-secondary">
                Program
              </label>
              <select
                id="filter-program"
                value={filterProgramId}
                onChange={(e) => handleFilterProgramChange(e.target.value)}
                className="flex h-10 w-full rounded-control border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
              >
                <option value="">Semua Program</option>
                {programs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-[220px] flex-1 space-y-1">
              <label htmlFor="filter-subject" className="block text-xs font-medium text-text-secondary">
                Mata Pelajaran
              </label>
              <select
                id="filter-subject"
                value={filterSubjectId}
                onChange={(e) => setFilterSubjectId(e.target.value)}
                className="flex h-10 w-full rounded-control border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
              >
                <option value="">Semua Mata Pelajaran</option>
                {filterSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {filterProgramId ? s.name : `${s.program.name} — ${s.name}`}
                  </option>
                ))}
              </select>
            </div>

            {filterProgramId || filterSubjectId ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setFilterProgramId('');
                  setFilterSubjectId('');
                }}
              >
                Reset Filter
              </Button>
            ) : null}
          </CardContent>
        </Card>

        {error ? (
          <ErrorState
            title="Gagal memuat daftar Bab/Topik"
            message={error}
            onRetry={loadTopics}
          />
        ) : (
          <SoftCardTable
            columns={columns}
            data={topics}
            rowKey={(item) => item.id}
            loading={loading}
            emptyTitle="Belum ada Bab/Topik pada filter ini"
            emptyDescription={
              subjects.length === 0
                ? 'Belum ada Mata Pelajaran tersedia. Minta Admin membuat Mata Pelajaran terlebih dahulu.'
                : 'Tambahkan Bab/Topik baru agar Video YouTube, Modul PDF, dan Butir Soal dapat dipetakan.'
            }
            emptyAction={
              subjects.length > 0 ? (
                <Button size="sm" onClick={() => openModal({ type: 'create' })}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Tambah Bab / Topik
                </Button>
              ) : undefined
            }
          />
        )}
      </div>

      {/* Modal Tambah / Ubah Topik */}
      <Dialog
        open={modal?.type === 'create' || modal?.type === 'edit'}
        onOpenChange={(open) => {
          if (!open) closeModal();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {modal?.type === 'edit' ? 'Ubah Bab / Topik' : 'Tambah Bab / Topik Baru'}
            </DialogTitle>
            <DialogDescription>
              Urutan katalog menentukan urutan tampilan murid serta *tie-breaker* rekomendasi Smart
              Remediation.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
            {modalError ? <FeedbackBanner variant="error" message={modalError} /> : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="topic-program" className="block text-sm font-medium text-text-primary">
                  Program
                </label>
                <select
                  id="topic-program"
                  value={formProgramId}
                  onChange={(e) => {
                    const nextProg = e.target.value;
                    setFormProgramId(nextProg);
                    const nextSubjs = nextProg
                      ? subjects.filter((s) => s.programId === nextProg)
                      : subjects;
                    setFormSubjectId(nextSubjs[0]?.id ?? '');
                  }}
                  className="flex h-11 w-full rounded-control border border-border bg-surface px-3.5 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                >
                  <option value="">Semua Program</option>
                  {programs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="topic-subject" className="block text-sm font-medium text-text-primary">
                  Mata Pelajaran <span className="text-red-600">*</span>
                </label>
                <select
                  id="topic-subject"
                  value={formSubjectId}
                  onChange={(e) => setFormSubjectId(e.target.value)}
                  className={cn(
                    'flex h-11 w-full rounded-control border bg-surface px-3.5 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
                    fieldErrors.subjectId ? 'border-red-500' : 'border-border',
                  )}
                >
                  <option value="">-- Pilih Mata Pelajaran --</option>
                  {formSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {formProgramId ? s.name : `${s.program.name} — ${s.name}`}
                    </option>
                  ))}
                </select>
                {fieldErrors.subjectId ? (
                  <p className="text-xs text-red-700">{fieldErrors.subjectId}</p>
                ) : null}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="topic-title" className="block text-sm font-medium text-text-primary">
                  Judul Bab / Topik <span className="text-red-600">*</span>
                </label>
                <Input
                  id="topic-title"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Contoh: Persamaan Kuadrat, Skimming & Scanning"
                  hasError={Boolean(fieldErrors.title)}
                />
                {fieldErrors.title ? (
                  <p className="text-xs text-red-700">{fieldErrors.title}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="topic-order" className="block text-sm font-medium text-text-primary">
                  Urutan
                </label>
                <Input
                  id="topic-order"
                  type="number"
                  min={0}
                  value={formOrder}
                  onChange={(e) => setFormOrder(e.target.value)}
                  placeholder="Otomatis"
                  hasError={Boolean(fieldErrors.displayOrder)}
                />
                {fieldErrors.displayOrder ? (
                  <p className="text-xs text-red-700">{fieldErrors.displayOrder}</p>
                ) : null}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="topic-desc" className="block text-sm font-medium text-text-primary">
                Deskripsi Singkat (Opsional)
              </label>
              <textarea
                id="topic-desc"
                rows={3}
                value={formDesc}
                onChange={(e) => setFormDesc(e.target.value)}
                placeholder="Ringkasan capaian belajar topik ini..."
                className="flex w-full rounded-control border border-border bg-surface px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={closeModal} disabled={submitting}>
                Batal
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Menyimpan...' : 'Simpan Bab / Topik'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Konfirmasi Hapus Topik */}
      <Dialog
        open={modal?.type === 'delete'}
        onOpenChange={(open) => {
          if (!open) closeModal();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Bab / Topik?</DialogTitle>
            <DialogDescription>
              Anda akan menghapus topik{' '}
              <strong className="text-text-primary">
                {modal?.type === 'delete' ? modal.topic.title : ''}
              </strong>
              . Pastikan topik ini tidak sedang dibutuhkan untuk pemetaan materi.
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
              onClick={handleDelete}
              disabled={submitting}
            >
              {submitting ? 'Menghapus...' : 'Ya, Hapus Topik'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </BackofficeLayout>
  );
}
