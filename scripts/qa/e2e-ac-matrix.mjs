/**
 * Edunexa Home — TASK-023 End-to-End Acceptance Criteria Matrix (AC-001 s.d. AC-029)
 * Menjalankan verifikasi E2E nyata terhadap stack Docker live (http://localhost:8080).
 * Catatan: Untuk AC-010 (lazy auto-submit pasca timer habis), skrip dapat memundurkan
 * `expires_at` pada sesi uji sementara lewat `docker compose exec -T api node` agar
 * verifikasi tidak perlu menunggu 6 menit penuh secara artifisial.
 */

import { execSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

const WEB_BASE = process.env.EDUNEXA_WEB_BASE || 'http://localhost:8080';
const BASE = process.env.EDUNEXA_API_BASE || `${WEB_BASE}/api/v1`;
const DEMO_PASS = process.env.SAMPLE_DEMO_PASSWORD || 'EdunexaDemo2026!';

const IDS = {
  topicSmaTrig: '10000000-0000-4000-8000-000000000101',
  topicSmaQuad: '10000000-0000-4000-8000-000000000102',
  topicSmaNewton: '10000000-0000-4000-8000-000000000103',
  topicIeltsTfng: '10000000-0000-4000-8000-000000000301',
  pdfSmaTrig: '30000000-0000-4000-8000-000000000101',
  pkgSmaTimed: '50000000-0000-4000-8000-000000000101',
  pkgSmaUntimed: '50000000-0000-4000-8000-000000000102',
  qSmaTrig1: '40000000-0000-4000-8000-000000000101',
  qSmaTrig2: '40000000-0000-4000-8000-000000000102',
  qSmaQuad1: '40000000-0000-4000-8000-000000000103',
  qSmaQuad2: '40000000-0000-4000-8000-000000000104',
  qSmaNewton1: '40000000-0000-4000-8000-000000000105',
  qSmaNewton2: '40000000-0000-4000-8000-000000000106',
};

const SMA_CORRECT = {
  [IDS.qSmaTrig1]: 'A',
  [IDS.qSmaTrig2]: 'C',
  [IDS.qSmaQuad1]: 'C',
  [IDS.qSmaQuad2]: 'B',
  [IDS.qSmaNewton1]: 'C',
  [IDS.qSmaNewton2]: 'A',
};

const SMA_WRONG = {
  [IDS.qSmaTrig1]: 'B',
  [IDS.qSmaTrig2]: 'A',
  [IDS.qSmaQuad1]: 'A',
  [IDS.qSmaQuad2]: 'A',
  [IDS.qSmaNewton1]: 'A',
  [IDS.qSmaNewton2]: 'B',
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

const results = [];
function recordAc(acId, ok, evidence) {
  if (!ok) {
    throw new Error(`FAILED ${acId}: ${evidence}`);
  }
  results.push({ acId, status: 'PASSED', evidence });
  console.log(`  [PASS] ${acId}: ${evidence}`);
}

async function req(urlPath, { method = 'GET', token, json, formData, rawUrl } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let body;
  if (json !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(json);
  } else if (formData) {
    body = formData;
  }
  const target = rawUrl || `${BASE}${urlPath}`;
  const t0 = performance.now();
  const res = await fetch(target, { method, headers, body });
  const ms = Math.round(performance.now() - t0);
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) {
    return { status: res.status, headers: res.headers, body: await res.json(), ms };
  }
  return { status: res.status, headers: res.headers, buffer: Buffer.from(await res.arrayBuffer()), ms };
}

function expireAttemptInDb(attemptId) {
  const script = `
    const { PrismaClient } = require('@prisma/client');
    const p = new PrismaClient();
    p.quizAttempt.update({
      where: { id: ${JSON.stringify(attemptId)} },
      data: { expiresAt: new Date(Date.now() - 60000) }
    }).then(() => p.$disconnect());
  `;
  execSync('docker compose exec -T api node', { input: script, stdio: ['pipe', 'pipe', 'pipe'] });
}

function cleanupE2eDataInDb(prefix, tempProgramId, tempSubjectId, tempPkgId, tempLiveIds) {
  const script = `
    const { PrismaClient } = require('@prisma/client');
    const p = new PrismaClient();
    (async () => {
      const users = await p.user.findMany({ where: { email: { startsWith: ${JSON.stringify(prefix)} } }, select: { id: true } });
      const uIds = users.map(u => u.id);
      if (uIds.length) {
        await p.quizAttempt.deleteMany({ where: { userId: { in: uIds } } });
        await p.studentProgram.deleteMany({ where: { userId: { in: uIds } } });
        await p.user.deleteMany({ where: { id: { in: uIds } } });
      }
      const liveIds = ${JSON.stringify(tempLiveIds)};
      if (liveIds.length) {
        await p.liveClass.deleteMany({ where: { id: { in: liveIds } } });
      }
      if (${JSON.stringify(tempPkgId)}) {
        await p.quizAttempt.deleteMany({ where: { packageId: ${JSON.stringify(tempPkgId)} } });
        await p.quizPackageQuestion.deleteMany({ where: { packageId: ${JSON.stringify(tempPkgId)} } });
        await p.quizPackage.deleteMany({ where: { id: ${JSON.stringify(tempPkgId)} } });
      }
      if (${JSON.stringify(tempSubjectId)}) {
        await p.subject.deleteMany({ where: { id: ${JSON.stringify(tempSubjectId)} } });
      }
      if (${JSON.stringify(tempProgramId)}) {
        await p.program.deleteMany({ where: { id: ${JSON.stringify(tempProgramId)} } });
      }
      await p.$disconnect();
    })();
  `;
  execSync('docker compose exec -T api node', { input: script, stdio: ['pipe', 'pipe', 'pipe'] });
}

async function run() {
  const env = loadDotEnv();
  const adminEmail = process.env.ADMIN_EMAIL || env.ADMIN_EMAIL;
  const adminPass = process.env.ADMIN_PASSWORD || env.ADMIN_PASSWORD;
  const prefix = `e2e.${Date.now()}.`;

  let tempProgramId = null;
  let tempSubjectId = null;
  let tempDraftPkgId = null;
  const tempLiveIds = [];

  console.log('====================================================================');
  console.log('TASK-023: End-to-End Acceptance Matrix (AC-001 s.d. AC-029)');
  console.log('====================================================================');

  try {
    const adminToken = (await req('/auth/login', { method: 'POST', json: { email: adminEmail, password: adminPass } })).body.accessToken;
    const tentorToken = (await req('/auth/login', { method: 'POST', json: { email: 'tentor.sma@edunexa.local', password: DEMO_PASS } })).body.accessToken;
    const ieltsStudentToken = (await req('/auth/login', { method: 'POST', json: { email: 'murid.ielts@edunexa.local', password: DEMO_PASS } })).body.accessToken;
    const demoStudentToken = (await req('/auth/login', { method: 'POST', json: { email: 'murid.demo@edunexa.local', password: DEMO_PASS } })).body.accessToken;

    const progs = (await req('/auth/programs')).body.items;
    const smaProg = progs.find((p) => p.slug === 'sma');
    const ieltsProg = progs.find((p) => p.slug === 'ielts');

    // AC-001: Registrasi mandiri -> PENDING + WA Admin
    const e1 = `${prefix}s1@edunexa.local`;
    const r1 = await req('/auth/register', {
      method: 'POST',
      json: { fullName: 'E2E Murid Satu', email: e1, phone: '081288000001', password: 'Password123!', requestedProgramId: ieltsProg.id },
    });
    recordAc('AC-001', r1.status === 201 && r1.body.user?.status === 'PENDING' && Boolean(r1.body.adminWhatsappNumber), `Akun baru status PENDING + WA Admin (${r1.body.adminWhatsappNumber})`);
    const s1Id = r1.body.user.id;

    // Siapkan murid ke-2 untuk AC-028 (ditolak) & AC-002 (daftar ulang email REJECTED)
    const e2 = `${prefix}s2@edunexa.local`;
    const r2 = await req('/auth/register', {
      method: 'POST',
      json: { fullName: 'E2E Murid Dua', email: e2, phone: '081288000002', password: 'Password123!', requestedProgramId: smaProg.id },
    });
    const s2Id = r2.body.user.id;

    // AC-028: Admin setujui Murid 1 (multi-program SMA + IELTS) & tolak Murid 2 (alasan <5 kar ditolak, alasan valid diterima)
    const app1 = await req(`/backoffice/students/${s1Id}/approve`, {
      method: 'POST',
      token: adminToken,
      json: { programIds: [smaProg.id, ieltsProg.id] },
    });
    const rejShort = await req(`/backoffice/students/${s2Id}/reject`, {
      method: 'POST',
      token: adminToken,
      json: { reason: 'No' },
    });
    const rejOk = await req(`/backoffice/students/${s2Id}/reject`, {
      method: 'POST',
      token: adminToken,
      json: { reason: 'Belum terdaftar sebagai peserta kelas aktif' },
    });
    recordAc('AC-028', app1.status === 200 && rejShort.status === 400 && rejOk.status === 200, 'Setujui multi-program (SMA+IELTS) sukses; alasan <5 kar ditolak 400; alasan valid tersimpan REJECTED');

    // AC-003: Murid ditolak login -> status REJECTED + alasan tanpa JWT
    const loginRej = await req('/auth/login', { method: 'POST', json: { email: e2, password: 'Password123!' } });
    recordAc('AC-003', loginRej.status === 200 && loginRej.body.accountBlocked === true && loginRej.body.accessToken === null && loginRej.body.user?.status === 'REJECTED' && loginRej.body.user?.rejectionReason === 'Belum terdaftar sebagai peserta kelas aktif', 'Login Murid REJECTED hanya merender status & alasan tanpa JWT');

    // AC-002: Email ACTIVE ditolak 409; email REJECTED diizinkan daftar ulang -> PENDING
    const dupActive = await req('/auth/register', {
      method: 'POST',
      json: { fullName: 'Duplikat', email: e1, phone: '081288000099', password: 'Password123!', requestedProgramId: smaProg.id },
    });
    const reReg = await req('/auth/register', {
      method: 'POST',
      json: { fullName: 'E2E Murid Dua Daftar Ulang', email: e2, phone: '081288000002', password: 'Password123!', requestedProgramId: ieltsProg.id },
    });
    recordAc('AC-002', dupActive.status === 409 && reReg.status === 201 && reReg.body.user?.status === 'PENDING' && reReg.body.user?.id === s2Id, 'Email ACTIVE ditolak 409; email REJECTED berhasil daftar ulang pada baris sama -> PENDING');

    // AC-004: Forced kick-out instan saat akun dinonaktifkan Admin
    const s1Login = await req('/auth/login', { method: 'POST', json: { email: e1, password: 'Password123!' } });
    const s1OldToken = s1Login.body.accessToken;
    await req(`/backoffice/students/${s1Id}/status`, { method: 'PATCH', token: adminToken, json: { status: 'DEACTIVATED' } });
    const s1Kicked = await req('/student/catalog/subjects', { token: s1OldToken });
    recordAc('AC-004', s1Kicked.status === 403 && s1Kicked.body?.errorCode === 'ACCOUNT_DEACTIVATED', 'Klik berikutnya pasca-penonaktifan langsung 403 ACCOUNT_DEACTIVATED');

    // Aktifkan kembali s1 & uji AC-029 (Reset Sandi oleh Admin)
    await req(`/backoffice/students/${s1Id}/status`, { method: 'PATCH', token: adminToken, json: { status: 'ACTIVE' } });
    const resetRes = await req(`/backoffice/students/${s1Id}/reset-password`, { method: 'POST', token: adminToken, json: { newPassword: 'NewPassword99!' } });
    const failOld = await req('/auth/login', { method: 'POST', json: { email: e1, password: 'Password123!' } });
    const okNew = await req('/auth/login', { method: 'POST', json: { email: e1, password: 'NewPassword99!' } });
    recordAc('AC-029', resetRes.status === 200 && failOld.status === 401 && okNew.status === 200 && Boolean(okNew.body.accessToken), 'Reset sandi Admin: sandi lama ditolak 401, sandi baru berhasil login 200');
    const s1Token = okNew.body.accessToken;

    // AC-005: Isolasi Program & Video PUBLISHED saja
    const ieltsSubjs = await req('/student/catalog/subjects', { token: ieltsStudentToken });
    const ieltsMat = await req(`/student/catalog/topics/${IDS.topicIeltsTfng}/materials`, { token: ieltsStudentToken });
    recordAc('AC-005', ieltsSubjs.status === 200 && ieltsSubjs.body.subjects.length === 1 && ieltsMat.body.videos.length === 1, `Murid IELTS hanya melihat 1 mapel IELTS & 1 video Terbit (${ieltsSubjs.ms}ms, video Draf tersembunyi)`);

    // AC-006: Video valid & 1 video rusak sengaja tersedia di katalog (+ error fallback widget test Android)
    const trigMat = await req(`/student/catalog/topics/${IDS.topicSmaTrig}/materials`, { token: demoStudentToken });
    recordAc('AC-006', trigMat.status === 200 && trigMat.body.videos.some((v) => v.youtubeVideoId === 'WUvTyaaNkzM') && trigMat.body.videos.some((v) => v.youtubeVideoId === 'AAAAAAAAAAA'), 'Topik Trigonometri memuat video YouTube valid + 1 tautan rusak sengaja untuk error callback Android');

    // AC-007: Streaming PDF inline & unduh (?download=true)
    const pdfInline = await req(`/media/pdfs/${IDS.pdfSmaTrig}/stream`, { token: s1Token });
    const pdfDl = await req(`/media/pdfs/${IDS.pdfSmaTrig}/stream?download=true`, { token: s1Token });
    recordAc('AC-007', pdfInline.status === 200 && pdfInline.buffer.subarray(0, 5).toString('ascii') === '%PDF-' && pdfDl.status === 200 && String(pdfDl.headers.get('content-disposition') || '').includes('attachment'), `PDF inline %PDF- (${pdfInline.buffer.length}B) & download Content-Disposition attachment OK`);

    // AC-008: Detail paket latihan (jumlah soal, durasi timer, sisa kuota)
    const qDetail = await req(`/student/quizzes/${IDS.pkgSmaTimed}`, { token: s1Token });
    recordAc('AC-008', qDetail.status === 200 && qDetail.body.quiz.questionCount === 6 && qDetail.body.quiz.durationMinutes === 15 && qDetail.body.quota.remainingQuotaToday === 3, 'Detail paket: 6 soal, timer 15 mnt, sisa kuota 3/3 hari ini (WITA)');

    // AC-009: Paket tanpa timer -> auto-save parsial -> resume tanpa kurangi kuota
    const startUntimed1 = await req(`/student/quizzes/${IDS.pkgSmaUntimed}/start`, { method: 'POST', token: s1Token });
    const untimedAttId = startUntimed1.body.attempt.id;
    await req(`/student/attempts/${untimedAttId}/answers`, {
      method: 'PUT',
      token: s1Token,
      json: { answers: [{ questionId: IDS.qSmaTrig1, selectedOption: 'A' }, { questionId: IDS.qSmaTrig2, selectedOption: 'C' }] },
    });
    const resumeUntimed = await req(`/student/quizzes/${IDS.pkgSmaUntimed}/start`, { method: 'POST', token: s1Token });
    const untimedDetailAfter = await req(`/student/quizzes/${IDS.pkgSmaUntimed}`, { token: s1Token });
    recordAc('AC-009', resumeUntimed.body.resumed === true && resumeUntimed.body.savedAnswers[IDS.qSmaTrig1] === 'A' && untimedDetailAfter.body.quota.usedQuotaToday === 0, 'Resume paket tanpa timer mempertahankan jawaban tersimpan & kuota harian tetap 0 terpakai');

    // AC-010: Timer habis saat tertutup -> lazy auto-submit menggunakan jawaban tersimpan (kosong=0)
    const startTimed1 = await req(`/student/quizzes/${IDS.pkgSmaTimed}/start`, { method: 'POST', token: s1Token });
    const timedAtt1Id = startTimed1.body.attempt.id;
    await req(`/student/attempts/${timedAtt1Id}/answers`, {
      method: 'PUT',
      token: s1Token,
      json: { answers: [{ questionId: IDS.qSmaTrig1, selectedOption: SMA_CORRECT[IDS.qSmaTrig1] }, { questionId: IDS.qSmaTrig2, selectedOption: SMA_CORRECT[IDS.qSmaTrig2] }] },
    });
    expireAttemptInDb(timedAtt1Id);
    const reopenTimed = await req(`/student/quizzes/${IDS.pkgSmaTimed}/start`, { method: 'POST', token: s1Token });
    recordAc('AC-010', reopenTimed.status === 200 && reopenTimed.body.status === 'AUTO_SUBMITTED' && reopenTimed.body.autoSubmitted === true && reopenTimed.body.result.summary.correctCount === 2 && reopenTimed.body.result.summary.unansweredCount === 4 && reopenTimed.body.result.summary.totalScore === 33, 'Lazy auto-submit pasca timer habis: 2 benar, 4 kosong (nilai 0), total skor=33, autoSubmitted=true');

    // AC-012, AC-014, AC-015, AC-016: Submit normal (Trigonometri 50%, Kuadrat 0% fallback PDF, Newton 100%)
    const startTimed2 = await req(`/student/quizzes/${IDS.pkgSmaTimed}/start`, { method: 'POST', token: s1Token });
    const timedAtt2Id = startTimed2.body.attempt.id;
    await req(`/student/attempts/${timedAtt2Id}/answers`, {
      method: 'PUT',
      token: s1Token,
      json: {
        answers: [
          { questionId: IDS.qSmaTrig1, selectedOption: SMA_CORRECT[IDS.qSmaTrig1] },
          { questionId: IDS.qSmaTrig2, selectedOption: SMA_WRONG[IDS.qSmaTrig2] },
          { questionId: IDS.qSmaQuad1, selectedOption: SMA_WRONG[IDS.qSmaQuad1] },
          { questionId: IDS.qSmaQuad2, selectedOption: SMA_WRONG[IDS.qSmaQuad2] },
          { questionId: IDS.qSmaNewton1, selectedOption: SMA_CORRECT[IDS.qSmaNewton1] },
          { questionId: IDS.qSmaNewton2, selectedOption: SMA_CORRECT[IDS.qSmaNewton2] },
        ],
      },
    });
    const sub2 = await req(`/student/attempts/${timedAtt2Id}/submit`, { method: 'POST', token: s1Token });
    const rSub2 = sub2.body.result;
    recordAc('AC-012', sub2.status === 200 && sub2.ms <= 5000 && rSub2.summary.totalScore === 50 && rSub2.reviewItems.length === 6 && rSub2.reviewItems.every((x) => x.correctOption && x.explanationText), `Skor Total=50 & 6 pembahasan lengkap dalam ${sub2.ms}ms (<=5000ms NFR-001)`);
    const tsMap = Object.fromEntries(rSub2.topicScores.map((t) => [t.topicId, t.score]));
    recordAc('AC-014', tsMap[IDS.topicSmaTrig] === 50 && tsMap[IDS.topicSmaQuad] === 0 && tsMap[IDS.topicSmaNewton] === 100, 'Skor per topik: Persamaan Kuadrat 0%, Trigonometri 50%, Hukum Newton 100%');
    recordAc('AC-015', rSub2.remediation.length === 2 && rSub2.remediation[0].topicId === IDS.topicSmaQuad && rSub2.remediation[1].topicId === IDS.topicSmaTrig && rSub2.remediation[1].videos.length === 3, 'Remediasi terurut 0% -> 50% (Hukum Newton 100% dikecualikan; hanya video Terbit tampil)');
    recordAc('AC-016', rSub2.remediation[0].hasVideos === false && rSub2.remediation[0].fallbackMessage === 'Video perbaikan untuk topik ini belum tersedia' && rSub2.remediation[0].pdfModules.length === 1, 'Topik lemah 0 video Terbit menampilkan pesan fallback tepat + 1 PDF Terbit');

    // AC-017 & AC-011: Percobaan #3 semua benar (100% -> apresiasi), percobaan #4 diblokir kuota 3x WITA
    const startTimed3 = await req(`/student/quizzes/${IDS.pkgSmaTimed}/start`, { method: 'POST', token: s1Token });
    const timedAtt3Id = startTimed3.body.attempt.id;
    await req(`/student/attempts/${timedAtt3Id}/answers`, {
      method: 'PUT',
      token: s1Token,
      json: { answers: Object.entries(SMA_CORRECT).map(([questionId, selectedOption]) => ({ questionId, selectedOption })) },
    });
    const sub3 = await req(`/student/attempts/${timedAtt3Id}/submit`, { method: 'POST', token: s1Token });
    recordAc('AC-017', sub3.body.result.allTopicsPassed === true && sub3.body.result.remediation.length === 0 && Boolean(sub3.body.result.appreciationMessage), 'Semua topik >= 60%: daftar remediasi kosong + pesan apresiasi tampil');

    const startTimed4 = await req(`/student/quizzes/${IDS.pkgSmaTimed}/start`, { method: 'POST', token: s1Token });
    recordAc('AC-011', startTimed4.status === 400 && startTimed4.body?.errorCode === 'DAILY_QUOTA_EXCEEDED' && String(startTimed4.body?.message).includes('00:00 WITA'), 'Kuota 3/3 WITA habis: percobaan ke-4 ditolak 400 dengan info reset 00:00 WITA');

    // AC-013: Riwayat paket yang dikembalikan ke DRAFT tetap dapat dibuka, canRetry=false
    const mkDraftPkg = await req('/backoffice/quiz-packages', {
      method: 'POST',
      token: adminToken,
      json: { programId: smaProg.id, title: 'E2E Paket Draft Test', status: 'PUBLISHED', questionIds: [IDS.qSmaTrig1] },
    });
    tempDraftPkgId = mkDraftPkg.body.quizPackage.id;
    const dStart = await req(`/student/quizzes/${tempDraftPkgId}/start`, { method: 'POST', token: s1Token });
    const dSub = await req(`/student/attempts/${dStart.body.attempt.id}/submit`, { method: 'POST', token: s1Token });
    await req(`/backoffice/quiz-packages/${tempDraftPkgId}`, { method: 'PATCH', token: adminToken, json: { status: 'DRAFT' } });
    const dHist = await req(`/student/attempts/${dStart.body.attempt.id}/result`, { token: s1Token });
    recordAc('AC-013', dSub.status === 200 && dHist.status === 200 && dHist.body.result.canRetry === false && dHist.body.result.reviewItems.length === 1, 'Paket diubah ke DRAFT: hasil & pembahasan lama tetap terbaca dari snapshot, canRetry=false');

    // AC-018 & AC-019: Live Class isolasi program, WITA, Meeting ID/Passcode & status H-15 mnt / Arsip
    const ieltsLive = await req('/student/live-classes', { token: ieltsStudentToken });
    const demoLive = await req('/student/live-classes', { token: demoStudentToken });
    recordAc('AC-018', ieltsLive.status === 200 && ieltsLive.body.upcoming.length >= 1 && ieltsLive.body.upcoming.every((c) => c.programName === 'IELTS') && Boolean(ieltsLive.body.upcoming[0]?.meetingId) && String(ieltsLive.body.upcoming[0]?.scheduleDisplayWita).includes('WITA'), `Murid IELTS hanya melihat jadwal IELTS WITA + Meeting ID/Passcode (${ieltsLive.ms}ms)`);
    const liveNow = demoLive.body.upcoming.find((c) => c.status === 'LIVE');
    const upcomingFar = demoLive.body.upcoming.find((c) => c.status === 'UPCOMING');
    const archivedOne = demoLive.body.archived[0];
    recordAc('AC-019', Boolean(liveNow?.canJoin && liveNow?.zoomUrl) && Boolean(upcomingFar && !upcomingFar.canJoin && !upcomingFar.zoomUrl) && Boolean(archivedOne && archivedOne.status === 'ARCHIVED' && !archivedOne.zoomUrl), 'Status server Zoom tepat: UPCOMING nonaktif tanpa URL, LIVE aktif + zoomUrl, ARCHIVED di tab Arsip tanpa URL');

    // AC-020: Panel Web login SPA HTTP 200 + RBAC Admin vs Tentor
    const webLoginHtml = await req('', { rawUrl: `${WEB_BASE}/login` });
    const adminDash = await req('/backoffice/dashboard', { token: adminToken });
    const tentorDash = await req('/backoffice/dashboard', { token: tentorToken });
    const tentorNoStu = await req('/backoffice/students', { token: tentorToken });
    recordAc('AC-020', webLoginHtml.status === 200 && adminDash.body.role === 'ADMIN' && tentorDash.body.role === 'TENTOR' && tentorNoStu.status === 403, 'Panel Web /login HTTP 200; dashboard & RBAC Admin vs Tentor terisolasi ketat');

    // AC-021: Admin CRUD Program & Mapel, Tentor ditolak 403
    const pCreate = await req('/backoffice/programs', { method: 'POST', token: adminToken, json: { name: `E2E Prog ${Date.now()}` } });
    tempProgramId = pCreate.body.program.id;
    const sCreate = await req('/backoffice/subjects', { method: 'POST', token: adminToken, json: { programId: tempProgramId, name: 'E2E Mapel Uji' } });
    tempSubjectId = sCreate.body.subject.id;
    const tProgDeny = await req('/backoffice/programs', { method: 'POST', token: tentorToken, json: { name: 'Ditolak' } });
    recordAc('AC-021', pCreate.status === 201 && sCreate.status === 201 && tProgDeny.status === 403, 'Admin membuat Program & Mapel sukses (201); Tentor ditolak 403');

    // AC-022: Hapus topik berelasi ditolak 409 (Admin), ubah/hapus topik orang lain ditolak 403 (Tentor)
    const delLinked = await req(`/backoffice/topics/${IDS.topicSmaTrig}`, { method: 'DELETE', token: adminToken });
    const editOther = await req(`/backoffice/topics/${IDS.topicIeltsTfng}`, { method: 'PATCH', token: tentorToken, json: { title: 'Coba' } });
    recordAc('AC-022', delLinked.status === 409 && editOther.status === 403, 'Hapus Topik berelasi ditolak 409; Tentor ubah Topik orang lain ditolak 403');

    // AC-023: URL non-YouTube & PDF palsu / >10MB ditolak 400
    const badYt = await req('/backoffice/videos', { method: 'POST', token: tentorToken, json: { topicId: IDS.topicSmaTrig, title: 'Bad', youtubeUrl: 'https://vimeo.com/123456', status: 'DRAFT' } });
    const badPdfForm = new FormData();
    badPdfForm.append('topicId', IDS.topicSmaTrig);
    badPdfForm.append('title', 'Docx Palsu');
    badPdfForm.append('file', new Blob([Buffer.from('PK\x03\x04not-a-pdf')], { type: 'application/pdf' }), 'fake.pdf');
    const badPdf = await req('/backoffice/pdfs', { method: 'POST', token: tentorToken, formData: badPdfForm });
    recordAc('AC-023', badYt.status === 400 && badPdf.status === 400, 'URL non-YouTube ditolak 400; file non-PDF di-rename .pdf ditolak 400');

    // AC-024: Soal tanpa topicId & gambar >2MB ditolak 400
    const noTopicQ = await req('/backoffice/questions', {
      method: 'POST',
      token: tentorToken,
      json: { questionText: 'Tanpa topik?', options: [{ label: 'A', text: '1' }, { label: 'B', text: '2' }, { label: 'C', text: '3' }, { label: 'D', text: '4' }], correctOption: 'A', explanationText: 'Test' },
    });
    const bigImgForm = new FormData();
    bigImgForm.append('topicId', IDS.topicSmaTrig);
    bigImgForm.append('questionText', 'Gambar terlalu besar?');
    bigImgForm.append('options', JSON.stringify([{ label: 'A', text: '1' }, { label: 'B', text: '2' }, { label: 'C', text: '3' }, { label: 'D', text: '4' }]));
    bigImgForm.append('correctOption', 'A');
    bigImgForm.append('explanationText', 'Pembahasan');
    const bigPng = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(2.5 * 1024 * 1024)]);
    bigImgForm.append('questionImage', new Blob([bigPng], { type: 'image/png' }), 'big.png');
    const bigImgQ = await req('/backoffice/questions', { method: 'POST', token: tentorToken, formData: bigImgForm });
    recordAc('AC-024', noTopicQ.status === 400 && bigImgQ.status === 400, 'Soal tanpa tag Topik ditolak 400; gambar 2,5 MB ditolak 400');

    // AC-025: Paket latihan 0 soal ditolak saat Terbit
    const emptyPubPkg = await req('/backoffice/quiz-packages', {
      method: 'POST',
      token: adminToken,
      json: { programId: smaProg.id, title: 'Paket Kosong', status: 'PUBLISHED', questionIds: [] },
    });
    recordAc('AC-025', emptyPubPkg.status === 400, 'Paket Latihan 0 soal ditolak 400 saat diterbitkan');

    // AC-026: Live Class jam terbalik (19:00 -> 18:30 WITA) & URL non-Zoom ditolak 400
    const badTimeLc = await req('/backoffice/live-classes', {
      method: 'POST',
      token: tentorToken,
      json: { programId: smaProg.id, title: 'Jam Terbalik', instructorName: 'Ibu Rina', dateWita: '2026-12-30', startTimeWita: '19:00', endTimeWita: '18:30', zoomUrl: 'https://us02web.zoom.us/j/123456789' },
    });
    const badUrlLc = await req('/backoffice/live-classes', {
      method: 'POST',
      token: tentorToken,
      json: { programId: smaProg.id, title: 'Bukan Zoom', instructorName: 'Ibu Rina', dateWita: '2026-12-30', startTimeWita: '19:00', endTimeWita: '20:00', zoomUrl: 'https://meet.google.com/abc-defg-hij' },
    });
    recordAc('AC-026', badTimeLc.status === 400 && badUrlLc.status === 400, 'Live Class jam selesai <= mulai & URL non-Zoom keduanya ditolak 400');

    // AC-027: Admin buat Tentor -> login sukses -> nonaktifkan -> login ditolak 403
    const tEmail = `${prefix}tentor@edunexa.local`;
    const tCreated = await req('/backoffice/tentors', { method: 'POST', token: adminToken, json: { fullName: 'E2E Tentor', email: tEmail, password: 'TentorPass123!' } });
    const tId = tCreated.body.tentor.id;
    const tLoginOk = await req('/auth/login', { method: 'POST', json: { email: tEmail, password: 'TentorPass123!' } });
    await req(`/backoffice/tentors/${tId}/status`, { method: 'PATCH', token: adminToken, json: { status: 'DEACTIVATED' } });
    const tLoginBlocked = await req('/auth/login', { method: 'POST', json: { email: tEmail, password: 'TentorPass123!' } });
    recordAc('AC-027', tCreated.status === 201 && tLoginOk.status === 200 && tLoginBlocked.status === 403, 'Tentor baru bisa login saat ACTIVE (200), ditolak 403 pasca-penonaktifan');

    // Verifikasi tepat 29 AC unik (AC-001 s.d. AC-029)
    const uniqueAcs = new Set(results.map((r) => r.acId));
    if (uniqueAcs.size !== 29) {
      throw new Error(`Jumlah AC terverifikasi ${uniqueAcs.size}, seharusnya tepat 29!`);
    }

    console.log('\n====================================================================');
    console.log(`MATRIKS E2E AC-001 s.d. AC-029: ${uniqueAcs.size}/29 LULUS (100%)`);
    console.log('====================================================================');
  } finally {
    cleanupE2eDataInDb(prefix, tempProgramId, tempSubjectId, tempDraftPkgId, tempLiveIds);
    console.log('Cleanup data uji E2E sementara selesai.');
  }
}

run().catch((err) => {
  console.error('\nE2E MATRIX GAGAL:', err);
  process.exit(1);
});
