/**
 * Edunexa Home — TASK-022 Automated Security, Privacy & Business Logic Audit
 * Menguji stack Docker live (http://localhost:8080/api/v1) mencakup:
 *  (a) Privasi data pribadi Murid (NFR-005)
 *  (b) Isolasi kepemilikan Tentor pada seluruh 6 entitas + proteksi hapus Topik (BR-003, BR-005)
 *  (c) Forced kick-out instan pasca-deaktivasi & reset sandi (AC-004, AC-027, AC-029, ADR-005)
 *  (d) Keamanan /api/v1/media/* (no token, non-aktif, lintas program, DRAFT, path traversal, magic bytes)
 *  (e) Matriks 100% akurasi Smart Remediation, kuota 3x/hari WITA & concurrency double-tap (AUD-M4A-001)
 */

import * as fs from 'node:fs';
import * as path from 'node:path';

const BASE = process.env.EDUNEXA_API_BASE || 'http://localhost:8080/api/v1';
const DEMO_PASS = process.env.SAMPLE_DEMO_PASSWORD || 'EdunexaDemo2026!';

const SAMPLE_IDS = {
  topicSmaTrig: '10000000-0000-4000-8000-000000000101',
  topicSmaQuad: '10000000-0000-4000-8000-000000000102',
  topicSmaNewton: '10000000-0000-4000-8000-000000000103',
  topicIeltsTfng: '10000000-0000-4000-8000-000000000301',
  vidIeltsTfng1: '20000000-0000-4000-8000-000000000301',
  pdfSmaTrig: '30000000-0000-4000-8000-000000000101',
  pdfIeltsTfng: '30000000-0000-4000-8000-000000000301',
  qIeltsTfng1: '40000000-0000-4000-8000-000000000301',
  pkgSmaTimed: '50000000-0000-4000-8000-000000000101',
  pkgIeltsTimed: '50000000-0000-4000-8000-000000000301',
  liveIeltsUpcoming: '60000000-0000-4000-8000-000000000301',
  qSmaTrig1: '40000000-0000-4000-8000-000000000101',
  qSmaTrig2: '40000000-0000-4000-8000-000000000102',
  qSmaQuad1: '40000000-0000-4000-8000-000000000103',
  qSmaQuad2: '40000000-0000-4000-8000-000000000104',
  qSmaNewton1: '40000000-0000-4000-8000-000000000105',
  qSmaNewton2: '40000000-0000-4000-8000-000000000106',
};

// Jawaban benar soal SMA pada pkgSmaTimed
const SMA_CORRECT = {
  [SAMPLE_IDS.qSmaTrig1]: 'A',
  [SAMPLE_IDS.qSmaTrig2]: 'C',
  [SAMPLE_IDS.qSmaQuad1]: 'C',
  [SAMPLE_IDS.qSmaQuad2]: 'B',
  [SAMPLE_IDS.qSmaNewton1]: 'C',
  [SAMPLE_IDS.qSmaNewton2]: 'A',
};

const SMA_WRONG = {
  [SAMPLE_IDS.qSmaTrig1]: 'B',
  [SAMPLE_IDS.qSmaTrig2]: 'A',
  [SAMPLE_IDS.qSmaQuad1]: 'A',
  [SAMPLE_IDS.qSmaQuad2]: 'A',
  [SAMPLE_IDS.qSmaNewton1]: 'A',
  [SAMPLE_IDS.qSmaNewton2]: 'B',
};

function loadDotEnv() {
  const envPath = path.resolve(process.cwd(), '.env');
  const map = {};
  if (!fs.existsSync(envPath)) return map;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    map[key] = val;
  }
  return map;
}

let passed = 0;
function assert(cond, label, detail = '') {
  if (!cond) {
    throw new Error(`FAIL [${label}]${detail ? ` -> ${detail}` : ''}`);
  }
  passed += 1;
  console.log(`  [PASS #${String(passed).padStart(2, '0')}] ${label}`);
}

async function req(urlPath, { method = 'GET', token, json, formData } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let body;
  if (json !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(json);
  } else if (formData) {
    body = formData;
  }

  const res = await fetch(`${BASE}${urlPath}`, { method, headers, body });
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const parsed = await res.json();
    return { status: res.status, headers: res.headers, body: parsed };
  }
  const buffer = Buffer.from(await res.arrayBuffer());
  return { status: res.status, headers: res.headers, buffer };
}

