#!/usr/bin/env node
/* ============================================================
   Veloce — statik sayt + o'zbekcha TTS proxy
   ------------------------------------------------------------
   Nima uchun kerak: haqiqiy o'zbek ovozi beruvchi xizmatlar
   API kalit talab qiladi. Kalitni brauzerdagi JS ga yozib
   bo'lmaydi — saytga kirgan har kim uni ko'radi. Shu server
   kalitni o'zida saqlaydi, brauzer esa faqat /api/tts ga
   murojaat qiladi.

   Ishga tushirish (kutubxona kerak emas, Node 18+):

     AISHA_API_KEY=xxxxx node server/tts-proxy.js
   yoki
     AZURE_KEY=xxxxx AZURE_REGION=westeurope node server/tts-proxy.js

   So'ng brauzerda: http://localhost:5173
   ============================================================ */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

/* server/.env dan kalitlarni o'qiymiz (kutubxonasiz, .gitignore da) */
(function loadEnv() {
  for (const f of [path.join(__dirname, '.env'), path.join(ROOT, '.env')]) {
    if (!fs.existsSync(f)) continue;
    for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  }
})();

const PORT = Number(process.env.PORT) || 5173;

const AISHA_KEY = process.env.AISHA_API_KEY || '';
const AZURE_KEY = process.env.AZURE_KEY || '';
const AZURE_REGION = process.env.AZURE_REGION || '';
const AZURE_VOICE = process.env.AZURE_VOICE || 'uz-UZ-MadinaNeural';
const AISHA_MOOD = process.env.AISHA_MOOD || 'Neutral';

const PROVIDER = process.env.TTS_PROVIDER ||
  (AISHA_KEY ? 'aisha' : (AZURE_KEY && AZURE_REGION ? 'azure' : ''));

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.gltf': 'model/gltf+json',
  '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.wav': 'audio/wav'
};

const cache = new Map();                 // matn -> {type, buf}
const MAX_CACHE = 200;

/* ---------------- TTS provayderlari ---------------- */
async function ttsAisha(text) {
  const fd = new FormData();
  fd.append('transcript', text);
  fd.append('language', 'uz');
  fd.append('model', process.env.AISHA_MODEL || 'Gulnoza');
  fd.append('mood', AISHA_MOOD);
  fd.append('speed', process.env.AISHA_SPEED || '1.0');

  const r = await fetch('https://back.aisha.group/api/v1/tts/post/', {
    method: 'POST',
    headers: { 'X-Api-Key': AISHA_KEY, 'Accept-Language': 'uz' },
    body: fd
  });
  const raw = await r.text();
  if (!r.ok) throw new Error(`Aisha HTTP ${r.status}: ${raw.slice(0, 300)}`);

  let data;
  try { data = JSON.parse(raw); } catch { throw new Error('Aisha: JSON emas javob'); }
  const p = data.audio_path || data.audio || data.url;
  if (!p) throw new Error('Aisha: audio_path qaytmadi — ' + raw.slice(0, 200));

  const url = /^https?:/.test(p) ? p : 'https://back.aisha.group' + p;
  const a = await fetch(url);
  if (!a.ok) throw new Error(`Aisha audio HTTP ${a.status}`);
  /* Aisha CDN 'binary/octet-stream' qaytaradi — brauzer <audio> uchun
     to'g'ri MIME turini o'zimiz qo'yamiz (fayl kengaytmasiga qarab) */
  const up = a.headers.get('content-type') || '';
  const type = up.startsWith('audio/') ? up
    : (/\.mp3(\?|$)/i.test(url) ? 'audio/mpeg' : 'audio/wav');
  return { type, buf: Buffer.from(await a.arrayBuffer()) };
}

