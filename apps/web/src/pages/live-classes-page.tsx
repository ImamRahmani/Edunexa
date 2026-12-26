import * as React from 'react';
import {
  Calendar,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Filter,
  KeyRound,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  User,
  Video,
} from 'lucide-react';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorState } from '@/components/shared/error-state';
import { FeedbackBanner } from '@/components/shared/feedback-banner';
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
import { catalogApi, type CatalogProgram } from '@/lib/catalog-api';
import {
  getLiveClassStatusBadgeVariant,
  liveClassApi,
  validateLiveClassFormClient,
  type BackofficeLiveClass,
  type LiveClassFormValues,
  type LiveClassTab,
} from '@/lib/live-class-api';
import { cn } from '@/lib/utils';

type ActiveDrawer =
  | { type: 'create' }
  | { type: 'edit'; liveClass: BackofficeLiveClass }
  | null;

const OWNERSHIP_TOOLTIP = 'Hanya pembuat atau Admin yang dapat mengubah/menghapus';

const FIELD_LABEL_MAP: Record<string, string> = {
  programId: 'Program',
  title: 'Judul Sesi',
  instructorName: 'Nama Pengajar',
  dateWita: 'Tanggal Jadwal (WITA)',
  startTimeWita: 'Jam Mulai (WITA)',
  endTimeWita: 'Jam Selesai (WITA)',
  zoomUrl: 'Tautan URL Zoom',
  meetingId: 'Meeting ID',
  passcode: 'Passcode',
};

function createEmptyForm(defaultDateWita: string, defaultProgramId: string): LiveClassFormValues {
  return {
    programId: defaultProgramId,
    title: '',
    instructorName: '',
    dateWita: defaultDateWita,
    startTimeWita: '19:00',
    endTimeWita: '20:00',
    zoomUrl: '',
    meetingId: '',
    passcode: '',
  };
}

/**
 * WEB-10 — Manajemen Jadwal Live Class Zoom berbasis WITA (Admin & Tentor).
 * Ref: FR-026, BR-003, BR-009, AC-026, NFR-007.
 */
