import * as React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckSquare,
  Clock,
  Layers,
  Plus,
  Save,
  Search,
  ShieldAlert,
  Square,
  X,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorState } from '@/components/shared/error-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { CardSkeleton } from '@/components/ui/skeleton';
import { BackofficeLayout } from '@/layouts/backoffice-layout';
import { parseApiError } from '@/lib/api-error';
import {
  catalogApi,
  type CatalogProgram,
  type CatalogSubject,
  type CatalogTopic,
  type ContentStatus,
} from '@/lib/catalog-api';
import {
  OWNERSHIP_TOOLTIP,
  quizApi,
  validateQuizPackageFormClient,
  type QuizQuestion,
} from '@/lib/quiz-api';
import { cn } from '@/lib/utils';

const FIELD_ANCHOR_MAP: Record<string, { id: string; label: string }> = {
  title: { id: 'pkg-title', label: 'Judul Paket Latihan' },
  programId: { id: 'pkg-program', label: 'Program' },
  durationMinutes: { id: 'pkg-duration', label: 'Durasi Timer' },
  status: { id: 'pkg-status-section', label: 'Status Publikasi' },
  questionIds: { id: 'pkg-question-picker', label: 'Daftar Butir Soal' },
};

/**
 * WEB-09 — Penyusun Paket Latihan (Dedicated Page + Question Picker).
 * Ref: FR-025, BR-006, BR-007, AC-025.
 * Toggle `Terbit` otomatis disabled dengan peringatan apabila jumlah soal = 0.
 */
