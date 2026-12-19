// Quick checks for the parts of the app that are easy to break by accident.
// No install, no build: run `node tests/run.js` from the repo folder (Node 18 or newer).
// The code under test is read straight out of index.html, admin.html and sw.js.
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const INDEX = read('index.html'), ADMIN = read('Technical-Group-App/admin.html'), SW = read('sw.js');

let failed = 0, passed = 0;
const check = (name, ok, detail) => { if (ok) passed++; else { failed++; console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + JSON.stringify(detail) : '')); } };
const group = name => console.log('\n' + name);

// Returns the source of `const NAME=...;` (one statement, may span lines).
function grab(src, name) {
  const start = src.search(new RegExp('(^|[\\n;{])\\s*(const|let) ' + name + '='));
  if (start < 0) throw new Error('not found in file: ' + name);
  let i = src.indexOf(name + '=', start) + name.length + 1, depth = 0, q = null;
  for (; i < src.length; i++) {
    const c = src[i];
    if (q) { if (c === '\\') { i++; continue; } if (c === q) q = null; else if (q === '`' && c === '$' && src[i + 1] === '{') { /* template expression */ } continue; }
    if (c === '"' || c === "'" || c === '`') { q = c; continue; }
    if (c === '/' && src[i + 1] === '/' ) { i = src.indexOf('\n', i); continue; }
    if (c === '/' && /[=(,:!&|?{};\[]\s*$/.test(src.slice(Math.max(0, i - 3), i))) { // regex literal
      for (i++; i < src.length && src[i] !== '/'; i++) { if (src[i] === '\\') i++; else if (src[i] === '[') { while (src[++i] !== ']') if (src[i] === '\\') i++; } }
      continue;
    }
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) depth--;
    else if ((c === ';' || c === '\n') && depth === 0) { const s = src.slice(start, i + 1).trim(); if (c === ';' || (!/[=,(+?:]\s*$/.test(s) && !/^\s*[.?:+]/.test(src.slice(i + 1, i + 40)))) return s.replace(/^[;{]/, ''); }
  }
  throw new Error('unterminated: ' + name);
}
const load = (src, names, extra = '', params = {}) => {
  const body = names.map(n => grab(src, n)).join('\n') + '\n' + extra + '\nreturn {' + names.join(',') + '};';
  return new Function(...Object.keys(params), body)(...Object.values(params));
};

// ---------------------------------------------------------------- search
group('Search (index.html)');
{
  const { normQ, matchQ } = load(INDEX, ['normQ', 'KIND', 'hay', 'matchQ']);
  const words = q => normQ(q).split(/\s+/).filter(Boolean);
  const ac = { ar: 'شارب سبليت انفرتر 1.5 حصان بارد/ساخن', en: 'Sharp Inverter Split 1.5 HP Cool/Heat', b: 'Sharp', hp: 1.5, inv: 1, heat: 1 };
  const pipe = { ar: 'مواسير نحاس للتكييف', en: 'Copper pipes', k: 'pipe' };
  check('Arabic digits and comma: "انفرتر ١٫٥" finds the 1.5 HP inverter', matchQ(ac, words('انفرتر ١٫٥')));
  check('alef forms: "أنفرتر" matches "انفرتر"', matchQ(ac, words('أنفرتر')));
  check('teh marbuta: "ماسوره" finds pipes', matchQ(pipe, words('ماسوره')));
  check('English and Arabic mixed: "sharp بارد"', matchQ(ac, words('sharp بارد')));
  check('all words must match: "شارب مواسير" finds nothing', !matchQ(ac, words('شارب مواسير')) && !matchQ(pipe, words('شارب مواسير')));
  check('tashkeel ignored', normQ('تَكْيِيف') === normQ('تكييف'));
  check('empty search matches everything', matchQ(pipe, []));
}

// ---------------------------------------------------------------- AC size
group('AC size calculator (index.html)');
{
  const { acSize, readArea } = load(INDEX, ['HPBTU', 'acSize', 'readArea']);
  check('12 m² bedroom: 1.5 HP', acSize({ m2: 12 }).hp === 1.5);
  check('20 m² room: 2.25 HP', acSize({ m2: 20 }).hp === 2.25);
  check('22 m²: 2.25 HP, but 3 HP on a sunny top floor', acSize({ m2: 22 }).hp === 2.25 && acSize({ m2: 22, top: true, sun: true }).hp === 3);
  check('100 m² hall: several units', acSize({ m2: 100 }).units === 3, acSize({ m2: 100 }));
  check('bigger room never gets a smaller total', (() => { let last = 0; for (let m = 4; m <= 200; m++) { const r = acSize({ m2: m }), tot = r.units * r.hp; if (r.btu < last) return false; last = r.btu; if (!tot) return false; } return true; })());
  check('area as "4 × 5", Arabic digits', readArea('4 × 5') === 20 && readArea('٢٠') === 20 && Number.isNaN(readArea('')));
}

// ---------------------------------------------------------------- maintenance reminders
group('Maintenance reminders (admin.html)');
{
  const { dueList } = load(ADMIN, ['tsDate', 'serviceDate', 'dueList']);
  const now = new Date(2026, 11, 19), b = (phone, date, x = {}) => ({ id: phone + date, phone, type: 'b', svc: 'clean', status: 3, date, ...x });
  const phones = L => dueList(L, now).map(x => x.o.phone).join();
  check('7 months ago: due', phones([b('1', '2026-05-10')]) === '1');
  check('3 months ago: not yet', phones([b('1', '2026-09-10')]) === '');
  check('old visit plus a recent one: not due', phones([b('1', '2026-05-10'), b('1', '2026-10-10')]) === '');
  check('open booking, already reminded, or cancelled: left out', phones([b('1', '2026-05-10'), b('1', '2026-12-22', { status: 1 }), b('2', '2026-05-10', { rem: 1 }), b('3', '2026-05-10', { status: -1 })]) === '');
  check('gas refill alone is not a service visit', phones([b('1', '2026-05-10', { svc: 'gas' })]) === '');
}

// ---------------------------------------------------------------- coupons
group('Coupons (index.html)');
{
  const { cpDisc } = load(INDEX, ['cpDisc']);
  const pct = { type: 'pct', val: 10, min: 1000, max: 2000, on: true };
  check('10% of 5,555 is rounded down', cpDisc(pct, 5555) === 555);
  check('capped at the maximum', cpDisc(pct, 50000) === 2000);
  check('below the minimum: nothing', cpDisc(pct, 999) === 0);
  check('fixed amount never goes below zero', cpDisc({ type: 'amt', val: 500, min: 0, max: 0, on: true }, 350) === 350);
  check('switched off: nothing', cpDisc({ ...pct, on: false }, 5000) === 0);
}

// ---------------------------------------------------------------- images
group('Image sizes (index.html)');
{
  const { sized } = load(INDEX, ['sized']);
  const u = sized('https://images.pexels.com/photos/1/p.jpeg?auto=compress&w=600&h=400', 300);
  check('pexels photo resized keeping its shape', u && /w=300/.test(u) && /h=200/.test(u), u);
  check('other sites are left alone', sized('https://example.com/a.jpg', 300) === null);
}

// ---------------------------------------------------------------- Firestore REST
group('Firestore REST decoding (index.html)');
{
  const { fsDoc } = load(INDEX, ['fsVal', 'fsObj', 'fsDoc']);
  const d = fsDoc({ name: 'projects/x/databases/(default)/documents/products/p1', fields: {
    ar: { stringValue: 'شارب' }, price: { integerValue: '32999' }, r: { doubleValue: 4.7 }, hidden: { booleanValue: false },
    tags: { arrayValue: { values: [{ stringValue: 'a' }, { integerValue: '2' }] } }, spec: { mapValue: { fields: { hp: { doubleValue: 1.5 } } } }, empty: { arrayValue: {} } } });
  check('id from document name', d.id === 'p1');
  check('numbers come back as numbers', d.price === 32999 && d.r === 4.7);
  check('booleans, arrays and maps', d.hidden === false && d.tags[1] === 2 && d.spec.hp === 1.5 && Array.isArray(d.empty) && d.empty.length === 0);
}

// ---------------------------------------------------------------- order numbers
group('Order numbers (index.html)');
{
  const { genNo } = load(INDEX, ['genNo'], '', { crypto: require('crypto').webcrypto });
  const all = new Set(Array.from({ length: 2000 }, () => genNo('TG')));
  check('format TG-12345678', [...all].every(n => /^TG-\d{8}$/.test(n)));
  // 2000 random 8-digit numbers repeat once about 2% of the time by pure chance, so allow a few.
  check('2000 numbers, practically no repeats', all.size >= 1990, all.size);
}

// ---------------------------------------------------------------- admin price check
group('Admin price check (admin.html)');
{
  const products = [{ id: 'p1', ar: 'شارب', price: 32999, hp: 1.5 }];
  const { priceIssues } = load(ADMIN, ['SV0', 'instFor', 'priceIssues'], '', { products, services: {}, money: n => n + ' EGP', num: String });
  const good = { type: 'o', status: 1, items: [{ id: 'p1', name: 'شارب', price: 32999, q: 1, inst: true, instPrice: 1200 }], sub: 32999, inst: 1200, del: 0, tot: 34199 };
  check('correct order: no warning', priceIssues(good).length === 0, priceIssues(good));
  const cheap = { ...good, items: [{ ...good.items[0], price: 1 }], sub: 1, del: 150, tot: 1351 };
  check('changed price: warned', priceIssues(cheap).length > 0);
  check('wrong total: warned', priceIssues({ ...good, tot: 100 }).length > 0);
  check('cancelled orders are not checked', priceIssues({ ...cheap, status: -1 }).length === 0);
  const booking = { type: 'b', status: 0, svc: 'clean', units: 2, tot: 700 };
  check('booking with the right price: no warning', priceIssues(booking).length === 0, priceIssues(booking));
  check('booking with a wrong price: warned', priceIssues({ ...booking, tot: 10 }).length > 0);
}

// ---------------------------------------------------------------- admin escaping
group('Admin escaping (admin.html)');
{
  const { esc } = load(ADMIN, ['esc']);
  check('HTML is escaped', esc('<img src=x onerror="a">&\'') === '&lt;img src=x onerror=&quot;a&quot;&gt;&amp;&#39;', esc('<img src=x onerror="a">&\''));
}

// ---------------------------------------------------------------- service worker
group('Service worker (sw.js)');
(async () => {
  const run = async (data, windows = []) => {
    const handlers = {}; const opened = [];
    const self = { addEventListener: (t, f) => (handlers[t] = handlers[t] || f), location: { origin: 'https://pyramidseg.web.app' }, skipWaiting() {} };
    const clients = { matchAll: async () => windows.map(u => ({ url: u, navigate: async x => ({ url: x, focus() { opened.push('focus ' + x); } }), focus() {} })), openWindow: async u => opened.push(u) };
    new Function('self', 'clients', 'caches', 'fetch', 'importScripts', SW)(self, clients, {}, () => {}, () => { throw 0; });
    let p; handlers.notificationclick({ notification: { data, close() {} }, stopImmediatePropagation() {}, waitUntil: x => (p = x) });
    await p; return { opened, handlers };
  };
  const a = await run({ FCM_MSG: { data: { id: 'abc' } } });
  check('order push opens its tracking page', a.opened[0] === 'https://pyramidseg.web.app/#track/abc', a.opened);
  const b = await run({ FCM_MSG: { data: { newOrder: 'x' } } });
  check('admin new-order push opens the admin panel', b.opened[0] === 'https://pyramidseg.web.app/Technical-Group-App/admin.html', b.opened);
  const c = await run({ id: 'z' }, ['https://pyramidseg.web.app/#home']);
  check('an open app window is reused', c.opened[0] === 'focus https://pyramidseg.web.app/#track/z', c.opened);
  check('install, activate and fetch handlers exist', ['install', 'activate', 'fetch'].every(k => typeof a.handlers[k] === 'function'));
  check('Firebase messaging import kept', /importScripts\([^)]*firebase-messaging-compat\.js/.test(SW));

  // ------------------------------------------------------------ files and settings that must not change
  group('Protected values');
  check('Firebase project id unchanged', /projectId:"technical-group-a622b"/.test(INDEX) && /projectId:"technical-group-a622b"/.test(ADMIN));
  check('push script URL still called', /script\.google\.com\/macros\/s\/AKfycbx0mFB39sqErZV-3vxUDQ02lYPUd4t7AepODbzjWh9S7HFkxPoh8N1N5bGhrCnh51z9\/exec/.test(INDEX));
  const manifest = JSON.parse(read('Technical-Group-App/manifest.json'));
  check('manifest icons exist', manifest.icons.every(i => fs.existsSync(path.join(root, 'Technical-Group-App', i.src))));
  JSON.parse(read('firebase.json'));
  check('firebase.json is valid JSON', true);

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
