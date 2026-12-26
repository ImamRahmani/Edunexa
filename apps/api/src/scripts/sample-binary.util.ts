import { deflateSync } from 'node:zlib';

export interface SamplePdfOptions {
  title: string;
  subtitle: string;
  program: string;
  lines: string[];
}

function escapePdfText(text: string): string {
  // Normalisasi ke ASCII cetak agar kompatibel dengan font bawaan PDF Helvetica
  const ascii = text
    .replace(/[–—]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[^\x20-\x7e]/g, ' ');
  return ascii.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

/**
 * Menghasilkan berkas PDF 1.4 valid (header `%PDF-1.4`, tabel xref akurat, font Helvetica)
 * tanpa dependensi pihak ketiga agar dapat dirender oleh `pdfrx` (Android) dan viewer PDF standar.
 */
export function buildSamplePdfBuffer(options: SamplePdfOptions): Buffer {
  const contentLines: string[] = [
    'BT',
    '/F2 18 Tf',
    '54 760 Td',
    `(${escapePdfText('EDUNEXA HOME - MODUL RINGKASAN')}) Tj`,
    '0 -26 Td',
    '/F2 15 Tf',
    `(${escapePdfText(options.title)}) Tj`,
    '0 -20 Td',
    '/F1 11 Tf',
    `(${escapePdfText(`Program: ${options.program} | ${options.subtitle}`)}) Tj`,
    '0 -16 Td',
    `(${escapePdfText('------------------------------------------------------------------------')}) Tj`,
    '0 -22 Td',
    '/F1 11 Tf',
  ];

  for (const line of options.lines) {
    contentLines.push(`(${escapePdfText(line)}) Tj`);
    contentLines.push('0 -17 Td');
  }

  contentLines.push('0 -16 Td');
  contentLines.push('/F1 9 Tf');
  contentLines.push(
    `(${escapePdfText('Dokumen sampel terkurasi Edunexa Home (MVP Release 1) - Zona Waktu WITA (UTC+8).')}) Tj`,
  );
  contentLines.push('ET');

  const streamBody = `${contentLines.join('\n')}\n`;
  const streamLength = Buffer.byteLength(streamBody, 'utf8');

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `6 0 obj\n<< /Length ${streamLength} >>\nstream\n${streamBody}endstream\nendobj\n`,
  ];

  const header = '%PDF-1.4\n';
  const chunks: Buffer[] = [Buffer.from(header, 'utf8')];
  const offsets: number[] = [0];
  let currentOffset = Buffer.byteLength(header, 'utf8');

  for (const obj of objects) {
    offsets.push(currentOffset);
    const buf = Buffer.from(obj, 'utf8');
    chunks.push(buf);
    currentOffset += buf.length;
  }

  const xrefOffset = currentOffset;
  const xrefLines = [`xref\n0 ${objects.length + 1}\n`, '0000000000 65535 f \n'];
  for (let i = 1; i < offsets.length; i++) {
    xrefLines.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  chunks.push(Buffer.from(xrefLines.join(''), 'utf8'));
  chunks.push(Buffer.from(trailer, 'utf8'));

  return Buffer.concat(chunks);
}

// Tabel CRC32 untuk chunk PNG
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) {
    crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const lengthBuf = Buffer.alloc(4);
  lengthBuf.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lengthBuf, typeBuf, data, crcBuf]);
}

export type SampleDiagramVariant = 'triangle' | 'force-vector' | 'bar-chart';

/**
 * Menghasilkan berkas PNG valid (signature 8-byte, IHDR, IDAT terkompresi zlib, IEND)
 * berisi diagram edukasi sederhana bergaya Royal Indigo (#4F46E5) di atas canvas #F8F9FE.
 */