export function QuizPackageEditorPage() {
  const { id } = useParams<{ id: string }>();
  const isEditMode = Boolean(id);
  const navigate = useNavigate();

  const errorSummaryRef = React.useRef<HTMLDivElement | null>(null);

  const [programs, setPrograms] = React.useState<CatalogProgram[]>([]);
  const [subjects, setSubjects] = React.useState<CatalogSubject[]>([]);
  const [topics, setTopics] = React.useState<CatalogTopic[]>([]);
  const [programQuestions, setProgramQuestions] = React.useState<QuizQuestion[]>([]);

  const [loadingPage, setLoadingPage] = React.useState(true);
  const [loadingQuestions, setLoadingQuestions] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [readOnlyReason, setReadOnlyReason] = React.useState<string | null>(null);

  // Metadata form states (selalu dipertahankan saat validasi gagal)
  const [title, setTitle] = React.useState('');
  const [programId, setProgramId] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [useTimer, setUseTimer] = React.useState(false);
  const [durationMinutesInput, setDurationMinutesInput] = React.useState('15');
  const [status, setStatus] = React.useState<ContentStatus>('DRAFT');
  const [selectedQuestionIds, setSelectedQuestionIds] = React.useState<string[]>([]);

  // Question picker filters
  const [pickerSubjectId, setPickerSubjectId] = React.useState('');
  const [pickerTopicId, setPickerTopicId] = React.useState('');
  const [pickerCreator, setPickerCreator] = React.useState<'' | 'me'>('');
  const [pickerSearch, setPickerSearch] = React.useState('');

  const [submitting, setSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});

  const loadInitialData = React.useCallback(async () => {
    setLoadingPage(true);
    setLoadError(null);
    setReadOnlyReason(null);
    try {
      const [progs, subjs, tops] = await Promise.all([
        catalogApi.listPrograms(),
        catalogApi.listSubjects(),
        catalogApi.listTopics(),
      ]);
      setPrograms(progs);
      setSubjects(subjs);
      setTopics(tops);

      if (id) {
        const pkg = await quizApi.getQuizPackage(id);
        setTitle(pkg.title);
        setProgramId(pkg.programId);
        setDescription(pkg.description ?? '');
        setUseTimer(pkg.durationMinutes !== null);
        setDurationMinutesInput(pkg.durationMinutes !== null ? String(pkg.durationMinutes) : '15');
        setStatus(pkg.status);
        setSelectedQuestionIds(pkg.questionIds);
        if (!pkg.canEdit) {
          setReadOnlyReason(OWNERSHIP_TOOLTIP);
        }
      } else if (progs.length > 0) {
        setProgramId((prev) => prev || progs[0].id);
      }
    } catch (err) {
      setLoadError(parseApiError(err).message);
    } finally {
      setLoadingPage(false);
    }
  }, [id]);

  React.useEffect(() => {
    void loadInitialData();
  }, [loadInitialData]);

  // Muat seluruh butir soal pada Program terpilih untuk Question Picker
  React.useEffect(() => {
    if (!programId) {
      setProgramQuestions([]);
      return;
    }
    let active = true;
    setLoadingQuestions(true);
    quizApi
      .listQuestions({ programId })
      .then((list) => {
        if (!active) return;
        setProgramQuestions(list);
      })
      .catch(() => {
        if (!active) return;
        setProgramQuestions([]);
      })
      .finally(() => {
        if (active) setLoadingQuestions(false);
      });

    return () => {
      active = false;
    };
  }, [programId]);

  // AC-025: Jika seluruh soal dihapus hingga 0 saat sedang berstatus PUBLISHED, turunkan ke DRAFT
  React.useEffect(() => {
    if (selectedQuestionIds.length === 0 && status === 'PUBLISHED') {
      setStatus('DRAFT');
    }
  }, [selectedQuestionIds.length, status]);

  const pickerSubjects = React.useMemo(() => {
    if (!programId) return [];
    return subjects.filter((s) => s.programId === programId);
  }, [subjects, programId]);

  const pickerTopics = React.useMemo(() => {
    if (!programId) return [];
    return topics.filter((t) => {
      if (pickerSubjectId) return t.subjectId === pickerSubjectId;
      return t.subject.programId === programId;
    });
  }, [topics, programId, pickerSubjectId]);

  const questionById = React.useMemo(() => {
    const map = new Map<string, QuizQuestion>();
    for (const q of programQuestions) {
      map.set(q.id, q);
    }
    return map;
  }, [programQuestions]);

  const filteredPickerQuestions = React.useMemo(() => {
    const keyword = pickerSearch.trim().toLowerCase();
    return programQuestions.filter((q) => {
      if (pickerSubjectId && q.topic.subjectId !== pickerSubjectId) return false;
      if (pickerTopicId && q.topicId !== pickerTopicId) return false;
      if (pickerCreator === 'me' && !q.isOwnedByMe) return false;
      if (keyword) {
        const hay = `${q.questionText} ${q.topic.title} ${q.topic.subject.name}`.toLowerCase();
        if (!hay.includes(keyword)) return false;
      }
      return true;
    });
  }, [programQuestions, pickerSubjectId, pickerTopicId, pickerCreator, pickerSearch]);

  const selectedQuestionsResolved = React.useMemo(() => {
    return selectedQuestionIds
      .map((qId) => questionById.get(qId))
      .filter((q): q is QuizQuestion => Boolean(q));
  }, [selectedQuestionIds, questionById]);

  const topicBreakdown = React.useMemo(() => {
    const map = new Map<string, { topicTitle: string; count: number }>();
    for (const q of selectedQuestionsResolved) {
      const existing = map.get(q.topicId);
      if (existing) existing.count += 1;
      else map.set(q.topicId, { topicTitle: q.topic.title, count: 1 });
    }
    return Array.from(map.values());
  }, [selectedQuestionsResolved]);

  const handleProgramChange = (nextProgramId: string) => {
    if (nextProgramId === programId) return;
    setProgramId(nextProgramId);
    setPickerSubjectId('');
    setPickerTopicId('');
    setSelectedQuestionIds([]);
    if (status === 'PUBLISHED') setStatus('DRAFT');
  };

  const toggleQuestion = (qId: string) => {
    if (readOnlyReason) return;
    setSelectedQuestionIds((prev) =>
      prev.includes(qId) ? prev.filter((item) => item !== qId) : [...prev, qId],
    );
    if (fieldErrors.questionIds || fieldErrors.status) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next.questionIds;
        delete next.status;
        return next;
      });
    }
  };

  const moveSelected = (index: number, direction: -1 | 1) => {
    if (readOnlyReason) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= selectedQuestionIds.length) return;
    setSelectedQuestionIds((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(targetIndex, 0, moved);
      return copy;
    });
  };

  const handleSelectAllVisible = () => {
    if (readOnlyReason) return;
    setSelectedQuestionIds((prev) => {
      const set = new Set(prev);
      for (const q of filteredPickerQuestions) {
        set.add(q.id);
      }
      return Array.from(set);
    });
  };

  const focusErrorSummary = () => {
    window.requestAnimationFrame(() => {
      errorSummaryRef.current?.focus();
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnlyReason) return;

    setSubmitError(null);
    const clientErrors = validateQuizPackageFormClient({
      programId,
      title,
      useTimer,
      durationMinutesInput,
      status,
      questionIds: selectedQuestionIds,
    });

    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      setSubmitError('Periksa kembali kolom yang ditandai merah sebelum menyimpan paket.');
      focusErrorSummary();
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      const payload = {
        programId,
        title: title.trim(),
        description: description.trim() || null,
        durationMinutes: useTimer ? Number(durationMinutesInput.trim()) : null,
        status,
        questionIds: selectedQuestionIds,
      };

      if (isEditMode && id) {
        const res = await quizApi.updateQuizPackage(id, payload);
        navigate('/quiz-packages', { state: { feedbackMessage: res.message } });
      } else {
        const res = await quizApi.createQuizPackage(payload);
        navigate('/quiz-packages', { state: { feedbackMessage: res.message } });
      }
    } catch (err) {
      const parsed = parseApiError(err);
      setSubmitError(parsed.message);
      setFieldErrors(parsed.fieldErrors);
      focusErrorSummary();
    } finally {
      setSubmitting(false);
    }
  };

  const canPublish = selectedQuestionIds.length > 0;
  const errorEntries = Object.entries(fieldErrors);

  return (
    <BackofficeLayout
      title={isEditMode ? 'Susun & Ubah Paket Latihan' : 'Buat Paket Latihan Baru'}
      subtitle="Atur metadata paket, timer opsional, status terbit, dan pilih butir soal (WEB-09)"
      actions={
        <div className="flex items-center gap-2.5">
          <Button asChild variant="outline" size="sm">
            <Link to="/quiz-packages">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Kembali ke Paket Latihan
            </Link>
          </Button>
          <Button
            type="submit"
            form="quiz-package-editor-form"
            size="pill"
            disabled={loadingPage || submitting || Boolean(readOnlyReason)}
            title={readOnlyReason ?? undefined}
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            {submitting
              ? 'Menyimpan...'
              : isEditMode
                ? 'Simpan Perubahan'
                : 'Simpan Paket Latihan'}
          </Button>
        </div>
      }
    >
      {loadingPage ? (
        <div className="space-y-6">
          <CardSkeleton />
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <div className="xl:col-span-7">
              <CardSkeleton />
            </div>
            <div className="xl:col-span-5">
              <CardSkeleton />
            </div>
          </div>
        </div>
      ) : loadError ? (
        <ErrorState
          title="Gagal memuat penyusun paket latihan"
          message={loadError}
          onRetry={loadInitialData}
        />
      ) : (
        <form id="quiz-package-editor-form" onSubmit={handleSubmit} noValidate className="space-y-6">
          {readOnlyReason ? (
            <div
              role="status"
              className="flex items-start gap-3 rounded-card border border-amber-300 bg-status-warningBg p-4 text-sm text-status-warningText"
            >
              <ShieldAlert
                className="mt-0.5 h-5 w-5 shrink-0 text-status-warningIcon"
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold">Mode Hanya Baca</p>
                <p className="mt-0.5 text-xs">{readOnlyReason}</p>
              </div>
            </div>
          ) : null}

          {submitError || errorEntries.length > 0 ? (
            <div
              ref={errorSummaryRef}
              role="alert"
              tabIndex={-1}
              aria-labelledby="pkg-error-summary-title"
              className="rounded-card border border-red-200 bg-status-dangerBg p-4 text-sm text-status-dangerText focus:outline-none focus:ring-2 focus:ring-red-500"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle
                  className="mt-0.5 h-5 w-5 shrink-0 text-status-dangerIcon"
                  aria-hidden="true"
                />
                <div className="space-y-1.5">
                  <h2 id="pkg-error-summary-title" className="font-semibold">
                    {submitError ?? 'Terdapat kesalahan validasi pada paket latihan.'}
                  </h2>
                  {errorEntries.length > 0 ? (
                    <ul className="list-disc space-y-1 pl-5 text-xs">
                      {errorEntries.map(([key, msg]) => {
                        const target = FIELD_ANCHOR_MAP[key];
                        return (
                          <li key={key}>
                            {target ? (
                              <a
                                href={`#${target.id}`}
                                className="font-semibold underline hover:opacity-80"
                              >
                                {target.label}:
                              </a>
                            ) : null}{' '}
                            {msg}
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}

          {/* BAGIAN 1: Metadata Paket, Timer Opsional & Status Publikasi */}
          <Card>
            <CardHeader>
              <CardTitle>Informasi &amp; Pengaturan Paket</CardTitle>
              <CardDescription>
                Atur judul, Program, timer opsional (minimal 1 menit bila diaktifkan), serta status
                publikasi ke aplikasi Android murid.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-7">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="pkg-title"
                      className="mb-1.5 block text-sm font-semibold text-text-primary"
                    >
                      Judul Paket Latihan <span className="text-red-600">*</span>
                    </label>
                    <Input
                      id="pkg-title"
                      value={title}
                      disabled={Boolean(readOnlyReason)}
                      aria-invalid={Boolean(fieldErrors.title)}
                      onChange={(e) => {
                        setTitle(e.target.value);
                        if (fieldErrors.title) {
                          setFieldErrors((prev) => {
                            const next = { ...prev };
                            delete next.title;
                            return next;
                          });
                        }
                      }}
                      placeholder="Contoh: IELTS Reading Practice #1"
                      className={fieldErrors.title ? 'border-red-500' : undefined}
                    />
                    {fieldErrors.title ? (
                      <p className="mt-1 text-xs font-medium text-red-600">{fieldErrors.title}</p>
                    ) : null}
                  </div>

                  <div>
                    <label
                      htmlFor="pkg-program"
                      className="mb-1.5 block text-sm font-semibold text-text-primary"
                    >
                      Program <span className="text-red-600">*</span>
                    </label>
                    <select
                      id="pkg-program"
                      value={programId}
                      disabled={Boolean(readOnlyReason)}
                      aria-invalid={Boolean(fieldErrors.programId)}
                      onChange={(e) => handleProgramChange(e.target.value)}
                      className={cn(
                        'h-10 w-full rounded-control border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:bg-slate-50',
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
                      <p className="mt-1 text-xs font-medium text-red-600">
                        {fieldErrors.programId}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="pkg-description"
                    className="mb-1.5 block text-sm font-semibold text-text-primary"
                  >
                    Deskripsi Singkat <span className="font-normal text-text-muted">(Opsional)</span>
                  </label>
                  <textarea
                    id="pkg-description"
                    rows={2}
                    value={description}
                    disabled={Boolean(readOnlyReason)}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Petunjuk atau cakupan topik pada paket latihan ini..."
                    className="w-full rounded-control border border-border bg-surface px-3.5 py-2 text-sm text-text-primary placeholder:text-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:bg-slate-50"
                  />
                </div>
              </div>

              {/* Timer & Status Publikasi */}
              <div className="space-y-4 lg:col-span-5">
                {/* Toggle Timer Opsional (BR-007) */}
                <div className="rounded-control border border-border bg-canvas/60 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <label
                      htmlFor="pkg-use-timer"
                      className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-text-primary"
                    >
                      <Clock className="h-4 w-4 text-brand-500" aria-hidden="true" />
                      Gunakan Timer Pengerjaan
                    </label>
                    <input
                      id="pkg-use-timer"
                      type="checkbox"
                      checked={useTimer}
                      disabled={Boolean(readOnlyReason)}
                      onChange={(e) => {
                        setUseTimer(e.target.checked);
                        if (!e.target.checked && fieldErrors.durationMinutes) {
                          setFieldErrors((prev) => {
                            const next = { ...prev };
                            delete next.durationMinutes;
                            return next;
                          });
                        }
                      }}
                      className="h-4 w-4 accent-brand-500"
                    />
                  </div>
                  {useTimer ? (
                    <div className="mt-3">
                      <label
                        htmlFor="pkg-duration"
                        className="mb-1 block text-xs font-medium text-text-secondary"
                      >
                        Durasi Timer (Menit, bilangan bulat ≥ 1) <span className="text-red-600">*</span>
                      </label>
                      <Input
                        id="pkg-duration"
                        type="number"
                        min={1}
                        max={600}
                        step={1}
                        value={durationMinutesInput}
                        disabled={Boolean(readOnlyReason)}
                        aria-invalid={Boolean(fieldErrors.durationMinutes)}
                        onChange={(e) => {
                          setDurationMinutesInput(e.target.value);
                          if (fieldErrors.durationMinutes) {
                            setFieldErrors((prev) => {
                              const next = { ...prev };
                              delete next.durationMinutes;
                              return next;
                            });
                          }
                        }}
                        className={fieldErrors.durationMinutes ? 'border-red-500' : undefined}
                      />
                      {fieldErrors.durationMinutes ? (
                        <p className="mt-1 text-xs font-medium text-red-600">
                          {fieldErrors.durationMinutes}
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-text-muted">
                      Tanpa Timer — murid dapat mengerjakan tanpa batas waktu hitung mundur.
                    </p>
                  )}
                </div>

                {/* Toggle Status Draf / Terbit (AC-025) */}
                <div
                  id="pkg-status-section"
                  className="rounded-control border border-border bg-canvas/60 p-4"
                >
                  <p className="mb-2 text-sm font-semibold text-text-primary">Status Publikasi</p>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={Boolean(readOnlyReason)}
                      onClick={() => setStatus('DRAFT')}
                      aria-pressed={status === 'DRAFT'}
                      className={cn(
                        'rounded-control border px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
                        status === 'DRAFT'
                          ? 'border-slate-700 bg-slate-800 text-white'
                          : 'border-border bg-surface text-text-secondary hover:bg-slate-100',
                      )}
                    >
                      Draf (Tersembunyi)
                    </button>

                    <span
                      title={
                        !canPublish
                          ? 'Tambahkan minimal 1 butir soal sebelum menerbitkan paket.'
                          : undefined
                      }
                      className="block"
                    >
                      <button
                        type="button"
                        disabled={Boolean(readOnlyReason) || !canPublish}
                        onClick={() => setStatus('PUBLISHED')}
                        aria-pressed={status === 'PUBLISHED'}
                        className={cn(
                          'w-full rounded-control border px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:cursor-not-allowed disabled:opacity-50',
                          status === 'PUBLISHED'
                            ? 'border-emerald-700 bg-emerald-600 text-white'
                            : 'border-border bg-surface text-text-secondary hover:bg-emerald-50 hover:text-emerald-700',
                        )}
                      >
                        Terbit (Tampil ke Murid)
                      </button>
                    </span>
                  </div>

                  {!canPublish ? (
                    <div
                      role="note"
                      className="mt-2.5 flex items-start gap-2 rounded-md bg-status-warningBg px-3 py-2 text-xs font-medium text-status-warningText"
                    >
                      <AlertTriangle
                        className="mt-0.5 h-4 w-4 shrink-0 text-status-warningIcon"
                        aria-hidden="true"
                      />
                      <span>
                        Status <strong>Terbit</strong> dinonaktifkan karena jumlah soal masih{' '}
                        <strong>0</strong>. Pilih minimal 1 butir soal di bawah terlebih dahulu.
                      </span>
                    </div>
                  ) : null}

                  {fieldErrors.status ? (
                    <p className="mt-1.5 text-xs font-medium text-red-600">{fieldErrors.status}</p>
                  ) : null}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* BAGIAN 2: Question Picker & Daftar Soal Terpilih */}
          <div id="pkg-question-picker" className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
            {/* KIRI: Question Picker */}
            <Card className="xl:col-span-7">
              <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
                <div>
                  <CardTitle>Question Picker (Bank Soal Program)</CardTitle>
                  <CardDescription>
                    Filter berdasarkan Mapel atau Bab/Topik lalu centang butir soal untuk dimasukkan
                    ke paket ini.
                  </CardDescription>
                </div>
                {!readOnlyReason && filteredPickerQuestions.length > 0 ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleSelectAllVisible}
                  >
                    Pilih Semua Tampak ({filteredPickerQuestions.length})
                  </Button>
                ) : null}
              </CardHeader>

              <CardContent className="space-y-4">
                {/* Filter Picker */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label
                      htmlFor="picker-subject"
                      className="mb-1 block text-xs font-medium text-text-secondary"
                    >
                      Mata Pelajaran
                    </label>
                    <select
                      id="picker-subject"
                      value={pickerSubjectId}
                      onChange={(e) => {
                        setPickerSubjectId(e.target.value);
                        setPickerTopicId('');
                      }}
                      className="h-9 w-full rounded-control border border-border bg-surface px-2.5 text-xs text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                    >
                      <option value="">Semua Mapel</option>
                      {pickerSubjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="picker-topic"
                      className="mb-1 block text-xs font-medium text-text-secondary"
                    >
                      Bab / Topik
                    </label>
                    <select
                      id="picker-topic"
                      value={pickerTopicId}
                      onChange={(e) => setPickerTopicId(e.target.value)}
                      className="h-9 w-full rounded-control border border-border bg-surface px-2.5 text-xs text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                    >
                      <option value="">Semua Topik</option>
                      {pickerTopics.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="picker-creator"
                      className="mb-1 block text-xs font-medium text-text-secondary"
                    >
                      Pembuat
                    </label>
                    <select
                      id="picker-creator"
                      value={pickerCreator}
                      onChange={(e) => setPickerCreator(e.target.value as '' | 'me')}
                      className="h-9 w-full rounded-control border border-border bg-surface px-2.5 text-xs text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                    >
                      <option value="">Semua Pembuat</option>
                      <option value="me">Soal Milik Anda</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="picker-search"
                      className="mb-1 block text-xs font-medium text-text-secondary"
                    >
                      Cari Soal
                    </label>
                    <div className="relative">
                      <Search
                        className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
                        aria-hidden="true"
                      />
                      <Input
                        id="picker-search"
                        value={pickerSearch}
                        onChange={(e) => setPickerSearch(e.target.value)}
                        placeholder="Kata kunci..."
                        className="h-9 pl-8 text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* Daftar Soal Picker */}
                {loadingQuestions ? (
                  <CardSkeleton />
                ) : !programId ? (
                  <EmptyState
                    title="Pilih Program terlebih dahulu"
                    description="Bank soal akan dimuat sesuai Program paket latihan yang dipilih."
                  />
                ) : filteredPickerQuestions.length === 0 ? (
                  <EmptyState
                    title="Belum ada butir soal pada filter ini"
                    description="Tambahkan butir soal bertag topik pada Program ini terlebih dahulu agar dapat dipilih ke dalam paket."
                    action={
                      <Button asChild size="sm" variant="outline">
                        <Link to="/questions/new">
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          Buat Soal Baru
                        </Link>
                      </Button>
                    }
                  />
                ) : (
                  <div className="max-h-[520px] space-y-2.5 overflow-y-auto pr-1">
                    {filteredPickerQuestions.map((q) => {
                      const isSelected = selectedQuestionIds.includes(q.id);
                      return (
                        <button
                          key={q.id}
                          type="button"
                          disabled={Boolean(readOnlyReason)}
                          onClick={() => toggleQuestion(q.id)}
                          aria-pressed={isSelected}
                          className={cn(
                            'flex w-full items-start gap-3 rounded-control border p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:cursor-not-allowed',
                            isSelected
                              ? 'border-brand-500 bg-brand-50/70'
                              : 'border-border bg-surface hover:bg-canvas',
                          )}
                        >
                          <span className="mt-0.5 shrink-0 text-brand-500">
                            {isSelected ? (
                              <CheckSquare className="h-5 w-5" aria-hidden="true" />
                            ) : (
                              <Square className="h-5 w-5 text-slate-400" aria-hidden="true" />
                            )}
                          </span>
                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="line-clamp-2 text-sm font-medium text-text-primary">
                              {q.questionText}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-text-secondary">
                              <span className="rounded-full bg-white px-2 py-0.5 font-semibold text-brand-500 ring-1 ring-border">
                                {q.topic.title}
                              </span>
                              <span>{q.topic.subject.name}</span>
                              <span>•</span>
                              <span>
                                {q.optionCount} Opsi (Kunci {q.correctOption})
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* KANAN: Urutan Soal Terpilih & Ringkasan Distribusi Topik */}
            <Card className="xl:col-span-5">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2">
                    <Layers className="h-4 w-4 text-brand-500" aria-hidden="true" />
                    Soal dalam Paket ({selectedQuestionIds.length})
                  </CardTitle>
                  <StatusBadge
                    variant={selectedQuestionIds.length > 0 ? 'success' : 'warning'}
                    label={selectedQuestionIds.length > 0 ? 'Siap Terbit' : '0 Soal'}
                  />
                </div>
                <CardDescription>
                  Atur urutan tampil soal bagi murid dan cek distribusi topik untuk *Smart
                  Remediation*.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Ringkasan Distribusi Topik */}
                {topicBreakdown.length > 0 ? (
                  <div className="rounded-control border border-border bg-canvas p-3">
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-text-secondary">
                      Distribusi Topik ({topicBreakdown.length} Topik)
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {topicBreakdown.map((item) => (
                        <span
                          key={item.topicTitle}
                          className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-text-primary ring-1 ring-border"
                        >
                          {item.topicTitle}: <strong>{item.count}</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}

                {fieldErrors.questionIds ? (
                  <p className="text-xs font-medium text-red-600">{fieldErrors.questionIds}</p>
                ) : null}

                {selectedQuestionIds.length === 0 ? (
                  <div className="rounded-control border border-dashed border-border bg-canvas/50 p-6 text-center text-xs text-text-muted">
                    Belum ada soal yang dipilih. Centang butir soal dari Question Picker di sebelah
                    kiri.
                  </div>
                ) : (
                  <ol className="max-h-[440px] space-y-2 overflow-y-auto pr-1">
                    {selectedQuestionIds.map((qId, index) => {
                      const q = questionById.get(qId);
                      return (
                        <li
                          key={qId}
                          className="flex items-start gap-2.5 rounded-control border border-border bg-surface p-3"
                        >
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-500">
                            {index + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="line-clamp-2 text-xs font-medium text-text-primary">
                              {q ? q.questionText : 'Memuat detail soal...'}
                            </p>
                            {q ? (
                              <p className="mt-0.5 text-[11px] text-text-secondary">
                                {q.topic.title}
                              </p>
                            ) : null}
                          </div>
                          {!readOnlyReason ? (
                            <div className="flex shrink-0 items-center gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 w-7 p-0"
                                disabled={index === 0}
                                onClick={() => moveSelected(index, -1)}
                                aria-label={`Naikkan urutan soal ${index + 1}`}
                              >
                                <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 w-7 p-0"
                                disabled={index === selectedQuestionIds.length - 1}
                                onClick={() => moveSelected(index, 1)}
                                aria-label={`Turunkan urutan soal ${index + 1}`}
                              >
                                <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 w-7 p-0 text-red-600 hover:bg-red-50 hover:text-red-700"
                                onClick={() => toggleQuestion(qId)}
                                aria-label={`Lepas soal ${index + 1} dari paket`}
                              >
                                <X className="h-3.5 w-3.5" aria-hidden="true" />
                              </Button>
                            </div>
                          ) : null}
                        </li>
                      );
                    })}
                  </ol>
                )}
              </CardContent>
            </Card>
          </div>
        </form>
      )}
    </BackofficeLayout>
  );
}
