const REPO = 'DenysPiven/constant-weight-codes';
const GH = `https://github.com/${REPO}`;

const $ = (s, el = document) => el.querySelector(s);
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null) el.append(k.nodeType ? k : document.createTextNode(k));
  return el;
};
const fill = (el, ...kids) => el.replaceChildren(...kids.flat().filter(k => k != null && k !== false));
const fmt = n => n.toLocaleString('en-US');
const short = n => n < 10000 ? String(n) : n < 100000 ? (n / 1000).toFixed(1) + 'k' : Math.round(n / 1000) + 'k';
const key = (n, d, w) => `${n}.${d}.${w}`;
function binom(n, k) { let r = 1; for (let i = 1; i <= k; i++) r = r * (n - k + i) / i; return Math.round(r); }

const ZOOMS = [12, 18, 30, null];  // cell size in px; null = full size with numbers
function startZoom() {
  try { const z = Number(localStorage.getItem('cwc-zoom')); if (localStorage.getItem('cwc-zoom') != null && z >= 0 && z < ZOOMS.length) return z; } catch {}
  return matchMedia('(pointer: coarse)').matches ? 1 : 0;
}
const state = { zoom: startZoom(), d: 6, filter: 'all', sel: null, cells: [], byKey: new Map(), sources: { global: {}, by_d: {} }, records: [], uppers: [], claims: new Map(), prompt: '' };

async function getJSON(url, fallback) {
  try { const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) throw 0; return await r.json(); } catch { return fallback; }
}

/* ---------- data ---------- */
async function load() {
  const [table, sources, records, uppers, prompt] = await Promise.all([
    getJSON('data/table.json', { cells: [] }),
    getJSON('data/sources.json', { global: {}, by_d: {} }),
    getJSON('data/records.json', []),
    getJSON('data/upper.json', []),
    fetch(`https://raw.githubusercontent.com/${REPO}/main/AGENT_PROMPT.md`).then(r => r.ok ? r.text() : '').catch(() => ''),
  ]);
  state.sources = sources; state.records = records; state.uppers = uppers; state.prompt = prompt.trim();
  $('#synced').textContent = table.fetched || 'unknown';
  const best = new Map();
  for (const r of records) {
    const w = Math.min(r.w, r.n - r.w), k = key(r.n, r.d, w);
    if (!best.has(k) || best.get(k).size < r.size) best.set(k, r);
  }
  const bestU = new Map();
  for (const u of uppers) {
    const w = Math.min(u.w, u.n - u.w), k = key(u.n, u.d, w);
    if (!bestU.has(k) || bestU.get(k).bound > u.bound) bestU.set(k, u);
  }
  state.cells = table.cells.map(c => {
    const rec = best.get(key(c.n, c.d, c.w)), ub = bestU.get(key(c.n, c.d, c.w));
    const lo = rec ? Math.max(rec.size, c.lo) : c.lo;
    const urec = ub && ub.bound < c.hi ? ub : null;
    const hi = urec ? Math.max(urec.bound, lo) : c.hi;
    const open = lo < hi;
    const room = open ? Math.log2(hi / lo) : 0;
    const raised = rec && rec.size >= c.lo && rec.size > (rec.previous || 0) ? rec : null;
    return { ...c, hi0: c.hi, hi, urec, lo0: raised && rec.size === c.lo ? (rec.previous || c.lo) : c.lo, lo, open, room, rec: raised, ahead: !!raised && rec.size > c.lo };
  });
  for (const c of state.cells) state.byKey.set(key(c.n, c.d, c.w), c);
  loadClaims();
}

