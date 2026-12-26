import * as React from 'react';
import {
  BookOpenText,
  Filter,
  Image as ImageIcon,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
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
import {
  catalogApi,
  type CatalogProgram,
  type CatalogSubject,
  type CatalogTopic,
} from '@/lib/catalog-api';
import { OWNERSHIP_TOOLTIP, quizApi, type QuizQuestion } from '@/lib/quiz-api';

/**
 * WEB-06 — Daftar Bank Soal (Admin & Tentor).
 * Ref: FR-024, BR-003, BR-006, AC-024.
 */
export function QuestionsPage() {
  const navigate = useNavigate();
  const location = useLocation();

  const [programs, setPrograms] = React.useState<CatalogProgram[]>([]);
  const [subjects, setSubjects] = React.useState<CatalogSubject[]>([]);
  const [topics, setTopics] = React.useState<CatalogTopic[]>([]);
  const [questions, setQuestions] = React.useState<QuizQuestion[]>([]);

  const [filterProgramId, setFilterProgramId] = React.useState('');
  const [filterSubjectId, setFilterSubjectId] = React.useState('');
  const [filterTopicId, setFilterTopicId] = React.useState('');
  const [filterCreator, setFilterCreator] = React.useState<'' | 'me'>('');
  const [searchInput, setSearchInput] = React.useState('');
  const [debouncedSearch, setDebouncedSearch] = React.useState('');

  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(() => {
    const state = location.state as { feedbackMessage?: string } | null;
    return state?.feedbackMessage
      ? { variant: 'success', message: state.feedbackMessage }
      : null;
  });

  const [deleteTarget, setDeleteTarget] = React.useState<QuizQuestion | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  // Bersihkan state navigasi setelah pesan dibaca
  React.useEffect(() => {
    if ((location.state as { feedbackMessage?: string } | null)?.feedbackMessage) {
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.pathname, location.state, navigate]);

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  React.useEffect(() => {
    Promise.all([catalogApi.listPrograms(), catalogApi.listSubjects(), catalogApi.listTopics()])
      .then(([progs, subjs, tops]) => {
        setPrograms(progs);
        setSubjects(subjs);
        setTopics(tops);
      })
      .catch(() => {
        // Error ditangani pada loadQuestions
      });
  }, []);

  const loadQuestions = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await quizApi.listQuestions({
        programId: filterProgramId || undefined,
        subjectId: filterSubjectId || undefined,
        topicId: filterTopicId || undefined,
        createdBy: filterCreator || undefined,
        search: debouncedSearch || undefined,
      });
      setQuestions(data);
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [filterProgramId, filterSubjectId, filterTopicId, filterCreator, debouncedSearch]);

  React.useEffect(() => {
    void loadQuestions();
  }, [loadQuestions]);

  const filteredSubjects = React.useMemo(() => {
    if (!filterProgramId) return subjects;
    return subjects.filter((s) => s.programId === filterProgramId);
  }, [subjects, filterProgramId]);

  const filteredTopics = React.useMemo(() => {
    return topics.filter((t) => {
      if (filterSubjectId) return t.subjectId === filterSubjectId;
      if (filterProgramId) return t.subject.programId === filterProgramId;
      return true;
    });
  }, [topics, filterProgramId, filterSubjectId]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await quizApi.deleteQuestion(deleteTarget.id);
      setDeleteTarget(null);
      setFeedback({ variant: 'success', message: res.message });
      await loadQuestions();
    } catch (err) {
      setFeedback({ variant: 'error', message: parseApiError(err).message });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const hasActiveFilter = Boolean(
    filterProgramId || filterSubjectId || filterTopicId || filterCreator || searchInput.trim(),
  );

  const columns: SoftCardTableColumn<QuizQuestion>[] = [
    {
      key: 'question',
      header: 'Butir Soal',
      className: 'min-w-[320px] max-w-[460px]',
      render: (row) => (
        <div className="space-y-1.5">
          <p className="line-clamp-2 text-sm font-medium text-text-primary">{row.questionText}</p>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-text-secondary">
            <span className="rounded-full bg-brand-50 px-2 py-0.5 font-semibold text-brand-500">
              {row.optionCount} Opsi • Kunci {row.correctOption}
            </span>
            {row.passageText ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                <BookOpenText className="h-3 w-3" aria-hidden="true" />
                Bacaan
              </span>
            ) : null}
            {row.questionImagePath || row.explanationImagePath ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-accent-blueBg px-2 py-0.5 font-medium text-accent-blueIcon">
                <ImageIcon className="h-3 w-3" aria-hidden="true" />
                Gambar
              </span>
            ) : null}
          </div>
        </div>
      ),
    },
    {
      key: 'topic',
      header: 'Tag Topik & Kurikulum',
      className: 'min-w-[210px]',
      render: (row) => (
        <div className="space-y-0.5">
          <p className="text-sm font-semibold text-text-primary">{row.topic.title}</p>
          <p className="text-xs text-text-secondary">
            {row.topic.subject.program.name} • {row.topic.subject.name}
          </p>
        </div>
      ),
    },
    {
      key: 'creator',
      header: 'Pembuat & Penggunaan',
      className: 'min-w-[180px]',
      render: (row) => (
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm font-medium text-text-primary">{row.createdBy.fullName}</span>
            {row.isOwnedByMe ? (
              <StatusBadge variant="success" label="Milik Anda" className="px-2 py-0.5 text-[11px]" />
            ) : null}
          </div>
          <p className="text-xs text-text-muted">
            Dipakai di {row.linkedPackageCount} paket latihan
          </p>
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      className: 'w-[180px] text-right',
      render: (row) => (
        <div className="flex items-center justify-end gap-2">
          {row.canEdit ? (
            <Button asChild variant="outline" size="sm">
              <Link to={`/questions/${row.id}/edit`}>
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                Ubah
              </Link>
            </Button>
          ) : (
            <span title={OWNERSHIP_TOOLTIP} className="inline-block">
              <Button variant="outline" size="sm" disabled aria-label="Ubah soal dinonaktifkan">
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                Ubah
              </Button>
            </span>
          )}

          {row.canDelete ? (
            <Button
              variant="outline"
              size="sm"
              className="text-red-700 hover:bg-red-50 hover:text-red-800"
              onClick={() => setDeleteTarget(row)}
              aria-label={`Hapus soal ${row.topic.title}`}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Hapus
            </Button>
          ) : (
            <span title={OWNERSHIP_TOOLTIP} className="inline-block">
              <Button variant="outline" size="sm" disabled aria-label="Hapus soal dinonaktifkan">
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Hapus
              </Button>
            </span>
          )}
        </div>
      ),
    },
  ];

  return (
    <BackofficeLayout
      title="Bank Soal"
      subtitle="Kelola butir soal pilihan ganda bertag topik wajib (WEB-06)"
      actions={
        <div className="flex items-center gap-2.5">
          <Button variant="outline" size="sm" onClick={loadQuestions} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Muat Ulang
          </Button>
          <Button asChild size="pill">
            <Link to="/questions/new">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Buat Soal Baru
            </Link>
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

        {/* Filter Bar */}
        <Card>
          <CardContent className="p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-text-secondary">
                <Filter className="h-3.5 w-3.5" aria-hidden="true" />
                Filter Bank Soal
              </div>
              {hasActiveFilter ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setFilterProgramId('');
                    setFilterSubjectId('');
                    setFilterTopicId('');
                    setFilterCreator('');
                    setSearchInput('');
                  }}
                >
                  Reset Filter
                </Button>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
              <div>
                <label htmlFor="filter-q-program" className="mb-1 block text-xs font-medium text-text-secondary">
                  Program
                </label>
                <select
                  id="filter-q-program"
                  value={filterProgramId}
                  onChange={(e) => {
                    setFilterProgramId(e.target.value);
                    setFilterSubjectId('');
                    setFilterTopicId('');
                  }}
                  className="h-10 w-full rounded-control border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                >
                  <option value="">Semua Program</option>
                  {programs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="filter-q-subject" className="mb-1 block text-xs font-medium text-text-secondary">
                  Mata Pelajaran
                </label>
                <select
                  id="filter-q-subject"
                  value={filterSubjectId}
                  onChange={(e) => {
                    setFilterSubjectId(e.target.value);
                    setFilterTopicId('');
                  }}
                  className="h-10 w-full rounded-control border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                >
                  <option value="">Semua Mapel</option>
                  {filteredSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.program.name})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="filter-q-topic" className="mb-1 block text-xs font-medium text-text-secondary">
                  Bab / Topik
                </label>
                <select
                  id="filter-q-topic"
                  value={filterTopicId}
                  onChange={(e) => setFilterTopicId(e.target.value)}
                  className="h-10 w-full rounded-control border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                >
                  <option value="">Semua Topik</option>
                  {filteredTopics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="filter-q-creator" className="mb-1 block text-xs font-medium text-text-secondary">
                  Pembuat
                </label>
                <select
                  id="filter-q-creator"
                  value={filterCreator}
                  onChange={(e) => setFilterCreator(e.target.value as '' | 'me')}
                  className="h-10 w-full rounded-control border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                >
                  <option value="">Semua Pembuat</option>
                  <option value="me">Soal Milik Anda</option>
                </select>
              </div>

              <div>
                <label htmlFor="filter-q-search" className="mb-1 block text-xs font-medium text-text-secondary">
                  Cari Teks Soal
                </label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
                    aria-hidden="true"
                  />
                  <Input
                    id="filter-q-search"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Kata kunci soal atau topik..."
                    className="pl-9"
                  />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <SoftCardTable
          columns={columns}
          data={questions}
          rowKey={(row) => row.id}
          loading={loading}
          error={error}
          onRetry={loadQuestions}
          emptyTitle={hasActiveFilter ? 'Tidak ada soal yang sesuai filter' : 'Belum ada butir soal'}
          emptyDescription={
            hasActiveFilter
              ? 'Coba ubah atau reset filter Program, Mapel, Topik, atau kata kunci.'
              : 'Tambahkan butir soal bertag topik pertama untuk mulai menyusun Paket Latihan.'
          }
          emptyAction={
            <Button asChild size="pill">
              <Link to="/questions/new">
                <Plus className="h-4 w-4" aria-hidden="true" />
                Buat Soal Baru
              </Link>
            </Button>
          }
        />
      </div>

      {/* Modal Konfirmasi Hapus (Soft Delete) */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Butir Soal?</DialogTitle>
            <DialogDescription>
              Soal akan diarsipkan (*soft delete*) sehingga riwayat evaluasi murid yang sudah
              selesai tetap utuh.
            </DialogDescription>
          </DialogHeader>
          {deleteTarget ? (
            <div className="space-y-2 rounded-control border border-border bg-canvas p-3 text-sm">
              <p className="line-clamp-3 font-medium text-text-primary">{deleteTarget.questionText}</p>
              <p className="text-xs text-text-secondary">
                Topik: <strong className="text-text-primary">{deleteTarget.topic.title}</strong>
              </p>
              {deleteTarget.linkedPackageCount > 0 ? (
                <p className="rounded-md bg-status-warningBg px-2.5 py-1.5 text-xs font-medium text-status-warningText">
                  Soal ini sedang terpasang di {deleteTarget.linkedPackageCount} paket latihan dan
                  akan dilepas otomatis. Paket Terbit yang menjadi 0 soal akan dikembalikan ke Draf.
                </p>
              ) : null}
            </div>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              Batal
            </Button>
            <Button variant="destructive" onClick={handleConfirmDelete} disabled={deleting}>
              {deleting ? 'Menghapus...' : 'Ya, Hapus Soal'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </BackofficeLayout>
  );
}
