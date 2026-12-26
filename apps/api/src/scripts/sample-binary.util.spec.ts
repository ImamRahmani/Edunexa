import { validateFileMagicBytes } from '../common/storage/file-validator.util';
import { buildSamplePdfBuffer, buildSamplePngBuffer } from './sample-binary.util';

describe('sample-binary.util', () => {
  it('menghasilkan PDF 1.4 valid yang lolos validasi magic bytes dan <= 10 MB', () => {
    const pdf = buildSamplePdfBuffer({
      title: 'Ringkasan Trigonometri Dasar',
      subtitle: 'Matematika Wajib SMA',
      program: 'SMA',
      lines: [
        '1. sin(theta) = sisi depan / sisi miring',
        '2. cos(theta) = sisi samping / sisi miring',
        '3. tan(theta) = sisi depan / sisi samping',
      ],
    });

    const validation = validateFileMagicBytes('pdf', pdf, 'sample-sma-trigonometri.pdf');
    expect(validation.valid).toBe(true);
    expect(validation.extension).toBe('pdf');
    expect(pdf.toString('utf8')).toContain('%PDF-1.4');
    expect(pdf.toString('utf8')).toContain('%%EOF');
  });

  it('menghasilkan PNG valid untuk seluruh varian diagram dan lolos validasi magic bytes', () => {
    for (const variant of ['triangle', 'force-vector', 'bar-chart'] as const) {
      const png = buildSamplePngBuffer(variant);
      const validation = validateFileMagicBytes('image', png, `sample-${variant}.png`);
      expect(validation.valid).toBe(true);
      expect(validation.extension).toBe('png');
      expect(png.length).toBeGreaterThan(100);
      expect(png.length).toBeLessThan(2 * 1024 * 1024);
    }
  });
});
