import * as React from 'react';
import {
  AlertTriangle,
  Clock,
  Filter,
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
import { catalogApi, type CatalogProgram, type ContentStatus } from '@/lib/catalog-api';
import { OWNERSHIP_TOOLTIP, quizApi, type QuizPackageSummary } from '@/lib/quiz-api';

/**
 * WEB-08 — Daftar Paket Latihan (Admin & Tentor).
 * Ref: FR-025, BR-003, BR-006, BR-007, AC-025.
 */
export function QuizPackagesPage() {
  const navigate = useNavigate();
  const location = useLocation();

  const [programs, setPrograms] = React.useState<CatalogProgram[]>([]);
  const [packages, setPackages] = React.useState<QuizPackageSummary[]>([]);

  const [filterProgramId, setFilterProgramId] = React.useState('');
  const [filterStatus, setFilterStatus] = React.useState<'' | ContentStatus>('');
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

  const [deleteTarget, setDeleteTarget] = React.useState<QuizPackageSummary | null>(null);
  const [deleting, setDeleting] = React.useState(false);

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
    catalogApi
      .listPrograms()
      .then(setPrograms)
      .catch(() => {
        // Ditangani oleh loadPackages
      });
  }, []);

  const loadPackages = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await quizApi.listQuizPackages({
        programId: filterProgramId || undefined,
        status: filterStatus || undefined,
        createdBy: filterCreator || undefined,
        search: debouncedSearch || undefined,
      });
      setPackages(data);
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [filterProgramId, filterStatus, filterCreator, debouncedSearch]);

  React.useEffect(() => {
    void loadPackages();
  }, [loadPackages]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await quizApi.deleteQuizPackage(deleteTarget.id);
      setDeleteTarget(null);
      setFeedback({ variant: 'success', message: res.message });
      await loadPackages();
    } catch (err) {
      setFeedback({ variant: 'error', message: parseApiError(err).message });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const hasActiveFilter = Boolean(
    filterProgramId || filterStatus || filterCreator || searchInput.trim(),
  );

  const columns: SoftCardTableColumn<QuizPackageSummary>[] = [
    {
      key: 'title',
      header: 'Paket Latihan',
      className: 'min-w-[260px]',
      render: (row) => (
        <div className="space-y-1">
          <p className="text-sm font-semibold text-text-primary">{row.title}</p>
          {row.description ? (
            <p className="line-clamp-1 text-xs text-text-secondary">{row.description}</p>
          ) : null}
          {row.topicSummary.length > 0 ? (
            <p className="text-[11px] text-text-muted">
              Mencakup {row.topicSummary.length} topik:{' '}
              {row.topicSummary
                .slice(0, 2)
                .map((t) => t.topicTitle)
                .join(', ')}
              {row.topicSummary.length > 2 ? ` +${row.topicSummary.length - 2} lainnya` : ''}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'program',
      header: 'Program',
      className: 'w-[130px]',
      render: (row) => (
        <span className="inline-flex rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-500">
          {row.program.name}
        </span>
      ),
    },
    {
      key: 'questionCount',
      header: 'Jumlah Soal',
      className: 'w-[130px]',
      render: (row) =>
        row.questionCount === 0 ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-status-warningBg px-2.5 py-1 text-xs font-semibold text-status-warningText">
            <AlertTriangle className="h-3.5 w-3.5 text-status-warningIcon" aria-hidden="true" />
            0 Soal
          </span>
        ) : (
          <span className="text-sm font-semibold text-text-primary">{row.questionCount} Soal</span>
        ),
    },
    {
      key: 'timer',
      header: 'Timer',
      className: 'w-[140px]',
      render: (row) => (
        <span className="inline-flex items-center gap-1.5 text-sm text-text-secondary">
          <Clock className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
          {row.durationMinutes ? `${row.durationMinutes} Menit` : 'Tanpa Timer'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      className: 'w-[120px]',
      render: (row) => (
        <StatusBadge
          variant={row.status === 'PUBLISHED' ? 'success' : 'neutral'}
          label={row.status === 'PUBLISHED' ? 'Terbit' : 'Draf'}
        />
      ),
    },
    {
      key: 'creator',
      header: 'Pembuat',
      className: 'min-w-[160px]',
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-sm font-medium text-text-primary">{row.createdBy.fullName}</span>
          {row.isOwnedByMe ? (
            <StatusBadge variant="success" label="Milik Anda" className="px-2 py-0.5 text-[11px]" />
          ) : null}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      className: 'w-[190px] text-right',
      render: (row) => (
        <div className="flex items-center justify-end gap-2">
          {row.canEdit ? (
            <Button asChild variant="outline" size="sm">
              <Link to={`/quiz-packages/${row.id}/edit`}>
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                Susun / Ubah
              </Link>
            </Button>
          ) : (
            <span title={OWNERSHIP_TOOLTIP} className="inline-block">
              <Button variant="outline" size="sm" disabled aria-label="Ubah paket dinonaktifkan">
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
              aria-label={`Hapus paket ${row.title}`}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Hapus
            </Button>
          ) : (
            <span title={OWNERSHIP_TOOLTIP} className="inline-block">
              <Button variant="outline" size="sm" disabled aria-label="Hapus paket dinonaktifkan">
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
      title="Paket Latihan"
      subtitle="Susun paket kuis per Program, atur timer opsional, dan terbitkan ke murid (WEB-08)"
      actions={
        <div className="flex items-center gap-2.5">
          <Button variant="outline" size="sm" onClick={loadPackages} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Muat Ulang
          </Button>
          <Button asChild size="pill">
            <Link to="/quiz-packages/new">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Buat Paket Baru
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

        <Card>
          <CardContent className="p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-text-secondary">
                <Filter className="h-3.5 w-3.5" aria-hidden="true" />
                Filter Paket Latihan
              </div>
              {hasActiveFilter ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setFilterProgramId('');
                    setFilterStatus('');
                    setFilterCreator('');
                    setSearchInput('');
                  }}
                >
                  Reset Filter
                </Button>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
              <div>
                <label
                  htmlFor="filter-pkg-program"
                  className="mb-1 block text-xs font-medium text-text-secondary"
                >
                  Program
                </label>
                <select
                  id="filter-pkg-program"
                  value={filterProgramId}
                  onChange={(e) => setFilterProgramId(e.target.value)}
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
                <label
                  htmlFor="filter-pkg-status"
                  className="mb-1 block text-xs font-medium text-text-secondary"
                >
                  Status Publikasi
                </label>
                <select
                  id="filter-pkg-status"
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value as '' | ContentStatus)}
                  className="h-10 w-full rounded-control border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                >
                  <option value="">Semua Status</option>
                  <option value="PUBLISHED">Terbit</option>
                  <option value="DRAFT">Draf</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="filter-pkg-creator"
                  className="mb-1 block text-xs font-medium text-text-secondary"
                >
                  Pembuat
                </label>
                <select
                  id="filter-pkg-creator"
                  value={filterCreator}
                  onChange={(e) => setFilterCreator(e.target.value as '' | 'me')}
                  className="h-10 w-full rounded-control border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                >
                  <option value="">Semua Pembuat</option>
                  <option value="me">Paket Milik Anda</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="filter-pkg-search"
                  className="mb-1 block text-xs font-medium text-text-secondary"
                >
                  Cari Judul Paket
                </label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
                    aria-hidden="true"
                  />
                  <Input
                    id="filter-pkg-search"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Cari judul paket..."
                    className="pl-9"
                  />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <SoftCardTable
          columns={columns}
          data={packages}
          rowKey={(row) => row.id}
          loading={loading}
          error={error}
          onRetry={loadPackages}
          emptyTitle={hasActiveFilter ? 'Tidak ada paket yang sesuai filter' : 'Belum ada paket latihan'}
          emptyDescription={
            hasActiveFilter
              ? 'Coba ubah atau reset filter Program, Status, atau kata kunci.'
              : 'Susun paket latihan pertama dari Bank Soal agar murid dapat berlatih dan menerima Smart Remediation.'
          }
          emptyAction={
            <Button asChild size="pill">
              <Link to="/quiz-packages/new">
                <Plus className="h-4 w-4" aria-hidden="true" />
                Buat Paket Baru
              </Link>
            </Button>
          }
        />
      </div>

      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Paket Latihan?</DialogTitle>
            <DialogDescription>
              Paket akan diarsipkan (*soft delete*) dan ditarik dari daftar murid, sementara
              riwayat percobaan yang sudah selesai tetap dapat dilihat oleh murid.
            </DialogDescription>
          </DialogHeader>
          {deleteTarget ? (
            <div className="rounded-control border border-border bg-canvas p-3 text-sm">
              <p className="font-semibold text-text-primary">{deleteTarget.title}</p>
              <p className="mt-0.5 text-xs text-text-secondary">
                Program {deleteTarget.program.name} • {deleteTarget.questionCount} soal
              </p>
            </div>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              Batal
            </Button>
            <Button variant="destructive" onClick={handleConfirmDelete} disabled={deleting}>
              {deleting ? 'Menghapus...' : 'Ya, Hapus Paket'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </BackofficeLayout>
  );
}
