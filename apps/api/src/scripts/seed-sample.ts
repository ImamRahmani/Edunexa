import { ContentStatus, PrismaClient, UserRole, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import * as fsp from 'node:fs/promises';
import * as path from 'node:path';
import { extractYoutubeVideoId } from '../catalog/utils/youtube.util';
import {
  sanitizeStorageKey,
  validateFileMagicBytes,
} from '../common/storage/file-validator.util';
import {
  buildSamplePdfBuffer,
  buildSamplePngBuffer,
  SampleDiagramVariant,
} from './sample-binary.util';

const prisma = new PrismaClient();
const BCRYPT_COST_FACTOR = 10;

const SAMPLE_IDS = {
  // Topics (deterministic UUIDs untuk idempotensi penuh)
  topicSmaTrig: '10000000-0000-4000-8000-000000000101',
  topicSmaQuad: '10000000-0000-4000-8000-000000000102', // 0 Video PUBLISHED + 1 PDF PUBLISHED (AC-016)
  topicSmaNewton: '10000000-0000-4000-8000-000000000103',
  topicEngPresent: '10000000-0000-4000-8000-000000000201',
  topicEngPerfect: '10000000-0000-4000-8000-000000000202',
  topicIeltsTfng: '10000000-0000-4000-8000-000000000301',
  topicIeltsHeadings: '10000000-0000-4000-8000-000000000302',

  // Videos
  vidSmaTrig1: '20000000-0000-4000-8000-000000000101',
  vidSmaTrig2: '20000000-0000-4000-8000-000000000102',
  vidSmaTrigBroken: '20000000-0000-4000-8000-000000000103', // AC-006 broken YouTube link
  vidSmaQuadDraft: '20000000-0000-4000-8000-000000000104', // DRAFT only pada topik fallback PDF
  vidSmaNewton1: '20000000-0000-4000-8000-000000000105',
  vidSmaNewton2: '20000000-0000-4000-8000-000000000106',
  vidEngPresent1: '20000000-0000-4000-8000-000000000201',
  vidEngPresent2: '20000000-0000-4000-8000-000000000202',
  vidEngPerfect1: '20000000-0000-4000-8000-000000000203',
  vidIeltsTfng1: '20000000-0000-4000-8000-000000000301',
  vidIeltsTfngDraft: '20000000-0000-4000-8000-000000000302', // DRAFT untuk AC-005 & AC-015
  vidIeltsHeadings1: '20000000-0000-4000-8000-000000000303',

  // PDF Modules
  pdfSmaTrig: '30000000-0000-4000-8000-000000000101',
  pdfSmaQuad: '30000000-0000-4000-8000-000000000102', // Fallback PDF AC-016
  pdfSmaNewton: '30000000-0000-4000-8000-000000000103',
  pdfEngPresent: '30000000-0000-4000-8000-000000000201',
  pdfEngPerfect: '30000000-0000-4000-8000-000000000202',
  pdfIeltsTfng: '30000000-0000-4000-8000-000000000301',
  pdfIeltsHeadings: '30000000-0000-4000-8000-000000000302',

  // Questions (14 soal lintas 3 program)
  qSmaTrig1: '40000000-0000-4000-8000-000000000101',
  qSmaTrig2: '40000000-0000-4000-8000-000000000102',
  qSmaQuad1: '40000000-0000-4000-8000-000000000103',
  qSmaQuad2: '40000000-0000-4000-8000-000000000104',
  qSmaNewton1: '40000000-0000-4000-8000-000000000105',
  qSmaNewton2: '40000000-0000-4000-8000-000000000106',
  qEngPresent1: '40000000-0000-4000-8000-000000000201',
  qEngPresent2: '40000000-0000-4000-8000-000000000202',
  qEngPerfect1: '40000000-0000-4000-8000-000000000203',
  qEngPerfect2: '40000000-0000-4000-8000-000000000204',
  qIeltsTfng1: '40000000-0000-4000-8000-000000000301',
  qIeltsTfng2: '40000000-0000-4000-8000-000000000302',
  qIeltsHeadings1: '40000000-0000-4000-8000-000000000303',
  qIeltsHeadings2: '40000000-0000-4000-8000-000000000304',

  // Quiz Packages (5 paket: 4 PUBLISHED bertimer & tanpa timer, 1 DRAFT)
  pkgSmaTimed: '50000000-0000-4000-8000-000000000101',
  pkgSmaUntimed: '50000000-0000-4000-8000-000000000102',
  pkgEngTimed: '50000000-0000-4000-8000-000000000201',
  pkgIeltsTimed: '50000000-0000-4000-8000-000000000301',
  pkgIeltsDraft: '50000000-0000-4000-8000-000000000302',

  // Live Classes (4 jadwal: LIVE/JOINABLE, UPCOMING hari ini, UPCOMING besok, ARCHIVED)
  liveSmaNow: '60000000-0000-4000-8000-000000000101',
  liveEngUpcoming: '60000000-0000-4000-8000-000000000201',
  liveIeltsUpcoming: '60000000-0000-4000-8000-000000000301',
  liveSmaArchived: '60000000-0000-4000-8000-000000000102',
} as const;

const DEFAULT_PROGRAMS = [
  {
    slug: 'sd',
    name: 'SD',
    description: 'Program pendampingan belajar jenjang Sekolah Dasar (SD).',
    displayOrder: 1,
  },
  {
    slug: 'smp',
    name: 'SMP',
    description: 'Program pendampingan belajar jenjang Sekolah Menengah Pertama (SMP).',
    displayOrder: 2,
  },
  {
    slug: 'sma',
    name: 'SMA',
    description: 'Program pendampingan belajar jenjang Sekolah Menengah Atas (SMA).',
    displayOrder: 3,
  },
  {
    slug: 'bahasa-inggris',
    name: 'Bahasa Inggris',
    description: 'Program penguasaan Bahasa Inggris umum dan akademik.',
    displayOrder: 4,
  },
  {
    slug: 'ielts',
    name: 'IELTS',
    description: 'Program persiapan tes kemampuan Bahasa Inggris IELTS.',
    displayOrder: 5,
  },
] as const;

function resolveStorageRoot(): string {
  const configured = process.env.STORAGE_ROOT || '/data/edunexa_storage';
  return path.resolve(configured);
}

async function writeValidatedSamplePdf(
  storageRoot: string,
  storageKey: string,
  originalFilename: string,
  title: string,
  subtitle: string,
  program: string,
  lines: string[],
): Promise<number> {
  const safeKey = sanitizeStorageKey(storageKey);
  const buffer = buildSamplePdfBuffer({ title, subtitle, program, lines });
  const check = validateFileMagicBytes('pdf', buffer, originalFilename);
  if (!check.valid) {
    throw new Error(`PDF sampel tidak valid (${storageKey}): ${check.message}`);
  }
  const pdfDir = path.join(storageRoot, 'pdfs');
  await fsp.mkdir(pdfDir, { recursive: true });
  await fsp.writeFile(path.join(pdfDir, safeKey), buffer);
  return buffer.length;
}

async function writeValidatedSamplePng(
  storageRoot: string,
  storageKey: string,
  variant: SampleDiagramVariant,
): Promise<number> {
  const safeKey = sanitizeStorageKey(storageKey);
  const buffer = buildSamplePngBuffer(variant);
  const check = validateFileMagicBytes('image', buffer, safeKey);
  if (!check.valid) {
    throw new Error(`Gambar PNG sampel tidak valid (${storageKey}): ${check.message}`);
  }
  const imgDir = path.join(storageRoot, 'images');
  await fsp.mkdir(imgDir, { recursive: true });
  await fsp.writeFile(path.join(imgDir, safeKey), buffer);
  return buffer.length;
}

async function ensurePrograms() {
  const bySlug = new Map<string, { id: string; slug: string; name: string }>();
  for (const prog of DEFAULT_PROGRAMS) {
    const saved = await prisma.program.upsert({
      where: { slug: prog.slug },
      update: {
        name: prog.name,
        description: prog.description,
        displayOrder: prog.displayOrder,
      },
      create: {
        slug: prog.slug,
        name: prog.name,
        description: prog.description,
        displayOrder: prog.displayOrder,
      },
      select: { id: true, slug: true, name: true },
    });
    bySlug.set(saved.slug, saved);
  }
  return {
    sma: bySlug.get('sma')!,
    eng: bySlug.get('bahasa-inggris')!,
    ielts: bySlug.get('ielts')!,
  };
}

async function ensureDemoUsers(programs: {
  sma: { id: string };
  eng: { id: string };
  ielts: { id: string };
}) {
  const demoPassword = process.env.SAMPLE_DEMO_PASSWORD || 'EdunexaDemo2026!';
  if (demoPassword.length < 8) {
    throw new Error('SAMPLE_DEMO_PASSWORD minimal 8 karakter.');
  }
  const passwordHash = await bcrypt.hash(demoPassword, BCRYPT_COST_FACTOR);

  // Pastikan akun Admin bootstrap juga tersedia bila database masih kosong
  const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || '';
  if (adminEmail && adminPassword.length >= 8) {
    const adminHash = await bcrypt.hash(adminPassword, BCRYPT_COST_FACTOR);
    await prisma.user.upsert({
      where: { email: adminEmail },
      update: {},
      create: {
        fullName: (process.env.ADMIN_FULL_NAME || 'Admin Edunexa').trim(),
        email: adminEmail,
        phone: null,
        passwordHash: adminHash,
        role: UserRole.ADMIN,
        status: UserStatus.ACTIVE,
        tokenVersion: 1,
      },
    });
  }

  const tentorSma = await prisma.user.upsert({
    where: { email: 'tentor.sma@edunexa.local' },
    update: { fullName: 'Ibu Rina Kartika', role: UserRole.TENTOR },
    create: {
      fullName: 'Ibu Rina Kartika',
      email: 'tentor.sma@edunexa.local',
      phone: null,
      passwordHash,
      role: UserRole.TENTOR,
      status: UserStatus.ACTIVE,
      tokenVersion: 1,
    },
  });

  const tentorIelts = await prisma.user.upsert({
    where: { email: 'tentor.ielts@edunexa.local' },
    update: { fullName: 'Pak Hendra Wijaya', role: UserRole.TENTOR },
    create: {
      fullName: 'Pak Hendra Wijaya',
      email: 'tentor.ielts@edunexa.local',
      phone: null,
      passwordHash,
      role: UserRole.TENTOR,
      status: UserStatus.ACTIVE,
      tokenVersion: 1,
    },
  });

  const studentMulti = await prisma.user.upsert({
    where: { email: 'murid.demo@edunexa.local' },
    update: { fullName: 'Alya Ramadhani', phone: '081241000101', role: UserRole.STUDENT },
    create: {
      fullName: 'Alya Ramadhani',
      email: 'murid.demo@edunexa.local',
      phone: '081241000101',
      passwordHash,
      role: UserRole.STUDENT,
      status: UserStatus.ACTIVE,
      requestedProgramId: programs.sma.id,
      tokenVersion: 1,
    },
  });

  for (const programId of [programs.sma.id, programs.eng.id, programs.ielts.id]) {
    await prisma.studentProgram.upsert({
      where: { userId_programId: { userId: studentMulti.id, programId } },
      update: {},
      create: { userId: studentMulti.id, programId },
    });
  }

  const studentIelts = await prisma.user.upsert({
    where: { email: 'murid.ielts@edunexa.local' },
    update: { fullName: 'Budi Pratama', phone: '081241000102', role: UserRole.STUDENT },
    create: {
      fullName: 'Budi Pratama',
      email: 'murid.ielts@edunexa.local',
      phone: '081241000102',
      passwordHash,
      role: UserRole.STUDENT,
      status: UserStatus.ACTIVE,
      requestedProgramId: programs.ielts.id,
      tokenVersion: 1,
    },
  });

  await prisma.studentProgram.upsert({
    where: { userId_programId: { userId: studentIelts.id, programId: programs.ielts.id } },
    update: {},
    create: { userId: studentIelts.id, programId: programs.ielts.id },
  });

  await prisma.user.upsert({
    where: { email: 'murid.pending@edunexa.local' },
    update: { fullName: 'Citra Lestari', phone: '081241000103', role: UserRole.STUDENT },
    create: {
      fullName: 'Citra Lestari',
      email: 'murid.pending@edunexa.local',
      phone: '081241000103',
      passwordHash,
      role: UserRole.STUDENT,
      status: UserStatus.PENDING,
      requestedProgramId: programs.sma.id,
      tokenVersion: 1,
    },
  });

  await prisma.user.upsert({
    where: { email: 'murid.ditolak@edunexa.local' },
    update: {
      fullName: 'Dimas Saputra',
      phone: '081241000104',
      role: UserRole.STUDENT,
      rejectionReason: 'Belum terdaftar sebagai peserta kelas aktif',
    },
    create: {
      fullName: 'Dimas Saputra',
      email: 'murid.ditolak@edunexa.local',
      phone: '081241000104',
      passwordHash,
      role: UserRole.STUDENT,
      status: UserStatus.REJECTED,
      requestedProgramId: programs.eng.id,
      rejectionReason: 'Belum terdaftar sebagai peserta kelas aktif',
      tokenVersion: 1,
    },
  });

  return { tentorSma, tentorIelts, studentMulti, studentIelts };
}

async function main(): Promise<void> {
  const storageRoot = resolveStorageRoot();
  const programs = await ensurePrograms();
  const users = await ensureDemoUsers(programs);

  // --------------------------------------------------------------------------
  // 1. Mata Pelajaran (Subjects) lintas 3 Program
  // --------------------------------------------------------------------------
  const subSmaMath = await prisma.subject.upsert({
    where: { programId_name: { programId: programs.sma.id, name: 'Matematika Wajib' } },
    update: {
      description: 'Penguatan konsep aljabar, fungsi kuadrat, dan trigonometri SMA.',
      displayOrder: 1,
    },
    create: {
      programId: programs.sma.id,
      name: 'Matematika Wajib',
      description: 'Penguatan konsep aljabar, fungsi kuadrat, dan trigonometri SMA.',
      displayOrder: 1,
    },
  });

  const subSmaPhysics = await prisma.subject.upsert({
    where: { programId_name: { programId: programs.sma.id, name: 'Fisika' } },
    update: {
      description: 'Dinamika gerak lurus, Hukum Newton, dan analisis gaya benda.',
      displayOrder: 2,
    },
    create: {
      programId: programs.sma.id,
      name: 'Fisika',
      description: 'Dinamika gerak lurus, Hukum Newton, dan analisis gaya benda.',
      displayOrder: 2,
    },
  });

  const subEngGrammar = await prisma.subject.upsert({
    where: { programId_name: { programId: programs.eng.id, name: 'Grammar & Structure' } },
    update: {
      description: 'Penguasaan pola kalimat dan tenses Bahasa Inggris akademik maupun sehari-hari.',
      displayOrder: 1,
    },
    create: {
      programId: programs.eng.id,
      name: 'Grammar & Structure',
      description: 'Penguasaan pola kalimat dan tenses Bahasa Inggris akademik maupun sehari-hari.',
      displayOrder: 1,
    },
  });

  const subIeltsReading = await prisma.subject.upsert({
    where: { programId_name: { programId: programs.ielts.id, name: 'IELTS Reading' } },
    update: {
      description: 'Strategi membaca cepat teks akademik IELTS, paraphrasing, dan analisis pertanyaan.',
      displayOrder: 1,
    },
    create: {
      programId: programs.ielts.id,
      name: 'IELTS Reading',
      description: 'Strategi membaca cepat teks akademik IELTS, paraphrasing, dan analisis pertanyaan.',
      displayOrder: 1,
    },
  });

  // --------------------------------------------------------------------------
  // 2. Bab/Topik (7 Topik terurut deterministik)
  // --------------------------------------------------------------------------
  const topicsSpec = [
    {
      id: SAMPLE_IDS.topicSmaTrig,
      subjectId: subSmaMath.id,
      title: 'Trigonometri Dasar & Sudut Istimewa',
      description: 'Perbandingan sinus, kosinus, tangen pada segitiga siku-siku dan nilai sudut istimewa.',
      displayOrder: 1,
      createdById: users.tentorSma.id,
    },
    {
      id: SAMPLE_IDS.topicSmaQuad,
      subjectId: subSmaMath.id,
      title: 'Persamaan Kuadrat & Diskriminan',
      description:
        'Faktorisasi, rumus ABC, dan penentuan jenis akar persamaan kuadrat (topik demo fallback PDF).',
      displayOrder: 2,
      createdById: users.tentorSma.id,
    },
    {
      id: SAMPLE_IDS.topicSmaNewton,
      subjectId: subSmaPhysics.id,
      title: 'Hukum Newton tentang Gerak',
      description: 'Konsep inersia, hubungan gaya-massa-percepatan (F = m x a), dan aksi-reaksi.',
      displayOrder: 1,
      createdById: users.tentorSma.id,
    },
    {
      id: SAMPLE_IDS.topicEngPresent,
      subjectId: subEngGrammar.id,
      title: 'Present Simple vs Present Continuous',
      description: 'Membedakan kebiasaan tetap, fakta umum, dan aktivitas yang sedang berlangsung.',
      displayOrder: 1,
      createdById: users.tentorSma.id,
    },
    {
      id: SAMPLE_IDS.topicEngPerfect,
      subjectId: subEngGrammar.id,
      title: 'Present Perfect vs Past Simple',
      description: 'Pemilihan kata kerja untuk kejadian selesai di masa lalu vs berdampak hingga kini.',
      displayOrder: 2,
      createdById: users.tentorSma.id,
    },
    {
      id: SAMPLE_IDS.topicIeltsTfng,
      subjectId: subIeltsReading.id,
      title: 'Skimming, Scanning & True/False/Not Given',
      description: 'Teknik menemukan informasi spesifik dan membedakan False vs Not Given pada teks IELTS.',
      displayOrder: 1,
      createdById: users.tentorIelts.id,
    },
    {
      id: SAMPLE_IDS.topicIeltsHeadings,
      subjectId: subIeltsReading.id,
      title: 'Matching Headings & Paraphrasing',
      description: 'Menangkap gagasan utama paragraf dan mengenali sinonim akademik dalam soal IELTS.',
      displayOrder: 2,
      createdById: users.tentorIelts.id,
    },
  ];

  for (const t of topicsSpec) {
    await prisma.topic.upsert({
      where: { id: t.id },
      update: {
        subjectId: t.subjectId,
        title: t.title,
        description: t.description,
        displayOrder: t.displayOrder,
        createdById: t.createdById,
      },
      create: t,
    });
  }

  // --------------------------------------------------------------------------
  // 3. Video YouTube (0 file video di server — NFR-006; +1 tautan rusak AC-006)
  // --------------------------------------------------------------------------
  const videosSpec = [
    {
      id: SAMPLE_IDS.vidSmaTrig1,
      topicId: SAMPLE_IDS.topicSmaTrig,
      title: 'Konsep Dasar Perbandingan Trigonometri & Intuisi Geometri',
      youtubeUrl: 'https://www.youtube.com/watch?v=WUvTyaaNkzM',
      status: ContentStatus.PUBLISHED,
      displayOrder: 1,
      createdById: users.tentorSma.id,
    },
    {
      id: SAMPLE_IDS.vidSmaTrig2,
      topicId: SAMPLE_IDS.topicSmaTrig,
      title: 'Visualisasi Vektor & Sudut pada Bidang Kartesius',
      youtubeUrl: 'https://www.youtube.com/watch?v=fNk_zzaMoSs',
      status: ContentStatus.PUBLISHED,
      displayOrder: 2,
      createdById: users.tentorSma.id,
    },
    {
      id: SAMPLE_IDS.vidSmaTrigBroken,
      topicId: SAMPLE_IDS.topicSmaTrig,
      title: 'Latihan Tambahan Trigonometri (Uji Tautan Tidak Tersedia AC-006)',
      youtubeUrl: 'https://www.youtube.com/watch?v=AAAAAAAAAAA',
      status: ContentStatus.PUBLISHED,
      displayOrder: 3,
      createdById: users.tentorSma.id,
    },
    {
      // Sengaja DRAFT agar topik Persamaan Kuadrat punya 0 Video PUBLISHED -> uji fallback PDF AC-016
      id: SAMPLE_IDS.vidSmaQuadDraft,
      topicId: SAMPLE_IDS.topicSmaQuad,
      title: '[Draf] Pembahasan Faktorisasi Persamaan Kuadrat',
      youtubeUrl: 'https://www.youtube.com/watch?v=WUvTyaaNkzM',
      status: ContentStatus.DRAFT,
      displayOrder: 1,
      createdById: users.tentorSma.id,
    },
    {
      id: SAMPLE_IDS.vidSmaNewton1,
      topicId: SAMPLE_IDS.topicSmaNewton,
      title: 'Hukum I, II, dan III Newton dalam Dinamika Gerak',
      youtubeUrl: 'https://www.youtube.com/watch?v=kKKM8Y-u7ds',
      status: ContentStatus.PUBLISHED,
      displayOrder: 1,
      createdById: users.tentorSma.id,
    },
    {
      id: SAMPLE_IDS.vidSmaNewton2,
      topicId: SAMPLE_IDS.topicSmaNewton,
      title: 'Analisis Kinematika & Percepatan pada Garis Lurus',
      youtubeUrl: 'https://www.youtube.com/watch?v=ZM8ECpBuQYE',
      status: ContentStatus.PUBLISHED,
      displayOrder: 2,
      createdById: users.tentorSma.id,
    },
    {
      id: SAMPLE_IDS.vidEngPresent1,
      topicId: SAMPLE_IDS.topicEngPresent,
      title: '6 Minute Grammar: Present Simple and Present Continuous',
      youtubeUrl: 'https://youtu.be/OsW5sV3GMDM',
      status: ContentStatus.PUBLISHED,
      displayOrder: 1,
      createdById: users.tentorSma.id,
    },
    {
      id: SAMPLE_IDS.vidEngPresent2,
      topicId: SAMPLE_IDS.topicEngPresent,
      title: 'Masterclass: How to Choose the Correct English Tense',
      youtubeUrl: 'https://youtu.be/GiI3wjFWSXQ',
      status: ContentStatus.PUBLISHED,
      displayOrder: 2,
      createdById: users.tentorSma.id,
    },
    {
      id: SAMPLE_IDS.vidEngPerfect1,
      topicId: SAMPLE_IDS.topicEngPerfect,
      title: '6 Minute Grammar: Present Perfect and Past Simple',
      youtubeUrl: 'https://youtu.be/jwmKjgwlMk8',
      status: ContentStatus.PUBLISHED,
      displayOrder: 1,
      createdById: users.tentorSma.id,
    },
    {
      id: SAMPLE_IDS.vidIeltsTfng1,
      topicId: SAMPLE_IDS.topicIeltsTfng,
      title: 'Strategi Memahami Konteks & Waktu pada Teks IELTS Reading',
      youtubeUrl: 'https://youtu.be/GiI3wjFWSXQ',
      status: ContentStatus.PUBLISHED,
      displayOrder: 1,
      createdById: users.tentorIelts.id,
    },
    {
      // Sengaja DRAFT untuk uji isolasi AC-005 & AC-015
      id: SAMPLE_IDS.vidIeltsTfngDraft,
      topicId: SAMPLE_IDS.topicIeltsTfng,
      title: '[Draf] Bedah Soal True/False/Not Given Tambahan',
      youtubeUrl: 'https://youtu.be/OsW5sV3GMDM',
      status: ContentStatus.DRAFT,
      displayOrder: 2,
      createdById: users.tentorIelts.id,
    },
    {
      id: SAMPLE_IDS.vidIeltsHeadings1,
      topicId: SAMPLE_IDS.topicIeltsHeadings,
      title: 'Teknik Paraphrasing & Menentukan Gagasan Utama Paragraf IELTS',
      youtubeUrl: 'https://youtu.be/jwmKjgwlMk8',
      status: ContentStatus.PUBLISHED,
      displayOrder: 1,
      createdById: users.tentorIelts.id,
    },
  ];

  for (const v of videosSpec) {
    const youtubeVideoId = extractYoutubeVideoId(v.youtubeUrl);
    if (!youtubeVideoId) {
      throw new Error(`URL YouTube sampel tidak valid: ${v.youtubeUrl}`);
    }
    await prisma.video.upsert({
      where: { id: v.id },
      update: {
        topicId: v.topicId,
        title: v.title,
        youtubeUrl: v.youtubeUrl,
        youtubeVideoId,
        status: v.status,
        displayOrder: v.displayOrder,
        createdById: v.createdById,
      },
      create: {
        id: v.id,
        topicId: v.topicId,
        title: v.title,
        youtubeUrl: v.youtubeUrl,
        youtubeVideoId,
        status: v.status,
        displayOrder: v.displayOrder,
        createdById: v.createdById,
      },
    });
  }

  // --------------------------------------------------------------------------
  // 4. Modul PDF Nyata (%PDF-1.4, <= 10 MB) tersimpan ke edunexa_storage/pdfs
  // --------------------------------------------------------------------------
  const pdfsSpec = [
    {
      id: SAMPLE_IDS.pdfSmaTrig,
      topicId: SAMPLE_IDS.topicSmaTrig,
      title: 'Ringkasan Rumus Trigonometri & Sudut Istimewa',
      storageKey: 'sample-sma-trigonometri.pdf',
      originalFilename: 'ringkasan-trigonometri-sma.pdf',
      program: 'SMA',
      subtitle: 'Matematika Wajib - Bab 1',
      status: ContentStatus.PUBLISHED,
      displayOrder: 1,
      createdById: users.tentorSma.id,
      lines: [
        'A. Perbandingan Trigonometri pada Segitiga Siku-Siku:',
        '   - sin(alpha) = sisi depan / sisi miring (DeMi)',
        '   - cos(alpha) = sisi samping / sisi miring (SaMi)',
        '   - tan(alpha) = sisi depan / sisi samping (DeSa)',
        '',
        'B. Nilai Sudut Istimewa:',
        '   - 30 derajat: sin = 1/2, cos = 1/2 akar(3), tan = 1/3 akar(3)',
        '   - 45 derajat: sin = 1/2 akar(2), cos = 1/2 akar(2), tan = 1',
        '   - 60 derajat: sin = 1/2 akar(3), cos = 1/2, tan = akar(3)',
        '',
        'C. Identitas Dasar: sin^2(alpha) + cos^2(alpha) = 1',
      ],
    },
    {
      // Fallback PDF untuk topik lemah tanpa Video PUBLISHED (AC-016)
      id: SAMPLE_IDS.pdfSmaQuad,
      topicId: SAMPLE_IDS.topicSmaQuad,
      title: 'Modul Ringkas Persamaan Kuadrat & Diskriminan (Fallback PDF)',
      storageKey: 'sample-sma-persamaan-kuadrat.pdf',
      originalFilename: 'modul-persamaan-kuadrat-sma.pdf',
      program: 'SMA',
      subtitle: 'Matematika Wajib - Bab 2',
      status: ContentStatus.PUBLISHED,
      displayOrder: 1,
      createdById: users.tentorSma.id,
      lines: [
        'Bentuk Umum Persamaan Kuadrat: ax^2 + bx + c = 0 (dengan a != 0)',
        '',
        '1. Diskriminan: D = b^2 - 4ac',
        '   - D > 0 : memiliki dua akar real berbeda',
        '   - D = 0 : memiliki dua akar real kembar',
        '   - D < 0 : tidak memiliki akar real',
        '',
        '2. Hubungan Jumlah & Hasil Kali Akar (x1 dan x2):',
        '   - x1 + x2 = -b / a',
        '   - x1 * x2 = c / a',
      ],
    },
    {
      id: SAMPLE_IDS.pdfSmaNewton,
      topicId: SAMPLE_IDS.topicSmaNewton,
      title: 'Ringkasan Hukum I, II, dan III Newton + Contoh Gaya',
      storageKey: 'sample-sma-hukum-newton.pdf',
      originalFilename: 'ringkasan-hukum-newton-fisika.pdf',
      program: 'SMA',
      subtitle: 'Fisika SMA - Dinamika Gerak',
      status: ContentStatus.PUBLISHED,
      displayOrder: 1,
      createdById: users.tentorSma.id,
      lines: [
        '1. Hukum I Newton (Inersia): Sigma F = 0 (benda diam tetap diam / GLB).',
        '2. Hukum II Newton: Sigma F = m * a',
        '   - F = resultan gaya (Newton)',
        '   - m = massa benda (kg)',
        '   - a = percepatan benda (m/s^2)',
        '3. Hukum III Newton (Aksi-Reaksi): F_aksi = -F_reaksi pada dua benda berbeda.',
      ],
    },
    {
      id: SAMPLE_IDS.pdfEngPresent,
      topicId: SAMPLE_IDS.topicEngPresent,
      title: 'Cheat Sheet: Present Simple vs Present Continuous',
      storageKey: 'sample-eng-present-tenses.pdf',
      originalFilename: 'cheat-sheet-present-tenses.pdf',
      program: 'Bahasa Inggris',
      subtitle: 'Grammar & Structure - Unit 1',
      status: ContentStatus.PUBLISHED,
      displayOrder: 1,
      createdById: users.tentorSma.id,
      lines: [
        '1. Present Simple (Subject + V1 / V1+s/es):',
        '   - Used for habits, schedules, and general facts.',
        '   - Signal words: always, usually, every day, on Mondays.',
        '',
        '2. Present Continuous (Subject + am/is/are + V-ing):',
        '   - Used for actions happening right now or temporary situations.',
        '   - Signal words: now, right now, at the moment, currently.',
      ],
    },
    {
      id: SAMPLE_IDS.pdfEngPerfect,
      topicId: SAMPLE_IDS.topicEngPerfect,
      title: 'Panduan Present Perfect vs Past Simple',
      storageKey: 'sample-eng-perfect-past.pdf',
      originalFilename: 'panduan-present-perfect-vs-past-simple.pdf',
      program: 'Bahasa Inggris',
      subtitle: 'Grammar & Structure - Unit 2',
      status: ContentStatus.PUBLISHED,
      displayOrder: 1,
      createdById: users.tentorSma.id,
      lines: [
        '1. Past Simple (V2 / did + V1):',
        '   - Specific finished time in the past (yesterday, in 2024, two days ago).',
        '',
        '2. Present Perfect (have/has + V3):',
        '   - Unspecified time, life experience, or past action with present result.',
        '   - Signal words: since, for, already, yet, ever, never.',
      ],
    },
    {
      id: SAMPLE_IDS.pdfIeltsTfng,
      topicId: SAMPLE_IDS.topicIeltsTfng,
      title: 'IELTS Reading Guide: True / False / Not Given',
      storageKey: 'sample-ielts-reading-tfng.pdf',
      originalFilename: 'ielts-reading-tfng-guide.pdf',
      program: 'IELTS',
      subtitle: 'IELTS Academic Reading - Module 1',
      status: ContentStatus.PUBLISHED,
      displayOrder: 1,
      createdById: users.tentorIelts.id,
      lines: [
        '1. TRUE: The passage directly agrees with the statement (usually paraphrased).',
        '2. FALSE: The passage directly contradicts the statement.',
        '3. NOT GIVEN: There is no information to confirm or contradict the statement.',
        '',
        'Tip: Beware of extreme qualifiers such as "all", "only", "never", or "always".',
      ],
    },
    {
      id: SAMPLE_IDS.pdfIeltsHeadings,
      topicId: SAMPLE_IDS.topicIeltsHeadings,
      title: 'IELTS Reading Guide: Matching Headings & Synonyms',
      storageKey: 'sample-ielts-matching-headings.pdf',
      originalFilename: 'ielts-matching-headings-guide.pdf',
      program: 'IELTS',
      subtitle: 'IELTS Academic Reading - Module 2',
      status: ContentStatus.PUBLISHED,
      displayOrder: 1,
      createdById: users.tentorIelts.id,
      lines: [
        'Step 1: Read the paragraph topic sentence and concluding sentence first.',
        'Step 2: Summarize the main idea in your own words before reading the headings.',
        'Step 3: Match conceptual meaning rather than identical single keywords.',
      ],
    },
  ];

  for (const p of pdfsSpec) {
    const fileSizeBytes = await writeValidatedSamplePdf(
      storageRoot,
      p.storageKey,
      p.originalFilename,
      p.title,
      p.subtitle,
      p.program,
      p.lines,
    );

    await prisma.pdfModule.upsert({
      where: { id: p.id },
      update: {
        topicId: p.topicId,
        title: p.title,
        storageKey: p.storageKey,
        originalFilename: p.originalFilename,
        fileSizeBytes,
        status: p.status,
        displayOrder: p.displayOrder,
        createdById: p.createdById,
      },
      create: {
        id: p.id,
        topicId: p.topicId,
        title: p.title,
        storageKey: p.storageKey,
        originalFilename: p.originalFilename,
        fileSizeBytes,
        status: p.status,
        displayOrder: p.displayOrder,
        createdById: p.createdById,
      },
    });
  }

  // --------------------------------------------------------------------------
  // 5. Gambar PNG Sampel Valid (<= 2 MB) di edunexa_storage/images
  // --------------------------------------------------------------------------
  const imgTrigKey = 'sample-q-sma-trigonometri.png';
  const imgNewtonKey = 'sample-exp-sma-newton.png';
  const imgIeltsChartKey = 'sample-q-ielts-bar-chart.png';

  await writeValidatedSamplePng(storageRoot, imgTrigKey, 'triangle');
  await writeValidatedSamplePng(storageRoot, imgNewtonKey, 'force-vector');
  await writeValidatedSamplePng(storageRoot, imgIeltsChartKey, 'bar-chart');

  // --------------------------------------------------------------------------
  // 6. Bank Soal Bertag Topik (14 Soal lengkap + pembahasan langkah demi langkah)
  // --------------------------------------------------------------------------
  const questionsSpec = [
    // SMA — Trigonometri (2 soal)
    {
      id: SAMPLE_IDS.qSmaTrig1,
      topicId: SAMPLE_IDS.topicSmaTrig,
      passageText: null,
      questionText:
        'Perhatikan ilustrasi segitiga siku-siku ABC (siku-siku di A). Jika panjang sisi depan sudut B adalah 3 cm dan sisi samping sudut B adalah 4 cm, berapakah nilai sin(B)?',
      questionImageKey: imgTrigKey,
      optionsJson: [
        { label: 'A', text: '3/5' },
        { label: 'B', text: '4/5' },
        { label: 'C', text: '3/4' },
        { label: 'D', text: '4/3' },
        { label: 'E', text: '5/3' },
      ],
      correctOption: 'A',
      explanationText:
        'Langkah 1: Hitung sisi miring menggunakan teorema Pythagoras: c = akar(3^2 + 4^2) = akar(9 + 16) = 5 cm.\nLangkah 2: Gunakan definisi sin(B) = sisi depan / sisi miring = 3/5.',
      explanationImageKey: null,
      createdById: users.tentorSma.id,
    },
    {
      id: SAMPLE_IDS.qSmaTrig2,
      topicId: SAMPLE_IDS.topicSmaTrig,
      passageText: null,
      questionText: 'Berapakah hasil dari sin(30°) + cos(60°) + tan(45°)?',
      questionImageKey: null,
      optionsJson: [
        { label: 'A', text: '1' },
        { label: 'B', text: '1,5' },
        { label: 'C', text: '2' },
        { label: 'D', text: '2,5' },
        { label: 'E', text: '3' },
      ],
      correctOption: 'C',
      explanationText:
        'Langkah 1: Ingat nilai sudut istimewa: sin(30°) = 1/2, cos(60°) = 1/2, dan tan(45°) = 1.\nLangkah 2: Jumlahkan seluruhnya: 1/2 + 1/2 + 1 = 2.',
      explanationImageKey: null,
      createdById: users.tentorSma.id,
    },
    // SMA — Persamaan Kuadrat (2 soal — topik tanpa video Terbit untuk uji AC-016)
    {
      id: SAMPLE_IDS.qSmaQuad1,
      topicId: SAMPLE_IDS.topicSmaQuad,
      passageText: null,
      questionText: 'Himpunan penyelesaian dari persamaan kuadrat x² - 5x + 6 = 0 adalah...',
      questionImageKey: null,
      optionsJson: [
        { label: 'A', text: '{-3, -2}' },
        { label: 'B', text: '{-2, 3}' },
        { label: 'C', text: '{2, 3}' },
        { label: 'D', text: '{1, 6}' },
        { label: 'E', text: '{-6, 1}' },
      ],
      correctOption: 'C',
      explanationText:
        'Langkah 1: Cari dua bilangan yang hasil kalinya 6 dan jumlahnya -5, yaitu -2 dan -3.\nLangkah 2: Faktorkan menjadi (x - 2)(x - 3) = 0, sehingga x = 2 atau x = 3.',
      explanationImageKey: null,
      createdById: users.tentorSma.id,
    },
    {
      id: SAMPLE_IDS.qSmaQuad2,
      topicId: SAMPLE_IDS.topicSmaQuad,
      passageText: null,
      questionText:
        'Diketahui persamaan kuadrat x² - 6x + 9 = 0. Berdasarkan nilai diskriminannya (D), jenis akar persamaan tersebut adalah...',
      questionImageKey: null,
      optionsJson: [
        { label: 'A', text: 'Dua akar real berbeda' },
        { label: 'B', text: 'Dua akar real kembar (sama)' },
        { label: 'C', text: 'Tidak memiliki akar real (imajiner)' },
        { label: 'D', text: 'Satu akar positif dan satu akar negatif' },
        { label: 'E', text: 'Memiliki tiga akar real' },
      ],
      correctOption: 'B',
      explanationText:
        'Langkah 1: Identifikasi a = 1, b = -6, c = 9.\nLangkah 2: Hitung D = b² - 4ac = (-6)² - 4(1)(9) = 36 - 36 = 0.\nLangkah 3: Karena D = 0, persamaan memiliki dua akar real kembar.',
      explanationImageKey: null,
      createdById: users.tentorSma.id,
    },
    // SMA — Hukum Newton (2 soal)
    {
      id: SAMPLE_IDS.qSmaNewton1,
      topicId: SAMPLE_IDS.topicSmaNewton,
      passageText: null,
      questionText:
        'Sebuah balok bermassa 4 kg berada di atas lantai datar licin dan ditarik gaya mendatar konstan sebesar 20 N. Berapakah percepatan yang dialami balok tersebut?',
      questionImageKey: null,
      optionsJson: [
        { label: 'A', text: '2 m/s²' },
        { label: 'B', text: '4 m/s²' },
        { label: 'C', text: '5 m/s²' },
        { label: 'D', text: '16 m/s²' },
        { label: 'E', text: '80 m/s²' },
      ],
      correctOption: 'C',
      explanationText:
        'Langkah 1: Gunakan Hukum II Newton: F = m × a.\nLangkah 2: Substitusi F = 20 N dan m = 4 kg, sehingga a = F / m = 20 / 4 = 5 m/s².',
      explanationImageKey: imgNewtonKey,
      createdById: users.tentorSma.id,
    },
    {
      id: SAMPLE_IDS.qSmaNewton2,
      topicId: SAMPLE_IDS.topicSmaNewton,
      passageText: null,
      questionText:
        'Ketika sebuah bus yang melaju kencang tiba-tiba direm mendadak, penumpang di dalamnya terdorong ke depan. Fenomena ini merupakan contoh penerapan dari...',
      questionImageKey: null,
      optionsJson: [
        { label: 'A', text: 'Hukum I Newton (Kelembaman / Inersia)' },
        { label: 'B', text: 'Hukum II Newton (Percepatan)' },
        { label: 'C', text: 'Hukum III Newton (Aksi-Reaksi)' },
        { label: 'D', text: 'Hukum Gravitasi Universal' },
        { label: 'E', text: 'Hukum Kekekalan Muatan' },
      ],
      correctOption: 'A',
      explanationText:
        'Langkah 1: Hukum I Newton menyatakan benda cenderung mempertahankan keadaan geraknya (inersia) jika resultan gaya nol.\nLangkah 2: Tubuh penumpang cenderung tetap bergerak maju saat bus berhenti tiba-tiba.',
      explanationImageKey: null,
      createdById: users.tentorSma.id,
    },
    // Bahasa Inggris — Present Simple vs Continuous (2 soal)
    {
      id: SAMPLE_IDS.qEngPresent1,
      topicId: SAMPLE_IDS.topicEngPresent,
      passageText:
        'Read the short context: "Nadia is a diligent student at Edunexa Makassar. Every weekday afternoon, she reviews her notes for an hour before attending her evening class."',
      questionText:
        'Choose the most accurate sentence to complete the routine: "She usually _____ her vocabulary flashcards at 7 p.m."',
      questionImageKey: null,
      optionsJson: [
        { label: 'A', text: 'study' },
        { label: 'B', text: 'studies' },
        { label: 'C', text: 'is studying' },
        { label: 'D', text: 'studied' },
      ],
      correctOption: 'B',
      explanationText:
        'Langkah 1: Kata keterangan "usually" menunjukkan kebiasaan rutin (Present Simple).\nLangkah 2: Karena subjek tunggal orang ketiga ("She"), kata kerja "study" berubah menjadi "studies".',
      explanationImageKey: null,
      createdById: users.tentorSma.id,
    },
    {
      id: SAMPLE_IDS.qEngPresent2,
      topicId: SAMPLE_IDS.topicEngPresent,
      passageText: null,
      questionText:
        'Complete the dialogue: "Please keep your voice down. The mentor _____ the mock test instructions to the students right now."',
      questionImageKey: null,
      optionsJson: [
        { label: 'A', text: 'explains' },
        { label: 'B', text: 'explained' },
        { label: 'C', text: 'is explaining' },
        { label: 'D', text: 'has explained' },
      ],
      correctOption: 'C',
      explanationText:
        'Langkah 1: Penanda waktu "right now" dan kalimat "Please keep your voice down" menunjukkan aksi yang sedang berlangsung saat ini.\nLangkah 2: Gunakan Present Continuous (is + V-ing) -> "is explaining".',
      explanationImageKey: null,
      createdById: users.tentorSma.id,
    },
    // Bahasa Inggris — Present Perfect vs Past Simple (2 soal)
    {
      id: SAMPLE_IDS.qEngPerfect1,
      topicId: SAMPLE_IDS.topicEngPerfect,
      passageText: null,
      questionText:
        'Choose the correct verb form: "Raka _____ in Makassar since 2021 and still enjoys living near Losari Beach."',
      questionImageKey: null,
      optionsJson: [
        { label: 'A', text: 'lived' },
        { label: 'B', text: 'has lived' },
        { label: 'C', text: 'is living' },
        { label: 'D', text: 'lives' },
      ],
      correctOption: 'B',
      explanationText:
        'Langkah 1: Kata "since 2021" disertai keterangan masih berlangsung hingga sekarang menuntut Present Perfect.\nLangkah 2: Untuk subjek tunggal "Raka", bentuk yang tepat adalah "has lived".',
      explanationImageKey: null,
      createdById: users.tentorSma.id,
    },
    {
      id: SAMPLE_IDS.qEngPerfect2,
      topicId: SAMPLE_IDS.topicEngPerfect,
      passageText: null,
      questionText:
        'Choose the correct verb form: "Our English club _____ a debate workshop at the library last Saturday."',
      questionImageKey: null,
      optionsJson: [
        { label: 'A', text: 'has held' },
        { label: 'B', text: 'holds' },
        { label: 'C', text: 'held' },
        { label: 'D', text: 'is holding' },
      ],
      correctOption: 'C',
      explanationText:
        'Langkah 1: Keterangan waktu lampau spesifik "last Saturday" wajib menggunakan Past Simple (V2).\nLangkah 2: Bentuk V2 dari "hold" adalah "held".',
      explanationImageKey: null,
      createdById: users.tentorSma.id,
    },
    // IELTS — Reading TFNG (2 soal)
    {
      id: SAMPLE_IDS.qIeltsTfng1,
      topicId: SAMPLE_IDS.topicIeltsTfng,
      passageText:
        'Urban Vertical Farming: Over the past decade, several metropolitan cities have converted unused warehouses into vertical farms using hydroponic towers. Studies indicate that these indoor facilities can reduce water consumption by up to 90 percent compared with conventional open-field agriculture. However, high electricity costs for LED grow lights remain a primary barrier to producing staple grain crops such as wheat or rice indoors.',
      questionText:
        'Based on the passage and summary chart, determine whether the statement is TRUE, FALSE, or NOT GIVEN: "Vertical farms can save a substantial amount of water compared to traditional outdoor farming."',
      questionImageKey: imgIeltsChartKey,
      optionsJson: [
        { label: 'A', text: 'TRUE' },
        { label: 'B', text: 'FALSE' },
        { label: 'C', text: 'NOT GIVEN' },
        { label: 'D', text: 'Cannot be determined from English grammar' },
      ],
      correctOption: 'A',
      explanationText:
        'Langkah 1: Temukan kata kunci "water consumption" di teks.\nLangkah 2: Teks menyebutkan "reduce water consumption by up to 90 percent compared with conventional open-field agriculture", yang merupakan parafrasa langsung dari "save a substantial amount of water". Jawaban: TRUE.',
      explanationImageKey: null,
      createdById: users.tentorIelts.id,
    },
    {
      id: SAMPLE_IDS.qIeltsTfng2,
      topicId: SAMPLE_IDS.topicIeltsTfng,
      passageText:
        'Urban Vertical Farming: Over the past decade, several metropolitan cities have converted unused warehouses into vertical farms using hydroponic towers. Studies indicate that these indoor facilities can reduce water consumption by up to 90 percent compared with conventional open-field agriculture. However, high electricity costs for LED grow lights remain a primary barrier to producing staple grain crops such as wheat or rice indoors.',
      questionText:
        'Determine whether the following statement is TRUE, FALSE, or NOT GIVEN: "Most governments currently subsidize electricity bills for vertical farming companies."',
      questionImageKey: null,
      optionsJson: [
        { label: 'A', text: 'TRUE' },
        { label: 'B', text: 'FALSE' },
        { label: 'C', text: 'NOT GIVEN' },
        { label: 'D', text: 'Both TRUE and FALSE' },
      ],
      correctOption: 'C',
      explanationText:
        'Langkah 1: Periksa apakah teks menyebut subsidi pemerintah untuk tagihan listrik.\nLangkah 2: Teks hanya menyebut biaya listrik tinggi menjadi hambatan, tanpa menyinggung kebijakan subsidi pemerintah sama sekali. Oleh karena itu jawabannya NOT GIVEN.',
      explanationImageKey: null,
      createdById: users.tentorIelts.id,
    },
    // IELTS — Matching Headings & Paraphrasing (2 soal)
    {
      id: SAMPLE_IDS.qIeltsHeadings1,
      topicId: SAMPLE_IDS.topicIeltsHeadings,
      passageText:
        'Paragraph B: While early acoustic engineers focused primarily on concert halls, modern urban planners increasingly apply soundscape design to public parks and transit hubs. By positioning water features and dense foliage between busy roads and pedestrian walkways, designers can mask low-frequency traffic noise and measurably lower commuter stress levels.',
      questionText: 'Which heading best summarizes the main idea of Paragraph B?',
      questionImageKey: null,
      optionsJson: [
        { label: 'A', text: 'The history of classical concert hall architecture' },
        { label: 'B', text: 'Using natural elements to improve urban sound environments' },
        { label: 'C', text: 'Why public transport networks are expanding rapidly' },
        { label: 'D', text: 'Legal restrictions on highway vehicle noise' },
      ],
      correctOption: 'B',
      explanationText:
        'Langkah 1: Kalimat utama dan pendukung membahas penerapan desain soundscape menggunakan elemen air dan pepohonan untuk meredam kebisingan kota.\nLangkah 2: Opsi B paling akurat merangkum gagasan keseluruhan paragraf.',
      explanationImageKey: null,
      createdById: users.tentorIelts.id,
    },
    {
      id: SAMPLE_IDS.qIeltsHeadings2,
      topicId: SAMPLE_IDS.topicIeltsHeadings,
      passageText:
        'Paragraph C: Researchers caution that merely planting a single row of trees does little to block highway decibels; effective acoustic buffering requires layered vegetation combined with earthen berms.',
      questionText:
        'In Paragraph C, the phrase "does little to block" is closest in meaning to which IELTS paraphrase?',
      questionImageKey: null,
      optionsJson: [
        { label: 'A', text: 'completely eliminates' },
        { label: 'B', text: 'has minimal effect on reducing' },
        { label: 'C', text: 'dramatically amplifies' },
        { label: 'D', text: 'permanently replaces' },
      ],
      correctOption: 'B',
      explanationText:
        'Langkah 1: "does little to block" bermakna pengaruhnya sangat kecil dalam menghambat kebisingan.\nLangkah 2: Parafrasa akademik yang paling tepat adalah "has minimal effect on reducing".',
      explanationImageKey: null,
      createdById: users.tentorIelts.id,
    },
  ];

  for (const q of questionsSpec) {
    await prisma.question.upsert({
      where: { id: q.id },
      update: {
        topicId: q.topicId,
        passageText: q.passageText,
        questionText: q.questionText,
        questionImageKey: q.questionImageKey,
        optionsJson: q.optionsJson,
        correctOption: q.correctOption,
        explanationText: q.explanationText,
        explanationImageKey: q.explanationImageKey,
        createdById: q.createdById,
        deletedAt: null,
      },
      create: {
        ...q,
        deletedAt: null,
      },
    });
  }

  // --------------------------------------------------------------------------
  // 7. Paket Latihan (Bertimer, Tanpa Timer, Multi-Topik & 1 Draf)
  // --------------------------------------------------------------------------
  const packagesSpec = [
    {
      id: SAMPLE_IDS.pkgSmaTimed,
      programId: programs.sma.id,
      title: 'Tryout Mini SMA: Matematika & Fisika',
      description:
        'Paket latihan multi-topik bertimer (Trigonometri, Persamaan Kuadrat, dan Hukum Newton) untuk menguji analisis kelemahan topik dan Smart Remediation.',
      durationMinutes: 15,
      status: ContentStatus.PUBLISHED,
      createdById: users.tentorSma.id,
      questionIds: [
        SAMPLE_IDS.qSmaTrig1,
        SAMPLE_IDS.qSmaTrig2,
        SAMPLE_IDS.qSmaQuad1,
        SAMPLE_IDS.qSmaQuad2,
        SAMPLE_IDS.qSmaNewton1,
        SAMPLE_IDS.qSmaNewton2,
      ],
    },
    {
      id: SAMPLE_IDS.pkgSmaUntimed,
      programId: programs.sma.id,
      title: 'Latihan Mandiri SMA (Tanpa Batas Waktu)',
      description:
        'Paket latihan fleksibel tanpa timer untuk latihan santai sekaligus verifikasi auto-save & lanjutkan sesi.',
      durationMinutes: null,
      status: ContentStatus.PUBLISHED,
      createdById: users.tentorSma.id,
      questionIds: [
        SAMPLE_IDS.qSmaTrig1,
        SAMPLE_IDS.qSmaTrig2,
        SAMPLE_IDS.qSmaNewton1,
        SAMPLE_IDS.qSmaNewton2,
      ],
    },
    {
      id: SAMPLE_IDS.pkgEngTimed,
      programId: programs.eng.id,
      title: 'Latihan Grammar Bahasa Inggris: Tenses Esensial',
      description:
        'Evaluasi penguasaan Present Simple, Present Continuous, Present Perfect, dan Past Simple.',
      durationMinutes: 10,
      status: ContentStatus.PUBLISHED,
      createdById: users.tentorSma.id,
      questionIds: [
        SAMPLE_IDS.qEngPresent1,
        SAMPLE_IDS.qEngPresent2,
        SAMPLE_IDS.qEngPerfect1,
        SAMPLE_IDS.qEngPerfect2,
      ],
    },
    {
      id: SAMPLE_IDS.pkgIeltsTimed,
      programId: programs.ielts.id,
      title: 'IELTS Reading #1: Academic Passage Drill',
      description:
        'Latihan terfokus True/False/Not Given serta Matching Headings & Paraphrasing dengan teks akademik.',
      durationMinutes: 15,
      status: ContentStatus.PUBLISHED,
      createdById: users.tentorIelts.id,
      questionIds: [
        SAMPLE_IDS.qIeltsTfng1,
        SAMPLE_IDS.qIeltsTfng2,
        SAMPLE_IDS.qIeltsHeadings1,
        SAMPLE_IDS.qIeltsHeadings2,
      ],
    },
    {
      id: SAMPLE_IDS.pkgIeltsDraft,
      programId: programs.ielts.id,
      title: '[Draf] IELTS Reading #2: Simulasi Lanjutan',
      description: 'Paket draf yang belum diterbitkan ke murid.',
      durationMinutes: 20,
      status: ContentStatus.DRAFT,
      createdById: users.tentorIelts.id,
      questionIds: [SAMPLE_IDS.qIeltsTfng1, SAMPLE_IDS.qIeltsHeadings1],
    },
  ];

  for (const pkg of packagesSpec) {
    await prisma.quizPackage.upsert({
      where: { id: pkg.id },
      update: {
        programId: pkg.programId,
        title: pkg.title,
        description: pkg.description,
        durationMinutes: pkg.durationMinutes,
        status: pkg.status,
        createdById: pkg.createdById,
        deletedAt: null,
      },
      create: {
        id: pkg.id,
        programId: pkg.programId,
        title: pkg.title,
        description: pkg.description,
        durationMinutes: pkg.durationMinutes,
        status: pkg.status,
        createdById: pkg.createdById,
        deletedAt: null,
      },
    });

    await prisma.quizPackageQuestion.deleteMany({
      where: { packageId: pkg.id },
    });

    for (let i = 0; i < pkg.questionIds.length; i++) {
      await prisma.quizPackageQuestion.create({
        data: {
          packageId: pkg.id,
          questionId: pkg.questionIds[i],
          displayOrder: i + 1,
        },
      });
    }
  }

  // --------------------------------------------------------------------------
  // 8. Jadwal Live Class Zoom (WITA — LIVE/JOINABLE, UPCOMING, dan ARCHIVED)
  // --------------------------------------------------------------------------
  const nowMs = Date.now();
  const MINUTE = 60 * 1000;
  const HOUR = 60 * MINUTE;

  const liveClassesSpec = [
    {
      // Sedang berlangsung (LIVE) -> tombol Gabung Zoom langsung aktif
      id: SAMPLE_IDS.liveSmaNow,
      programId: programs.sma.id,
      title: 'Bedah Cepat Soal Trigonometri & Hukum Newton SMA',
      instructorName: 'Ibu Rina Kartika',
      startAt: new Date(nowMs - 5 * MINUTE),
      endAt: new Date(nowMs + 55 * MINUTE),
      zoomUrl: 'https://us02web.zoom.us/j/81234567890',
      meetingId: '812 3456 7890',
      passcode: 'EDU2026',
      createdById: users.tentorSma.id,
    },
    {
      // Akan datang (> H-15 mnt) -> tombol Gabung Zoom nonaktif (AC-018/AC-019)
      id: SAMPLE_IDS.liveEngUpcoming,
      programId: programs.eng.id,
      title: 'Klinik Grammar: Memilih Tenses Tanpa Ragu',
      instructorName: 'Ibu Rina Kartika',
      startAt: new Date(nowMs + 3 * HOUR),
      endAt: new Date(nowMs + 4 * HOUR),
      zoomUrl: 'https://us02web.zoom.us/j/82345678901',
      meetingId: '823 4567 8901',
      passcode: 'ENG2026',
      createdById: users.tentorSma.id,
    },
    {
      // Akan datang (besok) — milik Tentor IELTS
      id: SAMPLE_IDS.liveIeltsUpcoming,
      programId: programs.ielts.id,
      title: 'IELTS Reading Intensive: Menaklukkan True/False/Not Given',
      instructorName: 'Pak Hendra Wijaya',
      startAt: new Date(nowMs + 24 * HOUR),
      endAt: new Date(nowMs + 25.5 * HOUR),
      zoomUrl: 'https://us02web.zoom.us/j/83456789012',
      meetingId: '834 5678 9012',
      passcode: 'IELTS75',
      createdById: users.tentorIelts.id,
    },
    {
      // Sudah selesai -> otomatis masuk tab Selesai / Arsip (AC-019)
      id: SAMPLE_IDS.liveSmaArchived,
      programId: programs.sma.id,
      title: 'Review Pekan Lalu: Persamaan Kuadrat & Grafik Parabola',
      instructorName: 'Ibu Rina Kartika',
      startAt: new Date(nowMs - 3 * HOUR),
      endAt: new Date(nowMs - 2 * HOUR),
      zoomUrl: 'https://us02web.zoom.us/j/84567890123',
      meetingId: '845 6789 0123',
      passcode: 'SMA2026',
      createdById: users.tentorSma.id,
    },
  ];

  for (const lc of liveClassesSpec) {
    await prisma.liveClass.upsert({
      where: { id: lc.id },
      update: {
        programId: lc.programId,
        title: lc.title,
        instructorName: lc.instructorName,
        startAt: lc.startAt,
        endAt: lc.endAt,
        zoomUrl: lc.zoomUrl,
        meetingId: lc.meetingId,
        passcode: lc.passcode,
        createdById: lc.createdById,
      },
      create: lc,
    });
  }

  console.log(
    JSON.stringify(
      {
        status: 'ok',
        message: 'Seeder data sampel terkurasi 3 program (SMA, Bahasa Inggris, IELTS) selesai.',
        storageRoot,
        counts: {
          programsSeeded: 3,
          subjects: 4,
          topics: topicsSpec.length,
          videos: videosSpec.length,
          pdfModules: pdfsSpec.length,
          sampleImages: 3,
          questions: questionsSpec.length,
          quizPackages: packagesSpec.length,
          liveClasses: liveClassesSpec.length,
          demoUsers: 6,
          videoFilesOnServer: 0,
        },
        demoAccounts: {
          tentorSma: 'tentor.sma@edunexa.local',
          tentorIelts: 'tentor.ielts@edunexa.local',
          studentMultiProgram: 'murid.demo@edunexa.local',
          studentIeltsOnly: 'murid.ielts@edunexa.local',
          studentPending: 'murid.pending@edunexa.local',
          studentRejected: 'murid.ditolak@edunexa.local',
        },
      },
      null,
      2,
    ),
  );
}

main()
  .catch((error) => {
    console.error('Curated sample seed gagal:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
