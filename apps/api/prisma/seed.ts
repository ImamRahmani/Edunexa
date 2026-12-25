import { PrismaClient, UserRole, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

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

const BCRYPT_COST_FACTOR = 10;

async function seedPrograms(): Promise<void> {
  for (const program of DEFAULT_PROGRAMS) {
    await prisma.program.upsert({
      where: { slug: program.slug },
      update: {
        name: program.name,
        description: program.description,
        displayOrder: program.displayOrder,
      },
      create: {
        slug: program.slug,
        name: program.name,
        description: program.description,
        displayOrder: program.displayOrder,
      },
    });
  }
}

async function seedInitialAdmin(): Promise<void> {
  const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || '';
  const adminFullName = (process.env.ADMIN_FULL_NAME || 'Admin Edunexa').trim();

  if (!adminEmail || !adminPassword) {
    throw new Error(
      'ADMIN_EMAIL dan ADMIN_PASSWORD wajib diisi pada environment sebelum menjalankan bootstrap seed.',
    );
  }

  if (adminPassword.length < 8) {
    throw new Error('ADMIN_PASSWORD minimal harus terdiri dari 8 karakter.');
  }

  const passwordHash = await bcrypt.hash(adminPassword, BCRYPT_COST_FACTOR);

  // Idempoten: jika akun Admin sudah ada, jangan menimpa kata sandi/statusnya.
  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      fullName: adminFullName,
      email: adminEmail,
      phone: null,
      passwordHash,
      role: UserRole.ADMIN,
      status: UserStatus.ACTIVE,
      tokenVersion: 1,
    },
  });
}

async function main(): Promise<void> {
  await seedPrograms();
  await seedInitialAdmin();
  console.log('Bootstrap seed selesai: 5 program dasar & akun Admin awal siap.');
}

main()
  .catch((error) => {
    console.error('Bootstrap seed gagal:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