export function LiveClassesPage() {
  const [activeTab, setActiveTab] = React.useState<LiveClassTab>('upcoming');
  const [programs, setPrograms] = React.useState<CatalogProgram[]>([]);
  const [filterProgramId, setFilterProgramId] = React.useState('');
  const [searchInput, setSearchInput] = React.useState('');
  const [appliedSearch, setAppliedSearch] = React.useState('');

  const [liveClasses, setLiveClasses] = React.useState<BackofficeLiveClass[]>([]);
  const [counts, setCounts] = React.useState({ upcoming: 0, archived: 0 });
  const [witaDate, setWitaDate] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);

  const [drawer, setDrawer] = React.useState<ActiveDrawer>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<BackofficeLiveClass | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [drawerError, setDrawerError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);

  const [form, setForm] = React.useState<LiveClassFormValues>(() => createEmptyForm('', ''));
  const errorSummaryRef = React.useRef<HTMLDivElement | null>(null);

  const loadPrograms = React.useCallback(async () => {
    try {
      const list = await catalogApi.listPrograms();
      setPrograms(list);
    } catch {
      // Tetap biarkan daftar jadwal berjalan meski dropdown program gagal sementara
    }
  }, []);

  const loadLiveClasses = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await liveClassApi.list({
        tab: activeTab,
        programId: filterProgramId || undefined,
        search: appliedSearch || undefined,
      });
      setLiveClasses(res.liveClasses);
      setCounts(res.counts);
      setWitaDate(res.witaDate);
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [activeTab, filterProgramId, appliedSearch]);

  React.useEffect(() => {
    void loadPrograms();
  }, [loadPrograms]);

  React.useEffect(() => {
    void loadLiveClasses();
  }, [loadLiveClasses]);

  const focusErrorSummary = () => {
    window.requestAnimationFrame(() => {
      errorSummaryRef.current?.focus();
    });
  };

  const openCreateDrawer = () => {
    setDrawerError(null);
    setFieldErrors({});
    setForm(createEmptyForm(witaDate || '', filterProgramId || programs[0]?.id || ''));
    setDrawer({ type: 'create' });
  };

  const openEditDrawer = (item: BackofficeLiveClass) => {
    setDrawerError(null);
    setFieldErrors({});
    setForm({
      programId: item.programId,
      title: item.title,
      instructorName: item.instructorName,
      dateWita: item.dateWita,
      startTimeWita: item.startTimeWita,
      endTimeWita: item.endTimeWita,
      zoomUrl: item.zoomUrl,
      meetingId: item.meetingId ?? '',
      passcode: item.passcode ?? '',
    });
    setDrawer({ type: 'edit', liveClass: item });
  };

  const updateFormField = <K extends keyof LiveClassFormValues>(
    field: K,
    value: LiveClassFormValues[K],
  ) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!drawer) return;

    const clientErrors = validateLiveClassFormClient(form);
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      setDrawerError('Mohon periksa kembali isian jadwal yang ditandai sebelum menyimpan.');
      focusErrorSummary();
      return;
    }

    setSubmitting(true);
    setDrawerError(null);
    setFieldErrors({});

    const payload = {
      programId: form.programId,
      title: form.title.trim(),
      instructorName: form.instructorName.trim(),
      dateWita: form.dateWita.trim(),
      startTimeWita: form.startTimeWita.trim(),
      endTimeWita: form.endTimeWita.trim(),
      zoomUrl: form.zoomUrl.trim(),
      meetingId: form.meetingId.trim() || null,
      passcode: form.passcode.trim() || null,
    };

    try {
      if (drawer.type === 'create') {
        await liveClassApi.create(payload);
        setFeedback({
          variant: 'success',
          message: 'Jadwal Live Class berhasil ditambahkan.',
        });
      } else {
        await liveClassApi.update(drawer.liveClass.id, payload);
        setFeedback({
          variant: 'success',
          message: 'Jadwal Live Class berhasil diperbarui.',
        });
      }
      setDrawer(null);
      await loadLiveClasses();
    } catch (err) {
      // AC-026 & ui-ux-pro-max: Pertahankan seluruh isian form saat validasi server gagal
      const parsed = parseApiError(err);
      setDrawerError(parsed.message);
      setFieldErrors(parsed.fieldErrors);
      focusErrorSummary();
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      await liveClassApi.remove(deleteTarget.id);
      setFeedback({
        variant: 'success',
        message: `Jadwal "${deleteTarget.title}" berhasil dihapus.`,
      });
      setDeleteTarget(null);
      await loadLiveClasses();
    } catch (err) {
      setFeedback({
        variant: 'error',
        message: parseApiError(err).message,
      });
      setDeleteTarget(null);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current));
      }, 1800);
    } catch {
      setFeedback({
        variant: 'error',
        message: 'Gagal menyalin ke papan klip peramban.',
      });
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedSearch(searchInput.trim());
  };

  const errorEntries = Object.entries(fieldErrors);

  return (
    <BackofficeLayout
      title="Jadwal Live Class"
      subtitle="Kelola sesi Zoom interaktif berbasis waktu WITA (UTC+8) — tombol Gabung Murid aktif H-15 menit"
      actions={
        <div className="flex items-center gap-3">
          {witaDate ? <StatusBadge variant="neutral" label={`WITA ${witaDate}`} /> : null}
          <Button variant="outline" size="sm" onClick={loadLiveClasses} disabled={loading}>
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} aria-hidden="true" />
            Muat Ulang
          </Button>
          <Button size="pill" onClick={openCreateDrawer}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Buat Jadwal Baru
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

        {/* Baris Tab + Filter Program & Pencarian */}
        <div className="flex flex-col gap-4 rounded-card border border-border bg-surface p-4 shadow-soft lg:flex-row lg:items-center lg:justify-between">
          <div
            role="tablist"
            aria-label="Status jadwal Live Class"
            className="inline-flex rounded-control bg-canvas p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'upcoming'}
              onClick={() => setActiveTab('upcoming')}
              className={cn(
                'inline-flex items-center gap-2 rounded-control px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60',
                activeTab === 'upcoming'
                  ? 'bg-surface text-brand-500 shadow-soft'
                  : 'text-text-secondary hover:text-text-primary',
              )}
            >
              <span>Akan Datang</span>
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-xs font-semibold',
                  activeTab === 'upcoming'
                    ? 'bg-brand-50 text-brand-600'
                    : 'bg-slate-200/70 text-slate-600',
                )}
              >
                {counts.upcoming}
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'archived'}
              onClick={() => setActiveTab('archived')}
              className={cn(
                'inline-flex items-center gap-2 rounded-control px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60',
                activeTab === 'archived'
                  ? 'bg-surface text-brand-500 shadow-soft'
                  : 'text-text-secondary hover:text-text-primary',
              )}
            >
              <span>Selesai / Arsip</span>
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-xs font-semibold',
                  activeTab === 'archived'
                    ? 'bg-brand-50 text-brand-600'
                    : 'bg-slate-200/70 text-slate-600',
                )}
              >
                {counts.archived}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-text-muted" aria-hidden="true" />
              <label htmlFor="filter-live-program" className="sr-only">
                Filter berdasarkan Program
              </label>
              <select
                id="filter-live-program"
                value={filterProgramId}
                onChange={(e) => setFilterProgramId(e.target.value)}
                className="h-10 rounded-control border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
              >
                <option value="">Semua Program</option>
                {programs.map((program) => (
                  <option key={program.id} value={program.id}>
                    {program.name}
                  </option>
                ))}
              </select>
            </div>

            <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
                  aria-hidden="true"
                />
                <Input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Cari judul atau pengajar..."
                  aria-label="Cari jadwal berdasarkan judul atau nama pengajar"
                  className="h-10 w-60 pl-9"
                />
              </div>
              <Button type="submit" variant="outline" size="sm" className="h-10">
                Cari
              </Button>
              {appliedSearch ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-10"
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
        </div>

        {/* Konten Daftar Kartu Visual Modern */}
        {loading ? (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
          </div>
        ) : error ? (
          <ErrorState
            title="Gagal memuat jadwal Live Class"
            message={error}
            onRetry={loadLiveClasses}
          />
        ) : liveClasses.length === 0 ? (
          <EmptyState
            icon={<Video className="h-7 w-7" aria-hidden="true" />}
            title={
              activeTab === 'upcoming'
                ? 'Belum ada jadwal Live Class mendatang'
                : 'Belum ada jadwal Live Class yang telah selesai'
            }
            description={
              activeTab === 'upcoming'
                ? 'Buat jadwal Zoom baru agar murid pada Program terkait dapat melihat dan bergabung mulai 15 menit sebelum kelas dimulai.'
                : 'Jadwal yang telah melewati waktu selesai (WITA) akan otomatis berpindah ke tab Selesai / Arsip.'
            }
            action={
              activeTab === 'upcoming' ? (
                <Button size="pill" onClick={openCreateDrawer}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Buat Jadwal Baru
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {liveClasses.map((item) => (
              <Card
                key={item.id}
                className="flex flex-col justify-between transition-shadow hover:shadow-md"
              >
                <CardContent className="flex flex-1 flex-col gap-4 p-6">
                  {/* Header Badge */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge
                        variant={getLiveClassStatusBadgeVariant(item.status)}
                        label={item.statusLabel}
                      />
                      <span className="inline-flex items-center rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-600">
                        {item.program.name}
                      </span>
                      {item.isOwner ? (
                        <span className="inline-flex items-center rounded-full bg-accent-purpleBg px-2.5 py-1 text-xs font-semibold text-accent-purpleIcon">
                          Milik Anda
                        </span>
                      ) : null}
                    </div>
                    <span className="text-xs text-text-muted">Oleh {item.createdByName}</span>
                  </div>

                  {/* Judul & Pengajar */}
                  <div className="space-y-1.5">
                    <h2 className="text-base font-semibold leading-snug text-text-primary">
                      {item.title}
                    </h2>
                    <p className="flex items-center gap-2 text-sm text-text-secondary">
                      <User className="h-4 w-4 shrink-0 text-text-muted" aria-hidden="true" />
                      <span>Pengajar: {item.instructorName}</span>
                    </p>
                  </div>

                  {/* Blok Jadwal WITA */}
                  <div className="rounded-control border border-border/80 bg-canvas px-4 py-3">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm font-semibold text-text-primary">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-4 w-4 text-brand-500" aria-hidden="true" />
                        {item.dateDisplayWita}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="h-4 w-4 text-brand-500" aria-hidden="true" />
                        {item.timeRangeWita}
                      </span>
                    </div>
                    {item.status === 'UPCOMING' ? (
                      <p className="mt-1.5 text-xs text-text-secondary">
                        Akses tombol Gabung Murid dibuka mulai {item.joinOpensAtWita}.
                      </p>
                    ) : item.status === 'JOINABLE' ? (
                      <p className="mt-1.5 text-xs font-medium text-status-successText">
                        Tombol Gabung Zoom sudah aktif untuk Murid (jendela H-15 menit).
                      </p>
                    ) : item.status === 'LIVE' ? (
                      <p className="mt-1.5 text-xs font-medium text-status-dangerText">
                        Sesi sedang berlangsung hingga pukul {item.endTimeWita} WITA.
                      </p>
                    ) : (
                      <p className="mt-1.5 text-xs text-text-muted">
                        Sesi telah selesai pada {item.endAtWita} dan diarsipkan otomatis.
                      </p>
                    )}
                  </div>

                  {/* Detail Tautan Zoom & Meeting ID / Passcode */}
                  <div className="space-y-2 rounded-control border border-border/70 bg-surface p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                        Tautan Zoom
                      </span>
                      <a
                        href={item.zoomUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-brand-500 hover:text-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                      >
                        Buka Tautan
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    </div>
                    <p className="truncate text-xs text-text-secondary" title={item.zoomUrl}>
                      {item.zoomUrl}
                    </p>

                    {item.meetingId || item.passcode ? (
                      <div className="grid grid-cols-1 gap-2 border-t border-border/70 pt-2.5 sm:grid-cols-2">
                        {item.meetingId ? (
                          <div className="flex items-center justify-between gap-2 rounded-lg bg-canvas px-2.5 py-1.5">
                            <div className="min-w-0">
                              <p className="text-[11px] text-text-muted">Meeting ID</p>
                              <p className="truncate font-mono text-xs font-semibold text-text-primary">
                                {item.meetingId}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopyText(`${item.id}-mid`, item.meetingId!)}
                              aria-label={`Salin Meeting ID ${item.title}`}
                              className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-brand-500 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                            >
                              {copiedKey === `${item.id}-mid` ? (
                                <>
                                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                  Disalin
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                  Salin
                                </>
                              )}
                            </button>
                          </div>
                        ) : null}

                        {item.passcode ? (
                          <div className="flex items-center justify-between gap-2 rounded-lg bg-canvas px-2.5 py-1.5">
                            <div className="min-w-0">
                              <p className="flex items-center gap-1 text-[11px] text-text-muted">
                                <KeyRound className="h-3 w-3" aria-hidden="true" />
                                Passcode
                              </p>
                              <p className="truncate font-mono text-xs font-semibold text-text-primary">
                                {item.passcode}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopyText(`${item.id}-pwd`, item.passcode!)}
                              aria-label={`Salin Passcode ${item.title}`}
                              className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-brand-500 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                            >
                              {copiedKey === `${item.id}-pwd` ? (
                                <>
                                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                  Disalin
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                  Salin
                                </>
                              )}
                            </button>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>

                  {/* Aksi Ubah & Hapus dengan Proteksi Kepemilikan Tentor */}
                  <div className="mt-auto flex items-center justify-end gap-2 border-t border-border/70 pt-3">
                    <span title={!item.canEdit ? OWNERSHIP_TOOLTIP : undefined}>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={!item.canEdit}
                        onClick={() => openEditDrawer(item)}
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        Ubah
                      </Button>
                    </span>
                    <span title={!item.canDelete ? OWNERSHIP_TOOLTIP : undefined}>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={!item.canDelete}
                        onClick={() => setDeleteTarget(item)}
                        className="text-red-700 hover:bg-red-50 hover:text-red-800 disabled:text-text-muted"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Hapus
                      </Button>
                    </span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Side Drawer Form Tambah / Ubah Jadwal Live Class (WITA) */}
      <SideDrawer open={drawer !== null} onOpenChange={(open) => !open && setDrawer(null)}>
        <SideDrawerContent>
          <SideDrawerHeader>
            <SideDrawerTitle>
              {drawer?.type === 'edit' ? 'Ubah Jadwal Live Class' : 'Buat Jadwal Live Class Baru'}
            </SideDrawerTitle>
            <SideDrawerDescription>
              Seluruh tanggal dan jam mengacu pada zona waktu WITA (UTC+8). Tombol Gabung Zoom untuk
              Murid otomatis aktif 15 menit sebelum mulai.
            </SideDrawerDescription>
          </SideDrawerHeader>

          <form onSubmit={handleSubmitForm} className="flex min-h-0 flex-1 flex-col" noValidate>
            <SideDrawerBody className="space-y-4">
              {drawerError || errorEntries.length > 0 ? (
                <div
                  ref={errorSummaryRef}
                  role="alert"
                  tabIndex={-1}
                  aria-labelledby="live-class-error-summary"
                  className="rounded-control border border-red-200 bg-status-dangerBg p-4 text-sm text-status-dangerText focus:outline-none focus:ring-2 focus:ring-red-500"
                >
                  <p id="live-class-error-summary" className="font-semibold">
                    {drawerError ?? 'Terdapat kesalahan pada isian formulir jadwal.'}
                  </p>
                  {errorEntries.length > 0 ? (
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">
                      {errorEntries.map(([key, msg]) => (
                        <li key={key}>
                          <a
                            href={`#lc-${key}`}
                            className="underline hover:text-red-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                          >
                            {FIELD_LABEL_MAP[key] ?? key}: {msg}
                          </a>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : null}

              <div className="space-y-1.5">
                <label htmlFor="lc-programId" className="text-sm font-semibold text-text-primary">
                  Program <span className="text-red-600">*</span>
                </label>
                <select
                  id="lc-programId"
                  value={form.programId}
                  onChange={(e) => updateFormField('programId', e.target.value)}
                  aria-invalid={Boolean(fieldErrors.programId)}
                  aria-describedby={fieldErrors.programId ? 'lc-programId-err' : undefined}
                  className={cn(
                    'flex h-10 w-full rounded-control border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60',
                    fieldErrors.programId ? 'border-red-500' : 'border-border',
                  )}
                >
                  <option value="">Pilih Program</option>
                  {programs.map((program) => (
                    <option key={program.id} value={program.id}>
                      {program.name}
                    </option>
                  ))}
                </select>
                {fieldErrors.programId ? (
                  <p id="lc-programId-err" className="text-xs text-red-600">
                    {fieldErrors.programId}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="lc-title" className="text-sm font-semibold text-text-primary">
                  Judul Sesi <span className="text-red-600">*</span>
                </label>
                <Input
                  id="lc-title"
                  value={form.title}
                  onChange={(e) => updateFormField('title', e.target.value)}
                  placeholder="Contoh: Bedah Soal IELTS Reading — Matching Headings"
                  aria-invalid={Boolean(fieldErrors.title)}
                  aria-describedby={fieldErrors.title ? 'lc-title-err' : undefined}
                  className={fieldErrors.title ? 'border-red-500' : undefined}
                />
                {fieldErrors.title ? (
                  <p id="lc-title-err" className="text-xs text-red-600">
                    {fieldErrors.title}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="lc-instructorName"
                  className="text-sm font-semibold text-text-primary"
                >
                  Nama Pengajar <span className="text-red-600">*</span>
                </label>
                <Input
                  id="lc-instructorName"
                  value={form.instructorName}
                  onChange={(e) => updateFormField('instructorName', e.target.value)}
                  placeholder="Contoh: Kak Rina Wijaya"
                  aria-invalid={Boolean(fieldErrors.instructorName)}
                  aria-describedby={
                    fieldErrors.instructorName ? 'lc-instructorName-err' : undefined
                  }
                  className={fieldErrors.instructorName ? 'border-red-500' : undefined}
                />
                {fieldErrors.instructorName ? (
                  <p id="lc-instructorName-err" className="text-xs text-red-600">
                    {fieldErrors.instructorName}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="lc-dateWita" className="text-sm font-semibold text-text-primary">
                  Tanggal Pelaksanaan (WITA) <span className="text-red-600">*</span>
                </label>
                <Input
                  id="lc-dateWita"
                  type="date"
                  value={form.dateWita}
                  onChange={(e) => updateFormField('dateWita', e.target.value)}
                  aria-invalid={Boolean(fieldErrors.dateWita)}
                  aria-describedby={fieldErrors.dateWita ? 'lc-dateWita-err' : undefined}
                  className={fieldErrors.dateWita ? 'border-red-500' : undefined}
                />
                {fieldErrors.dateWita ? (
                  <p id="lc-dateWita-err" className="text-xs text-red-600">
                    {fieldErrors.dateWita}
                  </p>
                ) : null}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="lc-startTimeWita"
                    className="text-sm font-semibold text-text-primary"
                  >
                    Jam Mulai (WITA) <span className="text-red-600">*</span>
                  </label>
                  <Input
                    id="lc-startTimeWita"
                    type="time"
                    value={form.startTimeWita}
                    onChange={(e) => updateFormField('startTimeWita', e.target.value)}
                    aria-invalid={Boolean(fieldErrors.startTimeWita)}
                    aria-describedby={
                      fieldErrors.startTimeWita ? 'lc-startTimeWita-err' : undefined
                    }
                    className={fieldErrors.startTimeWita ? 'border-red-500' : undefined}
                  />
                  {fieldErrors.startTimeWita ? (
                    <p id="lc-startTimeWita-err" className="text-xs text-red-600">
                      {fieldErrors.startTimeWita}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="lc-endTimeWita"
                    className="text-sm font-semibold text-text-primary"
                  >
                    Jam Selesai (WITA) <span className="text-red-600">*</span>
                  </label>
                  <Input
                    id="lc-endTimeWita"
                    type="time"
                    value={form.endTimeWita}
                    onChange={(e) => updateFormField('endTimeWita', e.target.value)}
                    aria-invalid={Boolean(fieldErrors.endTimeWita)}
                    aria-describedby={fieldErrors.endTimeWita ? 'lc-endTimeWita-err' : undefined}
                    className={fieldErrors.endTimeWita ? 'border-red-500' : undefined}
                  />
                  {fieldErrors.endTimeWita ? (
                    <p id="lc-endTimeWita-err" className="text-xs text-red-600">
                      {fieldErrors.endTimeWita}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="lc-zoomUrl" className="text-sm font-semibold text-text-primary">
                  Tautan URL Zoom <span className="text-red-600">*</span>
                </label>
                <Input
                  id="lc-zoomUrl"
                  type="url"
                  value={form.zoomUrl}
                  onChange={(e) => updateFormField('zoomUrl', e.target.value)}
                  placeholder="https://us02web.zoom.us/j/12345678901"
                  aria-invalid={Boolean(fieldErrors.zoomUrl)}
                  aria-describedby={
                    fieldErrors.zoomUrl ? 'lc-zoomUrl-err' : 'lc-zoomUrl-helper'
                  }
                  className={fieldErrors.zoomUrl ? 'border-red-500' : undefined}
                />
                {fieldErrors.zoomUrl ? (
                  <p id="lc-zoomUrl-err" className="text-xs text-red-600">
                    {fieldErrors.zoomUrl}
                  </p>
                ) : (
                  <p id="lc-zoomUrl-helper" className="text-xs text-text-muted">
                    Gunakan tautan resmi HTTPS berdomain zoom.us atau *.zoom.us.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="lc-meetingId" className="text-sm font-semibold text-text-primary">
                    Meeting ID <span className="text-xs font-normal text-text-muted">(Opsional)</span>
                  </label>
                  <Input
                    id="lc-meetingId"
                    value={form.meetingId}
                    onChange={(e) => updateFormField('meetingId', e.target.value)}
                    placeholder="Contoh: 812 3456 7890"
                    aria-invalid={Boolean(fieldErrors.meetingId)}
                    aria-describedby={fieldErrors.meetingId ? 'lc-meetingId-err' : undefined}
                    className={fieldErrors.meetingId ? 'border-red-500' : undefined}
                  />
                  {fieldErrors.meetingId ? (
                    <p id="lc-meetingId-err" className="text-xs text-red-600">
                      {fieldErrors.meetingId}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="lc-passcode" className="text-sm font-semibold text-text-primary">
                    Passcode <span className="text-xs font-normal text-text-muted">(Opsional)</span>
                  </label>
                  <Input
                    id="lc-passcode"
                    value={form.passcode}
                    onChange={(e) => updateFormField('passcode', e.target.value)}
                    placeholder="Contoh: EDUNEXA26"
                    aria-invalid={Boolean(fieldErrors.passcode)}
                    aria-describedby={fieldErrors.passcode ? 'lc-passcode-err' : undefined}
                    className={fieldErrors.passcode ? 'border-red-500' : undefined}
                  />
                  {fieldErrors.passcode ? (
                    <p id="lc-passcode-err" className="text-xs text-red-600">
                      {fieldErrors.passcode}
                    </p>
                  ) : null}
                </div>
              </div>
            </SideDrawerBody>

            <SideDrawerFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDrawer(null)}
                disabled={submitting}
              >
                Batal
              </Button>
              <Button type="submit" size="pill" disabled={submitting}>
                {submitting
                  ? 'Menyimpan...'
                  : drawer?.type === 'edit'
                    ? 'Simpan Perubahan'
                    : 'Simpan Jadwal'}
              </Button>
            </SideDrawerFooter>
          </form>
        </SideDrawerContent>
      </SideDrawer>

      {/* Dialog Konfirmasi Hapus Jadwal */}
      <Dialog open={deleteTarget !== null} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Jadwal Live Class?</DialogTitle>
            <DialogDescription>
              Jadwal <strong>{deleteTarget?.title}</strong> ({deleteTarget?.scheduleDisplayWita})
              akan dihapus permanen dan tidak lagi tampil di aplikasi Murid.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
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
              {submitting ? 'Menghapus...' : 'Ya, Hapus Jadwal'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </BackofficeLayout>
  );
}
