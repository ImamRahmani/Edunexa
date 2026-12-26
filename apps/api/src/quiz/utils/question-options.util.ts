import { BadRequestException } from '@nestjs/common';

export const ALLOWED_OPTION_LABELS = ['A', 'B', 'C', 'D', 'E'] as const;
export type OptionLabel = (typeof ALLOWED_OPTION_LABELS)[number];

export interface QuestionOptionItem {
  label: OptionLabel;
  text: string;
}

export interface ValidatedOptionsResult {
  options: QuestionOptionItem[];
  correctOption: OptionLabel;
}

const MAX_OPTION_TEXT_LENGTH = 1000;

/**
 * BR-006: Validasi struktur opsi pilihan ganda tunggal:
 * - 4 atau 5 opsi berurutan (A–D atau A–E)
 * - Setiap opsi wajib memiliki teks non-kosong
 * - Tepat 1 kunci jawaban benar yang ada pada daftar opsi
 */
export function parseAndValidateQuestionOptions(
  rawOptions: unknown,
  rawCorrectOption: unknown,
): ValidatedOptionsResult {
  let parsed: unknown = rawOptions;

  if (typeof rawOptions === 'string') {
    const trimmed = rawOptions.trim();
    if (!trimmed) {
      throw new BadRequestException({
        errorCode: 'INVALID_OPTIONS',
        message: 'Opsi jawaban wajib diisi (4 atau 5 pilihan).',
        fieldErrors: { options: 'Isi 4 atau 5 opsi jawaban (A–E).' },
      });
    }
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new BadRequestException({
        errorCode: 'INVALID_OPTIONS',
        message: 'Format opsi jawaban tidak valid.',
        fieldErrors: { options: 'Format opsi jawaban harus berupa daftar JSON yang valid.' },
      });
    }
  }

  if (!Array.isArray(parsed)) {
    throw new BadRequestException({
      errorCode: 'INVALID_OPTIONS',
      message: 'Opsi jawaban harus berupa daftar berisi 4 atau 5 pilihan.',
      fieldErrors: { options: 'Sediakan 4 atau 5 opsi jawaban (A–E).' },
    });
  }

  if (parsed.length < 4 || parsed.length > 5) {
    throw new BadRequestException({
      errorCode: 'INVALID_OPTIONS_COUNT',
      message: 'Setiap butir soal wajib memiliki tepat 4 atau 5 opsi jawaban.',
      fieldErrors: { options: 'Jumlah opsi jawaban harus 4 atau 5 (A–D atau A–E).' },
    });
  }

  const expectedLabels = ALLOWED_OPTION_LABELS.slice(0, parsed.length);
  const byLabel = new Map<OptionLabel, string>();

  for (let i = 0; i < parsed.length; i++) {
    const item = parsed[i] as Record<string, unknown> | null;
    if (!item || typeof item !== 'object') {
      throw new BadRequestException({
        errorCode: 'INVALID_OPTIONS',
        message: 'Setiap opsi jawaban wajib memiliki label dan teks.',
        fieldErrors: { options: `Opsi ke-${i + 1} tidak valid.` },
      });
    }

    const rawLabel =
      typeof item.label === 'string' ? item.label.trim().toUpperCase() : expectedLabels[i];
    if (!expectedLabels.includes(rawLabel as OptionLabel)) {
      throw new BadRequestException({
        errorCode: 'INVALID_OPTION_LABEL',
        message: `Label opsi harus berurutan ${expectedLabels[0]} sampai ${expectedLabels[expectedLabels.length - 1]}.`,
        fieldErrors: {
          options: `Gunakan label opsi ${expectedLabels.join(', ')} tanpa duplikasi.`,
        },
      });
    }

    const label = rawLabel as OptionLabel;
    if (byLabel.has(label)) {
      throw new BadRequestException({
        errorCode: 'DUPLICATE_OPTION_LABEL',
        message: `Label opsi ${label} tidak boleh duplikat.`,
        fieldErrors: { options: `Label opsi ${label} muncul lebih dari satu kali.` },
      });
    }

    const text = typeof item.text === 'string' ? item.text.trim() : '';
    if (!text) {
      throw new BadRequestException({
        errorCode: 'EMPTY_OPTION_TEXT',
        message: `Teks untuk opsi ${label} wajib diisi.`,
        fieldErrors: { options: `Teks jawaban pada opsi ${label} tidak boleh kosong.` },
      });
    }

    if (text.length > MAX_OPTION_TEXT_LENGTH) {
      throw new BadRequestException({
        errorCode: 'OPTION_TEXT_TOO_LONG',
        message: `Teks opsi ${label} maksimal ${MAX_OPTION_TEXT_LENGTH} karakter.`,
        fieldErrors: { options: `Teks opsi ${label} maksimal ${MAX_OPTION_TEXT_LENGTH} karakter.` },
      });
    }

    byLabel.set(label, text);
  }

  const normalizedOptions: QuestionOptionItem[] = expectedLabels.map((label) => ({
    label,
    text: byLabel.get(label) as string,
  }));

  const normalizedCorrect =
    typeof rawCorrectOption === 'string' ? rawCorrectOption.trim().toUpperCase() : '';

  if (!normalizedCorrect) {
    throw new BadRequestException({
      errorCode: 'CORRECT_OPTION_REQUIRED',
      message: 'Kunci jawaban benar wajib dipilih.',
      fieldErrors: { correctOption: 'Pilih tepat 1 kunci jawaban benar.' },
    });
  }

  if (!expectedLabels.includes(normalizedCorrect as OptionLabel)) {
    throw new BadRequestException({
      errorCode: 'INVALID_CORRECT_OPTION',
      message: `Kunci jawaban harus salah satu dari ${expectedLabels.join(', ')}.`,
      fieldErrors: {
        correctOption: `Pilih kunci jawaban yang sesuai (${expectedLabels.join('–')}).`,
      },
    });
  }

  return {
    options: normalizedOptions,
    correctOption: normalizedCorrect as OptionLabel,
  };
}