async function ttsAzure(text) {
  const esc = String(text).replace(/[<>&'"]/g, c =>
    ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));
  const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="uz-UZ">`
             + `<voice name="${AZURE_VOICE}">${esc}</voice></speak>`;

  const r = await fetch(`https://${AZURE_REGION}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: 'POST',
    headers: {
      'Ocp-Apim-Subscription-Key': AZURE_KEY,
      'Content-Type': 'application/ssml+xml',
      'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
      'User-Agent': 'veloce-tts-proxy'
    },
    body: ssml
  });
  if (!r.ok) throw new Error(`Azure HTTP ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return { type: 'audio/mpeg', buf: Buffer.from(await r.arrayBuffer()) };
}

function synth(text) {
  if (PROVIDER === 'aisha') return ttsAisha(text);
  if (PROVIDER === 'azure') return ttsAzure(text);
  return Promise.reject(new Error(
    'TTS provayderi sozlanmagan. AISHA_API_KEY yoki AZURE_KEY + AZURE_REGION bering.'));
}

/* ---------------- CLI sinov rejimi ----------------
   node server/tts-proxy.js --test "Assalomu alaykum"
   -> kalit ishlayotganini tekshirib, audio faylga yozadi   */
if (process.argv[2] === '--test') {
  const text = process.argv[3] || 'Assalomu alaykum! Bu Veloce AI ovozi.';
  if (!PROVIDER) {
    console.error('Kalit berilmagan. Masalan:\n  AISHA_API_KEY=xxx node server/tts-proxy.js --test');
    process.exit(1);
  }
  console.log(`Provayder: ${PROVIDER}\nMatn: ${text}\n...`);
  synth(text).then(out => {
    const ext = out.type.includes('mpeg') ? 'mp3' : 'wav';
    const file = path.join(ROOT, 'tts-test.' + ext);
    fs.writeFileSync(file, out.buf);
    console.log(`Tayyor: ${file} (${(out.buf.length / 1024).toFixed(1)} KB)`);
    process.exit(0);
  }).catch(e => {
    console.error('Xato:', e.message);
    process.exit(1);
  });
  return;
}

/* ---------------- HTTP ---------------- */
function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let n = 0; const parts = [];
    req.on('data', c => {
      n += c.length;
      if (n > limit) { reject(new Error('So\'rov juda katta')); req.destroy(); return; }
      parts.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(parts).toString('utf8')));
    req.on('error', reject);
  });
}

function sendJson(res, code, obj) {
  const b = Buffer.from(JSON.stringify(obj));
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': b.length });
  res.end(b);
}

async function handleTts(req, res) {
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Faqat POST' });
  let text = '';
  try {
    const body = JSON.parse(await readBody(req) || '{}');
    text = String(body.text || '').trim().slice(0, 1000);
  } catch (e) {
    return sendJson(res, 400, { error: 'Noto\'g\'ri JSON' });
  }
  if (!text) return sendJson(res, 400, { error: 'text bo\'sh' });

  const key = PROVIDER + '|' + text;
  const short = text.length > 42 ? text.slice(0, 42) + '...' : text;
  const hit = cache.get(key);
  if (hit) {
    console.log(`[tts] HIT  "${short}"`);
    res.writeHead(200, { 'Content-Type': hit.type, 'Content-Length': hit.buf.length, 'X-Cache': 'HIT' });
    return res.end(hit.buf);
  }
  try {
    console.log(`[tts] MISS "${short}" -> ${PROVIDER}`);
    const out = await synth(text);
    if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value);
    cache.set(key, out);
    res.writeHead(200, { 'Content-Type': out.type, 'Content-Length': out.buf.length, 'X-Cache': 'MISS' });
    res.end(out.buf);
  } catch (e) {
    console.error('[tts]', e.message);
    sendJson(res, 502, { error: e.message });
  }
}

function serveStatic(req, res) {
  let rel = decodeURIComponent(req.url.split('?')[0]);
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.join(ROOT, path.normalize(rel).replace(/^(\.\.[/\\])+/, ''));
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end('Taqiqlangan'); }

  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); return res.end('Topilmadi'); }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Content-Length': st.size,
      'Cache-Control': 'no-cache'
    });
    fs.createReadStream(file).pipe(res);
  });
}

http.createServer((req, res) => {
  if (req.url.split('?')[0] === '/api/tts') return handleTts(req, res);
  serveStatic(req, res);
}).listen(PORT, () => {
  console.log(`\n  Veloce  →  http://localhost:${PORT}`);
  console.log(`  TTS     →  ${PROVIDER
    ? PROVIDER + (PROVIDER === 'azure' ? ` (${AZURE_VOICE}, ${AZURE_REGION})` : ` (${AISHA_MOOD})`)
    : 'sozlanmagan — brauzer ovozi ishlatiladi'}\n`);
});