async function loadClaims() {
  let issues = null;
  try { const s = sessionStorage.getItem('cwc-claims'); if (s) { const o = JSON.parse(s); if (Date.now() - o.t < 600000) issues = o.v; } } catch {}
  if (!issues) {
    issues = await getJSON(`https://api.github.com/repos/${REPO}/issues?labels=claim&state=open&per_page=100`, []);
    try { sessionStorage.setItem('cwc-claims', JSON.stringify({ t: Date.now(), v: issues })); } catch {}
  }
  for (const i of Array.isArray(issues) ? issues : []) {
    const m = /A\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/.exec(i.title || '');
    if (!m) continue;
    let [n, d, w] = m.slice(1).map(Number); w = Math.min(w, n - w);
    const k = key(n, d, w);
    if (!state.claims.has(k)) state.claims.set(k, []);
    state.claims.get(k).push({ user: i.user?.login, url: i.html_url, date: (i.created_at || '').slice(0, 10) });
  }
  if (state.claims.size) { renderGrid(); if (state.sel) renderDetail(state.sel); }
}

/* ---------- colour ---------- */
const tOf = c => Math.min(1, c.room / 3.4);
const colour = c => `color-mix(in oklch, var(--loose) ${Math.round(tOf(c) * 100)}%, var(--tight))`;

/* ---------- hero ---------- */
function renderStats() {
  const all = state.cells, open = all.filter(c => c.open), mine = all.filter(c => c.rec || c.urec);
  const bits = open.reduce((s, c) => s + c.room, 0);
  const gained = mine.reduce((s, c) => s + Math.log2(c.lo / c.lo0) + Math.log2(c.hi0 / c.hi), 0);
  const stats = [['cells', fmt(all.length)], ['open', fmt(open.length)], ['settled', fmt(all.length - open.length)], ['improved here', fmt(mine.length), 'mine']];
  fill($('#stats'), ...stats.map(([k, v, cls]) => h('div', {}, h('dt', { text: k }), h('dd', { class: cls, text: v }))));
  const bins = [0, 0, 0, 0, 0];
  for (const c of open) if (!c.rec && !c.urec) bins[Math.min(4, Math.floor(tOf(c) * 5))]++;
  const total = all.length, seg = [];
  seg.push(h('span', { style: `width:${(all.length - open.length - mine.filter(c => !c.open).length) / total * 100}%;background:var(--exact)`, title: 'settled' }));
  bins.forEach((b, i) => seg.push(h('span', { style: `width:${b / total * 100}%;background:color-mix(in oklch, var(--loose) ${i * 25}%, var(--tight))`, title: `${b} open cells` })));
  seg.push(h('span', { style: `width:${mine.length / total * 100}%;background:var(--mine)`, title: `${mine.length} improved here` }));
  const m = $('#meter'); fill(m, ...seg);
  m.setAttribute('aria-label', `${all.length - open.length} settled cells, ${open.length} open, ${mine.length} improved here`);
  $('#meter-note').textContent = `${open.length} of ${all.length} cells are open. Their ranges add up to ${bits.toFixed(0)} bits of uncertainty `
    + `(log₂ of upper ÷ lower, summed over open cells)` + (mine.length ? `; codes and upper bounds collected here removed ${gained.toFixed(2)} bits so far.` : '; nothing removed here yet.');
}

