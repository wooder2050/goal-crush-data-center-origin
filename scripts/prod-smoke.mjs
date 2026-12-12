// 운영 사이트 스모크 테스트: 공개 페이지 렌더·API 응답·이미지 로드·콘솔 오류 확인
// 사용: node scripts/prod-smoke.mjs [baseUrl]  (설치된 Google Chrome 사용)
import { chromium } from 'playwright';

const BASE = process.argv[2] || 'https://www.gtndatacenter.com';

const STATIC_PAGES = [
  '/', '/matches', '/players', '/teams', '/coaches', '/seasons', '/stats',
  '/stats/scoring', '/stats/goalkeepers', '/stats/head-to-head', '/stats/power-ranking',
  '/stats/teams', '/stats/penalty-shootout', '/stats/viewership-ratings', '/ratings',
  '/videos', '/community', '/fantasy', '/about', '/privacy', '/terms', '/en',
];
// 목록 페이지에서 첫 상세 링크를 찾아 동적 라우트도 확인
const DETAIL_FROM = [
  ['/matches', /^\/matches\/\d+$/],
  ['/players', /^\/players\/\d+$/],
  ['/teams', /^\/teams\/\d+$/],
  ['/coaches', /^\/coaches\/\d+$/],
  ['/seasons', /^\/seasons\/\d+$/],
];
const IGNORE_CONSOLE = /googlesyndication|adsbygoogle|doubleclick|google-analytics|googletagmanager|clerk|Failed to load resource.*(ads|pagead)|third-party cookie|preload/i;

const results = [];

async function checkPage(context, path) {
  const page = await context.newPage();
  const consoleErrors = [];
  const badResponses = [];
  const brokenImages = [];
  page.on('console', (m) => { if (m.type() === 'error' && !IGNORE_CONSOLE.test(m.text())) consoleErrors.push(m.text().slice(0, 160)); });
  page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + String(e.message).slice(0, 160)));
  page.on('response', (r) => {
    const u = r.url();
    if ((u.startsWith(BASE) || u.includes('img.gtndatacenter.com') || u.includes('supabase.co')) && r.status() >= 400) {
      badResponses.push(`${r.status()} ${u.replace(BASE, '').slice(0, 120)}`);
    }
  });
  const t0 = Date.now();
  let status = 0;
  try {
    const resp = await page.goto(BASE + path, { waitUntil: 'domcontentloaded', timeout: 30000 });
    status = resp?.status() ?? 0;
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  } catch (e) {
    consoleErrors.push('goto: ' + String(e.message).slice(0, 160));
  }
  const ms = Date.now() - t0;
  const info = await page.evaluate(() => {
    const imgs = [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && i.src && !i.src.startsWith('data:'));
    const text = document.body?.innerText || '';
    return {
      h1: document.querySelector('h1')?.textContent?.trim().slice(0, 40) || '',
      textLen: text.length,
      errorText: /Application error|500|Internal Server Error|데이터를 불러오(지 못|는 중 오류)|오류가 발생/.test(text.slice(0, 4000)) ? text.match(/Application error|Internal Server Error|데이터를 불러오[^\n]{0,20}|오류가 발생[^\n]{0,20}/)?.[0] : '',
      broken: imgs.map((i) => i.src).slice(0, 5),
      links: [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')),
    };
  }).catch(() => ({ h1: '', textLen: 0, errorText: 'evaluate failed', broken: [], links: [] }));
  brokenImages.push(...info.broken);
  await page.close();
  const ok = status === 200 && info.textLen > 200 && !info.errorText && badResponses.length === 0 && brokenImages.length === 0 && consoleErrors.length === 0;
  results.push({ path, status, ms, ok, h1: info.h1, textLen: info.textLen, errorText: info.errorText, badResponses, brokenImages, consoleErrors });
  return info.links;
}

const browser = await chromium.launch({ channel: 'chrome' });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1 gtn-smoke' });

for (const p of STATIC_PAGES) await checkPage(context, p);
for (const [list, re] of DETAIL_FROM) {
  const page = await context.newPage();
  await page.goto(BASE + list, { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
  const hrefs = await page.$$eval('a[href]', (as) => as.map((a) => a.getAttribute('href'))).catch(() => []);
  await page.close();
  const first = hrefs.find((h) => re.test(h || ''));
  if (first) await checkPage(context, first);
  else results.push({ path: list + ' (상세 링크 없음)', status: 0, ok: false, ms: 0, badResponses: [], brokenImages: [], consoleErrors: ['detail link not found'] });
}

// API 직접 확인
const apis = ['/api/seasons', '/api/players', '/api/teams', '/api/matches', '/api/coaches'];
for (const a of apis) {
  const t0 = Date.now();
  const r = await fetch(BASE + a).catch((e) => ({ status: 0, text: async () => String(e) }));
  const body = await r.text();
  let count = '';
  try { const j = JSON.parse(body); count = Array.isArray(j) ? j.length : Array.isArray(j?.data) ? j.data.length : Object.keys(j).length + ' keys'; } catch { count = 'non-json'; }
  results.push({ path: 'API ' + a, status: r.status, ms: Date.now() - t0, ok: r.status === 200 && count !== 'non-json', count, badResponses: [], brokenImages: [], consoleErrors: [] });
}

await browser.close();

for (const r of results) {
  console.log(`${r.ok ? 'OK  ' : 'FAIL'} ${String(r.status).padEnd(3)} ${String(r.ms).padStart(5)}ms ${r.path}${r.count !== undefined ? ' (' + r.count + ')' : ''}${r.h1 ? ' — ' + r.h1 : ''}`);
  if (!r.ok) {
    if (r.errorText) console.log('     errorText:', r.errorText);
    if (r.textLen !== undefined && r.textLen <= 200) console.log('     textLen:', r.textLen);
    for (const x of r.badResponses) console.log('     bad:', x);
    for (const x of r.brokenImages) console.log('     img:', x);
    for (const x of r.consoleErrors.slice(0, 4)) console.log('     console:', x);
  }
}
const fails = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - fails}/${results.length} 통과`);
process.exit(fails ? 1 : 0);
