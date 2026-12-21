/* Slide engine: builds (steps) like PowerPoint, keyboard / click / tap / swipe, full screen, fixed 1920x1080 stage. */
(function () {
  const stage = document.getElementById('stage');
  const slides = Array.from(document.querySelectorAll('.slide'));
  const counter = document.querySelector('.nav .count');
  const progress = document.getElementById('progress');
  const blank = document.getElementById('blank');
  const hooks = window.SLIDE_HOOKS || {};
  let cur = 0, step = 0, askedFs = false;

  const maxStep = s => Math.max(0, ...Array.from(s.querySelectorAll('[data-step]')).map(e => +e.dataset.step));

  function fit() {
    const sc = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    stage.style.transform = `translate(-50%, -50%) scale(${sc})`;
    stage.style.transformOrigin = '50% 50%';
    stage.style.left = '50%'; stage.style.top = '50%';
  }
  window.addEventListener('resize', fit); fit();

  function applySteps(s, k) {
    s.querySelectorAll('[data-step]').forEach(e => e.classList.toggle('shown', +e.dataset.step <= k));
    const h = hooks[s.id]; if (h && h.step) h.step(s, k);
  }

  function show(i, k, dir) {
    i = Math.max(0, Math.min(slides.length - 1, i));
    const changed = i !== cur || !slides[i].classList.contains('active');
    slides.forEach((s, j) => {
      s.classList.toggle('active', j === i);
      s.classList.toggle('past', j < i);
    });
    const s = slides[i];
    if (changed) {
      const old = slides[cur]; const ho = hooks[old.id];
      if (old !== s && ho && ho.leave) ho.leave(old);
      cur = i;
      const h = hooks[s.id]; if (h && h.enter) h.enter(s);
    }
    step = Math.max(0, Math.min(maxStep(s), k));
    applySteps(s, step);
    counter.textContent = `${i + 1} / ${slides.length}`;
    progress.style.width = `${(100 * (i + 1)) / slides.length}%`;
    document.body.classList.toggle('is-title', i === 0 || i === slides.length - 1);
    document.body.classList.toggle('on-thanks', i === slides.length - 1);
    history.replaceState(null, '', `#${i + 1}`);
  }

  function fsOnce() {
    if (askedFs || document.fullscreenElement) return;
    askedFs = true;
    const el = document.documentElement;
    if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
  }
  function next() { fsOnce(); const s = slides[cur]; if (step < maxStep(s)) show(cur, step + 1); else if (cur < slides.length - 1) show(cur + 1, 0, 1); }
  function prev() { if (step > 0) show(cur, step - 1); else if (cur > 0) show(cur - 1, maxStep(slides[cur - 1]), -1); }
  function toggleFs() { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); }
  window.DECK = { next, prev, show, get cur() { return cur; } };

  document.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    const k = e.key;
    if (blank.classList.contains('on') && k !== 'b' && k !== 'B') { blank.classList.remove('on'); e.preventDefault(); return; }
    if (['ArrowRight', 'Enter', ' ', 'PageDown', 'ArrowDown'].includes(k)) { e.preventDefault(); next(); }
    else if (['ArrowLeft', 'Backspace', 'PageUp', 'ArrowUp'].includes(k)) { e.preventDefault(); prev(); }
    else if (k === 'Home') show(0, 0);
    else if (k === 'End') show(slides.length - 1, 0);
    else if (k === 'f' || k === 'F') toggleFs();
    else if (k === 'b' || k === 'B' || k === '.') blank.classList.toggle('on');
  });

  // click / tap / swipe. Controls inside .interactive never advance the slide.
  let sx = null, sy = null, st = 0;
  stage.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; st = Date.now(); });
  stage.addEventListener('pointerup', e => {
    if (sx === null) return;
    const dx = e.clientX - sx, dy = e.clientY - sy; sx = null;
    if (e.target.closest('.nav, button, a, select, .chart, table, .seg, .chips')) return;
    if (e.button && e.button !== 0) return;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) && Date.now() - st < 800) { dx < 0 ? next() : prev(); return; }
    if (Math.abs(dx) < 12 && Math.abs(dy) < 12) next();
  });
  blank.addEventListener('pointerup', () => blank.classList.remove('on'));
  document.getElementById('btn-next').addEventListener('click', e => { e.stopPropagation(); next(); e.currentTarget.blur(); });
  document.getElementById('btn-prev').addEventListener('click', e => { e.stopPropagation(); prev(); e.currentTarget.blur(); });
  document.getElementById('btn-fs').addEventListener('click', e => { e.stopPropagation(); toggleFs(); e.currentTarget.blur(); });
  // buttons inside slides must not keep focus (Enter/Space would press them again)
  stage.addEventListener('click', e => { const b = e.target.closest('button'); if (b) b.blur(); });

  const start = parseInt((location.hash || '#1').slice(1), 10) || 1;
  const full = /[?&]all\b/.test(location.search);
  requestAnimationFrame(() => show(start - 1, full ? 99 : 0));
})();