async function login(email, password) {
  return req('/auth/login', { method: 'POST', json: { email, password } });
}

async function run() {
  const env = loadDotEnv();
  const adminEmail = process.env.ADMIN_EMAIL || env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD || env.ADMIN_PASSWORD;
  if (!adminEmail || !adminPassword) {
    throw new Error('ADMIN_EMAIL dan ADMIN_PASSWORD tidak ditemukan di env atau .env.');
  }

  console.log('====================================================================');
  console.log('TASK-022: Security, Privacy & Business Logic Audit (Live Stack)');
  console.log('====================================================================');

  const adminLogin = await login(adminEmail, adminPassword);
  assert(adminLogin.status === 200 && adminLogin.body.accessToken, 'Admin login sukses');
  const adminToken = adminLogin.body.accessToken;

  const tentorSmaLogin = await login('tentor.sma@edunexa.local', DEMO_PASS);
  assert(tentorSmaLogin.status === 200 && tentorSmaLogin.body.accessToken, 'Tentor A (SMA) login sukses');
  const tentorAToken = tentorSmaLogin.body.accessToken;

  const studentIeltsLogin = await login('murid.ielts@edunexa.local', DEMO_PASS);
  assert(studentIeltsLogin.status === 200 && studentIeltsLogin.body.accessToken, 'Murid IELTS-only login sukses');
  const studentIeltsToken = studentIeltsLogin.body.accessToken;

  // Dapatkan ID Program SMA untuk kebutuhan registrasi/approval akun audit sementara
  const progsRes = await req('/auth/programs');
  const smaProgram = (progsRes.body.items || progsRes.body.programs || []).find(
    (p) => p.slug === 'sma',
  );
  assert(Boolean(smaProgram?.id), 'Program SMA ditemukan di /auth/programs');

  const runSuffix = Date.now();
  const tempStudentEmail = `audit.student.${runSuffix}@edunexa.local`;
  const tempTentorEmail = `audit.tentor.${runSuffix}@edunexa.local`;
  const createdResourceIds = {
    draftPdfId: null,
    tempStudentId: null,
    tempTentorId: null,
  };

  try {
    // ------------------------------------------------------------------------
    // BAGIAN A: Privasi Data Pribadi Murid (NFR-005)
    // ------------------------------------------------------------------------
    console.log('\n[A] Audit Privasi Data Pribadi Murid (NFR-005)');

    const tentorStudents = await req('/backoffice/students', { token: tentorAToken });
    assert(tentorStudents.status === 403, 'Tentor ditolak 403 pada GET /backoffice/students');

    const tentorTentors = await req('/backoffice/tentors', { token: tentorAToken });
    assert(tentorTentors.status === 403, 'Tentor ditolak 403 pada GET /backoffice/tentors');

    const tentorCreateProg = await req('/backoffice/programs', {
      method: 'POST',
      token: tentorAToken,
      json: { name: 'Program Illegal Tentor' },
    });
    assert(tentorCreateProg.status === 403, 'Tentor ditolak 403 pada POST /backoffice/programs');

    const tentorCreateSubj = await req('/backoffice/subjects', {
      method: 'POST',
      token: tentorAToken,
      json: { programId: smaProgram.id, name: 'Mapel Illegal Tentor' },
    });
    assert(tentorCreateSubj.status === 403, 'Tentor ditolak 403 pada POST /backoffice/subjects');

    // Inspeksi seluruh endpoint backoffice yang boleh diakses Tentor terhadap kebocoran PII Murid
    const sensitiveStudentPii = [
      'murid.demo@edunexa.local',
      'murid.ielts@edunexa.local',
      'murid.pending@edunexa.local',
      'murid.ditolak@edunexa.local',
      '081241000101',
      '081241000102',
      '081241000103',
      '081241000104',
    ];
    const tentorReadablePaths = [
      '/backoffice/dashboard',
      '/backoffice/programs',
      '/backoffice/subjects',
      '/backoffice/topics',
      '/backoffice/videos',
      '/backoffice/pdfs',
      '/backoffice/questions',
      '/backoffice/quiz-packages',
      '/backoffice/live-classes',
    ];
    let piiLeaks = [];
    for (const p of tentorReadablePaths) {
      const r = await req(p, { token: tentorAToken });
      assert(r.status === 200, `Tentor dapat membaca ${p} (HTTP 200)`);
      const serialized = JSON.stringify(r.body);
      for (const tokenStr of sensitiveStudentPii) {
        if (serialized.includes(tokenStr)) {
          piiLeaks.push(`${p} mengandung ${tokenStr}`);
        }
      }
    }
    assert(
      piiLeaks.length === 0,
      '0 kebocoran Email/HP Murid pada seluruh 9 endpoint yang diakses Tentor',
      piiLeaks.join('; '),
    );

    // ------------------------------------------------------------------------
    // BAGIAN B: Isolasi Kepemilikan Tentor (6 Entitas) & Proteksi Hapus Topik
    // ------------------------------------------------------------------------
    console.log('\n[B] Audit Isolasi Kepemilikan Tentor (6 Entitas) & Proteksi Hapus Topik');

    const ownershipChecks = [
      {
        entity: 'Topic',
        patchPath: `/backoffice/topics/${SAMPLE_IDS.topicIeltsTfng}`,
        patchBody: { title: 'Sabotase Topik' },
        deletePath: `/backoffice/topics/${SAMPLE_IDS.topicIeltsTfng}`,
      },
      {
        entity: 'Video',
        patchPath: `/backoffice/videos/${SAMPLE_IDS.vidIeltsTfng1}`,
        patchBody: { title: 'Sabotase Video' },
        deletePath: `/backoffice/videos/${SAMPLE_IDS.vidIeltsTfng1}`,
      },
      {
        entity: 'PdfModule',
        patchPath: `/backoffice/pdfs/${SAMPLE_IDS.pdfIeltsTfng}`,
        patchBody: { title: 'Sabotase PDF' },
        deletePath: `/backoffice/pdfs/${SAMPLE_IDS.pdfIeltsTfng}`,
      },
      {
        entity: 'Question',
        patchPath: `/backoffice/questions/${SAMPLE_IDS.qIeltsTfng1}`,
        patchBody: { questionText: 'Sabotase Soal' },
        deletePath: `/backoffice/questions/${SAMPLE_IDS.qIeltsTfng1}`,
      },
      {
        entity: 'QuizPackage',
        patchPath: `/backoffice/quiz-packages/${SAMPLE_IDS.pkgIeltsTimed}`,
        patchBody: { title: 'Sabotase Paket' },
        deletePath: `/backoffice/quiz-packages/${SAMPLE_IDS.pkgIeltsTimed}`,
      },
      {
        entity: 'LiveClass',
        patchPath: `/backoffice/live-classes/${SAMPLE_IDS.liveIeltsUpcoming}`,
        patchBody: { title: 'Sabotase Jadwal' },
        deletePath: `/backoffice/live-classes/${SAMPLE_IDS.liveIeltsUpcoming}`,
      },
    ];

    for (const item of ownershipChecks) {
      const pRes = await req(item.patchPath, {
        method: 'PATCH',
        token: tentorAToken,
        json: item.patchBody,
      });
      const dRes = await req(item.deletePath, {
        method: 'DELETE',
        token: tentorAToken,
      });
      assert(
        pRes.status === 403 && dRes.status === 403,
        `Isolasi kepemilikan ${item.entity}: Tentor A ditolak 403 (PATCH=${pRes.status}, DELETE=${dRes.status})`,
      );
    }

    const adminDeleteLinkedTopic = await req(`/backoffice/topics/${SAMPLE_IDS.topicSmaTrig}`, {
      method: 'DELETE',
      token: adminToken,
    });
    assert(
      adminDeleteLinkedTopic.status === 409 &&
        adminDeleteLinkedTopic.body?.errorCode === 'TOPIC_HAS_RELATIONS',
      'Proteksi hapus Topik berelasi (BR-005 / AC-022): Admin ditolak 409 TOPIC_HAS_RELATIONS',
    );

    // ------------------------------------------------------------------------
    // BAGIAN C: Forced Kick-Out Instan (Deaktivasi & Reset Sandi — ADR-005)
    // ------------------------------------------------------------------------
    console.log('\n[C] Audit Forced Kick-Out Instan (Murid & Tentor)');

    // 1) Registrasi & setujui Murid audit sementara
    const regRes = await req('/auth/register', {
      method: 'POST',
      json: {
        fullName: 'Murid Audit Keamanan',
        email: tempStudentEmail,
        phone: '081299990001',
        password: 'AuditPassword1!',
        requestedProgramId: smaProgram.id,
      },
    });
    assert(regRes.status === 201 && regRes.body.user?.id, 'Registrasi Murid audit sementara sukses (PENDING)');
    createdResourceIds.tempStudentId = regRes.body.user.id;

    const approveRes = await req(`/backoffice/students/${createdResourceIds.tempStudentId}/approve`, {
      method: 'POST',
      token: adminToken,
      json: { programIds: [smaProgram.id] },
    });
    assert(approveRes.status === 200, 'Admin menyetujui Murid audit sementara (SMA)');

    const stuLogin1 = await login(tempStudentEmail, 'AuditPassword1!');
    assert(stuLogin1.status === 200 && stuLogin1.body.accessToken, 'Murid audit login sukses');
    const stuTokenBeforeDeactivate = stuLogin1.body.accessToken;

    const stuMeOk = await req('/auth/me', { token: stuTokenBeforeDeactivate });
    assert(stuMeOk.status === 200, 'Token Murid valid sebelum dinonaktifkan');

    // Admin menonaktifkan Murid -> klik berikutnya langsung 403 ACCOUNT_DEACTIVATED
    const deactivateStu = await req(`/backoffice/students/${createdResourceIds.tempStudentId}/status`, {
      method: 'PATCH',
      token: adminToken,
      json: { status: 'DEACTIVATED' },
    });
    assert(deactivateStu.status === 200, 'Admin menonaktifkan Murid audit');

    const kickHome = await req('/student/home', { token: stuTokenBeforeDeactivate });
    assert(
      kickHome.status === 403 && kickHome.body?.errorCode === 'ACCOUNT_DEACTIVATED',
      'Forced kick-out instan pada /student/home -> 403 ACCOUNT_DEACTIVATED (AC-004)',
    );

    const kickMedia = await req(`/media/pdfs/${SAMPLE_IDS.pdfSmaTrig}/stream`, {
      token: stuTokenBeforeDeactivate,
    });
    assert(
      kickMedia.status === 403 && kickMedia.body?.errorCode === 'ACCOUNT_DEACTIVATED',
      'Forced kick-out instan pada /media/pdfs/:id/stream -> 403 ACCOUNT_DEACTIVATED',
    );

    // Aktifkan kembali Murid, login ulang, lalu uji Reset Sandi -> token lama langsung 401 SESSION_EXPIRED
    await req(`/backoffice/students/${createdResourceIds.tempStudentId}/status`, {
      method: 'PATCH',
      token: adminToken,
      json: { status: 'ACTIVE' },
    });
    const stuLogin2 = await login(tempStudentEmail, 'AuditPassword1!');
    const stuTokenBeforeReset = stuLogin2.body.accessToken;

    const resetStu = await req(`/backoffice/students/${createdResourceIds.tempStudentId}/reset-password`, {
      method: 'POST',
      token: adminToken,
      json: { newPassword: 'AuditPassword2!' },
    });
    assert(resetStu.status === 200, 'Admin mereset kata sandi Murid audit (AC-029)');

    const kickAfterReset = await req('/student/home', { token: stuTokenBeforeReset });
    assert(
      kickAfterReset.status === 401 && kickAfterReset.body?.errorCode === 'SESSION_EXPIRED',
      'Token lama Murid langsung ditolak 401 SESSION_EXPIRED pasca-reset sandi',
    );

    const oldPassLogin = await login(tempStudentEmail, 'AuditPassword1!');
    assert(oldPassLogin.status === 401, 'Sandi lama Murid tidak berlaku lagi (401)');

    const newPassLogin = await login(tempStudentEmail, 'AuditPassword2!');
    assert(newPassLogin.status === 200 && newPassLogin.body.accessToken, 'Sandi baru Murid berhasil login');
    const tempStudentToken = newPassLogin.body.accessToken;

    // 2) Buat Tentor sementara, login, nonaktifkan -> forced kick-out 403 & login ulang 403 (AC-027)
    const createTentorRes = await req('/backoffice/tentors', {
      method: 'POST',
      token: adminToken,
      json: {
        fullName: 'Tentor Audit Sementara',
        email: tempTentorEmail,
        password: 'TentorPassword1!',
      },
    });
    assert(createTentorRes.status === 201 && createTentorRes.body.tentor?.id, 'Admin membuat Tentor audit sementara');
    createdResourceIds.tempTentorId = createTentorRes.body.tentor.id;

    const tentorTempLogin = await login(tempTentorEmail, 'TentorPassword1!');
    assert(tentorTempLogin.status === 200 && tentorTempLogin.body.accessToken, 'Tentor sementara login saat ACTIVE');
    const tempTentorToken = tentorTempLogin.body.accessToken;

    await req(`/backoffice/tentors/${createdResourceIds.tempTentorId}/status`, {
      method: 'PATCH',
      token: adminToken,
      json: { status: 'DEACTIVATED' },
    });

    const tentorKick = await req('/backoffice/dashboard', { token: tempTentorToken });
    assert(
      tentorKick.status === 403 && tentorKick.body?.errorCode === 'ACCOUNT_DEACTIVATED',
      'Forced kick-out instan Tentor non-aktif -> 403 ACCOUNT_DEACTIVATED',
    );
    const tentorBlockedLogin = await login(tempTentorEmail, 'TentorPassword1!');
    assert(
      tentorBlockedLogin.status === 403 && tentorBlockedLogin.body?.errorCode === 'ACCOUNT_DEACTIVATED',
      'Login ulang Tentor non-aktif ditolak 403 ACCOUNT_DEACTIVATED (AC-027)',
    );

    // ------------------------------------------------------------------------
    // BAGIAN D: Keamanan /api/v1/media/* & Validasi Magic Bytes (ADR-006)
    // ------------------------------------------------------------------------
    console.log('\n[D] Audit Keamanan /api/v1/media/* & Validasi Berkas (ADR-006)');

    const pdfNoToken = await req(`/media/pdfs/${SAMPLE_IDS.pdfSmaTrig}/stream`);
    assert(pdfNoToken.status === 401, 'GET /media/pdfs/:id/stream tanpa token ditolak 401');

    const imgNoToken = await req('/media/images/sample-q-sma-trigonometri.png');
    assert(imgNoToken.status === 401, 'GET /media/images/:key tanpa token ditolak 401');

    // Program tidak dimiliki: murid.ielts mencoba PDF SMA & gambar soal SMA
    const pdfWrongProg = await req(`/media/pdfs/${SAMPLE_IDS.pdfSmaTrig}/stream`, {
      token: studentIeltsToken,
    });
    assert(pdfWrongProg.status === 403, 'Murid IELTS ditolak 403 saat streaming PDF program SMA');

    const imgWrongProg = await req('/media/images/sample-q-sma-trigonometri.png', {
      token: studentIeltsToken,
    });
    assert(imgWrongProg.status === 403, 'Murid IELTS ditolak 403 saat streaming gambar soal program SMA');

    // Konten DRAFT: Admin unggah PDF DRAFT sementara -> Murid SMA ditolak 403
    const validPdfBytes = Buffer.from(
      '%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n',
      'utf8',
    );
    const draftPdfForm = new FormData();
    draftPdfForm.append('topicId', SAMPLE_IDS.topicSmaTrig);
    draftPdfForm.append('title', '[Audit] PDF Draf Sementara');
    draftPdfForm.append('status', 'DRAFT');
    draftPdfForm.append(
      'file',
      new Blob([validPdfBytes], { type: 'application/pdf' }),
      'audit-draft.pdf',
    );
    const uploadDraftPdf = await req('/backoffice/pdfs', {
      method: 'POST',
      token: adminToken,
      formData: draftPdfForm,
    });
    const draftPdfCreatedId = uploadDraftPdf.body.pdfModule?.id || uploadDraftPdf.body.pdf?.id;
    assert(uploadDraftPdf.status === 201 && Boolean(draftPdfCreatedId), 'Admin unggah PDF DRAFT sementara sukses');
    createdResourceIds.draftPdfId = draftPdfCreatedId;

    const studentReadDraftPdf = await req(`/media/pdfs/${createdResourceIds.draftPdfId}/stream`, {
      token: tempStudentToken,
    });
    assert(
      studentReadDraftPdf.status === 403,
      'Murid ditolak 403 saat mencoba streaming PDF berstatus DRAFT',
    );

    // Path traversal pada /media/images/:key
    const traversal1 = await req('/media/images/..%2Fpdfs%2Fsample-sma-trigonometri.pdf', {
      token: tempStudentToken,
    });
    const traversal2 = await req('/media/images/..%2F..%2Fetc%2Fpasswd', {
      token: tempStudentToken,
    });
    assert(
      [400, 403, 404].includes(traversal1.status) && [400, 403, 404].includes(traversal2.status),
      `Path traversal pada /media/images/:key ditolak (${traversal1.status}, ${traversal2.status})`,
    );

    // Validasi magic bytes: file .docx palsu di-rename .pdf -> ditolak 400
    const fakePdfForm = new FormData();
    fakePdfForm.append('topicId', SAMPLE_IDS.topicSmaTrig);
    fakePdfForm.append('title', 'PDF Palsu');
    fakePdfForm.append('status', 'DRAFT');
    fakePdfForm.append(
      'file',
      new Blob([Buffer.from('PK\x03\x04fake-docx-content')], { type: 'application/pdf' }),
      'palsu.pdf',
    );
    const fakePdfRes = await req('/backoffice/pdfs', {
      method: 'POST',
      token: adminToken,
      formData: fakePdfForm,
    });
    assert(fakePdfRes.status === 400, 'File .docx di-rename .pdf ditolak 400 oleh validator magic bytes');

    // ------------------------------------------------------------------------
    // BAGIAN E: Matriks 100% Akurasi Smart Remediation, Kuota WITA & AUD-M4A-001
    // ------------------------------------------------------------------------
    console.log('\n[E] Audit Matriks Smart Remediation (100%), Kuota WITA & Double-Tap Concurrency');

    // 1) Uji Double-Tap Konkuren 5x bersamaan pada POST /start (AUD-M4A-001)
    const concurrentStarts = await Promise.all(
      Array.from({ length: 5 }, () =>
        req(`/student/quizzes/${SAMPLE_IDS.pkgSmaTimed}/start`, {
          method: 'POST',
          token: tempStudentToken,
        }),
      ),
    );
    assert(
      concurrentStarts.every((r) => r.status === 200),
      '5 request konkuren POST /start seluruhnya merespons 200',
    );
    const uniqueAttemptIds = new Set(concurrentStarts.map((r) => r.body.attempt?.id));
    const freshCount = concurrentStarts.filter((r) => r.body.resumed === false).length;
    const resumedCount = concurrentStarts.filter((r) => r.body.resumed === true).length;
    assert(
      uniqueAttemptIds.size === 1 && freshCount === 1 && resumedCount === 4,
      `AUD-M4A-001 terverifikasi live: 5 double-tap konkuren hanya membuat 1 sesi (fresh=${freshCount}, resumed=${resumedCount})`,
    );

    const start1Body = concurrentStarts[0].body;
    const attempt1Id = start1Body.attempt.id;
    const leakedKeys = (start1Body.questions || []).some(
      (q) => 'correctOption' in q || 'explanationText' in q || 'explanationImagePath' in q,
    );
    assert(!leakedKeys, 'Payload soal aktif POST /start tidak membocorkan kunci jawaban/pembahasan');

    // 2) Skenario 1 Remediasi:
    //    Trigonometri (order 1) = 0%, Persamaan Kuadrat (order 2, 0 video + 1 PDF) = 0%, Hukum Newton = 100%
    await req(`/student/attempts/${attempt1Id}/answers`, {
      method: 'PUT',
      token: tempStudentToken,
      json: {
        answers: [
          { questionId: SAMPLE_IDS.qSmaTrig1, selectedOption: SMA_WRONG[SAMPLE_IDS.qSmaTrig1] },
          { questionId: SAMPLE_IDS.qSmaTrig2, selectedOption: SMA_WRONG[SAMPLE_IDS.qSmaTrig2] },
          { questionId: SAMPLE_IDS.qSmaQuad1, selectedOption: SMA_WRONG[SAMPLE_IDS.qSmaQuad1] },
          { questionId: SAMPLE_IDS.qSmaQuad2, selectedOption: SMA_WRONG[SAMPLE_IDS.qSmaQuad2] },
          { questionId: SAMPLE_IDS.qSmaNewton1, selectedOption: SMA_CORRECT[SAMPLE_IDS.qSmaNewton1] },
          { questionId: SAMPLE_IDS.qSmaNewton2, selectedOption: SMA_CORRECT[SAMPLE_IDS.qSmaNewton2] },
        ],
      },
    });
    const sub1 = await req(`/student/attempts/${attempt1Id}/submit`, {
      method: 'POST',
      token: tempStudentToken,
    });
    assert(sub1.status === 200, 'Submit percobaan #1 sukses (HTTP 200)');
    const res1 = sub1.body.result;
    assert(res1.summary.totalScore === 33, `Skor Total = 33 (Math.round(2/6*100)), aktual=${res1.summary.totalScore}`);
    assert(res1.allTopicsPassed === false && res1.remediation.length === 2, 'Tepat 2 topik lemah (<60%), Hukum Newton (100%) dikecualikan');
    assert(
      res1.remediation[0].topicId === SAMPLE_IDS.topicSmaTrig &&
        res1.remediation[1].topicId === SAMPLE_IDS.topicSmaQuad,
      'Tie-breaker skor seri (0% vs 0%) mengikuti urutan katalog (Trigonometri -> Persamaan Kuadrat)',
    );
    assert(
      res1.remediation[0].hasVideos === true && res1.remediation[0].videos.length === 3,
      'Topik lemah Trigonometri menyertakan seluruh 3 Video PUBLISHED',
    );
    assert(
      res1.remediation[1].hasVideos === false &&
        res1.remediation[1].fallbackMessage === 'Video perbaikan untuk topik ini belum tersedia' &&
        res1.remediation[1].pdfModules.length === 1,
      'Fallback PDF Persamaan Kuadrat tepat: pesan wajib + 1 PDF PUBLISHED (Video DRAFT disembunyikan — AC-016)',
    );

    // 3) Isolasi lintas murid pada GET /student/attempts/:id/result
    const crossStudentResult = await req(`/student/attempts/${attempt1Id}/result`, {
      token: studentIeltsToken,
    });
    assert(
      crossStudentResult.status === 403,
      'Sesama Murid ditolak 403 saat mencoba membuka hasil percobaan murid lain',
    );

    // 4) Skenario 2 Remediasi: Urutan terendah ke tertinggi (0% Hukum Newton -> 50% Trigonometri; 100% Kuadrat lulus)
    const start2 = await req(`/student/quizzes/${SAMPLE_IDS.pkgSmaTimed}/start`, {
      method: 'POST',
      token: tempStudentToken,
    });
    const attempt2Id = start2.body.attempt.id;
    await req(`/student/attempts/${attempt2Id}/answers`, {
      method: 'PUT',
      token: tempStudentToken,
      json: {
        answers: [
          { questionId: SAMPLE_IDS.qSmaTrig1, selectedOption: SMA_CORRECT[SAMPLE_IDS.qSmaTrig1] },
          { questionId: SAMPLE_IDS.qSmaTrig2, selectedOption: SMA_WRONG[SAMPLE_IDS.qSmaTrig2] },
          { questionId: SAMPLE_IDS.qSmaQuad1, selectedOption: SMA_CORRECT[SAMPLE_IDS.qSmaQuad1] },
          { questionId: SAMPLE_IDS.qSmaQuad2, selectedOption: SMA_CORRECT[SAMPLE_IDS.qSmaQuad2] },
          { questionId: SAMPLE_IDS.qSmaNewton1, selectedOption: SMA_WRONG[SAMPLE_IDS.qSmaNewton1] },
          { questionId: SAMPLE_IDS.qSmaNewton2, selectedOption: SMA_WRONG[SAMPLE_IDS.qSmaNewton2] },
        ],
      },
    });
    const sub2 = await req(`/student/attempts/${attempt2Id}/submit`, {
      method: 'POST',
      token: tempStudentToken,
    });
    const res2 = sub2.body.result;
    assert(
      res2.summary.totalScore === 50 &&
        res2.remediation.length === 2 &&
        res2.remediation[0].topicId === SAMPLE_IDS.topicSmaNewton &&
        res2.remediation[0].score === 0 &&
        res2.remediation[1].topicId === SAMPLE_IDS.topicSmaTrig &&
        res2.remediation[1].score === 50,
      'Urutan remediasi terendah -> tertinggi tepat (Hukum Newton 0% -> Trigonometri 50%)',
    );

    // 5) Skenario 3: Semua topik >= 60% (100%) -> Apresiasi + Kuota 3/3 WITA habis
    const start3 = await req(`/student/quizzes/${SAMPLE_IDS.pkgSmaTimed}/start`, {
      method: 'POST',
      token: tempStudentToken,
    });
    const attempt3Id = start3.body.attempt.id;
    await req(`/student/attempts/${attempt3Id}/answers`, {
      method: 'PUT',
      token: tempStudentToken,
      json: {
        answers: Object.entries(SMA_CORRECT).map(([questionId, selectedOption]) => ({
          questionId,
          selectedOption,
        })),
      },
    });
    const sub3 = await req(`/student/attempts/${attempt3Id}/submit`, {
      method: 'POST',
      token: tempStudentToken,
    });
    const res3 = sub3.body.result;
    assert(
      res3.summary.totalScore === 100 &&
        res3.allTopicsPassed === true &&
        res3.remediation.length === 0 &&
        Boolean(res3.appreciationMessage),
      'Semua topik >= 60%: remediasi kosong + pesan apresiasi tampil (AC-017)',
    );
    assert(
      res3.quota.usedQuotaToday === 3 &&
        res3.quota.remainingQuotaToday === 0 &&
        res3.quota.quotaResetLabel === '00:00 WITA' &&
        res3.canRetry === false,
      'Kuota harian 3/3 tercapai dengan label reset 00:00 WITA & canRetry=false',
    );

    // Percobaan ke-4 di hari WITA sama wajib ditolak 400 DAILY_QUOTA_EXCEEDED
    const start4 = await req(`/student/quizzes/${SAMPLE_IDS.pkgSmaTimed}/start`, {
      method: 'POST',
      token: tempStudentToken,
    });
    assert(
      start4.status === 400 &&
        start4.body?.errorCode === 'DAILY_QUOTA_EXCEEDED' &&
        String(start4.body?.message || '').includes('00:00 WITA'),
      'Percobaan ke-4 di tanggal WITA yang sama ditolak 400 DAILY_QUOTA_EXCEEDED (00:00 WITA)',
    );

    // Riwayat latihan berisi 3 percobaan lengkap dengan timestamp WITA
    const history = await req('/student/attempts/history', { token: tempStudentToken });
    assert(
      history.status === 200 &&
        (history.body.history || []).length === 3 &&
        String(history.body.history[0].submittedAtWita || '').includes('WITA'),
      'Riwayat latihan mencatat 3 percobaan dengan format waktu WITA',
    );

    console.log('\n====================================================================');
    console.log(`HASIL AUDIT TASK-022: ${passed}/${passed} CEK LULUS (100% — 0 KEBOCORAN)`);
    console.log('====================================================================');
  } finally {
    // Cleanup berkas PDF Draf sementara melalui Backoffice API
    if (createdResourceIds.draftPdfId) {
      await req(`/backoffice/pdfs/${createdResourceIds.draftPdfId}`, {
        method: 'DELETE',
        token: adminToken,
      }).catch(() => {});
    }
    // Kembalikan ID akun sementara ke stdout jika pemanggil ingin menghapus baris uji dari MySQL
    console.log(
      `CLEANUP_TARGET=${JSON.stringify({
        tempStudentId: createdResourceIds.tempStudentId,
        tempTentorId: createdResourceIds.tempTentorId,
      })}`,
    );
  }
}

run().catch((err) => {
  console.error('\nAUDIT GAGAL:', err);
  process.exit(1);
});
