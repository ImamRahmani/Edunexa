import { BadRequestException } from '@nestjs/common';
import {
  buildYoutubeThumbnailUrl,
  extractYoutubeVideoId,
  parseYoutubeUrlOrThrow,
  slugifyProgramName,
} from './youtube.util';

describe('youtube.util', () => {
  it('mengekstrak 11-karakter ID dari berbagai format URL YouTube resmi', () => {
    expect(extractYoutubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe(
      'dQw4w9WgXcQ',
    );
    expect(extractYoutubeVideoId('https://youtu.be/dQw4w9WgXcQ?si=abc123')).toBe('dQw4w9WgXcQ');
    expect(extractYoutubeVideoId('https://m.youtube.com/watch?v=abc_DEF-123&t=42s')).toBe(
      'abc_DEF-123',
    );
    expect(extractYoutubeVideoId('https://www.youtube.com/embed/12345678901')).toBe('12345678901');
    expect(extractYoutubeVideoId('https://www.youtube.com/shorts/abcdefghijk')).toBe('abcdefghijk');
    expect(extractYoutubeVideoId('https://youtube.com/live/ZXCVBNM1234')).toBe('ZXCVBNM1234');
  });

  it('menolak tautan non-YouTube atau ID yang bukan 11 karakter', () => {
    expect(extractYoutubeVideoId('https://vimeo.com/123456789')).toBeNull();
    expect(extractYoutubeVideoId('https://evil-youtube.com/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(extractYoutubeVideoId('https://www.youtube.com/watch?v=short')).toBeNull();
    expect(extractYoutubeVideoId('https://www.youtube.com/watch?v=toolong12345678')).toBeNull();
    expect(extractYoutubeVideoId('not-a-url')).toBeNull();
    expect(extractYoutubeVideoId('javascript:alert(1)')).toBeNull();
  });

  it('parseYoutubeUrlOrThrow melempar BadRequestException dengan fieldErrors.youtubeUrl', () => {
    expect(() => parseYoutubeUrlOrThrow('https://example.com/video.mp4')).toThrow(
      BadRequestException,
    );

    const parsed = parseYoutubeUrlOrThrow('  https://youtu.be/dQw4w9WgXcQ  ');
    expect(parsed.youtubeVideoId).toBe('dQw4w9WgXcQ');
    expect(parsed.normalizedUrl).toBe('https://youtu.be/dQw4w9WgXcQ');
    expect(buildYoutubeThumbnailUrl(parsed.youtubeVideoId)).toBe(
      'https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    );
  });

  it('slugifyProgramName menghasilkan slug konsisten', () => {
    expect(slugifyProgramName('Bahasa Inggris')).toBe('bahasa-inggris');
    expect(slugifyProgramName('  IELTS Preparation 101! ')).toBe('ielts-preparation-101');
  });
});
