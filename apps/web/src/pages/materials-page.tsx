import * as React from 'react';
import {
  Download,
  ExternalLink,
  Eye,
  FileText,
  Filter,
  Pencil,
  PlayCircle,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  Video,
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
import {
  SideDrawer,
  SideDrawerBody,
  SideDrawerContent,
  SideDrawerDescription,
  SideDrawerFooter,
  SideDrawerHeader,
  SideDrawerTitle,
} from '@/components/ui/side-drawer';
import { CardSkeleton } from '@/components/ui/skeleton';
import { BackofficeLayout } from '@/layouts/backoffice-layout';
import { parseApiError } from '@/lib/api-error';
import {
  catalogApi,
  extractYoutubeVideoIdClient,
  formatFileSize,
  validatePdfFileClient,
  type CatalogPdfModule,
  type CatalogProgram,
  type CatalogSubject,
  type CatalogTopic,
  type CatalogVideo,
  type ContentStatus,
} from '@/lib/catalog-api';
import { cn } from '@/lib/utils';

type MaterialTab = 'videos' | 'pdfs';

type ActiveDrawer =
  | { type: 'createVideo' }
  | { type: 'editVideo'; video: CatalogVideo }
  | { type: 'createPdf' }
  | { type: 'editPdf'; pdf: CatalogPdfModule }
  | null;

type ActiveDeleteDialog =
  | { type: 'video'; video: CatalogVideo }
  | { type: 'pdf'; pdf: CatalogPdfModule }
  | null;

const OWNERSHIP_TOOLTIP = 'Hanya pembuat atau Admin yang dapat mengubah/menghapus';

/**
 * WEB-05 — Manajemen Materi Video YouTube & Modul PDF (Admin & Tentor).
 * Ref: FR-023, BR-003, BR-004, BR-005, AC-023.
 */
export function MaterialsPage() {
  const [activeTab, setActiveTab] = React.useState<MaterialTab>('videos');

  const [programs, setPrograms] = React.useState<CatalogProgram[]>([]);
  const [subjects, setSubjects] = React.useState<CatalogSubject[]>([]);
  const [topics, setTopics] = React.useState<CatalogTopic[]>([]);

  const [videos, setVideos] = React.useState<CatalogVideo[]>([]);
  const [pdfs, setPdfs] = React.useState<CatalogPdfModule[]>([]);

  const [filterProgramId, setFilterProgramId] = React.useState('');
  const [filterSubjectId, setFilterSubjectId] = React.useState('');
  const [filterTopicId, setFilterTopicId] = React.useState('');
  const [filterStatus, setFilterStatus] = React.useState<'' | ContentStatus>('');

  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);

  const [drawer, setDrawer] = React.useState<ActiveDrawer>(null);
  const [deleteDialog, setDeleteDialog] = React.useState<ActiveDeleteDialog>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [drawerError, setDrawerError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const [busyPdfId, setBusyPdfId] = React.useState<string | null>(null);
  const [brokenThumbs, setBrokenThumbs] = React.useState<Record<string, boolean>>({});

  // Shared Form States (dipertahankan penuh saat validasi gagal — AC-023)
  const [formProgramId, setFormProgramId] = React.useState('');
  const [formSubjectId, setFormSubjectId] = React.useState('');
  const [formTopicId, setFormTopicId] = React.useState('');
  const [formTitle, setFormTitle] = React.useState('');
  const [formYoutubeUrl, setFormYoutubeUrl] = React.useState('');
  const [formStatus, setFormStatus] = React.useState<ContentStatus>('DRAFT');
  const [formOrder, setFormOrder] = React.useState('');
  const [formPdfFile, setFormPdfFile] = React.useState<File | null>(null);

  const loadReferences = React.useCallback(async () => {
    const [progs, subjs, tps] = await Promise.all([
      catalogApi.listPrograms(),
      catalogApi.listSubjects(),
      catalogApi.listTopics(),
    ]);
    setPrograms(progs);
    setSubjects(subjs);
    setTopics(tps);
  }, []);

  const loadMaterials = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {
        programId: filterProgramId || undefined,
        subjectId: filterSubjectId || undefined,
        topicId: filterTopicId || undefined,
        status: filterStatus || undefined,
      };
      const [vidList, pdfList] = await Promise.all([
        catalogApi.listVideos(params),
        catalogApi.listPdfs(params),
      ]);
      setVideos(vidList);
      setPdfs(pdfList);
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [filterProgramId, filterSubjectId, filterTopicId, filterStatus]);

  React.useEffect(() => {
    void loadReferences().catch(() => {
      // Ditangani oleh loadMaterials jika API bermasalah
    });
  }, [loadReferences]);

  React.useEffect(() => {
    void loadMaterials();
  }, [loadMaterials]);

  const filterSubjects = React.useMemo(() => {
    if (!filterProgramId) return subjects;
    return subjects.filter((s) => s.programId === filterProgramId);
  }, [subjects, filterProgramId]);

  const filterTopics = React.useMemo(() => {
    if (filterSubjectId) return topics.filter((t) => t.subjectId === filterSubjectId);
    if (filterProgramId) return topics.filter((t) => t.subject.programId === filterProgramId);
    return topics;
  }, [topics, filterProgramId, filterSubjectId]);

  const formSubjects = React.useMemo(() => {
    if (!formProgramId) return subjects;
    return subjects.filter((s) => s.programId === formProgramId);
  }, [subjects, formProgramId]);

  const formTopics = React.useMemo(() => {
    if (formSubjectId) return topics.filter((t) => t.subjectId === formSubjectId);
    if (formProgramId) return topics.filter((t) => t.subject.programId === formProgramId);
    return topics;
  }, [topics, formProgramId, formSubjectId]);

  const previewYoutubeId = React.useMemo(
    () => extractYoutubeVideoIdClient(formYoutubeUrl),
    [formYoutubeUrl],
  );

  const openDrawer = (next: ActiveDrawer) => {
    setDrawerError(null);
    setFieldErrors({});
    setFormPdfFile(null);

    if (next?.type === 'createVideo' || next?.type === 'createPdf') {
      setFormProgramId(filterProgramId);
      setFormSubjectId(filterSubjectId);
      setFormTopicId(filterTopicId || filterTopics[0]?.id || '');
      setFormTitle('');
      setFormYoutubeUrl('');
      setFormStatus('DRAFT');
      setFormOrder('');
    } else if (next?.type === 'editVideo') {
      setFormProgramId(next.video.topic.subject.programId);
      setFormSubjectId(next.video.topic.subjectId);
      setFormTopicId(next.video.topicId);
      setFormTitle(next.video.title);
      setFormYoutubeUrl(next.video.youtubeUrl);
      setFormStatus(next.video.status);
      setFormOrder(String(next.video.displayOrder));
    } else if (next?.type === 'editPdf') {
      setFormProgramId(next.pdf.topic.subject.programId);
      setFormSubjectId(next.pdf.topic.subjectId);
      setFormTopicId(next.pdf.topicId);
      setFormTitle(next.pdf.title);
      setFormStatus(next.pdf.status);
      setFormOrder(String(next.pdf.displayOrder));
    }
    setDrawer(next);
  };

  const closeDrawer = () => {
    if (submitting) return;
    setDrawer(null);
    setDrawerError(null);
    setFieldErrors({});
  };

  const handleSubmitVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    setDrawerError(null);
    setFieldErrors({});

    const nextErrors: Record<string, string> = {};
    if (!formTopicId) nextErrors.topicId = 'Bab/Topik wajib dipilih.';
    if (!formTitle.trim()) nextErrors.title = 'Judul video wajib diisi.';
    if (!formYoutubeUrl.trim()) {
      nextErrors.youtubeUrl = 'Tautan YouTube wajib diisi.';
    } else if (!extractYoutubeVideoIdClient(formYoutubeUrl)) {
      nextErrors.youtubeUrl =
        'Masukkan tautan video YouTube yang valid (contoh: https://www.youtube.com/watch?v=...).';
    }
    if (formOrder.trim() !== '' && (!Number.isInteger(Number(formOrder)) || Number(formOrder) < 0)) {
      nextErrors.displayOrder = 'Urutan tampilan harus bilangan bulat minimal 0.';
    }

    // AC-023: Pertahankan seluruh isian form saat validasi gagal
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        topicId: formTopicId,
        title: formTitle.trim(),
        youtubeUrl: formYoutubeUrl.trim(),
        status: formStatus,
        ...(formOrder.trim() !== '' ? { displayOrder: Number(formOrder) } : {}),
      };

      const res =
        drawer?.type === 'editVideo'
          ? await catalogApi.updateVideo(drawer.video.id, payload)
          : await catalogApi.createVideo(payload);

      setFeedback({ variant: 'success', message: res.message });
      setDrawer(null);
      await loadMaterials();
    } catch (err) {
      const parsed = parseApiError(err);
      setDrawerError(parsed.message);
      setFieldErrors(parsed.fieldErrors);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitPdf = async (e: React.FormEvent) => {
    e.preventDefault();
    setDrawerError(null);
    setFieldErrors({});

    const isCreate = drawer?.type === 'createPdf';
    const nextErrors: Record<string, string> = {};
    if (!formTopicId) nextErrors.topicId = 'Bab/Topik wajib dipilih.';
    if (!formTitle.trim()) nextErrors.title = 'Judul modul PDF wajib diisi.';
    if (isCreate || formPdfFile) {
      const fileErr = validatePdfFileClient(formPdfFile);
      if (fileErr) nextErrors.file = fileErr;
    }
    if (formOrder.trim() !== '' && (!Number.isInteger(Number(formOrder)) || Number(formOrder) < 0)) {
      nextErrors.displayOrder = 'Urutan tampilan harus bilangan bulat minimal 0.';
    }

    // AC-023: Pertahankan isian judul, topik, dan status saat file tidak valid
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    try {
      const res =
        drawer?.type === 'editPdf'
          ? await catalogApi.updatePdf(drawer.pdf.id, {
              topicId: formTopicId,
              title: formTitle.trim(),
              status: formStatus,
              ...(formOrder.trim() !== '' ? { displayOrder: Number(formOrder) } : {}),
              file: formPdfFile,
            })
          : await catalogApi.createPdf({
              topicId: formTopicId,
              title: formTitle.trim(),
              status: formStatus,
              ...(formOrder.trim() !== '' ? { displayOrder: Number(formOrder) } : {}),
              file: formPdfFile!,
            });

      setFeedback({ variant: 'success', message: res.message });
      setDrawer(null);
      await loadMaterials();
    } catch (err) {
      const parsed = parseApiError(err);
      setDrawerError(parsed.message);
      setFieldErrors(parsed.fieldErrors);
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickToggleVideoStatus = async (video: CatalogVideo) => {
    if (!video.canEdit) return;
    const nextStatus: ContentStatus = video.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED';
    try {
      const res = await catalogApi.updateVideo(video.id, { status: nextStatus });
      setFeedback({
        variant: 'success',
        message: `${res.video.title} sekarang berstatus ${nextStatus === 'PUBLISHED' ? 'Terbit' : 'Draf'}.`,
      });
      await loadMaterials();
    } catch (err) {
      setFeedback({ variant: 'error', message: parseApiError(err).message });
    }
  };

  const handleQuickTogglePdfStatus = async (pdf: CatalogPdfModule) => {
    if (!pdf.canEdit) return;
    const nextStatus: ContentStatus = pdf.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED';
    try {
      const res = await catalogApi.updatePdf(pdf.id, { status: nextStatus });
      setFeedback({
        variant: 'success',
        message: `${res.pdfModule.title} sekarang berstatus ${nextStatus === 'PUBLISHED' ? 'Terbit' : 'Draf'}.`,
      });
      await loadMaterials();
    } catch (err) {
      setFeedback({ variant: 'error', message: parseApiError(err).message });
    }
  };

  const handleOpenPdfStream = async (pdf: CatalogPdfModule, download: boolean) => {
    setBusyPdfId(pdf.id);
    try {
      const blob = await catalogApi.fetchPdfBlob(pdf.id, download);
      const url = URL.createObjectURL(blob);
      if (download) {
        const a = document.createElement('a');
        a.href = url;
        a.download = pdf.originalFilename || `${pdf.title}.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      } else {
        window.open(url, '_blank', 'noopener,noreferrer');
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      }
    } catch (err) {
      setFeedback({ variant: 'error', message: parseApiError(err).message });
    } finally {
      setBusyPdfId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteDialog) return;
    setSubmitting(true);
    setDrawerError(null);
    try {
      const res =
        deleteDialog.type === 'video'
          ? await catalogApi.deleteVideo(deleteDialog.video.id)
          : await catalogApi.deletePdf(deleteDialog.pdf.id);
      setFeedback({ variant: 'success', message: res.message });
      setDeleteDialog(null);
      await loadMaterials();
    } catch (err) {
      setDrawerError(parseApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  const pdfColumns: SoftCardTableColumn<CatalogPdfModule>[] = [
    {
      key: 'title',
      header: 'Judul Modul PDF',
      render: (pdf) => (
        <div className="flex min-w-[230px] items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-accent-pinkBg text-accent-pinkIcon">
            <FileText className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="font-semibold text-text-primary">{pdf.title}</p>
            <p className="truncate text-xs text-text-muted">{pdf.originalFilename}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'topic',
      header: 'Program / Mapel / Topik',
      render: (pdf) => (
        <div className="space-y-0.5 text-xs">
          <span className="inline-flex rounded-full bg-brand-50 px-2 py-0.5 font-semibold text-brand-500">
            {pdf.topic.subject.program.name}
          </span>
          <p className="font-medium text-text-primary">{pdf.topic.title}</p>
          <p className="text-text-muted">{pdf.topic.subject.name}</p>
        </div>
      ),
    },
    {
      key: 'size',
      header: 'Ukuran',
      render: (pdf) => (
        <span className="whitespace-nowrap text-xs font-medium text-text-secondary">
          {formatFileSize(pdf.fileSizeBytes)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (pdf) => (
        <StatusBadge
          variant={pdf.status === 'PUBLISHED' ? 'success' : 'neutral'}
          label={pdf.status === 'PUBLISHED' ? 'Terbit' : 'Draf'}
        />
      ),
    },
    {
      key: 'creator',
      header: 'Pembuat',
      render: (pdf) => (
        <div className="space-y-1">
          <p className="text-xs font-medium text-text-primary">{pdf.createdBy.fullName}</p>
          {pdf.isOwnedByMe ? (
            <span className="inline-flex rounded-full bg-status-successBg px-2 py-0.5 text-[11px] font-semibold text-status-successText">
              Milik Anda
            </span>
          ) : null}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      className: 'text-right',
      render: (pdf) => (
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          <Button
            variant="ghost"
            size="sm"
            title="Pratinjau PDF terautentikasi"
            disabled={busyPdfId === pdf.id}
            onClick={() => void handleOpenPdfStream(pdf, false)}
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            Lihat
          </Button>
          <Button
            variant="ghost"
            size="sm"
            title="Unduh file PDF"
            disabled={busyPdfId === pdf.id}
            onClick={() => void handleOpenPdfStream(pdf, true)}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>

          <span className="inline-flex" title={pdf.canEdit ? 'Ubah status Draf/Terbit' : OWNERSHIP_TOOLTIP}>
            <Button
              variant="outline"
              size="sm"
              disabled={!pdf.canEdit}
              className={cn(!pdf.canEdit && 'cursor-not-allowed opacity-50')}
              onClick={() => void handleQuickTogglePdfStatus(pdf)}
            >
              {pdf.status === 'PUBLISHED' ? 'Ke Draf' : 'Terbitkan'}
            </Button>
          </span>

          <span className="inline-flex" title={pdf.canEdit ? 'Ubah modul PDF' : OWNERSHIP_TOOLTIP}>
            <Button
              variant="outline"
              size="sm"
              disabled={!pdf.canEdit}
              className={cn(!pdf.canEdit && 'cursor-not-allowed opacity-50')}
              onClick={() => openDrawer({ type: 'editPdf', pdf })}
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </span>

          <span className="inline-flex" title={pdf.canDelete ? 'Hapus modul PDF' : OWNERSHIP_TOOLTIP}>
            <Button
              variant="outline"
              size="sm"
              disabled={!pdf.canDelete}
              className={cn(
                'text-red-700 hover:bg-red-50 hover:text-red-800',
                !pdf.canDelete && 'cursor-not-allowed opacity-50',
              )}
              onClick={() => {
                setDrawerError(null);
                setDeleteDialog({ type: 'pdf', pdf });
              }}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </span>
        </div>
      ),
    },
  ];

  const isVideoDrawer = drawer?.type === 'createVideo' || drawer?.type === 'editVideo';
  const isPdfDrawer = drawer?.type === 'createPdf' || drawer?.type === 'editPdf';

  return (
    <BackofficeLayout
      title="Video YouTube & Modul PDF"
      subtitle="Kelola materi video YouTube (0 file video di server) dan modul PDF ≤ 10 MB per Bab/Topik (WEB-05)"
      actions={
        <div className="flex items-center gap-2.5">
          <Button variant="outline" size="sm" onClick={loadMaterials} disabled={loading}>
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} aria-hidden="true" />
            Muat Ulang
          </Button>
          {activeTab === 'videos' ? (
            <Button
              size="sm"
              onClick={() => openDrawer({ type: 'createVideo' })}
              disabled={topics.length === 0}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Tambah Video YouTube
            </Button>
          ) : (
            <Button
              size="sm"
              onClick={() => openDrawer({ type: 'createPdf' })}
              disabled={topics.length === 0}
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              Unggah Modul PDF
            </Button>
          )}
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

        {/* Filter Bertingkat */}
        <Card>
          <CardContent className="grid grid-cols-1 gap-3 p-4 md:grid-cols-2 xl:grid-cols-5">
            <div className="space-y-1">
              <label htmlFor="mat-program" className="flex items-center gap-1 text-xs font-medium text-text-secondary">
                <Filter className="h-3.5 w-3.5 text-brand-500" aria-hidden="true" />
                Program
              </label>
              <select
                id="mat-program"
                value={filterProgramId}
                onChange={(e) => {
                  setFilterProgramId(e.target.value);
                  setFilterSubjectId('');
                  setFilterTopicId('');
                }}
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

            <div className="space-y-1">
              <label htmlFor="mat-subject" className="block text-xs font-medium text-text-secondary">
                Mata Pelajaran
              </label>
              <select
                id="mat-subject"
                value={filterSubjectId}
                onChange={(e) => {
                  setFilterSubjectId(e.target.value);
                  setFilterTopicId('');
                }}
                className="flex h-10 w-full rounded-control border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
              >
                <option value="">Semua Mapel</option>
                {filterSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {filterProgramId ? s.name : `${s.program.name} — ${s.name}`}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="mat-topic" className="block text-xs font-medium text-text-secondary">
                Bab / Topik
              </label>
              <select
                id="mat-topic"
                value={filterTopicId}
                onChange={(e) => setFilterTopicId(e.target.value)}
                className="flex h-10 w-full rounded-control border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
              >
                <option value="">Semua Topik</option>
                {filterTopics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="mat-status" className="block text-xs font-medium text-text-secondary">
                Status Publikasi
              </label>
              <select
                id="mat-status"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value as '' | ContentStatus)}
                className="flex h-10 w-full rounded-control border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
              >
                <option value="">Semua Status</option>
                <option value="PUBLISHED">Terbit</option>
                <option value="DRAFT">Draf</option>
              </select>
            </div>

            <div className="flex items-end">
              {filterProgramId || filterSubjectId || filterTopicId || filterStatus ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-10 w-full"
                  onClick={() => {
                    setFilterProgramId('');
                    setFilterSubjectId('');
                    setFilterTopicId('');
                    setFilterStatus('');
                  }}
                >
                  Reset Filter
                </Button>
              ) : (
                <div className="flex h-10 w-full items-center justify-center rounded-control bg-canvas px-3 text-xs text-text-muted">
                  {videos.length} Video • {pdfs.length} PDF
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* 2 Tab Utama: Video YouTube & Modul PDF */}
        <div
          role="tablist"
          aria-label="Jenis materi belajar"
          className="inline-flex rounded-card border border-border bg-surface p-1 shadow-soft"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'videos'}
            onClick={() => setActiveTab('videos')}
            className={cn(
              'inline-flex items-center gap-2 rounded-control px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60',
              activeTab === 'videos'
                ? 'bg-primary text-white shadow-sm'
                : 'text-text-secondary hover:bg-slate-100 hover:text-text-primary',
            )}
          >
            <Video className="h-4 w-4" aria-hidden="true" />
            Video YouTube ({videos.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'pdfs'}
            onClick={() => setActiveTab('pdfs')}
            className={cn(
              'inline-flex items-center gap-2 rounded-control px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60',
              activeTab === 'pdfs'
                ? 'bg-primary text-white shadow-sm'
                : 'text-text-secondary hover:bg-slate-100 hover:text-text-primary',
            )}
          >
            <FileText className="h-4 w-4" aria-hidden="true" />
            Modul PDF ({pdfs.length})
          </button>
        </div>

        {error ? (
          <ErrorState title="Gagal memuat daftar materi" message={error} onRetry={loadMaterials} />
        ) : activeTab === 'videos' ? (
          loading ? (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
              <CardSkeleton />
              <CardSkeleton />
              <CardSkeleton />
            </div>
          ) : videos.length === 0 ? (
            <EmptyState
              icon={<Video className="h-6 w-6" aria-hidden="true" />}
              title="Belum ada Video YouTube"
              description={
                topics.length === 0
                  ? 'Buat Bab/Topik terlebih dahulu sebelum menautkan video pembelajaran.'
                  : 'Tambahkan tautan video YouTube untuk materi topik ini.'
              }
              action={
                topics.length > 0 ? (
                  <Button size="sm" onClick={() => openDrawer({ type: 'createVideo' })}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Tambah Video YouTube
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
              {videos.map((video) => (
                <Card key={video.id} className="overflow-hidden transition-shadow hover:shadow-md">
                  <div className="relative aspect-video w-full bg-slate-900">
                    {!brokenThumbs[video.id] ? (
                      <img
                        src={video.thumbnailUrl}
                        alt={`Thumbnail ${video.title}`}
                        loading="lazy"
                        onError={() =>
                          setBrokenThumbs((prev) => ({ ...prev, [video.id]: true }))
                        }
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-slate-300">
                        <PlayCircle className="h-10 w-10" aria-hidden="true" />
                        <span className="text-xs">ID: {video.youtubeVideoId}</span>
                      </div>
                    )}
                    <div className="absolute left-3 top-3">
                      <StatusBadge
                        variant={video.status === 'PUBLISHED' ? 'success' : 'neutral'}
                        label={video.status === 'PUBLISHED' ? 'Terbit' : 'Draf'}
                      />
                    </div>
                    <a
                      href={video.youtubeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Buka ${video.title} di YouTube`}
                      className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-slate-950/75 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      YouTube
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </div>

                  <CardContent className="space-y-3 p-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="rounded-full bg-brand-50 px-2 py-0.5 font-semibold text-brand-500">
                          {video.topic.subject.program.name}
                        </span>
                        <span className="text-text-muted">•</span>
                        <span className="truncate font-medium text-text-secondary">
                          {video.topic.subject.name}
                        </span>
                      </div>
                      <h3 className="mt-2 line-clamp-2 text-[15px] font-semibold leading-snug text-text-primary">
                        {video.title}
                      </h3>
                      <p className="mt-1 truncate text-xs text-text-secondary">
                        Topik: <span className="font-medium text-text-primary">{video.topic.title}</span>
                      </p>
                    </div>

                    <div className="flex items-center justify-between text-xs text-text-muted">
                      <span className="truncate">Oleh {video.createdBy.fullName}</span>
                      {video.isOwnedByMe ? (
                        <span className="shrink-0 rounded-full bg-status-successBg px-2 py-0.5 text-[11px] font-semibold text-status-successText">
                          Milik Anda
                        </span>
                      ) : null}
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
                      <span
                        className="inline-flex"
                        title={video.canEdit ? 'Ubah status Draf/Terbit' : OWNERSHIP_TOOLTIP}
                      >
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={!video.canEdit}
                          className={cn(!video.canEdit && 'cursor-not-allowed opacity-50')}
                          onClick={() => void handleQuickToggleVideoStatus(video)}
                        >
                          {video.status === 'PUBLISHED' ? 'Tarik ke Draf' : 'Terbitkan'}
                        </Button>
                      </span>

                      <div className="flex items-center gap-1.5">
                        <span
                          className="inline-flex"
                          title={video.canEdit ? 'Ubah video' : OWNERSHIP_TOOLTIP}
                        >
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={!video.canEdit}
                            aria-label={`Ubah video ${video.title}`}
                            className={cn(!video.canEdit && 'cursor-not-allowed opacity-50')}
                            onClick={() => openDrawer({ type: 'editVideo', video })}
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        </span>
                        <span
                          className="inline-flex"
                          title={video.canDelete ? 'Hapus video' : OWNERSHIP_TOOLTIP}
                        >
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={!video.canDelete}
                            aria-label={`Hapus video ${video.title}`}
                            className={cn(
                              'text-red-700 hover:bg-red-50 hover:text-red-800',
                              !video.canDelete && 'cursor-not-allowed opacity-50',
                            )}
                            onClick={() => {
                              setDrawerError(null);
                              setDeleteDialog({ type: 'video', video });
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )
        ) : (
          <SoftCardTable
            columns={pdfColumns}
            data={pdfs}
            rowKey={(item) => item.id}
            loading={loading}
            emptyTitle="Belum ada Modul PDF"
            emptyDescription={
              topics.length === 0
                ? 'Buat Bab/Topik terlebih dahulu sebelum mengunggah modul PDF.'
                : 'Unggah ringkasan materi berformat .pdf (maksimal 10 MB) untuk topik terkait.'
            }
            emptyAction={
              topics.length > 0 ? (
                <Button size="sm" onClick={() => openDrawer({ type: 'createPdf' })}>
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  Unggah Modul PDF
                </Button>
              ) : undefined
            }
          />
        )}
      </div>

      {/* Side Drawer: Tambah / Ubah Video YouTube */}
      <SideDrawer
        open={isVideoDrawer}
        onOpenChange={(open) => {
          if (!open) closeDrawer();
        }}
      >
        <SideDrawerContent>
          <SideDrawerHeader>
            <SideDrawerTitle>
              {drawer?.type === 'editVideo' ? 'Ubah Video YouTube' : 'Tambah Video YouTube'}
            </SideDrawerTitle>
            <SideDrawerDescription>
              Tautkan URL YouTube resmi (0 file video disimpan di server) ke tepat 1 Bab/Topik.
            </SideDrawerDescription>
          </SideDrawerHeader>

          <form onSubmit={handleSubmitVideo} className="flex min-h-0 flex-1 flex-col" noValidate>
            <SideDrawerBody className="space-y-4">
              {drawerError ? <FeedbackBanner variant="error" message={drawerError} /> : null}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="vid-prog" className="block text-xs font-medium text-text-secondary">
                    Filter Program
                  </label>
                  <select
                    id="vid-prog"
                    value={formProgramId}
                    onChange={(e) => {
                      const nextProg = e.target.value;
                      setFormProgramId(nextProg);
                      setFormSubjectId('');
                      const nextTps = nextProg
                        ? topics.filter((t) => t.subject.programId === nextProg)
                        : topics;
                      setFormTopicId(nextTps[0]?.id ?? '');
                    }}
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

                <div className="space-y-1">
                  <label htmlFor="vid-subj" className="block text-xs font-medium text-text-secondary">
                    Filter Mapel
                  </label>
                  <select
                    id="vid-subj"
                    value={formSubjectId}
                    onChange={(e) => {
                      const nextSubj = e.target.value;
                      setFormSubjectId(nextSubj);
                      const nextTps = nextSubj
                        ? topics.filter((t) => t.subjectId === nextSubj)
                        : formProgramId
                          ? topics.filter((t) => t.subject.programId === formProgramId)
                          : topics;
                      setFormTopicId(nextTps[0]?.id ?? '');
                    }}
                    className="flex h-10 w-full rounded-control border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                  >
                    <option value="">Semua Mapel</option>
                    {formSubjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="vid-topic" className="block text-sm font-medium text-text-primary">
                  Bab / Topik <span className="text-red-600">*</span>
                </label>
                <select
                  id="vid-topic"
                  value={formTopicId}
                  onChange={(e) => setFormTopicId(e.target.value)}
                  className={cn(
                    'flex h-11 w-full rounded-control border bg-surface px-3.5 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
                    fieldErrors.topicId ? 'border-red-500' : 'border-border',
                  )}
                >
                  <option value="">-- Pilih 1 Bab / Topik --</option>
                  {formTopics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.subject.program.name} • {t.subject.name} — {t.title}
                    </option>
                  ))}
                </select>
                {fieldErrors.topicId ? (
                  <p className="text-xs text-red-700">{fieldErrors.topicId}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="vid-title" className="block text-sm font-medium text-text-primary">
                  Judul Video <span className="text-red-600">*</span>
                </label>
                <Input
                  id="vid-title"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Contoh: Teknik Skimming Paragraf Panjang"
                  hasError={Boolean(fieldErrors.title)}
                />
                {fieldErrors.title ? (
                  <p className="text-xs text-red-700">{fieldErrors.title}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="vid-url" className="block text-sm font-medium text-text-primary">
                  Tautan URL YouTube <span className="text-red-600">*</span>
                </label>
                <Input
                  id="vid-url"
                  type="url"
                  value={formYoutubeUrl}
                  onChange={(e) => setFormYoutubeUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=... atau https://youtu.be/..."
                  hasError={Boolean(fieldErrors.youtubeUrl)}
                />
                {fieldErrors.youtubeUrl ? (
                  <p className="text-xs text-red-700">{fieldErrors.youtubeUrl}</p>
                ) : (
                  <p className="text-xs text-text-muted">
                    Gunakan tautan YouTube publik atau unlisted yang ramah-embed.
                  </p>
                )}

                {previewYoutubeId ? (
                  <div className="mt-2 overflow-hidden rounded-control border border-border bg-canvas">
                    <div className="aspect-video w-full bg-slate-900">
                      <img
                        src={`https://img.youtube.com/vi/${previewYoutubeId}/hqdefault.jpg`}
                        alt="Pratinjau thumbnail YouTube"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <p className="px-3 py-1.5 text-xs text-status-successText">
                      ID YouTube terdeteksi: <strong>{previewYoutubeId}</strong>
                    </p>
                  </div>
                ) : null}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <span className="block text-sm font-medium text-text-primary">Status Publikasi</span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setFormStatus('DRAFT')}
                      className={cn(
                        'rounded-control border px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
                        formStatus === 'DRAFT'
                          ? 'border-brand-500 bg-brand-50 text-brand-500'
                          : 'border-border bg-surface text-text-secondary hover:bg-slate-50',
                      )}
                    >
                      Draf
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormStatus('PUBLISHED')}
                      className={cn(
                        'rounded-control border px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
                        formStatus === 'PUBLISHED'
                          ? 'border-emerald-600 bg-status-successBg text-status-successText'
                          : 'border-border bg-surface text-text-secondary hover:bg-slate-50',
                      )}
                    >
                      Terbit
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="vid-order" className="block text-sm font-medium text-text-primary">
                    Urutan Katalog
                  </label>
                  <Input
                    id="vid-order"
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
            </SideDrawerBody>

            <SideDrawerFooter>
              <Button type="button" variant="outline" onClick={closeDrawer} disabled={submitting}>
                Batal
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Menyimpan...' : 'Simpan Video'}
              </Button>
            </SideDrawerFooter>
          </form>
        </SideDrawerContent>
      </SideDrawer>

      {/* Side Drawer: Unggah / Ubah Modul PDF */}
      <SideDrawer
        open={isPdfDrawer}
        onOpenChange={(open) => {
          if (!open) closeDrawer();
        }}
      >
        <SideDrawerContent>
          <SideDrawerHeader>
            <SideDrawerTitle>
              {drawer?.type === 'editPdf' ? 'Ubah Modul PDF' : 'Unggah Modul PDF'}
            </SideDrawerTitle>
            <SideDrawerDescription>
              Berkas wajib berformat <strong>.pdf</strong> asli (divalidasi <em>magic bytes</em>)
              dengan ukuran maksimal <strong>10 MB</strong>.
            </SideDrawerDescription>
          </SideDrawerHeader>

          <form onSubmit={handleSubmitPdf} className="flex min-h-0 flex-1 flex-col" noValidate>
            <SideDrawerBody className="space-y-4">
              {drawerError ? <FeedbackBanner variant="error" message={drawerError} /> : null}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="pdf-prog" className="block text-xs font-medium text-text-secondary">
                    Filter Program
                  </label>
                  <select
                    id="pdf-prog"
                    value={formProgramId}
                    onChange={(e) => {
                      const nextProg = e.target.value;
                      setFormProgramId(nextProg);
                      setFormSubjectId('');
                      const nextTps = nextProg
                        ? topics.filter((t) => t.subject.programId === nextProg)
                        : topics;
                      setFormTopicId(nextTps[0]?.id ?? '');
                    }}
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

                <div className="space-y-1">
                  <label htmlFor="pdf-subj" className="block text-xs font-medium text-text-secondary">
                    Filter Mapel
                  </label>
                  <select
                    id="pdf-subj"
                    value={formSubjectId}
                    onChange={(e) => {
                      const nextSubj = e.target.value;
                      setFormSubjectId(nextSubj);
                      const nextTps = nextSubj
                        ? topics.filter((t) => t.subjectId === nextSubj)
                        : formProgramId
                          ? topics.filter((t) => t.subject.programId === formProgramId)
                          : topics;
                      setFormTopicId(nextTps[0]?.id ?? '');
                    }}
                    className="flex h-10 w-full rounded-control border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                  >
                    <option value="">Semua Mapel</option>
                    {formSubjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="pdf-topic" className="block text-sm font-medium text-text-primary">
                  Bab / Topik <span className="text-red-600">*</span>
                </label>
                <select
                  id="pdf-topic"
                  value={formTopicId}
                  onChange={(e) => setFormTopicId(e.target.value)}
                  className={cn(
                    'flex h-11 w-full rounded-control border bg-surface px-3.5 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
                    fieldErrors.topicId ? 'border-red-500' : 'border-border',
                  )}
                >
                  <option value="">-- Pilih 1 Bab / Topik --</option>
                  {formTopics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.subject.program.name} • {t.subject.name} — {t.title}
                    </option>
                  ))}
                </select>
                {fieldErrors.topicId ? (
                  <p className="text-xs text-red-700">{fieldErrors.topicId}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="pdf-title" className="block text-sm font-medium text-text-primary">
                  Judul Modul PDF <span className="text-red-600">*</span>
                </label>
                <Input
                  id="pdf-title"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Contoh: Ringkasan Rumus & Contoh Soal"
                  hasError={Boolean(fieldErrors.title)}
                />
                {fieldErrors.title ? (
                  <p className="text-xs text-red-700">{fieldErrors.title}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="pdf-file" className="block text-sm font-medium text-text-primary">
                  Berkas PDF {drawer?.type === 'createPdf' ? <span className="text-red-600">*</span> : '(Opsional jika ingin mengganti file)'}
                </label>

                {drawer?.type === 'editPdf' ? (
                  <p className="rounded-control bg-canvas px-3 py-2 text-xs text-text-secondary">
                    File saat ini: <strong className="text-text-primary">{drawer.pdf.originalFilename}</strong> (
                    {formatFileSize(drawer.pdf.fileSizeBytes)})
                  </p>
                ) : null}

                <input
                  id="pdf-file"
                  type="file"
                  accept=".pdf,application/pdf"
                  onChange={(e) => {
                    const selected = e.target.files?.[0] ?? null;
                    setFormPdfFile(selected);
                    if (fieldErrors.file) {
                      setFieldErrors((prev) => {
                        const copy = { ...prev };
                        delete copy.file;
                        return copy;
                      });
                    }
                  }}
                  className={cn(
                    'block w-full rounded-control border bg-surface px-3 py-2.5 text-sm text-text-primary file:mr-3 file:rounded-control file:border-0 file:bg-brand-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-brand-500 hover:file:bg-brand-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
                    fieldErrors.file ? 'border-red-500' : 'border-border',
                  )}
                />
                {formPdfFile ? (
                  <p className="text-xs text-text-secondary">
                    Dipilih: <strong>{formPdfFile.name}</strong> ({formatFileSize(formPdfFile.size)})
                  </p>
                ) : null}
                {fieldErrors.file ? (
                  <p className="text-xs text-red-700">{fieldErrors.file}</p>
                ) : (
                  <p className="text-xs text-text-muted">
                    Hanya format .pdf dengan ukuran ≤ 10 MB. File disimpan aman di penyimpanan privat.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <span className="block text-sm font-medium text-text-primary">Status Publikasi</span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setFormStatus('DRAFT')}
                      className={cn(
                        'rounded-control border px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
                        formStatus === 'DRAFT'
                          ? 'border-brand-500 bg-brand-50 text-brand-500'
                          : 'border-border bg-surface text-text-secondary hover:bg-slate-50',
                      )}
                    >
                      Draf
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormStatus('PUBLISHED')}
                      className={cn(
                        'rounded-control border px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
                        formStatus === 'PUBLISHED'
                          ? 'border-emerald-600 bg-status-successBg text-status-successText'
                          : 'border-border bg-surface text-text-secondary hover:bg-slate-50',
                      )}
                    >
                      Terbit
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="pdf-order" className="block text-sm font-medium text-text-primary">
                    Urutan Katalog
                  </label>
                  <Input
                    id="pdf-order"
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
            </SideDrawerBody>

            <SideDrawerFooter>
              <Button type="button" variant="outline" onClick={closeDrawer} disabled={submitting}>
                Batal
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Mengunggah...' : 'Simpan Modul PDF'}
              </Button>
            </SideDrawerFooter>
          </form>
        </SideDrawerContent>
      </SideDrawer>

      {/* Modal Konfirmasi Hapus Materi */}
      <Dialog
        open={Boolean(deleteDialog)}
        onOpenChange={(open) => {
          if (!open && !submitting) setDeleteDialog(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {deleteDialog?.type === 'video' ? 'Hapus Video YouTube?' : 'Hapus Modul PDF?'}
            </DialogTitle>
            <DialogDescription>
              Anda akan menghapus{' '}
              <strong className="text-text-primary">
                {deleteDialog?.type === 'video'
                  ? deleteDialog.video.title
                  : deleteDialog?.type === 'pdf'
                    ? deleteDialog.pdf.title
                    : ''}
              </strong>
              . Tindakan ini tidak dapat dibatalkan.
            </DialogDescription>
          </DialogHeader>
          {drawerError ? (
            <div className="mt-4">
              <FeedbackBanner variant="error" message={drawerError} />
            </div>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteDialog(null)}
              disabled={submitting}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmDelete}
              disabled={submitting}
            >
              {submitting ? 'Menghapus...' : 'Ya, Hapus'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </BackofficeLayout>
  );
}
