/* Small SVG chart kit: smooth (monotone cubic) lines, bands, crosshair tooltips, horizontal bars, dot strips. */
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs = {}, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  };
  const fmt = v => Math.round(v).toLocaleString('en-US');
  const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dateOf = h => new Date(h * 3600 * 1000);
  const dayLabel = h => { const d = dateOf(h); return `${DAY[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]}`; };
  const timeLabel = h => { const d = dateOf(h); return `${dayLabel(h)}, ${String(d.getUTCHours()).padStart(2, '0')}:00 UTC`; };

  // Fritsch-Carlson monotone cubic: smooth, never overshoots the data
  function smoothPath(pts) {
    const p = pts.filter(q => q && isFinite(q[1]));
    if (p.length < 2) return '';
    const n = p.length, dx = [], m = [], t = [];
    for (let i = 0; i < n - 1; i++) { dx[i] = p[i + 1][0] - p[i][0]; m[i] = (p[i + 1][1] - p[i][1]) / dx[i]; }
    t[0] = m[0]; t[n - 1] = m[n - 2];
    for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
    for (let i = 0; i < n - 1; i++) {
      if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue; }
      const a = t[i] / m[i], b = t[i + 1] / m[i], s = a * a + b * b;
      if (s > 9) { const k = 3 / Math.sqrt(s); t[i] = k * a * m[i]; t[i + 1] = k * b * m[i]; }
    }
    let d = `M${p[0][0].toFixed(1)},${p[0][1].toFixed(1)}`;
    for (let i = 0; i < n - 1; i++) {
      const h = dx[i] / 3;
      d += `C${(p[i][0] + h).toFixed(1)},${(p[i][1] + h * t[i]).toFixed(1)} ${(p[i + 1][0] - h).toFixed(1)},${(p[i + 1][1] - h * t[i + 1]).toFixed(1)} ${p[i + 1][0].toFixed(1)},${p[i + 1][1].toFixed(1)}`;
    }
    return d;
  }
  function smoothBand(lo, hi) {
    const top = smoothPath(hi);
    const rev = lo.slice().reverse();
    const bot = smoothPath(rev).replace(/^M/, 'L');
    return top + bot + 'Z';
  }
  function niceTicks(min, max, count) {
    const span = max - min || 1, raw = span / count, mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 2.5, 5, 10].map(s => s * mag).find(s => span / s <= count) || 10 * mag;
    const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step, out = [];
    for (let v = lo; v <= hi + step / 2; v += step) out.push(+v.toFixed(10));
    return out;
  }
  function drawIn(path, ms, delay = 0) {
    const L = path.getTotalLength();
    path.style.strokeDasharray = `${L} ${L}`; path.style.strokeDashoffset = L;
    path.getBoundingClientRect();
    path.style.transition = `stroke-dashoffset ${ms}ms cubic-bezier(.4,.1,.2,1) ${delay}ms`;
    path.style.strokeDashoffset = 0;
    setTimeout(() => { path.style.strokeDasharray = path.dataset.dash || ''; path.style.transition = ''; }, ms + delay + 50);
  }

  /* lineChart: opts = {w,h, xs:[hours], series:[{key,label,color,values,width,dash,band:{lo,hi},opacity}],
     yFmt, yLabel, xMode:'time'|'lead', animate, margin, dayLines} */
  function lineChart(host, o) {
    host.innerHTML = '';
    host.classList.add('chart');
    const W = o.w, H = o.h, M = Object.assign({ l: 84, r: 24, t: 16, b: 46 }, o.margin || {});
    const svg = el('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}` }, host);
    const vis = o.series.filter(s => s.values && s.values.some(v => v != null));
    let lo = Infinity, hi = -Infinity;
    vis.forEach(s => {
      s.values.forEach(v => { if (v != null) { lo = Math.min(lo, v); hi = Math.max(hi, v); } });
      if (s.band) { s.band.lo.forEach(v => { lo = Math.min(lo, v); }); s.band.hi.forEach(v => { hi = Math.max(hi, v); }); }
    });
    if (o.yMin != null) lo = Math.min(lo, o.yMin);
    if (o.yDomain) { lo = o.yDomain[0]; hi = o.yDomain[1]; }
    if (!isFinite(lo)) { lo = 0; hi = 1; }
    const pad = o.yDomain ? 0 : (hi - lo) * 0.06; const ticks = niceTicks(lo - pad, hi + pad, o.yTicks || 5);
    const y0 = ticks[0], y1 = ticks[ticks.length - 1];
    const n = o.xs.length;
    const X = i => M.l + (i / (n - 1)) * (W - M.l - M.r);
    const Y = v => M.t + (1 - (v - y0) / (y1 - y0)) * (H - M.t - M.b);
    const g = el('g', { class: 'grid' }, svg), ax = el('g', { class: 'axis' }, svg);
    ticks.forEach(v => {
      el('line', { x1: M.l, x2: W - M.r, y1: Y(v), y2: Y(v) }, g);
      const t = el('text', { x: M.l - 12, y: Y(v) + 5, 'text-anchor': 'end' }, ax); t.textContent = (o.yFmt || fmt)(v);
    });
    if (o.yLabel) { const t = el('text', { x: 0, y: Math.max(12, M.t - 14), 'text-anchor': 'start', class: 'ylab' }, ax); t.textContent = o.yLabel; }
    // x labels
    if (o.xMode === 'lead') {
      for (let d = 0; d <= 7; d++) {
        const i = Math.min(n - 1, d * 24 - (d ? 1 : 0));
        if (d > 0 && d < 7) el('line', { x1: X(d * 24 - 0.5), x2: X(d * 24 - 0.5), y1: M.t, y2: H - M.b, stroke: '#DCE7E6', 'stroke-dasharray': '4 6' }, g);
        if (d < 7) { const t = el('text', { x: (X(d * 24) + X(Math.min(n - 1, d * 24 + 23))) / 2, y: H - M.b + 30, 'text-anchor': 'middle' }, ax); t.textContent = `Day ${d + 1}`; }
      }
    } else {
      for (let i = 0; i < n; i++) {
        const hh = o.xs[i];
        if (((hh % 24) + 24) % 24 === 0) {
          el('line', { x1: X(i), x2: X(i), y1: M.t, y2: H - M.b, stroke: '#EAF1F0' }, g);
          if (i < n - 12) { const t = el('text', { x: X(Math.min(n - 1, i + 12)), y: H - M.b + 30, 'text-anchor': 'middle' }, ax); t.textContent = o.xShort ? DAY[dateOf(hh).getUTCDay()] : dayLabel(hh); }
        }
      }
    }
    if (o.zero) el('line', { x1: M.l, x2: W - M.r, y1: Y(0), y2: Y(0), class: 'zero' }, svg);
    const pl = el('g', {}, svg);
    const paths = [];
    vis.forEach(s => {
      if (s.band) {
        const lo2 = s.band.lo.map((v, i) => [X(i), Y(v)]), hi2 = s.band.hi.map((v, i) => [X(i), Y(v)]);
        const b = el('path', { d: smoothBand(lo2, hi2), class: 'band', fill: s.color, 'fill-opacity': 0.12 }, pl);
        if (o.animate) { b.style.opacity = 0; b.style.transition = 'opacity .8s ease .6s'; requestAnimationFrame(() => requestAnimationFrame(() => { b.style.opacity = 1; })); }
      }
    });
    vis.forEach((s, k) => {
      const pts = s.values.map((v, i) => (v == null ? null : [X(i), Y(v)]));
      // split at gaps
      let seg = [], segs = [];
      pts.forEach(p => { if (p) seg.push(p); else { if (seg.length) segs.push(seg); seg = []; } });
      if (seg.length) segs.push(seg);
      segs.forEach(sg => {
        const p = el('path', { d: smoothPath(sg), class: 'series', stroke: s.color, 'stroke-width': s.width || 2.2 }, pl);
        if (s.dash) { p.setAttribute('stroke-dasharray', s.dash); p.dataset.dash = s.dash; }
        if (s.opacity != null) p.setAttribute('opacity', s.opacity);
        paths.push(p);
        if (o.animate) drawIn(p, o.animMs || 1400, (o.stagger || 0) * k);
      });
    });
    // labels at line ends (optional)
    if (o.endLabels) {
      vis.forEach(s => {
        if (!s.endLabel) return;
        let i = s.values.length - 1; while (i > 0 && s.values[i] == null) i--;
        const t = el('text', { x: X(i) + 10, y: Y(s.values[i]) + 5, fill: s.labelColor || '#10292B', style: 'font:700 16px Inter' }, svg); t.textContent = s.endLabel;
      });
    }
    // hover layer
    const tip = document.createElement('div'); tip.className = 'tip'; host.appendChild(tip);
    const xh = el('line', { class: 'xhair', y1: M.t, y2: H - M.b, opacity: 0 }, svg);
    const dots = vis.map(s => el('circle', { r: 5.5, fill: s.color, class: 'dot', opacity: 0 }, svg));
    const hit = el('rect', { x: M.l, y: M.t, width: W - M.l - M.r, height: H - M.t - M.b, fill: 'transparent' }, svg);
    const move = ev => {
      const pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
      const p = pt.matrixTransform(svg.getScreenCTM().inverse());
      const i = Math.max(0, Math.min(n - 1, Math.round(((p.x - M.l) / (W - M.l - M.r)) * (n - 1))));
      xh.setAttribute('x1', X(i)); xh.setAttribute('x2', X(i)); xh.setAttribute('opacity', 1);
      let rows = '';
      vis.forEach((s, k) => {
        const v = s.values[i];
        if (v == null) { dots[k].setAttribute('opacity', 0); return; }
        dots[k].setAttribute('cx', X(i)); dots[k].setAttribute('cy', Y(v)); dots[k].setAttribute('opacity', 1);
        rows += `<div class="r"><i style="background:${s.color}"></i>${s.label}<span>${(o.tipFmt || fmt)(v)}</span></div>`;
      });
      const title = o.xMode === 'lead' ? `Forecast hour ${i + 1} (day ${Math.floor(i / 24) + 1})` : timeLabel(o.xs[i]);
      tip.innerHTML = `<div class="t">${title}</div>${rows}`;
      tip.classList.add('on');
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      let left = X(i) + 18; if (left + tw > W) left = X(i) - tw - 18;
      tip.style.left = left + 'px'; tip.style.top = Math.max(0, Math.min(H - th, p.y - th / 2)) + 'px';
    };
    hit.addEventListener('pointermove', move);
    hit.addEventListener('pointerdown', move);
    hit.addEventListener('pointerleave', () => { tip.classList.remove('on'); xh.setAttribute('opacity', 0); dots.forEach(d => d.setAttribute('opacity', 0)); });
    return { svg, X, Y };
  }

  /* hbar: rows [{label,value,color,text,sub}], opts {w, rowH, diverging, fmt, max, animate, labelW} */
  function hbar(host, rows, o) {
    host.innerHTML = '';
    host.classList.add('chart');
    const W = o.w, rh = o.rowH || 50, LW = o.labelW || 300, VW = o.valueW || 150;
    const H = rows.length * rh + 30;
    const svg = el('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}` }, host);
    const vals = rows.map(r => r.value).filter(v => v != null);
    let mn = o.diverging ? Math.min(0, ...vals) : 0, mx = Math.max(o.max || 0, ...vals, 0);
    const hasNeg = o.diverging && vals.some(v => v < 0);
    if (hasNeg) { const a = Math.max(Math.abs(mn), Math.abs(mx)); mn = Math.min(mn * 1.05, -a * 0.06); mx = Math.max(mx * 1.05, a * 0.06); }
    else { mn = 0; mx *= 1.04; }
    const x0 = LW + (hasNeg ? (o.negRoom || 170) : 0), x1 = W - VW;
    const X = v => x0 + ((v - mn) / (mx - mn)) * (x1 - x0);
    const tip = document.createElement('div'); tip.className = 'tip'; host.appendChild(tip);
    if (o.diverging) el('line', { x1: X(0), x2: X(0), y1: 4, y2: H - 22, class: 'zero' }, svg);
    rows.forEach((r, i) => {
      const yc = i * rh + rh / 2 + 4;
      const lab = el('text', { x: 0, y: yc + 6, style: `font:${r.bold ? 700 : 600} 19px Inter`, fill: '#10292B' }, svg); lab.textContent = r.label;
      if (r.value == null) {
        const t = el('text', { x: X(o.diverging ? 0 : mn) + 10, y: yc + 6, style: 'font:500 16px Inter', fill: '#7B9093' }, svg); t.textContent = r.missing || 'no test result';
        return;
      }
      const xa = X(Math.min(0, r.value)), xb = X(Math.max(0, r.value));
      const bh = Math.min(30, rh - 16);
      const bar = el('rect', { x: o.diverging && r.value < 0 ? xb : xa, y: yc - bh / 2, width: 0, height: bh, rx: 6, fill: r.color }, svg);
      const target = Math.max(2, xb - xa);
      const fin = () => { bar.setAttribute('width', target); if (r.value < 0) bar.setAttribute('x', xa); };
      if (o.animate) {
        bar.style.transition = `width .9s cubic-bezier(.22,.8,.24,1) ${i * 70}ms, x .9s cubic-bezier(.22,.8,.24,1) ${i * 70}ms`;
        requestAnimationFrame(() => requestAnimationFrame(fin));
      } else fin();
      const tx = r.value >= 0 ? xb + 12 : xa - 12;
      const t = el('text', { x: tx, y: yc + 6, 'text-anchor': r.value >= 0 ? 'start' : 'end', style: `font:${r.bold ? 800 : 600} 18px Inter`, fill: '#10292B' }, svg);
      t.textContent = r.text != null ? r.text : (o.fmt || fmt)(r.value);
      const hitR = el('rect', { x: 0, y: yc - rh / 2, width: W, height: rh, fill: 'transparent' }, svg);
      hitR.addEventListener('pointermove', ev => {
        tip.innerHTML = `<div class="t">${r.label}</div>${r.tip || ''}`;
        tip.classList.add('on');
        tip.style.left = Math.min(W - tip.offsetWidth, Math.max(X(r.value), X(0)) + 20) + 'px';
        tip.style.top = Math.max(0, yc - tip.offsetHeight - 14) + 'px';
      });
      hitR.addEventListener('pointerleave', () => tip.classList.remove('on'));
    });
    return { svg };
  }

  window.CH = { lineChart, hbar, smoothPath, smoothBand, niceTicks, fmt, dayLabel, timeLabel, el, drawIn };
})();
