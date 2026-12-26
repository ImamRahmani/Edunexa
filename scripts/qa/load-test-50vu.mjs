/**
 * Edunexa Home — TASK-023 Load Test 50 Concurrent Users (NFR-001, NFR-002, NFR-003)
 *
 * Target:
 *  - NFR-003: 50 pengguna aktif bersamaan menjalankan katalog, jadwal, latihan soal, & Panel Web (0% error)
 *  - NFR-002: Muat katalog materi & jadwal Live Class <= 7.000 ms (7 detik)
 *  - NFR-001: Submit kuis + perhitungan skor + Smart Remediation <= 5.000 ms (5 detik)
 *
 * Pendekatan NAT-Safe (ADR-007):
 *  - Provision 50 akun murid sementara (loadtest.vu01..50@edunexa.local) + terbitkan JWT aksesnya langsung
 *    dengan `JWT_ACCESS_SECRET` dari `.env` (agar fase login tidak terkena limit IP tunggal 60/mnt pada 1 host lokal
 *    dan beban penuh 50 pengguna bersamaan murni menguji kapasitas runtime API + MySQL + Caddy per `userId`!).
 *  - Membersihkan seluruh 50 akun uji & attempt setelah selesai.
 */

import { execSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

const BASE = process.env.EDUNEXA_API_BASE || 'http://localhost:8080/api/v1';
const VU_COUNT = Number(process.env.LOAD_TEST_VUS || 50);

const IDS = {
  topicSmaTrig: '10000000-0000-4000-8000-000000000101',
  pkgSmaTimed: '50000000-0000-4000-8000-000000000101',
  qSmaTrig1: '40000000-0000-4000-8000-000000000101',
  qSmaTrig2: '40000000-0000-4000-8000-000000000102',
  qSmaQuad1: '40000000-0000-4000-8000-000000000103',
  qSmaQuad2: '40000000-0000-4000-8000-000000000104',
  qSmaNewton1: '40000000-0000-4000-8000-000000000105',
  qSmaNewton2: '40000000-0000-4000-8000-000000000106',
};

function loadDotEnv() {
  const envPath = path.resolve(process.cwd(), '.env');
  const map = {};
  if (!fs.existsSync(envPath)) return map;
  for (const raw of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    map[line.slice(0, eq).trim()] = val;
  }
  return map;
}

function provisionVusInDocker(prefix, count) {
  const script = `
    const { PrismaClient, UserRole, UserStatus } = require('@prisma/client');
    const jwt = require('jsonwebtoken');
    const p = new PrismaClient();
    (async () => {
      const secret = process.env.JWT_ACCESS_SECRET;
      const programs = await p.program.findMany({
        where: { slug: { in: ['sma', 'bahasa-inggris', 'ielts'] } },
        select: { id: true, slug: true },
      });
      const smaId = programs.find((x) => x.slug === 'sma').id;
      const dummyHash = '$2b$10$loadtestplaceholderhashxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx';
      const vus = [];
      for (let i = 1; i <= ${count}; i++) {
        const email = '${prefix}vu' + String(i).padStart(2, '0') + '@edunexa.local';
        const user = await p.user.create({
          data: {
            fullName: 'LoadTest Murid ' + i,
            email,
            phone: '081399900' + String(i).padStart(3, '0'),
            passwordHash: dummyHash,
            role: UserRole.STUDENT,
            status: UserStatus.ACTIVE,
            requestedProgramId: smaId,
            tokenVersion: 1,
          },
          select: { id: true, role: true, tokenVersion: true },
        });
        await p.studentProgram.createMany({
          data: programs.map((pr) => ({ userId: user.id, programId: pr.id })),
        });
        const token = jwt.sign(
          { sub: user.id, role: user.role, tokenVersion: user.tokenVersion, type: 'access' },
          secret,
          { expiresIn: '15m' },
        );
        vus.push({ idx: i, userId: user.id, token });
      }
      console.log(JSON.stringify(vus));
      await p.$disconnect();
    })();
  `;
  const out = execSync('docker compose exec -T api node', {
    input: script,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  return JSON.parse(out.trim());
}

function cleanupVusInDocker(prefix) {
  const script = `
    const { PrismaClient } = require('@prisma/client');
    const p = new PrismaClient();
    (async () => {
      const users = await p.user.findMany({
        where: { email: { startsWith: '${prefix}' } },
        select: { id: true },
      });
      const ids = users.map((u) => u.id);
      if (ids.length > 0) {
        await p.quizAttempt.deleteMany({ where: { userId: { in: ids } } });
        await p.studentProgram.deleteMany({ where: { userId: { in: ids } } });
        await p.user.deleteMany({ where: { id: { in: ids } } });
      }
      const remainingUsers = await p.user.count();
      console.log(JSON.stringify({ cleanedVus: ids.length, remainingUsers }));
      await p.$disconnect();
    })();
  `;
  const out = execSync('docker compose exec -T api node', {
    input: script,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  return JSON.parse(out.trim());
}

function summarize(name, durations, targetMs) {
  const sorted = [...durations].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const avg = Math.round(sum / sorted.length);
  const p50 = Math.round(sorted[Math.floor(sorted.length * 0.5)]);
  const p95 = Math.round(sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)]);
  const max = Math.round(sorted[sorted.length - 1]);
  const passed = max <= targetMs;
  console.log(
    `  [${passed ? 'PASS' : 'FAIL'}] ${name.padEnd(36)} | n=${sorted.length} | avg=${avg}ms | p50=${p50}ms | p95=${p95}ms | max=${max}ms (batas <= ${targetMs}ms)`,
  );
  return { name, count: sorted.length, avg, p50, p95, max, targetMs, passed };
}

async function timedFetch(urlPath, { method = 'GET', token, json } = {}) {
  const headers = { Authorization: `Bearer ${token}` };
  let body;
  if (json !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(json);
  }
  const t0 = performance.now();
  const res = await fetch(`${BASE}${urlPath}`, { method, headers, body });
  const data = await res.json();
  const ms = performance.now() - t0;
  return { status: res.status, data, ms };
}

async function run() {
  const env = loadDotEnv();
  const adminEmail = process.env.ADMIN_EMAIL || env.ADMIN_EMAIL;
  const adminPass = process.env.ADMIN_PASSWORD || env.ADMIN_PASSWORD;
  const prefix = `loadtest.${Date.now()}.`;

  console.log('====================================================================');
  console.log(`TASK-023: Uji Beban ${VU_COUNT} Concurrent Users (NFR-001, NFR-002, NFR-003)`);
  console.log('====================================================================');

  const adminLoginRes = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: adminEmail, password: adminPass }),
  });
  const adminToken = (await adminLoginRes.json()).accessToken;

  const vus = provisionVusInDocker(prefix, VU_COUNT);
  console.log(`  Disiapkan ${vus.length} Virtual Users (Murid aktif 3 program) + beban Panel Web Admin.`);

  try {
    const metrics = {
      catalogHome: [],
      catalogSubjects: [],
      catalogMaterials: [],
      liveClasses: [],
      quizStart: [],
      quizAutoSave: [],
      quizSubmitRemediation: [],
      backofficeConcurrent: [],
      errors: [],
    };

    const wallStart = performance.now();

    // Gelombang 1: 50 Murid membuka Katalog & Jadwal Live Class BERSAMAAN + Admin membuka Panel Web
    await Promise.all([
      ...vus.map(async (vu) => {
        const rHome = await timedFetch('/student/home', { token: vu.token });
        if (rHome.status !== 200) metrics.errors.push(`VU${vu.idx} home=${rHome.status}`);
        else metrics.catalogHome.push(rHome.ms);

        const rSubj = await timedFetch('/student/catalog/subjects', { token: vu.token });
        if (rSubj.status !== 200) metrics.errors.push(`VU${vu.idx} subjects=${rSubj.status}`);
        else metrics.catalogSubjects.push(rSubj.ms);

        const rMat = await timedFetch(`/student/catalog/topics/${IDS.topicSmaTrig}/materials`, {
          token: vu.token,
        });
        if (rMat.status !== 200) metrics.errors.push(`VU${vu.idx} materials=${rMat.status}`);
        else metrics.catalogMaterials.push(rMat.ms);

        const rLive = await timedFetch('/student/live-classes', { token: vu.token });
        if (rLive.status !== 200) metrics.errors.push(`VU${vu.idx} live=${rLive.status}`);
        else metrics.liveClasses.push(rLive.ms);
      }),
      // Beban Panel Web paralel (5 endpoint backoffice bersamaan)
      ...['/backoffice/dashboard', '/backoffice/questions', '/backoffice/quiz-packages', '/backoffice/live-classes', '/backoffice/students'].map(
        async (ep) => {
          const r = await timedFetch(ep, { token: adminToken });
          if (r.status !== 200) metrics.errors.push(`Backoffice ${ep}=${r.status}`);
          else metrics.backofficeConcurrent.push(r.ms);
        },
      ),
    ]);

    // Gelombang 2: 50 Murid mengerjakan & SUBMIT KUIS + SMART REMEDIATION BERSAMAAN (50 transaksi DB serentak!)
    await Promise.all(
      vus.map(async (vu) => {
        const rStart = await timedFetch(`/student/quizzes/${IDS.pkgSmaTimed}/start`, {
          method: 'POST',
          token: vu.token,
        });
        if (rStart.status !== 200 || !rStart.data.attempt?.id) {
          metrics.errors.push(`VU${vu.idx} start=${rStart.status}`);
          return;
        }
        metrics.quizStart.push(rStart.ms);
        const attemptId = rStart.data.attempt.id;

        const rSave = await timedFetch(`/student/attempts/${attemptId}/answers`, {
          method: 'PUT',
          token: vu.token,
          json: {
            answers: [
              { questionId: IDS.qSmaTrig1, selectedOption: 'B' }, // salah
              { questionId: IDS.qSmaTrig2, selectedOption: 'A' }, // salah (Trigonometri 0%)
              { questionId: IDS.qSmaQuad1, selectedOption: 'A' }, // salah
              { questionId: IDS.qSmaQuad2, selectedOption: 'A' }, // salah (Kuadrat 0% fallback PDF)
              { questionId: IDS.qSmaNewton1, selectedOption: 'C' }, // benar
              { questionId: IDS.qSmaNewton2, selectedOption: 'A' }, // benar (Newton 100%)
            ],
          },
        });
        if (rSave.status !== 200) {
          metrics.errors.push(`VU${vu.idx} save=${rSave.status}`);
          return;
        }
        metrics.quizAutoSave.push(rSave.ms);

        const rSub = await timedFetch(`/student/attempts/${attemptId}/submit`, {
          method: 'POST',
          token: vu.token,
        });
        if (
          rSub.status !== 200 ||
          rSub.data.result?.summary?.totalScore !== 33 ||
          rSub.data.result?.remediation?.length !== 2
        ) {
          metrics.errors.push(
            `VU${vu.idx} submit=${rSub.status} score=${rSub.data.result?.summary?.totalScore}`,
          );
          return;
        }
        metrics.quizSubmitRemediation.push(rSub.ms);
      }),
    );

    const wallTotalMs = Math.round(performance.now() - wallStart);
    console.log('');
    const s1 = summarize('GET /student/home (NFR-002)', metrics.catalogHome, 7000);
    const s2 = summarize('GET /student/catalog/subjects', metrics.catalogSubjects, 7000);
    const s3 = summarize('GET /student/catalog/materials', metrics.catalogMaterials, 7000);
    const s4 = summarize('GET /student/live-classes (NFR-002)', metrics.liveClasses, 7000);
    const s5 = summarize('GET /backoffice/* (Web paralel)', metrics.backofficeConcurrent, 7000);
    const s6 = summarize('POST /student/quizzes/:id/start', metrics.quizStart, 5000);
    const s7 = summarize('PUT /student/attempts/:id/answers', metrics.quizAutoSave, 5000);
    const s8 = summarize('POST /attempts/:id/submit (NFR-001)', metrics.quizSubmitRemediation, 5000);

    const totalRequests =
      metrics.catalogHome.length +
      metrics.catalogSubjects.length +
      metrics.catalogMaterials.length +
      metrics.liveClasses.length +
      metrics.backofficeConcurrent.length +
      metrics.quizStart.length +
      metrics.quizAutoSave.length +
      metrics.quizSubmitRemediation.length;

    console.log('');
    console.log(
      `  Total Permintaan: ${totalRequests} sukses, ${metrics.errors.length} gagal | Durasi Total: ${wallTotalMs}ms`,
    );

    const allPassed =
      metrics.errors.length === 0 &&
      [s1, s2, s3, s4, s5, s6, s7, s8].every((s) => s.passed);

    if (!allPassed) {
      if (metrics.errors.length > 0) {
        console.error('  Errors:', metrics.errors.slice(0, 10));
      }
      process.exitCode = 1;
    } else {
      console.log('====================================================================');
      console.log('HASIL UJI BEBAN 50 CONCURRENT USERS: 100% LULUS (NFR-001, 002, 003)');
      console.log('====================================================================');
    }
  } finally {
    const cleaned = cleanupVusInDocker(prefix);
    console.log(`  Cleanup Load Test: ${JSON.stringify(cleaned)}`);
  }
}

run().catch((err) => {
  console.error('\nLOAD TEST GAGAL:', err);
  process.exit(1);
});