function lattice() {
  const cv = $('#lattice'), ctx = cv.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = 0, H = 0, rows = [], off = 0, last = 0, visible = true, cs = 14;
  const rgb = () => getComputedStyle(document.documentElement).getPropertyValue('--lattice').trim() || '240,164,58';
  function size() {
    const r = devicePixelRatio || 1;
    W = cv.clientWidth; H = cv.clientHeight; cv.width = W * r; cv.height = H * r; ctx.setTransform(r, 0, 0, r, 0, 0);
    cs = W < 600 ? 11 : 14;
    const cols = Math.ceil(W / cs) + 1;
    rows = Array.from({ length: Math.ceil(H / cs) + 2 }, () => makeRow(cols));
  }
  function makeRow(cols) {
    // a constant weight word: exactly a third of the bits set
    const bits = new Uint8Array(cols); let k = Math.floor(cols / 3);
    while (k) { const i = Math.random() * cols | 0; if (!bits[i]) { bits[i] = 1; k--; } }
    return { bits, glow: Math.random() < .07 };
  }
  function draw(t) {
    if (!visible) { requestAnimationFrame(draw); return; }
    if (t - last > 40 || reduce) {
      last = t; ctx.clearRect(0, 0, W, H);
      const c = rgb();
      const g = ctx.createLinearGradient(W, 0, 0, H);
      for (let y = 0; y < rows.length; y++) {
        const row = rows[y], yy = y * cs - off;
        for (let x = 0; x < row.bits.length; x++) {
          if (!row.bits[x]) continue;
          const fade = Math.max(0, Math.min(1, (x * cs) / W * 1.4 - .25)) * Math.max(0, 1 - yy / H * .2);
          ctx.fillStyle = `rgba(${c},${(row.glow ? .5 : .1) * fade})`;
          ctx.fillRect(x * cs + 2, yy + 2, cs - 5, cs - 5);
        }
      }
      if (!reduce) { off += .35; if (off >= cs) { off = 0; rows.shift(); rows.push(makeRow(rows[0].bits.length)); } }
    }
    if (!reduce) requestAnimationFrame(draw);
  }
  size(); addEventListener('resize', size);
  new IntersectionObserver(e => { visible = e[0].isIntersecting; }).observe(cv);
  requestAnimationFrame(draw);
}

/* ---------- map ---------- */
const ds = () => [...new Set(state.cells.map(c => c.d))].sort((a, b) => a - b);
const cellsOf = d => state.cells.filter(c => c.d === d);

function renderOverview() {
  const box = $('#overview'); fill(box, );
  for (const d of ds()) {
    const cs = cellsOf(d), ns = cs.map(c => c.n), ws = cs.map(c => c.w);
    const n0 = Math.min(...ns), n1 = Math.max(...ns), w0 = Math.min(...ws), w1 = Math.max(Math.floor(n1 / 2), ...ws), s = 4;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', (w1 - w0 + 1) * s); svg.setAttribute('height', (n1 - n0 + 1) * s); svg.setAttribute('aria-hidden', 'true');
    const have = new Set(cs.map(c => c.n * 100 + c.w));
    let voids = '';
    for (let n = n0; n <= n1; n++) for (let w = w0; 2 * w <= n; w++) if (!have.has(n * 100 + w)) voids += `M${(w - w0) * s} ${(n - n0) * s}h${s - 1}v${s - 1}h${1 - s}z`;
    const vp = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    vp.setAttribute('d', voids); vp.setAttribute('style', 'fill:var(--line);opacity:.55'); svg.append(vp);
    for (const c of cs) {
      const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      r.setAttribute('x', (c.w - w0) * s); r.setAttribute('y', (c.n - n0) * s); r.setAttribute('width', s - 1); r.setAttribute('height', s - 1);
      r.setAttribute('style', `fill:${c.rec ? 'var(--mine)' : c.open ? colour(c) : 'var(--exact)'}`);
      svg.append(r);
    }
    const open = cs.filter(c => c.open).length;
    box.append(h('button', { class: 'mini', type: 'button', 'aria-current': String(d === state.d), 'aria-label': `d = ${d}: ${open} open of ${cs.length}`, onclick: () => selectD(d, true) },
      h('b', { text: `d=${d} · ${open}/${cs.length}` }), svg));
  }
}

function renderTabs() {
  fill($('#dtabs'), ...ds().map(d => h('button', { type: 'button', role: 'tab', 'aria-selected': String(d === state.d), onclick: () => selectD(d) }, `d = ${d}`)));
}