export function buildSamplePngBuffer(
  variant: SampleDiagramVariant,
  width = 320,
  height = 200,
): Buffer {
  const stride = 1 + width * 3; // 1 filter byte + RGB
  const raw = Buffer.alloc(stride * height);

  // Warna dasar canvas #F8F9FE (248, 249, 254)
  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter None
    for (let x = 0; x < width; x++) {
      const idx = rowStart + 1 + x * 3;
      raw[idx] = 248;
      raw[idx + 1] = 249;
      raw[idx + 2] = 254;
    }
  }

  const setPixel = (x: number, y: number, r: number, g: number, b: number) => {
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    const idx = y * stride + 1 + x * 3;
    raw[idx] = r;
    raw[idx + 1] = g;
    raw[idx + 2] = b;
  };

  const fillRect = (
    x0: number,
    y0: number,
    w: number,
    h: number,
    r: number,
    g: number,
    b: number,
  ) => {
    for (let y = y0; y < y0 + h; y++) {
      for (let x = x0; x < x0 + w; x++) {
        setPixel(x, y, r, g, b);
      }
    }
  };

  const drawLine = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    r: number,
    g: number,
    b: number,
    thickness = 2,
  ) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= steps; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / steps);
      const y = Math.round(y0 + ((y1 - y0) * i) / steps);
      fillRect(x - Math.floor(thickness / 2), y - Math.floor(thickness / 2), thickness, thickness, r, g, b);
    }
  };

  // Bingkai kartu tipis (#E2E8F0)
  fillRect(0, 0, width, 2, 226, 232, 240);
  fillRect(0, height - 2, width, 2, 226, 232, 240);
  fillRect(0, 0, 2, height, 226, 232, 240);
  fillRect(width - 2, 0, 2, height, 226, 232, 240);

  if (variant === 'triangle') {
    // Segitiga siku-siku 3-4-5 (Trigonometri)
    const ax = 70;
    const ay = 160;
    const bx = 250;
    const by = 160;
    const cx = 70;
    const cy = 40;
    drawLine(ax, ay, bx, by, 79, 70, 229, 3); // alas (Royal Indigo)
    drawLine(ax, ay, cx, cy, 79, 70, 229, 3); // tinggi
    drawLine(cx, cy, bx, by, 16, 185, 129, 3); // sisi miring (Emerald)
    // Tanda siku-siku 90 derajat
    drawLine(ax, ay - 16, ax + 16, ay - 16, 15, 23, 42, 2);
    drawLine(ax + 16, ay - 16, ax + 16, ay, 15, 23, 42, 2);
  } else if (variant === 'force-vector') {
    // Diagram balok & vektor gaya Hukum II Newton
    fillRect(30, 150, 260, 4, 148, 163, 184); // lantai
    fillRect(110, 95, 80, 55, 224, 231, 255); // balok pastel indigo
    drawLine(110, 95, 190, 95, 79, 70, 229, 2);
    drawLine(190, 95, 190, 150, 79, 70, 229, 2);
    drawLine(110, 150, 190, 150, 79, 70, 229, 2);
    drawLine(110, 95, 110, 150, 79, 70, 229, 2);
    // Panah gaya ke kanan (F = 20 N)
    drawLine(190, 122, 275, 122, 239, 68, 68, 3);
    drawLine(265, 112, 275, 122, 239, 68, 68, 3);
    drawLine(265, 132, 275, 122, 239, 68, 68, 3);
  } else {
    // Diagram batang (IELTS Academic Reading / Data Summary)
    drawLine(45, 165, 285, 165, 15, 23, 42, 2); // sumbu X
    drawLine(45, 30, 45, 165, 15, 23, 42, 2); // sumbu Y
    fillRect(75, 110, 36, 55, 79, 70, 229);
    fillRect(135, 75, 36, 90, 99, 102, 241);
    fillRect(195, 45, 36, 120, 16, 185, 129);
  }

  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData[8] = 8; // bit depth
  ihdrData[9] = 2; // color type RGB
  ihdrData[10] = 0; // compression
  ihdrData[11] = 0; // filter
  ihdrData[12] = 0; // interlace

  const compressed = deflateSync(raw);

  return Buffer.concat([
    signature,
    makePngChunk('IHDR', ihdrData),
    makePngChunk('IDAT', compressed),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
}
