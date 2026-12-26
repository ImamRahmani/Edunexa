import { BadRequestException } from '@nestjs/common';
import { parseAndValidateQuestionOptions } from './question-options.util';

describe('parseAndValidateQuestionOptions (BR-006)', () => {
  it('menerima 4 opsi (A-D) dalam format array dan menormalkan huruf kapital', () => {
    const result = parseAndValidateQuestionOptions(
      [
        { label: 'a', text: '  Pilihan 1  ' },
        { label: 'b', text: 'Pilihan 2' },
        { label: 'c', text: 'Pilihan 3' },
        { label: 'd', text: 'Pilihan 4' },
      ],
      'b',
    );

    expect(result.correctOption).toBe('B');
    expect(result.options).toEqual([
      { label: 'A', text: 'Pilihan 1' },
      { label: 'B', text: 'Pilihan 2' },
      { label: 'C', text: 'Pilihan 3' },
      { label: 'D', text: 'Pilihan 4' },
    ]);
  });

  it('menerima 5 opsi (A-E) dalam format JSON string (multipart/form-data)', () => {
    const json = JSON.stringify([
      { label: 'A', text: 'Opsi A' },
      { label: 'B', text: 'Opsi B' },
      { label: 'C', text: 'Opsi C' },
      { label: 'D', text: 'Opsi D' },
      { label: 'E', text: 'Opsi E' },
    ]);

    const result = parseAndValidateQuestionOptions(json, 'E');
    expect(result.options).toHaveLength(5);
    expect(result.correctOption).toBe('E');
  });

  it('menolak jumlah opsi < 4 atau > 5', () => {
    expect(() =>
      parseAndValidateQuestionOptions(
        [
          { label: 'A', text: 'Satu' },
          { label: 'B', text: 'Dua' },
          { label: 'C', text: 'Tiga' },
        ],
        'A',
      ),
    ).toThrow(BadRequestException);

    expect(() =>
      parseAndValidateQuestionOptions(
        [
          { label: 'A', text: '1' },
          { label: 'B', text: '2' },
          { label: 'C', text: '3' },
          { label: 'D', text: '4' },
          { label: 'E', text: '5' },
          { label: 'F', text: '6' },
        ],
        'A',
      ),
    ).toThrow(BadRequestException);
  });

  it('menolak kunci jawaban E jika hanya ada 4 opsi (A-D)', () => {
    expect(() =>
      parseAndValidateQuestionOptions(
        [
          { label: 'A', text: '1' },
          { label: 'B', text: '2' },
          { label: 'C', text: '3' },
          { label: 'D', text: '4' },
        ],
        'E',
      ),
    ).toThrow(BadRequestException);
  });

  it('menolak teks opsi kosong atau label duplikat', () => {
    expect(() =>
      parseAndValidateQuestionOptions(
        [
          { label: 'A', text: 'Isi' },
          { label: 'B', text: '   ' },
          { label: 'C', text: 'Isi' },
          { label: 'D', text: 'Isi' },
        ],
        'A',
      ),
    ).toThrow(BadRequestException);

    expect(() =>
      parseAndValidateQuestionOptions(
        [
          { label: 'A', text: '1' },
          { label: 'A', text: '2' },
          { label: 'C', text: '3' },
          { label: 'D', text: '4' },
        ],
        'A',
      ),
    ).toThrow(BadRequestException);
  });
});
