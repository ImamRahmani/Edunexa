import * as React from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ImagePlus,
  Plus,
  Save,
  ShieldAlert,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AuthenticatedImage } from '@/components/shared/authenticated-image';
import { ErrorState } from '@/components/shared/error-state';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CardSkeleton } from '@/components/ui/skeleton';
import { BackofficeLayout } from '@/layouts/backoffice-layout';
import { parseApiError } from '@/lib/api-error';
import {
  catalogApi,
  formatFileSize,
  type CatalogProgram,
  type CatalogSubject,
  type CatalogTopic,
} from '@/lib/catalog-api';
import {
  OWNERSHIP_TOOLTIP,
  quizApi,
  validateImageFileClient,
  validateQuestionFormClient,
  type OptionLabel,
  type QuestionOption,
} from '@/lib/quiz-api';
import { cn } from '@/lib/utils';

const DEFAULT_FOUR_OPTIONS: QuestionOption[] = [
  { label: 'A', text: '' },
  { label: 'B', text: '' },
  { label: 'C', text: '' },
  { label: 'D', text: '' },
];

const FIELD_ANCHOR_MAP: Record<string, { id: string; label: string }> = {
  topicId: { id: 'q-topic', label: 'Bab / Topik' },
  questionText: { id: 'q-question-text', label: 'Teks Pertanyaan' },
  questionImage: { id: 'q-question-image', label: 'Gambar Soal' },
  explanationText: { id: 'q-explanation-text', label: 'Pembahasan Langkah demi Langkah' },
  explanationImage: { id: 'q-explanation-image', label: 'Gambar Pembahasan' },
  options: { id: 'q-options-section', label: 'Opsi Jawaban (A–E)' },
  correctOption: { id: 'q-options-section', label: 'Kunci Jawaban Benar' },
};

/**
 * WEB-07 — Editor Butir Soal (Dedicated Page 2 Kolom).
 * Ref: FR-024, BR-005, BR-006, AC-024.
 * Kiri: Teks bacaan panjang, pertanyaan, gambar soal (<= 2 MB), pembahasan bertahap + gambar.
 * Kanan: Wajib pilih tepat 1 tag Topik, editor dinamis 4-5 opsi, radio 1 kunci benar.
 */
