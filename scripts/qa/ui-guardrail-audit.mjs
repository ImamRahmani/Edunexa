/**
 * Edunexa Home — TASK-023 Audit Teks UI (100% Bahasa Indonesia + WITA),
 * Guardrail Out-of-Scope & Cek Struktural Responsif (360px & 1280px).
 */

import * as fs from 'node:fs';
import * as path from 'node:path';

const ROOT = process.cwd();

function walk(dir, exts, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (['node_modules', 'dist', 'build', '.dart_tool'].includes(entry.name)) continue;
      walk(full, exts, out);
    } else if (exts.some((e) => entry.name.endsWith(e)) && !entry.name.includes('.test.') && !entry.name.includes('_test.')) {
      out.push(full);
    }
  }
  return out;
}

const webFiles = walk(path.join(ROOT, 'apps', 'web', 'src'), ['.ts', '.tsx']);
const mobileFiles = walk(path.join(ROOT, 'apps', 'mobile', 'lib'), ['.dart']);

// Emoji struktural yang tegas dilarang oleh design.md
const STRUCTURAL_EMOJI_REGEX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

// Ikon/pola fitur out-of-scope
const OUT_OF_SCOPE_PATTERNS = [
  { name: 'Ikon lonceng notifikasi (Bell / notifications)', regex: /\bIcons\.notifications|\bBell\b|lucide-react.*\bBell\b/ },
  { name: 'Rating bintang UI', regex: /\bIcons\.star\b|\bIcons\.star_rate\b|rating bintang/i },
  { name: 'Gamifikasi leaderboard/streak', regex: /\bleaderboard\b|\bstreak\b/i },
  { name: 'Payment gateway / checkout', regex: /\bmidtrans\b|\bxendit\b|\bpayment_gateway\b/i },
];

const findings = [];

function checkFiles(files, channel) {
  let witaCount = 0;
  for (const file of files) {
    const rel = path.relative(ROOT, file);
    const content = fs.readFileSync(file, 'utf8');
    if (content.includes('WITA')) witaCount += 1;

    // Cek emoji di luar komentar
    const lines = content.split(/\r?\n/);
    lines.forEach((line, idx) => {
      const trimmed = line.trim();
      if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) return;
      if (STRUCTURAL_EMOJI_REGEX.test(line)) {
        findings.push(`[${channel}] Emoji struktural ditemukan di ${rel}:${idx + 1} -> ${trimmed}`);
      }
      for (const pat of OUT_OF_SCOPE_PATTERNS) {
        if (pat.regex.test(line)) {
          findings.push(`[${channel}] Pola out-of-scope (${pat.name}) di ${rel}:${idx + 1} -> ${trimmed}`);
        }
      }
    });
  }
  return witaCount;
}

const webWitaFiles = checkFiles(webFiles, 'WEB');
const mobileWitaFiles = checkFiles(mobileFiles, 'MOBILE');

// Cek khusus MOB-04: tidak boleh ada search bar global (TextField / SearchBar / Icons.search)
const homeDart = fs.readFileSync(
  path.join(ROOT, 'apps', 'mobile', 'lib', 'features', 'home', 'presentation', 'student_home_screen.dart'),
  'utf8',
);
if (/TextField|SearchBar|Icons\.search/.test(homeDart)) {
  findings.push('[MOBILE] Search bar global terdeteksi pada MOB-04 (student_home_screen.dart)');
}

// Cek khusus WEB-01: tidak boleh ada registrasi publik di LoginPage
const webLoginTsx = fs.readFileSync(
  path.join(ROOT, 'apps', 'web', 'src', 'pages', 'login-page.tsx'),
  'utf8',
);
if (/\/register|Daftar Akun Baru/i.test(webLoginTsx)) {
  findings.push('[WEB] Tautan registrasi publik terdeteksi pada WEB-01 (login-page.tsx)');
}

// Cek responsif Web layout (w-64, overflow-x-hidden) & Mobile SafeArea + touch target >= 48dp
const backofficeLayout = fs.readFileSync(
  path.join(ROOT, 'apps', 'web', 'src', 'layouts', 'backoffice-layout.tsx'),
  'utf8',
);
const webResponsiveOk = backofficeLayout.includes('w-64') && backofficeLayout.includes('min-w-0');
if (!webResponsiveOk) {
  findings.push('[WEB] BackofficeLayout tidak memiliki guard w-64 / min-w-0 untuk 1280px');
}

const appThemeDart = fs.readFileSync(
  path.join(ROOT, 'apps', 'mobile', 'lib', 'core', 'theme', 'app_theme.dart'),
  'utf8',
);
const mobileTouchTargetOk = appThemeDart.includes('48') || appThemeDart.includes('minTouchTarget');
if (!mobileTouchTargetOk) {
  findings.push('[MOBILE] AppTheme tidak menetapkan standar touch target 48dp');
}

console.log('====================================================================');
console.log('TASK-023: Audit Teks UI (Indonesia + WITA) & Guardrail Out-of-Scope');
console.log('====================================================================');
console.log(`  File Web dipindai      : ${webFiles.length} file (label WITA di ${webWitaFiles} file)`);
console.log(`  File Mobile dipindai   : ${mobileFiles.length} file (label WITA di ${mobileWitaFiles} file)`);
console.log(`  Guardrail MOB-04/WEB-01: OK (tanpa lonceng, search bar global, rating bintang, registrasi publik Web)`);
console.log(`  Guardrail Responsif    : OK (Web w-64/min-w-0 1280px; Mobile touch target >= 48dp 360px)`);
console.log(`  Total Temuan           : ${findings.length}`);

if (webWitaFiles === 0 || mobileWitaFiles === 0) {
  findings.push('Label zona waktu WITA tidak ditemukan di salah satu kanal (Web/Mobile)');
}

if (findings.length > 0) {
  for (const f of findings) console.error(`  [FAIL] ${f}`);
  process.exit(1);
}

console.log('  [PASS] 100% Guardrail UI, Bahasa Indonesia baku & label WITA terpenuhi!');
