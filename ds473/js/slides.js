/* Slide behaviour: animations and interactive charts. All numbers come from data.js (window.DATA). */
(function () {
  const D = window.DATA, CH = window.CH;
  const $ = (sel, root = document) => root.querySelector(sel);
  const SHORT = { DE_LU: 'Germany', FR: 'France', NL: 'Netherlands', BE: 'Belgium', AT: 'Austria', PL: 'Poland' };
  const LONG = D.names;
  const ZONES = D.zones;
  const MODELS = [
    { k: 'tfm3_s2_c8760', name: 'TimesFM-3', color: '#008c99', w: 3 },
    { k: 'lgbm', name: 'LightGBM', color: '#f47230' },
    { k: 'xgb', name: 'XGBoost', color: '#6a4ce2' },
    { k: 'sarimax', name: 'SARIMAX', color: '#f2a600' },
    { k: 'ptst', name: 'PatchTST', color: '#ee7fac' },
    { k: 'tfm25_s1_c8760', name: 'TimesFM-2.5', color: '#257de0' },
    { k: 'ets24', name: 'ETS', color: '#008a17' },
    { k: 'arima24_dhr', name: 'Harmonic regression', color: '#ec4647' },
    { k: 'sn168', name: 'Same as last week', color: '#8a9a9c', dash: '7 6' },
  ];
  const MM = Object.fromEntries(MODELS.map(m => [m.k, m]));
  const BASE = { xgb: 'XGBoost', xgb_bc: 'XGBoost (Box-Cox)', lgbm: 'LightGBM', lgbm_bc: 'LightGBM (Box-Cox)' };
  const HN = { 24: 'next day', 48: '2 days ahead', 168: '1 week ahead' };
  const INK = '#10292B';
  const fmt = CH.fmt;
  const pct = v => `${Math.abs(v).toFixed(1)}%`;
  const lessMore = v => (v >= 0 ? `${pct(v)} less` : `${pct(v)} more`);
  const hours = (start, n) => Array.from({ length: n }, (_, i) => start + i);

  function seg(host, items, cur, on) {
    host.innerHTML = '';
    items.forEach(it => {
      const b = document.createElement('button');
      b.textContent = it.label; b.dataset.v = it.v; if (String(it.v) === String(cur)) b.classList.add('on');
      b.addEventListener('click', () => { host.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); on(it.v); });
      host.appendChild(b);
    });
  }
  function bindSeg(host, on) {
    host.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
      host.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); on(b.dataset.v);
    }));
  }
  const restart = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

  const H = window.SLIDE_HOOKS = {};

  /* ---------- 1. title ---------- */
  (function () {
    const h1 = $('#title-h1');
    // split words for the staggered rise, keeping the highlight span
    const parts = [];
    h1.childNodes.forEach(n => {
      if (n.nodeType === 3) n.textContent.split(/(\s+)/).forEach(t => parts.push(t.trim() ? `<span class="w">${t}</span>` : t));
      else n.textContent.split(/(\s+)/).forEach(t => parts.push(t.trim() ? `<span class="w hl">${t}</span>` : t));
    });
    h1.innerHTML = parts.join('');
    h1.querySelectorAll('.w').forEach((w, i) => (w.style.animationDelay = `${0.25 + i * 0.07}s`));
    document.querySelectorAll('#s-title .person').forEach((p, i) => (p.style.animationDelay = `${1.5 + i * 0.15}s`));
  })();
  function titleWave() {
    const svg = $('#title-wave'); svg.innerHTML = '';
    const f = D.forecasts.DE_LU.typical, a = f.actual, p = f.models.tfm3_s2_c8760.p;
    const all = a.concat(p).filter(v => v != null), lo = Math.min(...all), hi = Math.max(...all);
    const X = i => (i / 167) * 1920, Y = v => 270 - ((v - lo) / (hi - lo)) * 240;
    const defs = CH.el('defs', {}, svg);
    const gr = CH.el('linearGradient', { id: 'wg', x1: 0, x2: 1, y1: 0, y2: 0 }, defs);
    CH.el('stop', { offset: '0', 'stop-color': '#008C99', 'stop-opacity': 0 }, gr);
    CH.el('stop', { offset: '.15', 'stop-color': '#008C99', 'stop-opacity': .9 }, gr);
    CH.el('stop', { offset: '.85', 'stop-color': '#008C99', 'stop-opacity': .9 }, gr);
    CH.el('stop', { offset: '1', 'stop-color': '#008C99', 'stop-opacity': 0 }, gr);
    const ar = CH.el('path', { d: CH.smoothPath(a.map((v, i) => [X(i), Y(v)])), stroke: '#B9D5D3', 'stroke-width': 3 }, svg);
    const fp = CH.el('path', { d: CH.smoothPath(p.map((v, i) => [X(i), Y(v)])), stroke: 'url(#wg)', 'stroke-width': 3.5 }, svg);
    CH.drawIn(ar, 2600, 200); CH.drawIn(fp, 2600, 900);
  }
  H['s-title'] = { enter(s) { restart(s, 'play'); titleWave(); } };

  /* ---------- 2. overview roadmap ---------- */
  // Connectors: out of the middle of a box's side, one rounded turn, into the middle of the next box's top or bottom edge.
  function roadLinks(k) {
    const svg = $('#road-links'); svg.innerHTML = '';
    const nodes = Array.from(document.querySelectorAll('#road .node')), R = 26, GAP = 8, HEAD = 15;
    nodes.forEach((n, i) => {
      if (i === nodes.length - 1 || k < i + 2) return;
      const a = nodes[i], b = nodes[i + 1], down = b.offsetTop > a.offsetTop, sg = down ? 1 : -1;
      const ax = a.offsetLeft + a.offsetWidth, ay = a.offsetTop + a.offsetHeight / 2, bx = b.offsetLeft + b.offsetWidth / 2;
      const tipY = (down ? b.offsetTop : b.offsetTop + b.offsetHeight) - sg * GAP, end = tipY - sg * HEAD;
      const fresh = k === i + 2 && svg.dataset.last !== String(k);
      CH.el('circle', { cx: ax, cy: ay, r: 6 }, svg);
      const p = CH.el('path', { d: `M${ax},${ay} H${bx - R} Q${bx},${ay} ${bx},${ay + sg * R} V${end}` }, svg);
      const head = CH.el('path', { d: `M${bx - 10},${end} L${bx + 10},${end} L${bx},${tipY} Z`, class: 'tip-head', opacity: fresh ? 0 : 1 }, svg);
      if (fresh) { CH.drawIn(p, 700); head.style.transition = 'opacity .3s ease .55s'; requestAnimationFrame(() => requestAnimationFrame(() => head.setAttribute('opacity', 1))); }
    });
    svg.dataset.last = k;
  }
  H['s-overview'] = { step(s, k) { roadLinks(k); }, enter() { $('#road-links').dataset.last = ''; } };

  /* ---------- 4. data patterns ---------- */
  const P = window.PATTERNS, PT = { zone: 'AT' };
  const TXT = (parent, x, y, str, o = {}) => { const t = CH.el('text', { x, y, 'text-anchor': o.a || 'middle', style: `font:${o.w || 600} ${o.s || 15}px Inter`, fill: o.c || '#4A6366' }, parent); t.textContent = str; return t; };
  const svgIn = (host, w, h) => { host.innerHTML = ''; host.classList.add('chart'); return CH.el('svg', { width: w, height: h, viewBox: `0 0 ${w} ${h}` }, host); };
  const fadeIn = (e, ms) => { e.setAttribute('opacity', 0); e.style.transition = `opacity .5s ease ${ms}ms`; requestAnimationFrame(() => requestAnimationFrame(() => e.setAttribute('opacity', 1))); };
  const grow = (r, y, h, ms) => { r.setAttribute('y', y + h); r.setAttribute('height', 0); r.style.transition = `y .8s cubic-bezier(.22,.8,.24,1) ${ms}ms, height .8s cubic-bezier(.22,.8,.24,1) ${ms}ms`; requestAnimationFrame(() => requestAnimationFrame(() => { r.setAttribute('y', y); r.setAttribute('height', h); })); };
  const PW = 430, PH = 206;
  const PTS = {
    1() { // yearly averages
      const z = P.zones[PT.zone], svg = svgIn($('#pt-trend'), PW, PH), v = z.years, lo = Math.min(...v), hi = Math.max(...v);
      const X = i => 42 + i * ((PW - 84) / 4), Y = a => 140 - ((a - lo) / (hi - lo)) * 100;
      v.forEach((a, i) => CH.el('line', { x1: X(i), x2: X(i), y1: 20, y2: 172, stroke: '#EAF1F0' }, svg));
      const p = CH.el('path', { d: 'M' + v.map((a, i) => `${X(i)},${Y(a)}`).join('L'), fill: 'none', stroke: '#0F6E7A', 'stroke-width': 3, 'stroke-linejoin': 'round' }, svg); CH.drawIn(p, 900);
      v.forEach((a, i) => { const g = CH.el('g', {}, svg); CH.el('circle', { cx: X(i), cy: Y(a), r: 7, fill: '#0F6E7A', stroke: '#fff', 'stroke-width': 2 }, g); const low = i > 0 && a < v[i - 1] && (i === 4 || a <= v[i + 1]), falling = i > 0 && a < v[i - 1] && !low; TXT(g, X(i) + (falling ? 12 : 0), Y(a) + (low ? 26 : -16), fmt(a), { w: 700, c: INK, s: 16 }); fadeIn(g, 150 * i); TXT(svg, X(i), 196, 2021 + i, { c: '#7B9093' }); });
      $('#pt-trend-n').innerHTML = `${SHORT[PT.zone]}, average MW. 2021 to 2025: <b>${z.change < 0 ? '−' : '+'}${pct(z.change)}</b>`;
    },
    2() { // day, week, year shapes on one scale
      const z = P.zones[PT.zone], svg = svgIn($('#pt-season'), PW, PH), all = z.day.concat(z.week, z.year);
      const lo = Math.floor(Math.min(...all) / 10) * 10, hi = Math.ceil(Math.max(...all) / 10) * 10, Y = v => 160 - ((v - lo) / (hi - lo)) * 122, w = 118, x0 = 34, gap = 24;
      [lo, 100, hi].forEach(v => { TXT(svg, 26, Y(v) + 5, v, { a: 'end', c: '#7B9093', s: 14, w: 500 }); });
      [['Every day', z.day, ['0 h', '23 h'], '#008C99'], ['Every week', z.week, ['Mon', 'Sun'], '#5B6CC4'], ['Every year', z.year, ['Jan', 'Dec'], '#3BA776']].forEach(([name, v, ends, col], j) => {
        const l = x0 + j * (w + gap), X = i => l + 6 + (i / (v.length - 1)) * (w - 12);
        CH.el('rect', { x: l, y: 28, width: w, height: 142, rx: 10, fill: '#F6FAF9' }, svg);
        CH.el('line', { x1: l, x2: l + w, y1: Y(100), y2: Y(100), stroke: '#C9D8D7', 'stroke-dasharray': '4 5' }, svg);
        TXT(svg, l + w / 2, 17, name, { w: 700, c: INK, s: 16 });
        TXT(svg, l, 192, ends[0], { a: 'start', c: '#7B9093', s: 14 }); TXT(svg, l + w, 192, ends[1], { a: 'end', c: '#7B9093', s: 14 });
        const p = CH.el('path', { d: CH.smoothPath(v.map((a, i) => [X(i), Y(a)])), fill: 'none', stroke: col, 'stroke-width': 3.2, 'stroke-linecap': 'round' }, svg); CH.drawIn(p, 900, j * 250);
      });
    },
    3() { // whole period: weekly average and what is left without the yearly season
      const z = P.zones[PT.zone], svg = svgIn($('#pt-cycle'), PW, PH), n = z.weeks.length, lo = Math.min(...z.weeks), hi = Math.max(...z.weeks);
      const L = 58, X = i => L + (i / (n - 1)) * (PW - L - 4), t0 = Date.parse(z.week0 + 'T00:00Z'), ticks = CH.niceTicks(lo, hi, 3), a = ticks[0], b = ticks[ticks.length - 1], Y = v => 172 - ((v - a) / (b - a)) * 158;
      ticks.forEach(v => { CH.el('line', { x1: L, x2: PW - 4, y1: Y(v), y2: Y(v), stroke: '#EAF1F0' }, svg); TXT(svg, L - 8, Y(v) + 5, fmt(v), { a: 'end', c: '#7B9093', s: 14, w: 500 }); });
      for (let y = 2021; y <= 2026; y++) { const i = (Date.UTC(y, y === 2026 ? 5 : 6, 1) - t0) / (7 * 864e5); TXT(svg, X(i), 196, y, { c: '#7B9093' }); }
      const l1 = CH.el('path', { d: CH.smoothPath(z.weeks.map((v, i) => [X(i), Y(v)])), fill: 'none', stroke: '#B9D5D3', 'stroke-width': 2 }, svg);
      const l2 = CH.el('path', { d: CH.smoothPath(z.trend.map((v, i) => [X(i), Y(v)])), fill: 'none', stroke: '#0F6E7A', 'stroke-width': 3.4 }, svg);
      CH.drawIn(l1, 1300); CH.drawIn(l2, 1300, 400);
    },
    4() { // size of the daily wave on quiet and busy days
      const s = P.zones[PT.zone].swing, svg = svgIn($('#pt-mult'), PW, PH - 20), base = 152;
      [['Wave in MW', [s.lo, s.hi], v => fmt(v)], ['Wave in % of use', [s.loPct, s.hiPct], v => v.toFixed(1) + '%']].forEach(([name, v, f], j) => {
        const l = j * 220, mx = Math.max(...v);
        TXT(svg, l + 105, 16, name, { w: 700, c: INK, s: 16 });
        CH.el('line', { x1: l, x2: l + 210, y1: base, y2: base, stroke: '#C9D8D7' }, svg);
        v.forEach((a, i) => { const hh = (a / mx) * 100, x = l + 26 + i * 92, r = CH.el('rect', { x, width: 66, rx: 7, fill: i ? '#0F6E7A' : '#A9C6C6' }, svg); grow(r, base - hh, hh, 120 * i); const t = TXT(svg, x + 33, base - hh - 8, f(a), { w: 700, c: INK, s: 16 }); fadeIn(t, 500); TXT(svg, x + 33, base + 22, i ? 'busy days' : 'quiet days', { c: '#7B9093', s: 14.5 }); });
      });
    },
  };
  const PIDS = { 1: 'trend', 2: 'season', 3: 'cycle', 4: 'mult' };
  seg($('#pt-zone'), ZONES.map(z => ({ v: z, label: SHORT[z] })), PT.zone, v => { PT.zone = v; for (let i = 1; i <= 4; i++) if ($('#pt-' + PIDS[i]).innerHTML) PTS[i](); });
  H['s-pat'] = { step(s, k) { for (let i = 1; i <= 4; i++) { const h = $('#pt-' + PIDS[i]); if (k >= i) { if (!h.innerHTML) PTS[i](); } else h.innerHTML = ''; } }, leave() { for (let i = 1; i <= 4; i++) $('#pt-' + PIDS[i]).innerHTML = ''; } };

  /* ---------- 8. box-cox ---------- */
  const signed = v => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(0)}%`;
  const BX = {
    1() {
      const z = P.zones.AT, host = $('#bx-why'), w = host.clientWidth || 470, h = 196, svg = svgIn(host, w, h), all = z.quiet.concat(z.busy);
      const ticks = CH.niceTicks(Math.min(...all), Math.max(...all), 3), a = ticks[0], b = ticks[ticks.length - 1], L = 58, X = i => L + (i / 23) * (w - L - 8), Y = v => h - 32 - ((v - a) / (b - a)) * (h - 44);
      const ax = CH.el('g', { class: 'axis' }, svg);
      ticks.forEach(v => { CH.el('line', { x1: L, x2: w - 8, y1: Y(v), y2: Y(v), stroke: '#EAF1F0' }, svg); const t = CH.el('text', { x: L - 10, y: Y(v) + 5, 'text-anchor': 'end' }, ax); t.textContent = fmt(v); });
      [0, 6, 12, 18, 23].forEach(i => TXT(svg, X(i), h - 8, `${i}:00`, { c: '#7B9093', s: 14, w: 500 }));
      [[z.quiet, '#8a9a9c'], [z.busy, '#0F6E7A']].forEach(([v, c], j) => CH.drawIn(CH.el('path', { d: CH.smoothPath(v.map((q, i) => [X(i), Y(q)])), fill: 'none', stroke: c, 'stroke-width': 3.2, 'stroke-linecap': 'round' }, svg), 1000, j * 300));
    },
    2() {
      const host = $('#bx-what'), w = host.clientWidth || 520, rh = 40, svg = svgIn(host, w, 6 * rh + 28), L = 190, mx = Math.max(...ZONES.map(z => P.zones[z].before)), X = v => L + 34 + (v / mx) * (w - L - 34 - 58);
      CH.el('rect', { x: L + 34, y: 2, width: 14, height: 14, rx: 4, fill: '#A9C6C6' }, svg); TXT(svg, L + 54, 14, 'Before', { a: 'start', s: 15 });
      CH.el('rect', { x: L + 124, y: 2, width: 14, height: 14, rx: 4, fill: '#0F6E7A' }, svg); TXT(svg, L + 144, 14, 'After Box-Cox', { a: 'start', s: 15 });
      CH.el('line', { x1: X(0), x2: X(0), y1: 24, y2: 6 * rh + 26, stroke: '#7B9093' }, svg);
      ZONES.slice().sort((p, q) => P.zones[q].before - P.zones[p].before).forEach((z, i) => {
        const y = 28 + i * rh, r = P.zones[z];
        TXT(svg, 0, y + 21, SHORT[z], { a: 'start', w: 700, c: INK, s: 17 }); TXT(svg, L - 6, y + 21, `λ ${r.lam.toFixed(2).replace('-', '−')}`, { a: 'end', c: '#7B9093', s: 15 });
        [[r.before, '#A9C6C6', 0], [r.after, '#0F6E7A', 16]].forEach(([v, c, dy], j) => {
          const x = Math.min(X(0), X(v)), bw = Math.max(2, Math.abs(X(v) - X(0))), b = CH.el('rect', { x: v < 0 ? X(0) : x, y: y + dy, width: 0, height: 14, rx: 4, fill: c }, svg);
          b.style.transition = `width .8s cubic-bezier(.22,.8,.24,1) ${i * 60 + j * 450}ms, x .8s cubic-bezier(.22,.8,.24,1) ${i * 60 + j * 450}ms`;
          requestAnimationFrame(() => requestAnimationFrame(() => { b.setAttribute('width', bw); b.setAttribute('x', x); }));
          fadeIn(TXT(svg, Math.max(X(0), X(v)) + 8, y + dy + 12, signed(v), { a: 'start', w: 700, c: j ? '#0F6E7A' : '#4A6366', s: 14.5 }), 400 + j * 450);
        });
      });
    },
    3() {
      $('#bx-help').innerHTML = '<table class="data"><thead><tr><th>Model</th><th>Less error in</th><th>80% range held real value</th></tr></thead><tbody>' +
        P.bc.map(r => `<tr><td>${r.name}</td><td>${r.better} of ${r.n}</td><td>${r.covN.toFixed(1)}% &rarr; <b>${r.covB.toFixed(1)}%</b></td></tr>`).join('') + '</tbody></table>';
    },
  };
  const BIDS = { 1: 'why', 2: 'what', 3: 'help' };
  H['s-box'] = { step(s, k) { for (let i = 1; i <= 3; i++) { const h = $('#bx-' + BIDS[i]); if (k >= i) { if (!h.innerHTML) BX[i](); } else h.innerHTML = ''; } } };

  /* ---------- 9. test ---------- */
  (function () {
    const cal = $('#cal'); for (let i = 0; i < 20; i++) { const d = document.createElement('div'); if (i < 4) d.className = 'o'; cal.appendChild(d); }
    const runs = $('#runs');
    for (let i = 0; i < 4; i++) { const r = document.createElement('div'); r.className = 'run'; r.style.marginLeft = `${i * 5}%`; r.style.width = '35%'; runs.appendChild(r); }
  })();
  function dmChart() {
    const host = $('#dm-chart'); host.innerHTML = ''; host.classList.add('chart');
    const dm = D.dm, W = host.clientWidth || 520, Hh = 230, M = { l: 66, r: 8, t: 10, b: 28 };
    const svg = CH.el('svg', { width: W, height: Hh, viewBox: `0 0 ${W} ${Hh}` }, host);
    const absd = dm.diff.map(Math.abs).sort((a, b) => a - b), q98 = absd[Math.floor(absd.length * 0.98)];
    const lim = Math.ceil(q98 / 1000) * 1000, n = dm.diff.length, nOut = dm.diff.filter(v => Math.abs(v) > lim).length;
    const X = i => M.l + (i / (n - 1)) * (W - M.l - M.r), Y = v => M.t + (1 - (Math.max(-lim, Math.min(lim, v)) + lim) / (2 * lim)) * (Hh - M.t - M.b);
    const ax = CH.el('g', { class: 'axis' }, svg), gg = CH.el('g', { class: 'grid' }, svg);
    CH.niceTicks(-lim, lim, 4).filter(v => Math.abs(v) <= lim).forEach(v => { CH.el('line', { x1: M.l, x2: W - M.r, y1: Y(v), y2: Y(v) }, gg); const t = CH.el('text', { x: M.l - 8, y: Y(v) + 5, 'text-anchor': 'end' }, ax); t.textContent = (v > 0 ? '+' : '') + fmt(v); });
    CH.el('line', { x1: M.l, x2: W - M.r, y1: Y(0), y2: Y(0), class: 'zero' }, svg);
    const tl = CH.el('text', { x: M.l + 4, y: Hh - 6, style: 'font:600 13px Inter', fill: '#22744F' }, svg); tl.textContent = `below 0: TimesFM-3 was closer that day${nOut ? ` (${nOut} extreme days at the edge)` : ''}`;
    const dots = CH.el('g', {}, svg);
    dm.diff.forEach((v, i) => {
      const c = CH.el('circle', { cx: X(i), cy: Y(v), r: 3.2, fill: v < 0 ? '#3BA776' : '#E58A8A', opacity: 0 }, dots);
      c.style.transition = `opacity .4s ease ${300 + i * 4}ms`;
    });
    const ml = CH.el('line', { x1: M.l, x2: W - M.r, y1: Y(dm.mean), y2: Y(dm.mean), stroke: '#0F6E7A', 'stroke-width': 2.5, 'stroke-dasharray': '8 6', opacity: 0 }, svg);
    const mt = CH.el('text', { x: W - M.r, y: Y(dm.mean) + 24, 'text-anchor': 'end', style: 'font:700 15px Inter;paint-order:stroke;stroke:#fff;stroke-width:5px;stroke-linejoin:round', fill: '#0F6E7A', opacity: 0 }, svg);
    mt.textContent = `average ${fmt(dm.mean)} MW`;
    [ml, mt].forEach(e => (e.style.transition = 'opacity .6s ease 1.9s'));
    requestAnimationFrame(() => requestAnimationFrame(() => { dots.querySelectorAll('circle').forEach(c => c.setAttribute('opacity', 0.75)); ml.setAttribute('opacity', 1); mt.setAttribute('opacity', 1); }));
    const tip = document.createElement('div'); tip.className = 'tip'; host.appendChild(tip);
    const hit = CH.el('rect', { x: M.l, y: M.t, width: W - M.l - M.r, height: Hh - M.t - M.b, fill: 'transparent' }, svg);
    const ring = CH.el('circle', { r: 7, fill: 'none', stroke: INK, 'stroke-width': 2, opacity: 0 }, svg);
    hit.addEventListener('pointermove', ev => {
      const pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY; const p = pt.matrixTransform(svg.getScreenCTM().inverse());
      const i = Math.max(0, Math.min(n - 1, Math.round(((p.x - M.l) / (W - M.l - M.r)) * (n - 1))));
      const v = dm.diff[i];
      ring.setAttribute('cx', X(i)); ring.setAttribute('cy', Y(v)); ring.setAttribute('opacity', 1);
      tip.innerHTML = `<div class="t">Forecast made ${CH.dayLabel(dm.origins[i])}</div><div class="r">${v < 0 ? 'TimesFM-3 closer by' : 'Best tree closer by'}<span>${fmt(Math.abs(v))} MW</span></div>`;
      tip.classList.add('on'); tip.style.left = Math.min(W - tip.offsetWidth, X(i) + 14) + 'px'; tip.style.top = '0px';
    });
    hit.addEventListener('pointerleave', () => { tip.classList.remove('on'); ring.setAttribute('opacity', 0); });
  }
  function pinChart() {
    const host = $('#pin-chart'); const f = D.forecasts.FR.typical, m = f.models.tfm3_s2_c8760, n = 48;
    CH.lineChart(host, { w: host.clientWidth || 470, h: 210, xs: hours(f.start, n), animate: true, animMs: 1200, yTicks: 4,
      margin: { l: 70, r: 8, t: 10, b: 40 },
      series: [
        { key: 't', label: 'TimesFM-3', color: '#008c99', values: m.p.slice(0, n), width: 2.6, band: { lo: m.lo.slice(0, n), hi: m.hi.slice(0, n) } },
        { key: 'a', label: 'Real use', color: INK, values: f.actual.slice(0, n), width: 2.4 },
      ] });
  }
  H['s-test'] = {
    step(s, k) {
      if (k >= 2 && !s.dataset.dm) { s.dataset.dm = 1; dmChart(); }
      if (k >= 3 && !s.dataset.pin) { s.dataset.pin = 1; pinChart(); }
      if (k < 2) { s.dataset.dm = ''; $('#dm-chart').innerHTML = ''; }
      if (k < 3) { s.dataset.pin = ''; $('#pin-chart').innerHTML = ''; }
    },
  };

  /* ---------- 10. forecast explorer ---------- */
  const FC = { zone: 'DE_LU', week: 'typical', view: 'one', sel: new Set(MODELS.map(m => m.k)), all: true };
  function fcAvail() { const w = D.forecasts[FC.zone][FC.week]; return MODELS.filter(m => w.models[m.k]); }
  function fcChips() {
    const host = $('#fc-chips'); host.innerHTML = '';
    const w = D.forecasts[FC.zone][FC.week], avail = fcAvail();
    const best = avail.reduce((a, m) => (w.models[m.k].mae < w.models[a.k].mae ? m : a), avail[0]);
    const all = document.createElement('button'); all.className = 'chip all' + (FC.all ? ' on' : ''); all.innerHTML = '<span class="sw"></span>All models';
    all.addEventListener('click', () => { FC.all = true; FC.sel = new Set(MODELS.map(m => m.k)); fcRender(true); });
    host.appendChild(all);
    MODELS.forEach(m => {
      const b = document.createElement('button'); const ok = !!w.models[m.k];
      b.className = 'chip' + (ok && FC.sel.has(m.k) ? ' on' : '') + (ok ? '' : ' dis') + (ok && m === best ? ' best' : '');
      b.style.setProperty('--c', m.color);
      b.innerHTML = `<span class="sw"></span>${m.name}<span class="mae">${ok ? fmt(w.models[m.k].mae) + ' MW' : 'no result'}</span>`;
      if (!ok) b.title = `No test result for ${SHORT[FC.zone]}`;
      b.addEventListener('click', () => {
        if (!ok) return;
        if (FC.all) { FC.all = false; FC.sel = new Set([m.k]); }
        else if (FC.sel.has(m.k)) { if (FC.sel.size > 1) FC.sel.delete(m.k); }
        else FC.sel.add(m.k);
        if (FC.sel.size === MODELS.length) FC.all = true;
        fcRender(true);
      });
      host.appendChild(b);
    });
  }
  function fcRender(anim) {
    fcChips();
    const w = D.forecasts[FC.zone][FC.week], xs = hours(w.start, 168);
    $('#fc-note').innerHTML = `<b>${LONG[FC.zone]}</b> &middot; ${w.note}. Numbers on the buttons = average error over the week (MW). Hourly values, UTC. Lowest error is shown in green.`;
    const main = $('#fc-main'), grid = $('#fc-grid');
    main.classList.toggle('hidden', FC.view !== 'one'); grid.classList.toggle('hidden', FC.view !== 'grid');
    if (FC.view === 'one') {
      const sel = fcAvail().filter(m => FC.sel.has(m.k));
      const series = sel.slice().reverse().map(m => ({
        key: m.k, label: m.name, color: m.color, values: w.models[m.k].p, width: m.w || 2, dash: m.dash,
        band: sel.length === 1 ? { lo: w.models[m.k].lo, hi: w.models[m.k].hi } : null,
      }));
      series.push({ key: 'actual', label: 'Real use', color: INK, values: w.actual, width: 3.4 });
      CH.lineChart(main, { w: 1680, h: 545, xs, series, animate: anim, animMs: 1100, yLabel: 'MW', margin: { l: 90, r: 20, t: 24, b: 44 } });
    } else {
      grid.innerHTML = '';
      const avail = fcAvail();
      let lo = Math.min(...w.actual.filter(v => v != null)), hi = Math.max(...w.actual.filter(v => v != null));
      avail.forEach(m => { lo = Math.min(lo, ...w.models[m.k].p); hi = Math.max(hi, ...w.models[m.k].p); });
      const padv = (hi - lo) * 0.05;
      const best = avail.reduce((a, m) => (w.models[m.k].mae < w.models[a.k].mae ? m : a), avail[0]);
      MODELS.forEach(m => {
        const box = document.createElement('div'); box.className = 'mini' + (m === best ? ' best' : '');
        const ok = !!w.models[m.k];
        box.innerHTML = `<div class="mt"><i style="background:${m.color}"></i>${m.name}<span>${ok ? `error <b>${fmt(w.models[m.k].mae)} MW</b>` : 'no test result'}</span></div><div class="mc"></div>`;
        grid.appendChild(box);
        const host = box.querySelector('.mc');
        if (!ok) { host.style.height = '150px'; host.innerHTML = `<div class="empty-note" style="position:relative;height:150px">No test result for ${SHORT[FC.zone]}</div>`; return; }
        CH.lineChart(host, { w: 516, h: 150, xs, yDomain: [lo - padv, hi + padv], yTicks: 3, xShort: true, animate: anim, animMs: 900, margin: { l: 58, r: 6, t: 8, b: 26 },
          yFmt: v => (v >= 10000 ? `${Math.round(v / 1000)}k` : fmt(v)),
          series: [{ key: 'a', label: 'Real use', color: INK, values: w.actual, width: 2.2 }, { key: m.k, label: m.name, color: m.color, values: w.models[m.k].p, width: 2, dash: m.dash }] });
      });
    }
  }
  seg($('#fc-zone'), ZONES.map(z => ({ v: z, label: SHORT[z] })), FC.zone, v => { FC.zone = v; fcWeeks(); fcRender(true); });
  function fcWeeks() { seg($('#fc-week'), D.forecasts[FC.zone] ? Object.keys(D.forecasts[FC.zone]).map(k => ({ v: k, label: D.forecasts[FC.zone][k].label })) : [], FC.week, v => { FC.week = v; fcRender(true); }); }
  fcWeeks();
  bindSeg($('#fc-view'), v => { FC.view = v; fcRender(true); });
  H['s-fc'] = { enter() { fcRender(true); } };

  /* ---------- 11. main comparison ---------- */
  const MC = { zone: 'ALL', h: 24, view: 'chart' };
  const TFM = 'tfm3_s2_c8760';
  function mcRows() {
    const h = MC.h;
    if (MC.zone === 'ALL') {
      const rows = MODELS.filter(m => m.k !== TFM).map(m => {
        const g = [], cov = [], mase = [], pin = [];
        ZONES.forEach(z => { const e = D.errors[z][h]; if (e[m.k] && e[m.k].mae != null) { g.push(100 * (1 - e[TFM].mae / e[m.k].mae)); pin.push(100 * (1 - e[TFM].pinball / e[m.k].pinball)); cov.push(e[m.k].cov); mase.push(e[m.k].mase); } });
        const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
        return { m, label: m.name, n: g.length, value: avg(g), pin: avg(pin), cov: avg(cov), mase: avg(mase) };
      });
      const hg = ZONES.map(z => D.h1[z][h].gain);
      rows.push({ m: { name: 'Best tuned tree (chosen in advance)', color: '#0F6E7A' }, label: 'Best tuned tree (chosen in advance)', n: 6, value: hg.reduce((a, b) => a + b, 0) / 6, bold: true });
      return rows.sort((a, b) => b.value - a.value);
    }
    const e = D.errors[MC.zone][h];
    return MODELS.map(m => ({ m, label: m.name, e: e[m.k] && e[m.k].mae != null ? e[m.k] : null })).sort((a, b) => (a.e ? a.e.mae : 1e12) - (b.e ? b.e.mae : 1e12));
  }
  function mcRender(anim) {
    const h = MC.h, rows = mcRows(), chart = $('#mc-chart'), table = $('#mc-table');
    chart.classList.toggle('hidden', MC.view !== 'chart'); table.classList.toggle('hidden', MC.view !== 'table');
    if (MC.zone === 'ALL') {
      $('#mc-sub').innerHTML = `How much <b>less error TimesFM-3 had</b> than each model, ${HN[h]}, average of the 6 countries. <span style="color:var(--green-ink);font-weight:600">Green</span>: TimesFM-3 better. <span style="color:var(--red-ink);font-weight:600">Red</span>: the other model better.`;
      CH.hbar(chart, rows.map(r => ({ label: r.label + (r.n < 6 ? ` (${r.n} countries)` : ''), value: r.value, bold: r.bold,
        color: r.value >= 0 ? '#3BA776' : '#E58A8A', text: lessMore(r.value),
        tip: `<div class="r">TimesFM-3 error vs this model<span>${lessMore(r.value)}</span></div><div class="r">Countries compared<span>${r.n}</span></div>` })),
        { w: 1680, rowH: 52, diverging: true, labelW: 400, valueW: 170, animate: anim });
      let t = '<table class="data"><thead><tr><th>Model</th><th>TimesFM-3 error vs this model</th><th>Scaled error (MASE)</th><th>TimesFM-3 range score vs this</th><th>80% range held real value</th><th>Countries</th></tr></thead><tbody>';
      const e0 = ZONES.map(z => D.errors[z][h][TFM]);
      t += `<tr class="hl"><td><span class="sw" style="background:#008c99"></span>TimesFM-3</td><td>reference</td><td>${(e0.reduce((a, b) => a + b.mase, 0) / 6).toFixed(3)}</td><td>reference</td><td>${(e0.reduce((a, b) => a + b.cov, 0) / 6).toFixed(1)}%</td><td>6</td></tr>`;
      rows.filter(r => r.mase != null).forEach(r => {
        t += `<tr><td><span class="sw" style="background:${r.m.color}"></span>${r.label}</td><td class="${r.value >= 0 ? 'good' : 'bad'}">${lessMore(r.value)}</td><td>${r.mase.toFixed(3)}</td><td class="${r.pin >= 0 ? 'good' : 'bad'}">${r.pin >= 0 ? pct(r.pin) + ' better' : pct(r.pin) + ' worse'}</td><td>${r.cov.toFixed(1)}%</td><td>${r.n}</td></tr>`;
      });
      table.innerHTML = t + '</tbody></table><p class="note">Averages of the per-country values. Scaled error: 1.0 = as large as "same as last week" was in training. Range score = pinball loss. A perfect 80% range would hold the real value 80% of the time.</p>';
      const proven = ZONES.filter(z => D.h1[z][h].proven).length;
      $('#mc-proof').innerHTML = `<span class="pill ${proven ? 'green' : 'amber'}">${proven} of 6 proven</span><span>Proof check (Diebold-Mariano test, Holm-corrected), TimesFM-3 against the best tuned tree chosen in advance: <b>proven in ${proven} of 6 countries</b> ${HN[h]}. The test could only prove gains of about <b>18% or more</b>.</span>`;
    } else {
      const z = MC.zone;
      $('#mc-sub').innerHTML = `Average error ${HN[h]} in <b>${LONG[z]}</b>, in megawatts (MW). Shorter bar = closer to the real use.`;
      CH.hbar(chart, rows.map(r => ({ label: r.label, value: r.e ? r.e.mae : null, bold: r.m.k === TFM, color: r.m.color, text: r.e ? `${fmt(r.e.mae)} MW` : null,
        missing: `no test result for ${SHORT[z]}`,
        tip: r.e ? `<div class="r">Average error<span>${fmt(r.e.mae)} MW</span></div><div class="r">Scaled error (MASE)<span>${r.e.mase.toFixed(3)}</span></div><div class="r">80% range held real value<span>${r.e.cov.toFixed(1)}%</span></div>` : '' })),
        { w: 1680, rowH: 52, labelW: 300, valueW: 160, animate: anim });
      const e = D.errors[z][h], t0 = e[TFM];
      let t = '<table class="data"><thead><tr><th>Model</th><th>Average error (MW)</th><th>Scaled error (MASE)</th><th>TimesFM-3 error vs this model</th><th>Range score (pinball, MW)</th><th>80% range held real value</th></tr></thead><tbody>';
      rows.forEach(r => {
        if (!r.e) { t += `<tr><td><span class="sw" style="background:${r.m.color}"></span>${r.label}</td><td colspan="5" style="text-align:left;color:var(--ink-3)">no test result for ${SHORT[z]}</td></tr>`; return; }
        const g = 100 * (1 - t0.mae / r.e.mae);
        t += `<tr class="${r.m.k === TFM ? 'hl' : ''}"><td><span class="sw" style="background:${r.m.color}"></span>${r.label}</td><td>${fmt(r.e.mae)}</td><td>${r.e.mase.toFixed(3)}</td><td class="${r.m.k === TFM ? '' : g >= 0 ? 'good' : 'bad'}">${r.m.k === TFM ? 'reference' : lessMore(g)}</td><td>${fmt(r.e.pinball)}</td><td>${r.e.cov.toFixed(1)}%</td></tr>`;
      });
      table.innerHTML = t + '</tbody></table>';
      const p = D.h1[z][h];
      $('#mc-proof').innerHTML = `<span class="pill ${p.proven ? 'green' : 'amber'}">${p.proven ? 'Proven' : 'Not proven'}</span><span>Proof check (Diebold-Mariano, Holm-corrected): TimesFM-3 against the best tuned tree chosen in advance, <b>${BASE[p.baseline]}</b>: TimesFM-3 had <b>${lessMore(p.gain)} error</b>, p = <b>${p.p_holm.toFixed(4)}</b> (needs below 0.05).</span>`;
    }
  }
  seg($('#mc-zone'), [{ v: 'ALL', label: 'All 6' }].concat(ZONES.map(z => ({ v: z, label: SHORT[z] }))), MC.zone, v => { MC.zone = v; mcRender(true); });
  bindSeg($('#mc-h'), v => { MC.h = +v; mcRender(true); });
  bindSeg($('#mc-view'), v => { MC.view = v; mcRender(true); });
  H['s-main'] = { enter() { mcRender(true); } };

  /* ---------- 12. day 1 vs day 7 ---------- */
  const DY = { zone: 'ALL', on: new Set(['tfm3_s2_c8760', 'best_tree', 'sn168']) };
  const DYS = [
    { k: 'tfm3_s2_c8760', name: 'TimesFM-3', color: '#008c99', w: 3.2 },
    { k: 'best_tree', name: 'Best tree model', color: '#f47230', w: 2.6 },
    { k: 'ptst', name: 'PatchTST', color: '#ee7fac' },
    { k: 'sarimax', name: 'SARIMAX', color: '#f2a600' },
    { k: 'sn168', name: 'Same as last week', color: '#8a9a9c', dash: '7 6' },
  ];
  function dyRender(anim) {
    const c = D.curves[DY.zone], chips = $('#dy-chips'); chips.innerHTML = '';
    DYS.forEach(s => {
      const ok = !!c[s.k], b = document.createElement('button');
      b.className = 'chip' + (ok && DY.on.has(s.k) ? ' on' : '') + (ok ? '' : ' dis'); b.style.setProperty('--c', s.color);
      b.innerHTML = `<span class="sw"></span>${s.name}`; if (!ok) b.title = 'No result for France, so no 6-country average';
      b.addEventListener('click', () => { if (!ok) return; if (DY.on.has(s.k)) { if (DY.on.size > 1) DY.on.delete(s.k); } else DY.on.add(s.k); dyRender(true); });
      chips.appendChild(b);
    });
    const series = DYS.filter(s => c[s.k] && DY.on.has(s.k)).reverse().map(s => ({ key: s.k, label: s.name, color: s.color, values: c[s.k], width: s.w || 2, dash: s.dash }));
    CH.lineChart($('#dy-chart'), { w: 1130, h: 470, xs: hours(0, 168), xMode: 'lead', series, animate: anim, animMs: 1600, yFmt: v => v.toFixed(1), tipFmt: v => v.toFixed(3), yLabel: 'ERROR (SCALED)', margin: { l: 70, r: 16, t: 26, b: 44 } });
  }
  function dyStrip() {
    const host = $('#dy-strip'); let h = '<div></div><div class="h">Day 1</div><div class="h">Day 2</div><div class="h">Day 7</div>';
    ZONES.forEach(z => {
      h += `<div class="c">${SHORT[z]}</div>`;
      [1, 25, 145].forEach(s => { const b = D.blocks[z][s]; h += `<div class="cell ${b.gain >= 0 ? 'g' : 'r'}${b.proven ? ' pr' : ''}">${lessMore(b.gain)}</div>`; });
    });
    host.innerHTML = h + '<div style="grid-column:1/-1" class="note">TimesFM-3 error against the best tuned tree chosen in advance, averaged over each day. <b>Outlined</b> = proven by the Diebold-Mariano test.</div>';
  }
  seg($('#dy-zone'), [{ v: 'ALL', label: 'All 6' }].concat(ZONES.map(z => ({ v: z, label: SHORT[z] }))), DY.zone, v => { DY.zone = v; dyRender(true); });
  dyStrip();
  H['s-days'] = { enter() { dyRender(true); } };

  /* ---------- 13. variations ---------- */
  const VR = { zone: 'ALL', h: 24, view: 'chart' };
  const VARS = [
    { k: 'temp', label: 'Add temperature forecast' },
    { k: 'cal', label: 'Add weekend and holiday info' },
    { k: 'nb3', label: 'Add 3 chosen neighbours' },
    { k: 'nball', label: 'Add all neighbours' },
    { k: 'delay', label: 'Latest data 3 h late, not 1 h' },
  ];
  const changeTxt = v => (v <= 0 ? `${pct(v)} less error` : `${pct(v)} more error`);
  function vrRender(anim) {
    const z = VR.zone, h = VR.h, V = D.variations;
    $('#vr-chart').classList.toggle('hidden', VR.view !== 'chart'); $('#vr-table').classList.toggle('hidden', VR.view !== 'table');
    CH.hbar($('#vr-chart'), VARS.map(v => {
      const val = V[v.k][z][h];
      return { label: v.label, value: val, color: val <= 0 ? '#3BA776' : '#E58A8A', text: changeTxt(val), bold: Math.abs(val) >= 5,
        tip: `<div class="r">${HN[h]}<span>${changeTxt(val)}</span></div>` };
    }), { w: 900, rowH: 62, diverging: true, labelW: 310, valueW: 150, negRoom: 160, animate: anim });
    let t = '<table class="data"><thead><tr><th>What we changed</th><th>Next day</th><th>2 days</th><th>1 week</th></tr></thead><tbody>';
    VARS.forEach(v => { t += `<tr><td>${v.label}</td>${[24, 48, 168].map(hh => { const x = V[v.k][z][hh]; return `<td class="${x <= 0 ? 'good' : 'bad'}">${x > 0 ? '+' : ''}${x.toFixed(1)}%</td>`; }).join('')}</tr>`; });
    $('#vr-table').innerHTML = t + '</tbody></table>';
    const tr = ['lgbm', 'lgbm_bc', 'xgb', 'xgb_bc'].map(m => D.delay[z][m][24]);
    $('#vr-note').innerHTML = `${z === 'ALL' ? 'Average of 6 countries' : LONG[z]}. On <b>Sundays and holidays</b>, a week ahead, weekend and holiday info cut the error by <b>${pct(V.cal_sunday[z])}</b>. With data 3 h late, the tree models' next-day error changed by only <b>${Math.min(...tr).toFixed(1)}% to ${Math.max(...tr).toFixed(1)}%</b>, so TimesFM-3 depends most on the freshest data.`;
    vrXmas(anim);
  }
  function vrXmas(anim) {
    const zz = VR.zone === 'ALL' ? 'PL' : VR.zone, w = D.forecasts[zz].christmas;
    const S = [
      { k: 'tfm3_s1_c8760', name: 'Electricity use only', color: '#f2a600' },
      { k: 'tfm3_s2_c8760', name: '+ temperature', color: '#008c99' },
      { k: 'tfm3_s2cal_c8760', name: '+ weekend and holiday', color: '#6a4ce2' },
    ];
    $('#vr-legend').innerHTML = S.map(s => `<span class="chip on" style="--c:${s.color};cursor:default"><span class="sw"></span>${s.name}<span class="mae">${fmt(w.models[s.k].mae)} MW</span></span>`).join('') + `<span class="chip on" style="--c:${INK};cursor:default"><span class="sw"></span>Real use</span>`;
    const series = S.map(s => ({ key: s.k, label: s.name, color: s.color, values: w.models[s.k].p, width: 2.4 }));
    series.push({ key: 'a', label: 'Real use', color: INK, values: w.actual, width: 3.2 });
    CH.lineChart($('#vr-xmas'), { w: 736, h: 500, xs: hours(w.start, 168), series, animate: anim, animMs: 1300, yLabel: 'MW', margin: { l: 80, r: 12, t: 24, b: 44 } });
    const helped = ZONES.filter(z => D.forecasts[z].christmas.models.tfm3_s2cal_c8760.mae < D.forecasts[z].christmas.models.tfm3_s2_c8760.mae);
    $('#vr-xmas').insertAdjacentHTML('beforeend', `<div class="note"><b>Christmas week, ${LONG[zz]}</b>${VR.zone === 'ALL' ? ' (pick a country above to change it)' : ''}. Forecast made 22 Dec 2025; numbers = average error over the week. One week is only an example: this week, weekend and holiday info helped in <b>${helped.length} of 6</b> countries (${helped.map(z => SHORT[z]).join(', ')}). The bars on the left are the <b>full-year</b> result.</div>`);
  }
  seg($('#vr-zone'), [{ v: 'ALL', label: 'All 6' }].concat(ZONES.map(z => ({ v: z, label: SHORT[z] }))), VR.zone, v => { VR.zone = v; vrRender(true); });
  bindSeg($('#vr-h'), v => { VR.h = +v; vrRender(true); });
  bindSeg($('#vr-view'), v => { VR.view = v; vrRender(true); });
  H['s-var'] = { enter() { vrRender(true); } };

  /* ---------- 16. thank you ---------- */
  const ICONS = {
    line: '<path d="M3 20h18M4 16l4-5 4 3 7-8"/><circle cx="19" cy="6" r="1.4"/>',
    bars: '<path d="M4 20V11M10 20V5M16 20v-8M3 20h18"/>',
    fore: '<path d="M3 17l4-4 3 2 4-5"/><path d="M14 10l3-3 4 2" stroke-dasharray="2 2.5"/><path d="M14 4v16" stroke-dasharray="1.5 2.5"/>',
    db: '<ellipse cx="12" cy="5" rx="7" ry="2.6"/><path d="M5 5v6c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6V5M5 11v6c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6v-6"/>',
    cal: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4M8 14h2M14 14h2"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>',
    wave: '<path d="M2 12c2.5-6 5-6 7.5 0s5 6 7.5 0 3.5-4 5-2"/>',
    scatter: '<circle cx="6" cy="16" r="1.3"/><circle cx="9" cy="12" r="1.3"/><circle cx="13" cy="13" r="1.3"/><circle cx="16" cy="8" r="1.3"/><circle cx="19" cy="6" r="1.3"/><path d="M4 19l16-13" stroke-dasharray="2 3"/>',
    bolt: '<path d="M13 2L5 13h6l-1 9 8-12h-6z"/>',
    grid: '<rect x="3.5" y="4" width="17" height="16" rx="2"/><path d="M3.5 9.5h17M3.5 15h17M9.5 4v16M15 4v16"/>',
    band: '<path d="M3 15c3-1 5-5 9-5s6 3 9 2" /><path d="M3 18c3-1 5-4 9-4s6 2 9 1M3 11c3-1 5-6 9-6s6 3 9 3" stroke-dasharray="1.5 2.5"/>',
    gauge: '<path d="M4 17a8 8 0 1 1 16 0"/><path d="M12 17l4-5"/><circle cx="12" cy="17" r="1.2"/>',
  };
  const FL = [
    ['line', 140, 150, 96, .2], ['db', 380, 70, 70, .16], ['wave', 1530, 110, 110, .2], ['clock', 1760, 300, 74, .16],
    ['bars', 230, 520, 84, .17], ['scatter', 1640, 560, 92, .19], ['fore', 110, 820, 100, .2], ['cal', 1790, 820, 78, .17],
    ['bolt', 430, 330, 60, .14], ['grid', 1470, 420, 66, .13], ['band', 760, 120, 96, .13], ['gauge', 1180, 150, 72, .14],
  ];
  (function () {
    const host = $('#floaters');
    FL.forEach(([k, x, y, s, o], i) => {
      const d = document.createElement('div'); d.className = 'fl';
      d.style.cssText = `left:${x}px;top:${y}px;width:${s}px;height:${s}px;--o:${o};--dx:${(i % 2 ? 1 : -1) * (6 + (i % 3) * 4)}px;--dy:${-10 - (i % 4) * 4}px;animation-delay:${0.2 + i * 0.12}s, ${i * 0.5}s;color:${i % 3 === 0 ? '#5B6CC4' : '#008C99'}`;
      d.innerHTML = `<svg viewBox="0 0 24 24">${ICONS[k]}</svg>`;
      host.appendChild(d);
    });
    const ty = $('#ty'); ty.innerHTML = Array.from('Thank you').map((ch, i) => (ch === ' ' ? '<span class="ch">&nbsp;</span>' : `<span class="ch" style="animation-delay:${0.15 + i * 0.07}s">${ch}</span>`)).join('');
    document.querySelectorAll('#s-thanks .names div').forEach((n, i) => (n.style.animationDelay = `${1.9 + i * 0.12}s`));
  })();
  function thanksWave() {
    const svg = $('#thanks-wave'); svg.innerHTML = '';
    const a = D.forecasts.PL.typical.actual.filter(v => v != null), lo = Math.min(...a), hi = Math.max(...a);
    const X = i => (i / (a.length - 1)) * 1920, Y = v => 200 - ((v - lo) / (hi - lo)) * 170;
    const defs = CH.el('defs', {}, svg), gr = CH.el('linearGradient', { id: 'tg', x1: 0, x2: 1, y1: 0, y2: 0 }, defs);
    [[0, 0], [.2, .5], [.8, .5], [1, 0]].forEach(([o, op]) => CH.el('stop', { offset: o, 'stop-color': '#008C99', 'stop-opacity': op }, gr));
    const p = CH.el('path', { d: CH.smoothPath(a.map((v, i) => [X(i), Y(v)])), stroke: 'url(#tg)', 'stroke-width': 2.5 }, svg);
    CH.drawIn(p, 3200, 600);
  }
  H['s-thanks'] = { enter(s) { restart(s, 'play'); thanksWave(); } };
})();