export function QuestionEditorPage() {
  const { id } = useParams<{ id: string }>();
  const isEditMode = Boolean(id);
  const navigate = useNavigate();

  const errorSummaryRef = React.useRef<HTMLDivElement | null>(null);

  const [programs, setPrograms] = React.useState<CatalogProgram[]>([]);
  const [subjects, setSubjects] = React.useState<CatalogSubject[]>([]);
  const [topics, setTopics] = React.useState<CatalogTopic[]>([]);

  const [loadingPage, setLoadingPage] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [readOnlyReason, setReadOnlyReason] = React.useState<string | null>(null);

  // Form states (selalu dipertahankan saat validasi gagal — AC-024)
  const [selectedProgramId, setSelectedProgramId] = React.useState('');
  const [selectedSubjectId, setSelectedSubjectId] = React.useState('');
  const [topicId, setTopicId] = React.useState('');

  const [passageText, setPassageText] = React.useState('');
  const [questionText, setQuestionText] = React.useState('');
  const [explanationText, setExplanationText] = React.useState('');
  const [options, setOptions] = React.useState<QuestionOption[]>(DEFAULT_FOUR_OPTIONS);
  const [correctOption, setCorrectOption] = React.useState<OptionLabel | ''>('A');

  // Existing & new images
  const [existingQuestionImagePath, setExistingQuestionImagePath] = React.useState<string | null>(
    null,
  );
  const [existingExplanationImagePath, setExistingExplanationImagePath] = React.useState<
    string | null
  >(null);
  const [removeQuestionImage, setRemoveQuestionImage] = React.useState(false);
  const [removeExplanationImage, setRemoveExplanationImage] = React.useState(false);

  const [questionImageFile, setQuestionImageFile] = React.useState<File | null>(null);
  const [explanationImageFile, setExplanationImageFile] = React.useState<File | null>(null);
  const [questionImagePreviewUrl, setQuestionImagePreviewUrl] = React.useState<string | null>(null);
  const [explanationImagePreviewUrl, setExplanationImagePreviewUrl] = React.useState<string | null>(
    null,
  );

  const [submitting, setSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});

  React.useEffect(() => {
    if (!questionImageFile) {
      setQuestionImagePreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(questionImageFile);
    setQuestionImagePreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [questionImageFile]);

  React.useEffect(() => {
    if (!explanationImageFile) {
      setExplanationImagePreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(explanationImageFile);
    setExplanationImagePreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [explanationImageFile]);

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
        const question = await quizApi.getQuestion(id);
        setSelectedProgramId(question.topic.subject.programId);
        setSelectedSubjectId(question.topic.subjectId);
        setTopicId(question.topicId);
        setPassageText(question.passageText ?? '');
        setQuestionText(question.questionText);
        setExplanationText(question.explanationText);
        setOptions(question.options.length >= 4 ? question.options : DEFAULT_FOUR_OPTIONS);
        setCorrectOption(question.correctOption);
        setExistingQuestionImagePath(question.questionImagePath);
        setExistingExplanationImagePath(question.explanationImagePath);
        setRemoveQuestionImage(false);
        setRemoveExplanationImage(false);
        if (!question.canEdit) {
          setReadOnlyReason(OWNERSHIP_TOOLTIP);
        }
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

  const availableSubjects = React.useMemo(() => {
    if (!selectedProgramId) return subjects;
    return subjects.filter((s) => s.programId === selectedProgramId);
  }, [subjects, selectedProgramId]);

  const availableTopics = React.useMemo(() => {
    return topics.filter((t) => {
      if (selectedSubjectId) return t.subjectId === selectedSubjectId;
      if (selectedProgramId) return t.subject.programId === selectedProgramId;
      return true;
    });
  }, [topics, selectedProgramId, selectedSubjectId]);

  const handleOptionTextChange = (label: OptionLabel, text: string) => {
    setOptions((prev) => prev.map((opt) => (opt.label === label ? { ...opt, text } : opt)));
    if (fieldErrors.options) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next.options;
        return next;
      });
    }
  };

  const handleAddOptionE = () => {
    if (options.length >= 5) return;
    setOptions((prev) => [...prev, { label: 'E', text: '' }]);
  };

  const handleRemoveOptionE = () => {
    if (options.length <= 4) return;
    setOptions((prev) => prev.filter((opt) => opt.label !== 'E'));
    if (correctOption === 'E') {
      setCorrectOption('A');
    }
  };

  const handlePickQuestionImage = (file: File | null) => {
    setQuestionImageFile(file);
    if (file) {
      setRemoveQuestionImage(false);
      const err = validateImageFileClient(file);
      setFieldErrors((prev) => {
        const next = { ...prev };
        if (err) next.questionImage = err;
        else delete next.questionImage;
        return next;
      });
    }
  };

  const handlePickExplanationImage = (file: File | null) => {
    setExplanationImageFile(file);
    if (file) {
      setRemoveExplanationImage(false);
      const err = validateImageFileClient(file);
      setFieldErrors((prev) => {
        const next = { ...prev };
        if (err) next.explanationImage = err;
        else delete next.explanationImage;
        return next;
      });
    }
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
    const clientErrors = validateQuestionFormClient({
      topicId,
      questionText,
      options,
      correctOption,
      explanationText,
      questionImageFile,
      explanationImageFile,
    });

    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      setSubmitError('Periksa kembali kolom yang ditandai merah sebelum menyimpan soal.');
      focusErrorSummary();
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      const normalizedOptions = options.map((opt) => ({
        label: opt.label,
        text: opt.text.trim(),
      }));

      if (isEditMode && id) {
        const res = await quizApi.updateQuestion(id, {
          topicId,
          passageText: passageText.trim() || null,
          questionText: questionText.trim(),
          options: normalizedOptions,
          correctOption: correctOption as OptionLabel,
          explanationText: explanationText.trim(),
          questionImageFile,
          explanationImageFile,
          removeQuestionImage,
          removeExplanationImage,
        });
        navigate('/questions', { state: { feedbackMessage: res.message } });
      } else {
        const res = await quizApi.createQuestion({
          topicId,
          passageText: passageText.trim() || null,
          questionText: questionText.trim(),
          options: normalizedOptions,
          correctOption: correctOption as OptionLabel,
          explanationText: explanationText.trim(),
          questionImageFile,
          explanationImageFile,
        });
        navigate('/questions', { state: { feedbackMessage: res.message } });
      }
    } catch (err) {
      // AC-024: Pertahankan seluruh isian form saat server menolak validasi
      const parsed = parseApiError(err);
      setSubmitError(parsed.message);
      setFieldErrors(parsed.fieldErrors);
      focusErrorSummary();
    } finally {
      setSubmitting(false);
    }
  };

  const errorEntries = Object.entries(fieldErrors);

  return (
    <BackofficeLayout
      title={isEditMode ? 'Ubah Butir Soal' : 'Buat Butir Soal Baru'}
      subtitle="Editor 2 kolom dengan pemetaan tepat 1 Topik wajib & pembahasan bertahap (WEB-07)"
      actions={
        <div className="flex items-center gap-2.5">
          <Button asChild variant="outline" size="sm">
            <Link to="/questions">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Kembali ke Bank Soal
            </Link>
          </Button>
          <Button
            type="submit"
            form="question-editor-form"
            size="pill"
            disabled={loadingPage || submitting || Boolean(readOnlyReason)}
            title={readOnlyReason ?? undefined}
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            {submitting
              ? 'Menyimpan...'
              : isEditMode
                ? 'Simpan Perubahan'
                : 'Simpan Butir Soal'}
          </Button>
        </div>
      }
    >
      {loadingPage ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="space-y-4 xl:col-span-7">
            <CardSkeleton />
            <CardSkeleton />
          </div>
          <div className="space-y-4 xl:col-span-5">
            <CardSkeleton />
            <CardSkeleton />
          </div>
        </div>
      ) : loadError ? (
        <ErrorState
          title="Gagal memuat editor soal"
          message={loadError}
          onRetry={loadInitialData}
        />
      ) : (
        <form id="question-editor-form" onSubmit={handleSubmit} noValidate className="space-y-5">
          {readOnlyReason ? (
            <div
              role="status"
              className="flex items-start gap-3 rounded-card border border-amber-300 bg-status-warningBg p-4 text-sm text-status-warningText"
            >
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-status-warningIcon" aria-hidden="true" />
              <div>
                <p className="font-semibold">Mode Hanya Baca</p>
                <p className="mt-0.5 text-xs">{readOnlyReason}</p>
              </div>
            </div>
          ) : null}

          {/* Focusable Error Summary (ui-ux-pro-max WCAG 2.1 AA) */}
          {submitError || errorEntries.length > 0 ? (
            <div
              ref={errorSummaryRef}
              role="alert"
              tabIndex={-1}
              aria-labelledby="question-error-summary-title"
              className="rounded-card border border-red-200 bg-status-dangerBg p-4 text-sm text-status-dangerText focus:outline-none focus:ring-2 focus:ring-red-500"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-status-dangerIcon" aria-hidden="true" />
                <div className="space-y-1.5">
                  <h2 id="question-error-summary-title" className="font-semibold">
                    {submitError ?? 'Terdapat kesalahan validasi pada formulir soal.'}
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

          {/* Layout 2 Kolom Lega (WEB-07) */}
          <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
            {/* KOLOM KIRI: Bacaan Panjang, Pertanyaan, Gambar Soal, Pembahasan & Gambar Pembahasan */}
            <div className="space-y-6 xl:col-span-7">
              <Card>
                <CardHeader>
                  <CardTitle>Konten Pertanyaan</CardTitle>
                  <CardDescription>
                    Mendukung teks bacaan panjang (mis. IELTS Reading / Bahasa Inggris) dan gambar
                    pendukung opsional (`.jpg`, `.jpeg`, `.png`, maks. 2 MB).
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-5">
                  {/* Teks Bacaan Panjang (Opsional) */}
                  <div>
                    <label
                      htmlFor="q-passage-text"
                      className="mb-1.5 block text-sm font-semibold text-text-primary"
                    >
                      Teks Bacaan Panjang <span className="font-normal text-text-muted">(Opsional)</span>
                    </label>
                    <textarea
                      id="q-passage-text"
                      rows={5}
                      value={passageText}
                      disabled={Boolean(readOnlyReason)}
                      onChange={(e) => setPassageText(e.target.value)}
                      placeholder="Tempel paragraf bacaan atau studi kasus panjang jika soal memerlukannya..."
                      className="w-full rounded-control border border-border bg-surface px-3.5 py-2.5 text-sm leading-relaxed text-text-primary placeholder:text-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:cursor-not-allowed disabled:bg-slate-50"
                    />
                    <p className="mt-1 text-xs text-text-muted">
                      {passageText.length.toLocaleString('id-ID')} / 20.000 karakter
                    </p>
                  </div>

                  {/* Teks Pertanyaan (Wajib) */}
                  <div>
                    <label
                      htmlFor="q-question-text"
                      className="mb-1.5 block text-sm font-semibold text-text-primary"
                    >
                      Teks Pertanyaan <span className="text-red-600">*</span>
                    </label>
                    <textarea
                      id="q-question-text"
                      rows={4}
                      value={questionText}
                      disabled={Boolean(readOnlyReason)}
                      aria-invalid={Boolean(fieldErrors.questionText)}
                      aria-describedby={fieldErrors.questionText ? 'q-question-text-err' : undefined}
                      onChange={(e) => {
                        setQuestionText(e.target.value);
                        if (fieldErrors.questionText) {
                          setFieldErrors((prev) => {
                            const next = { ...prev };
                            delete next.questionText;
                            return next;
                          });
                        }
                      }}
                      placeholder="Tulis pertanyaan yang jelas dan terukur..."
                      className={cn(
                        'w-full rounded-control border bg-surface px-3.5 py-2.5 text-sm leading-relaxed text-text-primary placeholder:text-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:cursor-not-allowed disabled:bg-slate-50',
                        fieldErrors.questionText ? 'border-red-500' : 'border-border',
                      )}
                    />
                    {fieldErrors.questionText ? (
                      <p id="q-question-text-err" className="mt-1 text-xs font-medium text-red-600">
                        {fieldErrors.questionText}
                      </p>
                    ) : null}
                  </div>

                  {/* Gambar Soal Opsional */}
                  <div>
                    <label
                      htmlFor="q-question-image"
                      className="mb-1.5 block text-sm font-semibold text-text-primary"
                    >
                      Gambar Soal <span className="font-normal text-text-muted">(Opsional, .jpg/.jpeg/.png ≤ 2 MB)</span>
                    </label>
                    <div className="space-y-3 rounded-control border border-dashed border-border bg-canvas/70 p-4">
                      <div className="flex flex-wrap items-center gap-3">
                        <input
                          id="q-question-image"
                          type="file"
                          accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                          disabled={Boolean(readOnlyReason)}
                          aria-invalid={Boolean(fieldErrors.questionImage)}
                          onChange={(e) => handlePickQuestionImage(e.target.files?.[0] ?? null)}
                          className="block max-w-full text-xs text-text-secondary file:mr-3 file:cursor-pointer file:rounded-control file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-brand-500 hover:file:bg-brand-50/80"
                        />
                        {questionImageFile ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setQuestionImageFile(null);
                              setFieldErrors((prev) => {
                                const next = { ...prev };
                                delete next.questionImage;
                                return next;
                              });
                            }}
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                            Batalkan Pilihan ({formatFileSize(questionImageFile.size)})
                          </Button>
                        ) : null}
                      </div>

                      {questionImagePreviewUrl ? (
                        <img
                          src={questionImagePreviewUrl}
                          alt="Pratinjau gambar soal baru"
                          className="max-h-56 w-auto rounded-control border border-border bg-white object-contain"
                        />
                      ) : existingQuestionImagePath && !removeQuestionImage ? (
                        <div className="space-y-2">
                          <AuthenticatedImage
                            imagePath={existingQuestionImagePath}
                            alt="Gambar soal tersimpan"
                          />
                          {!readOnlyReason ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="text-red-700 hover:bg-red-50"
                              onClick={() => setRemoveQuestionImage(true)}
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Hapus Gambar Soal
                            </Button>
                          ) : null}
                        </div>
                      ) : (
                        <p className="flex items-center gap-1.5 text-xs text-text-muted">
                          <ImagePlus className="h-4 w-4" aria-hidden="true" />
                          Belum ada gambar soal terlampir.
                        </p>
                      )}
                    </div>
                    {fieldErrors.questionImage ? (
                      <p className="mt-1 text-xs font-medium text-red-600">
                        {fieldErrors.questionImage}
                      </p>
                    ) : null}
                  </div>
                </CardContent>
              </Card>

              {/* Pembahasan Langkah demi Langkah */}
              <Card>
                <CardHeader>
                  <CardTitle>Pembahasan Langkah demi Langkah</CardTitle>
                  <CardDescription>
                    Ditampilkan kepada murid setelah menyelesaikan latihan pada layar Pembahasan
                    (`MOB-14`).
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-5">
                  <div>
                    <label
                      htmlFor="q-explanation-text"
                      className="mb-1.5 block text-sm font-semibold text-text-primary"
                    >
                      Teks Pembahasan <span className="text-red-600">*</span>
                    </label>
                    <textarea
                      id="q-explanation-text"
                      rows={5}
                      value={explanationText}
                      disabled={Boolean(readOnlyReason)}
                      aria-invalid={Boolean(fieldErrors.explanationText)}
                      aria-describedby={
                        fieldErrors.explanationText ? 'q-explanation-text-err' : undefined
                      }
                      onChange={(e) => {
                        setExplanationText(e.target.value);
                        if (fieldErrors.explanationText) {
                          setFieldErrors((prev) => {
                            const next = { ...prev };
                            delete next.explanationText;
                            return next;
                          });
                        }
                      }}
                      placeholder="Langkah 1: Identifikasi rumus / kata kunci...&#10;Langkah 2: Hitung / analisis opsi..."
                      className={cn(
                        'w-full rounded-control border bg-surface px-3.5 py-2.5 text-sm leading-relaxed text-text-primary placeholder:text-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:cursor-not-allowed disabled:bg-slate-50',
                        fieldErrors.explanationText ? 'border-red-500' : 'border-border',
                      )}
                    />
                    {fieldErrors.explanationText ? (
                      <p
                        id="q-explanation-text-err"
                        className="mt-1 text-xs font-medium text-red-600"
                      >
                        {fieldErrors.explanationText}
                      </p>
                    ) : null}
                  </div>

                  {/* Gambar Pembahasan Opsional */}
                  <div>
                    <label
                      htmlFor="q-explanation-image"
                      className="mb-1.5 block text-sm font-semibold text-text-primary"
                    >
                      Gambar Pembahasan{' '}
                      <span className="font-normal text-text-muted">
                        (Opsional, .jpg/.jpeg/.png ≤ 2 MB)
                      </span>
                    </label>
                    <div className="space-y-3 rounded-control border border-dashed border-border bg-canvas/70 p-4">
                      <div className="flex flex-wrap items-center gap-3">
                        <input
                          id="q-explanation-image"
                          type="file"
                          accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                          disabled={Boolean(readOnlyReason)}
                          aria-invalid={Boolean(fieldErrors.explanationImage)}
                          onChange={(e) => handlePickExplanationImage(e.target.files?.[0] ?? null)}
                          className="block max-w-full text-xs text-text-secondary file:mr-3 file:cursor-pointer file:rounded-control file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-brand-500 hover:file:bg-brand-50/80"
                        />
                        {explanationImageFile ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setExplanationImageFile(null);
                              setFieldErrors((prev) => {
                                const next = { ...prev };
                                delete next.explanationImage;
                                return next;
                              });
                            }}
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                            Batalkan Pilihan ({formatFileSize(explanationImageFile.size)})
                          </Button>
                        ) : null}
                      </div>

                      {explanationImagePreviewUrl ? (
                        <img
                          src={explanationImagePreviewUrl}
                          alt="Pratinjau gambar pembahasan baru"
                          className="max-h-56 w-auto rounded-control border border-border bg-white object-contain"
                        />
                      ) : existingExplanationImagePath && !removeExplanationImage ? (
                        <div className="space-y-2">
                          <AuthenticatedImage
                            imagePath={existingExplanationImagePath}
                            alt="Gambar pembahasan tersimpan"
                          />
                          {!readOnlyReason ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="text-red-700 hover:bg-red-50"
                              onClick={() => setRemoveExplanationImage(true)}
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Hapus Gambar Pembahasan
                            </Button>
                          ) : null}
                        </div>
                      ) : (
                        <p className="flex items-center gap-1.5 text-xs text-text-muted">
                          <ImagePlus className="h-4 w-4" aria-hidden="true" />
                          Belum ada gambar pembahasan terlampir.
                        </p>
                      )}
                    </div>
                    {fieldErrors.explanationImage ? (
                      <p className="mt-1 text-xs font-medium text-red-600">
                        {fieldErrors.explanationImage}
                      </p>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* KOLOM KANAN: Tag Topik Wajib (Tepat 1) & Editor 4-5 Opsi + Kunci Benar */}
            <div className="space-y-6 xl:col-span-5">
              {/* Pemetaan Topik Wajib */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Tag className="h-4 w-4 text-brand-500" aria-hidden="true" />
                    Pemetaan Tag Topik Wajib
                  </CardTitle>
                  <CardDescription>
                    Setiap butir soal wajib terhubung ke tepat 1 Topik sebagai dasar perhitungan
                    *Smart Remediation* (`&lt; 60%`).
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <label
                      htmlFor="q-program"
                      className="mb-1.5 block text-xs font-semibold text-text-secondary"
                    >
                      Filter Program
                    </label>
                    <select
                      id="q-program"
                      value={selectedProgramId}
                      disabled={Boolean(readOnlyReason)}
                      onChange={(e) => {
                        setSelectedProgramId(e.target.value);
                        setSelectedSubjectId('');
                        setTopicId('');
                      }}
                      className="h-10 w-full rounded-control border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:bg-slate-50"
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
                      htmlFor="q-subject"
                      className="mb-1.5 block text-xs font-semibold text-text-secondary"
                    >
                      Filter Mata Pelajaran
                    </label>
                    <select
                      id="q-subject"
                      value={selectedSubjectId}
                      disabled={Boolean(readOnlyReason)}
                      onChange={(e) => {
                        setSelectedSubjectId(e.target.value);
                        setTopicId('');
                      }}
                      className="h-10 w-full rounded-control border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:bg-slate-50"
                    >
                      <option value="">Semua Mata Pelajaran</option>
                      {availableSubjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.program.name})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="q-topic"
                      className="mb-1.5 block text-sm font-semibold text-text-primary"
                    >
                      Bab / Topik <span className="text-red-600">*</span>
                    </label>
                    <select
                      id="q-topic"
                      value={topicId}
                      disabled={Boolean(readOnlyReason)}
                      aria-invalid={Boolean(fieldErrors.topicId)}
                      aria-describedby={fieldErrors.topicId ? 'q-topic-err' : undefined}
                      onChange={(e) => {
                        const nextTopicId = e.target.value;
                        setTopicId(nextTopicId);
                        const found = topics.find((t) => t.id === nextTopicId);
                        if (found) {
                          setSelectedProgramId(found.subject.programId);
                          setSelectedSubjectId(found.subjectId);
                        }
                        if (fieldErrors.topicId) {
                          setFieldErrors((prev) => {
                            const next = { ...prev };
                            delete next.topicId;
                            return next;
                          });
                        }
                      }}
                      className={cn(
                        'h-10 w-full rounded-control border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:bg-slate-50',
                        fieldErrors.topicId ? 'border-red-500' : 'border-border',
                      )}
                    >
                      <option value="">-- Pilih tepat 1 Bab / Topik --</option>
                      {availableTopics.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title} — {t.subject.name} ({t.subject.program.name})
                        </option>
                      ))}
                    </select>
                    {fieldErrors.topicId ? (
                      <p id="q-topic-err" className="mt-1 text-xs font-medium text-red-600">
                        {fieldErrors.topicId}
                      </p>
                    ) : null}
                  </div>
                </CardContent>
              </Card>

              {/* Editor Opsi Jawaban Dinamis (4-5 Opsi) & Radio 1 Kunci Benar */}
              <Card id="q-options-section">
                <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
                  <div>
                    <CardTitle>Opsi Jawaban &amp; Kunci Benar</CardTitle>
                    <CardDescription>
                      Isi 4 atau 5 opsi (`A`–`E`) dan pilih tepat 1 kunci jawaban benar.
                    </CardDescription>
                  </div>
                  {!readOnlyReason ? (
                    options.length < 5 ? (
                      <Button type="button" variant="outline" size="sm" onClick={handleAddOptionE}>
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        Tambah Opsi E
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="text-red-700 hover:bg-red-50"
                        onClick={handleRemoveOptionE}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Hapus Opsi E
                      </Button>
                    )
                  ) : null}
                </CardHeader>
                <CardContent className="space-y-3">
                  <fieldset className="space-y-3" disabled={Boolean(readOnlyReason)}>
                    <legend className="sr-only">Daftar opsi jawaban dan pemilihan kunci benar</legend>
                    {options.map((opt) => {
                      const isCorrect = correctOption === opt.label;
                      return (
                        <div
                          key={opt.label}
                          className={cn(
                            'rounded-control border p-3 transition-colors',
                            isCorrect
                              ? 'border-brand-500 bg-brand-50/70'
                              : 'border-border bg-surface',
                          )}
                        >
                          <div className="mb-2 flex items-center justify-between gap-2">
                            <label
                              htmlFor={`q-opt-${opt.label}`}
                              className="text-xs font-bold uppercase tracking-wide text-text-primary"
                            >
                              Opsi {opt.label} <span className="text-red-600">*</span>
                            </label>
                            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-text-primary">
                              <input
                                type="radio"
                                name="correctOption"
                                value={opt.label}
                                checked={isCorrect}
                                onChange={() => {
                                  setCorrectOption(opt.label);
                                  if (fieldErrors.correctOption) {
                                    setFieldErrors((prev) => {
                                      const next = { ...prev };
                                      delete next.correctOption;
                                      return next;
                                    });
                                  }
                                }}
                                className="h-4 w-4 accent-brand-500"
                              />
                              <span className={isCorrect ? 'text-brand-500' : 'text-text-secondary'}>
                                {isCorrect ? (
                                  <span className="inline-flex items-center gap-1">
                                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    Kunci Benar
                                  </span>
                                ) : (
                                  'Tandai Benar'
                                )}
                              </span>
                            </label>
                          </div>

                          <textarea
                            id={`q-opt-${opt.label}`}
                            rows={2}
                            value={opt.text}
                            onChange={(e) => handleOptionTextChange(opt.label, e.target.value)}
                            placeholder={`Tulis teks pilihan jawaban ${opt.label}...`}
                            className="w-full rounded-control border border-border bg-white px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:bg-slate-50"
                          />
                        </div>
                      );
                    })}
                  </fieldset>

                  {fieldErrors.options ? (
                    <p className="text-xs font-medium text-red-600">{fieldErrors.options}</p>
                  ) : null}
                  {fieldErrors.correctOption ? (
                    <p className="text-xs font-medium text-red-600">{fieldErrors.correctOption}</p>
                  ) : null}
                </CardContent>
              </Card>
            </div>
          </div>
        </form>
      )}
    </BackofficeLayout>
  );
}