function selectD(d, scroll) {
  state.d = d; renderTabs(); renderGrid(); renderOverview();
  if (scroll) $('#map .map-tools').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function cellButton(c) {
  const k = key(c.n, c.d, c.w);
  const dim = (state.filter === 'open' && !c.open) || (state.filter === 'mine' && !c.rec && !c.urec);
  const cls = ['cell', c.open ? 'open' : 'exact', c.rec && 'mine', c.rec && (c.ahead ? 'ahead' : 'adopted'), c.urec && 'ub', c.recent && 'recent', state.claims.has(k) && 'claimed', dim && 'dim'].filter(Boolean).join(' ');
  return h('button', {
    class: cls, type: 'button', style: c.open && !(c.rec && c.ahead) ? `background:${colour(c)}` : null,
    'aria-pressed': String(state.sel === k),
    'aria-label': `A(${c.n},${c.d},${c.w}) ${c.open ? `between ${c.lo} and ${c.hi}` : `= ${c.lo}`}`,
    title: `A(${c.n},${c.d},${c.w}) ${c.open ? `${fmt(c.lo)} – ${fmt(c.hi)}` : '= ' + fmt(c.lo)}`,
    onclick: () => openCell(k),
  }, short(c.lo), c.rec ? h('small', { class: 'plus', text: `+${short(c.rec.size - (c.rec.previous || c.lo0))}` }) : null,
    c.urec ? h('small', { class: 'minus', text: `−${short(c.hi0 - c.hi)}` }) : null);
}

function renderGrid() {
  const cs = cellsOf(state.d), d = state.d;
  const nMain = Math.max(...cs.filter(c => !c.long).map(c => c.n));
  const n0 = Math.min(...cs.map(c => c.n)), n1 = Math.max(...cs.map(c => c.n));
  const w0 = Math.min(...cs.map(c => c.w)), w1 = Math.max(Math.floor(n1 / 2), ...cs.map(c => c.w));
  const ws = Array.from({ length: w1 - w0 + 1 }, (_, i) => w0 + i);
  const g = $('#grid');
  const z = ZOOMS[state.zoom];
  if (z) g.style.setProperty('--cell', z + 'px'); else g.style.removeProperty('--cell');
  g.dataset.zoom = state.zoom;
  g.style.gridTemplateColumns = `var(--rowh) repeat(${ws.length}, var(--cell))`;
  $('#zoom-out').disabled = state.zoom === 0; $('#zoom-in').disabled = state.zoom === ZOOMS.length - 1;
  const kids = [h('div', { class: 'corner', text: 'n\\w' }), ...ws.map(w => h('div', { class: 'gh', text: w }))];
  for (let n = n0; n <= n1; n++) {
    const lng = n > nMain;
    if (n === nMain + 1) kids.push(h('div', { class: 'gsep' }, h('span', { text: `Longer codes: the table lists only some weights. Hatched cells are not tabulated.` })));
    kids.push(h('div', { class: 'gh row' + (lng ? ' lng' : ''), text: n }));
    for (const w of ws) {
      const c = state.byKey.get(key(n, d, w));
      if (c) { const b = cellButton(c); if (lng) b.classList.add('lng'); kids.push(b); }
      else if (2 * w <= n) kids.push(h('div', { class: 'cell void' + (lng ? ' lng' : ''), title: `A(${n},${d},${w}) is not in the table` }));
      else kids.push(h('div', { class: 'cell empty' + (lng ? ' lng' : '') }));
    }
  }
  fill(g, ...kids);
}

function renderLegend() {
  fill($('#legend'), 
    h('li', {}, h('span', { class: 'ramp' }), 'little room → lots of room'),
    h('li', {}, h('span', { class: 'sw', style: 'background:var(--exact)' }), 'settled: lower = upper'),
    h('li', {}, h('span', { class: 'sw void' }), 'not in the table'),
    h('li', {}, h('span', { class: 'sw', style: 'background:var(--ink);box-shadow:inset 0 0 0 2px var(--mine)' }), 'raised here, ahead of the table'),
    h('li', {}, h('span', { class: 'sw', style: 'background:var(--tight);box-shadow:inset 0 0 0 3px var(--mine)' }), 'raised here, now in the table'),
    h('li', {}, h('span', { class: 'sw', style: 'background:var(--tight);border-top:3px solid var(--mine)' }), 'upper bound lowered here, ahead of the table'),
    h('li', {}, h('span', { class: 'sw', style: 'background:var(--loose)' }, h('i', { style: 'position:absolute;top:3px;right:3px;width:5px;height:5px;border-radius:50%;background:var(--bg)' })), 'changed in the table recently'),
    h('li', {}, h('span', { class: 'sw', style: 'background:var(--loose)' }, h('i', { style: 'position:absolute;bottom:3px;left:3px;width:6px;height:2px;background:var(--bg)' })), 'claimed by someone'),
  );
}

/* ---------- detail ---------- */
function labelText(lab, d) {
  return state.sources.by_d?.[String(d)]?.[lab] || state.sources.global?.[lab] || '';
}

function openCell(k, push = true) {
  const c = state.byKey.get(k); if (!c) return;
  if (c.d !== state.d) { state.d = c.d; renderTabs(); renderOverview(); }
  state.sel = k; renderGrid(); renderDetail(k);
  if (push) history.replaceState(null, '', `#A${c.n}-${c.d}-${c.w}`);
  $('#detail').classList.add('open');
}

function renderDetail(k) {
  const c = state.byKey.get(k), el = $('#detail');
  const claims = state.claims.get(k) || [];
  const t = c.w - c.d / 2;
  const status = c.rec || c.urec ? ['mine', 'improved here'] : c.open ? ['open', 'open'] : ['exact', 'settled'];
  const pct = v => `${Math.max(.5, Math.min(100, v / c.hi0 * 100))}%`;
  const track = h('div', { class: 'track' },
    h('span', { class: 'fill', style: `width:${pct(c.lo0)}` }),
    c.rec ? h('span', { class: 'gain', style: `left:${pct(c.lo0)};width:calc(${pct(c.lo)} - ${pct(c.lo0)} + 2px)` }) : null,
    c.rec ? h('span', { class: 'tick', style: `left:${pct(c.lo0)}`, title: `table: ${c.lo0}` }) : null,
    c.urec ? h('span', { class: 'cut', style: `left:${pct(c.hi)};right:0`, title: `upper bound lowered from ${c.hi0} to ${c.hi}` }) : null,
    c.urec ? h('span', { class: 'tick', style: `left:${pct(c.hi)}`, title: `new upper bound: ${c.hi}` }) : null);
  const src = (title, labs, fallback) => h('div', { class: 'src' }, h('div', {}, h('span', { text: title + ': ' }),
    labs.length ? labs.map(l => h('b', { text: l })) : h('span', { class: 'muted', text: fallback })),
    ...labs.map(l => labelText(l, c.d)).filter(Boolean).map(s => h('p', { text: s })));
  const issueUrl = `${GH}/issues/new?template=claim.yml&title=${encodeURIComponent(`Claim A(${c.n},${c.d},${c.w})`)}&cell=${encodeURIComponent(`A(${c.n},${c.d},${c.w})`)}`;
  const cellPrompt = `Target cell: A(${c.n},${c.d},${c.w}), current bounds ${c.lo} to ${c.hi}${c.link ? `; record code: ${c.link}` : ''}.\n\n${state.prompt}`;
  fill(el, 
    h('button', { class: 'btn close-detail', type: 'button', 'aria-label': 'Close', onclick: () => el.classList.remove('open') }, '✕'),
    h('p', { class: `status ${status[0]}`, text: status[1] }),
    h('h3', {}, `A(${c.n},${c.d},${c.w})`, h('small', { text: c.w * 2 !== c.n ? `= A(${c.n},${c.d},${c.n - c.w})` : '' })),
    h('div', { class: 'range' },
      h('div', { class: 'range-nums' },
        h('span', {}, h('small', { text: 'lower bound' }), fmt(c.lo)),
        h('span', {}, h('small', { text: 'upper bound' }), fmt(c.hi), c.urec ? h('small', { class: 'was', text: `table: ${fmt(c.hi0)}` }) : null)),
      track,
      h('p', { class: 'range-note', text: c.open
        ? `The upper bound is ${(c.hi / c.lo).toFixed(2)}× the lower bound (${c.room.toFixed(2)} bits of room).` + (c.rec ? (c.ahead ? ` Raised here from ${fmt(c.lo0)}; the table does not have it yet.` : ` Raised here first (from ${fmt(c.lo0)}); the table has it now.`) : '')
          + (c.urec ? ` Upper bound lowered from the table's ${fmt(c.hi0)}; the table does not have it yet.` : '')
        : 'Bounds meet: this value is known exactly.' + (c.urec ? ` The upper bound ${fmt(c.hi)} is newer than the table's ${fmt(c.hi0)}.` : '') })),
    h('dl', { class: 'facts' },
      h('dt', { text: 'Words of weight w' }), h('dd', { class: 'num', text: fmt(binom(c.n, c.w)) }),
      h('dt', { text: 'Conflict' }), h('dd', { text: `two words share more than ${t} ones` })),
    src('Lower bound', c.lsrc, c.n <= 28 ? 'unmarked: BSSS (1990)' : 'unmarked'),
    src('Upper bound', c.usrc, c.n <= 28 ? 'unmarked: AVZ (2000)' : 'unmarked'),
    c.rec ? h('div', { class: 'src' }, h('div', {}, 'This repository: ', h('b', { text: fmt(c.rec.size) })),
      h('p', {}, who(c.rec), ` · ${c.rec.date} · `, h('a', { href: `${GH}/blob/main/${c.rec.file}`, text: 'code' }), c.rec.link ? [' · ', h('a', { href: c.rec.link, text: 'source' })] : null),
      c.rec.method ? h('p', { text: c.rec.method }) : null) : null,
    c.urec ? h('div', { class: 'src' }, h('div', {}, 'Upper bound collected here: ', h('b', { text: `≤ ${fmt(c.urec.bound)}` })),
      h('p', {}, who(c.urec), ` · ${c.urec.date} · `, h('a', { href: c.urec.link, text: 'proof' })),
      c.urec.method ? h('p', { text: c.urec.method }) : null) : null,
    claims.length ? h('p', { class: 'claims' }, 'Claimed: ', ...claims.map((x, i) => [i ? ', ' : '', h('a', { href: x.url, text: `@${x.user}` }), ` (${x.date})`])) : null,
    h('div', { class: 'actions' },
      c.open ? h('a', { class: 'btn primary', href: issueUrl, target: '_blank', rel: 'noopener' }, 'Claim this cell') : null,
      c.link ? h('a', { class: 'btn', href: c.link, target: '_blank', rel: 'noopener' }, 'Record code') : null,
      c.open ? h('button', { class: 'btn', type: 'button', onclick: () => copy(cellPrompt, 'Prompt for this cell copied') }, 'Copy agent prompt') : null,
      c.link ? h('button', { class: 'btn', type: 'button', onclick: () => copy(`python tools/fetch_code.py ${c.n} ${c.d} ${c.w} work/start.txt`, 'Command copied') }, 'Copy fetch command') : null),
  );
}

/* ---------- people & log ---------- */
function renderBoard() {
  const people = new Map();
  for (const r of state.records) {
    const id = r.github || r.author || 'unknown';
    const p = people.get(id) || { id, name: r.author || r.github, github: r.github, link: r.link, cells: new Set(), items: [], words: 0, bits: 0, last: '' };
    const prev = r.previous || r.size;
    p.cells.add(key(r.n, r.d, Math.min(r.w, r.n - r.w)));
    p.items.push({ n: r.n, d: r.d, w: r.w, size: r.size, prev });
    p.words += Math.max(0, r.size - prev);
    p.bits += Math.log2(r.size / prev);
    if ((r.date || '') > p.last) p.last = r.date || '';
    people.set(id, p);
  }
  for (const u of state.uppers) {
    const id = u.github || u.author || 'unknown';
    const p = people.get(id) || { id, name: u.author || u.github, github: u.github, link: u.link, cells: new Set(), items: [], words: 0, bits: 0, last: '' };
    const prev = u.previous || u.bound;
    p.cells.add(key(u.n, u.d, Math.min(u.w, u.n - u.w)) + 'u');
    p.items.push({ n: u.n, d: u.d, w: u.w, size: u.bound, prev, upper: true });
    p.cut = (p.cut || 0) + Math.max(0, prev - u.bound);
    p.bits += Math.log2(prev / u.bound);
    if ((u.date || '') > p.last) p.last = u.date || '';
    people.set(id, p);
  }
  const list = [...people.values()].sort((a, b) => b.cells.size - a.cells.size || b.bits - a.bits);
  const box = $('#board');
  if (!list.length) { fill(box, h('li', { class: 'log-empty' }, 'Nobody yet. The first accepted code puts its author here.')); return; }
  const top = list[0].cells.size || 1;
  fill(box, ...list.map((p, i) => h('li', {},
    h('span', { class: 'rank', text: String(i + 1) }),
    h('span', { class: 'who' },
      p.github ? h('img', { src: `https://github.com/${p.github}.png?size=64`, alt: '', loading: 'lazy', width: 28, height: 28 }) : h('span', { class: 'noavatar' }),
      p.github ? h('a', { href: `https://github.com/${p.github}`, text: p.name }) : (p.link ? h('a', { href: p.link, text: p.name }) : h('span', { text: p.name }))),
    h('span', { class: 'score' },
      h('span', { class: 'sbar' }, h('span', { style: `width:${Math.max(4, p.cells.size / top * 100)}%` })),
      h('span', { class: 'num', text: `${p.cells.size} ${p.cells.size === 1 ? 'bound' : 'bounds'}` })),
    h('span', { class: 'meta', text: [p.words ? `+${fmt(p.words)} ${p.words === 1 ? 'word' : 'words'}` : '', p.cut ? `upper −${fmt(p.cut)}` : ''].filter(Boolean).join(' · ') + ` · ${p.bits < 0.01 ? p.bits.toPrecision(2) : p.bits.toFixed(3)} bits closed · last ${p.last}` }),
    raisesBox(p.items.sort((a, b) => a.d - b.d || a.n - b.n || a.w - b.w)))));
}

/* a person's raises: the first few, the rest behind a button */
function raisesBox(items, FIRST = 4) {
  const box = h('span', { class: 'raises' });
  const draw = all => {
    const shown = all ? items : items.slice(0, FIRST);
    fill(box, ...shown.map(cellLink),
      items.length > FIRST ? h('button', { class: 'raise more', type: 'button', onclick: () => draw(!all) },
        all ? 'Show fewer' : `+${items.length - FIRST} more`) : null);
  };
  draw(false);
  return box;
}

/* author name, linked to their GitHub profile (or their own page when there is no handle) */
function who(r) {
  const name = r.author || r.github || 'unknown';
  if (r.github) return h('a', { href: `https://github.com/${r.github}`, text: name, title: `@${r.github} on GitHub` });
  return r.link ? h('a', { href: r.link, text: name }) : h('span', { text: name });
}

/* a link to a cell on the map: A(n,d,w) prev → size (+N) */
function cellLink(r) {
  const k = key(r.n, r.d, Math.min(r.w, r.n - r.w));
  return h('a', { class: 'raise', href: `#A${r.n}-${r.d}-${r.w}`, onclick: e => { e.preventDefault(); openCell(k); $('#map').scrollIntoView({ behavior: 'smooth' }); } },
    h('b', { text: `A(${r.n},${r.d},${r.w})` }), r.upper ? ` ≤ ${fmt(r.prev)} → ${fmt(r.size)} ` : ` ${fmt(r.prev)} → ${fmt(r.size)} `,
    h('em', { text: r.upper ? `−${fmt(r.prev - r.size)}` : `+${fmt(r.size - r.prev)}` }));
}

function renderLog(all = false) {
  const recs = [...state.records, ...state.uppers.map(u => ({ ...u, size: u.bound, upper: true }))].sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.d - a.d || b.n - a.n);
  const box = $('#log-list'), more = $('#log-more'), FIRST = 8;
  if (!recs.length) { fill(box, h('li', { class: 'log-empty' }, 'No new records yet. The first one will appear here.')); more.hidden = true; return; }
  fill(box, ...(all ? recs : recs.slice(0, FIRST)).map(r => {
    const k = key(r.n, r.d, Math.min(r.w, r.n - r.w)), c = state.byKey.get(k), prev = r.previous || (c ? c.lo0 : 0);
    return h('li', {}, h('span', { class: 'when', text: r.date }),
      h('a', { class: 'what', href: `#A${r.n}-${r.d}-${r.w}`, onclick: e => { e.preventDefault(); openCell(k); $('#map').scrollIntoView({ behavior: 'smooth' }); } },
        `A(${r.n},${r.d},${r.w}) ${r.upper ? '≤' : '≥'} `, h('em', { text: fmt(r.size) }), prev ? h('small', { text: r.upper ? ` −${fmt(prev - r.size)}` : ` +${fmt(r.size - prev)}` }) : null),
      h('span', { class: 'by' }, who(r)),
      h('span', { class: 'links' }, r.upper ? h('a', { href: r.link, text: 'proof' }) : [h('a', { href: `${GH}/blob/main/${r.file}`, text: 'code' }), r.link ? [' · ', h('a', { href: r.link, text: 'source' })] : null]));
  }));
  more.hidden = all || recs.length <= FIRST;
  more.textContent = `Show all ${recs.length}`;
  more.onclick = () => renderLog(true);
}

