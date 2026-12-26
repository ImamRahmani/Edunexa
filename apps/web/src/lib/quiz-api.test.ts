import { describe, expect, it } from 'vitest';
import {
  MAX_IMAGE_SIZE_BYTES,
  validateImageFileClient,
  validateQuestionFormClient,
  validateQuizPackageFormClient,
} from './quiz-api';

function makeMockFile(name: string, size: number, type = 'image/png'): File {
  const file = new File(['x'], name, { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

describe('quiz-api client validators (BR-005, BR-006, BR-007, AC-024, AC-025)', () => {
  it('AC-024: menolak gambar > 2 MB atau ekstensi bukan jpg/jpeg/png', () => {
    expect(validateImageFileClient(makeMockFile('grafik.gif', 1024, 'image/gif'))).toContain(
      '.jpg, .jpeg, atau .png',
    );
    expect(
      validateImageFileClient(makeMockFile('besar.png', MAX_IMAGE_SIZE_BYTES + 500_000)),
    ).toContain('2 MB');
    expect(validateImageFileClient(makeMockFile('valid.jpg', 500_000, 'image/jpeg'))).toBeNull();
  });

  it('AC-024: menolak soal tanpa tag Topik, teks opsi kosong, atau kunci di luar opsi', () => {
    const errors = validateQuestionFormClient({
      topicId: '',
      questionText: 'Apa ibu kota Indonesia?',
      options: [
        { label: 'A', text: 'Jakarta' },
        { label: 'B', text: '' },
        { label: 'C', text: 'Surabaya' },
        { label: 'D', text: 'Makassar' },
      ],
      correctOption: 'E',
      explanationText: 'Pembahasan.',
      questionImageFile: makeMockFile('oversize.png', MAX_IMAGE_SIZE_BYTES + 1),
    });

    expect(errors.topicId).toBeDefined();
    expect(errors.options).toBeDefined();
    expect(errors.correctOption).toBeDefined();
    expect(errors.questionImage).toBeDefined();
  });

  it('AC-025 & BR-007: memblokir penerbitan paket 0 soal dan timer < 1 menit atau desimal', () => {
    const errors = validateQuizPackageFormClient({
      programId: 'prog-ielts',
      title: 'Paket Kosong',
      useTimer: true,
      durationMinutesInput: '0',
      status: 'PUBLISHED',
      questionIds: [],
    });

    expect(errors.durationMinutes).toBeDefined();
    expect(errors.status).toBeDefined();
    expect(errors.questionIds).toBeDefined();

    const okDraft = validateQuizPackageFormClient({
      programId: 'prog-ielts',
      title: 'Paket Draf Valid',
      useTimer: false,
      durationMinutesInput: '',
      status: 'DRAFT',
      questionIds: [],
    });
    expect(Object.keys(okDraft)).toHaveLength(0);
  });
});