/* ---------- misc ---------- */
async function copy(text, msg) {
  try { await navigator.clipboard.writeText(text); }
  catch { const t = h('textarea', { style: 'position:fixed;opacity:0' }); t.value = text; document.body.append(t); t.select(); document.execCommand('copy'); t.remove(); }
  const el = $('#toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(copy.t); copy.t = setTimeout(() => el.classList.remove('show'), 1600);
}

function theme() {
  $('#theme').addEventListener('click', () => {
    const cur = document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
    const next = cur === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('cwc-theme', next); } catch {}
  });
}

function wire() {
  for (const b of document.querySelectorAll('[data-filter]')) b.addEventListener('click', () => {
    state.filter = b.dataset.filter;
    document.querySelectorAll('[data-filter]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    renderGrid();
  });
  const zoom = by => () => {
    state.zoom = Math.max(0, Math.min(ZOOMS.length - 1, state.zoom + by));
    try { localStorage.setItem('cwc-zoom', state.zoom); } catch {}
    renderGrid();
  };
  $('#zoom-out').addEventListener('click', zoom(-1)); $('#zoom-in').addEventListener('click', zoom(1));
  $('#find').addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    const m = e.target.value.match(/\d+/g); if (!m || m.length < 3) return;
    let [n, d, w] = m.map(Number); w = Math.min(w, n - w);
    const k = key(n, d, w);
    if (state.byKey.has(k)) openCell(k); else copy('', `A(${n},${d},${w}) is not in the table`);
  });
  $('#copy-prompt').addEventListener('click', () => copy(state.prompt, 'Prompt copied'));
  addEventListener('keydown', e => { if (e.key === 'Escape') $('#detail').classList.remove('open'); });
}

function fromHash() {
  const m = location.hash.match(/^#A(\d+)-(\d+)-(\d+)$/);
  if (m) { const [n, d, w] = m.slice(1).map(Number); openCell(key(n, d, Math.min(w, n - w)), false); }
}

theme(); lattice(); wire();
load().then(() => {
  renderStats(); renderLegend(); renderTabs(); renderOverview(); renderGrid(); renderBoard(); renderLog();
  $('#prompt-text').textContent = state.prompt || 'See AGENT_PROMPT.md in the repository.';
  fromHash();
});
