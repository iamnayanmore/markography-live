/* Home page only: theme button, intro loader, sideways "About" section, services preview, testimonials. */
(function () {
  'use strict';
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const site = $('.site');
  const pad = (n) => String(n).padStart(2, '0');
  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const on = (act, fn) => $$('[data-act="' + act + '"]').forEach((el) => el.addEventListener('click', fn));

  /* ---------- Theme button ---------- */
  on('toggleTheme', () => {
    const light = !(site.classList.contains('theme-light') && !site.classList.contains('theme-pastel'));
    site.classList.remove('theme-pastel');
    site.classList.toggle('theme-light', light);
    site.style.setProperty('--red', '#E3141B');
    document.body.style.background = light ? '#F7F2EB' : '#080707';
    $('[data-if="isLight"]').toggleAttribute('hidden', !light);
    $('[data-if="isDark"]').toggleAttribute('hidden', light);
    const label = light ? 'Switch to dark theme' : 'Switch to light theme';
    $('.theme-btn').setAttribute('aria-label', label);
    $('.theme-btn').title = label;
  });

  /* ---------- Services preview ---------- */
  const rows = $$('.svc-row');
  const stage = $('.svc-stage');
  function activate(row) {
    if (row.classList.contains('is-active')) return;
    rows.forEach((r) => r.classList.toggle('is-active', r === row));
    const from = $('img', row);
    const img = $('.svc-preview img', stage);
    img.srcset = $('source[type="image/webp"]', row).srcset;
    img.src = from.getAttribute('src');
    img.alt = row.dataset.alt;
    img.style.objectPosition = from.style.objectPosition;
    $('.svc-preview .ph', stage).className = 'ph r-45 ' + row.dataset.shape;
    $('.big', stage).textContent = $('.svc-num', row).textContent;
    $('[data-service]', stage).dataset.service = $('.svc-title', row).textContent;
  }
  rows.forEach((row) => {
    row.addEventListener('mouseenter', () => activate(row));
    row.addEventListener('focus', () => activate(row));
  });

  /* ---------- Testimonials ---------- */
  const slides = $$('.st-slide');
  let story = 0;
  function showStory(i) {
    story = (i + slides.length) % slides.length;
    $('.st-track').style.transform = 'translateX(' + (-100 * story) + '%)';
    slides.forEach((s, n) => s.setAttribute('aria-hidden', String(n !== story)));
    $$('.dot').forEach((d, n) => {
      d.classList.toggle('on', n === story);
      d.setAttribute('aria-current', String(n === story));
    });
    $('.st-count b').textContent = pad(story + 1);
  }
  on('stPrev', () => showStory(story - 1));
  on('stNext', () => showStory(story + 1));
  $$('[data-story]').forEach((d) => d.addEventListener('click', () => showStory(+d.dataset.story)));

  /* ---------- Sideways "About" section ----------
     Desktop: the section sticks and scrolling down slides it sideways (GSAP ScrollTrigger).
     Phones, tablets (any touch screen) and reduced motion: a normal swipe carousel. */
  const section = $('#about');
  const scroller = $('#hz-scroller');
  const track = $('#hz-track');
  const prog = $('#hz-prog');
  const hzSlides = $$('.hz-slide', track);
  const tabs = $$('.hz-tab');
  const gsap = window.gsap;
  const ScrollTrigger = window.ScrollTrigger;
  let pinned = false;

  /* Opened from another page with a section link (/#stories): building the pinned section
     cancels the browser's own jump, so setupHz repeats it until the visitor does something. */
  const nav = performance.getEntriesByType('navigation')[0];
  let arriveAt = location.hash && nav && nav.type === 'navigate' ? document.getElementById(location.hash.slice(1)) : null;
  ['wheel', 'touchstart', 'pointerdown', 'keydown', 'resize'].forEach((type) => {
    window.addEventListener(type, () => { arriveAt = null; }, { passive: true, once: true });
  });
  let hzIdx = 0;
  let tween = null;
  let frame = 0;

  const mouse = window.matchMedia('(hover: hover) and (pointer: fine)');

  const distance = () => Math.max(0, track.scrollWidth - scroller.clientWidth);

  function canPin() {
    const vh = window.innerHeight;
    return !!(gsap && ScrollTrigger) && mouse.matches && !reducedMotion() && window.innerWidth > 980 && vh >= 480 && vh <= 1600;
  }

  function setSizes() {
    section.style.setProperty('--hz-vh', window.innerHeight + 'px');
    section.style.height = (window.innerHeight + distance()) + 'px';
  }

  function applyParallax() {
    const w = scroller.clientWidth || 1;
    const x = pinned ? -(parseFloat(gsap.getProperty(track, 'x')) || 0) : scroller.scrollLeft;
    const still = reducedMotion();
    hzSlides.forEach((slide, i) => {
      const off = x - i * w; // 0 when this slide is centred
      if (Math.abs(off) > w * 1.3) return;
      $$('[data-depth]', slide).forEach((layer) => {
        layer.style.transform = still ? '' : 'translate3d(' + (off * layer.dataset.depth).toFixed(1) + 'px,0,0)';
      });
    });
    prog.style.transform = 'scaleX(' + Math.min(1, x / Math.max(1, distance())).toFixed(4) + ')';
    const idx = Math.min(hzSlides.length - 1, Math.max(0, Math.round(x / w)));
    if (idx === hzIdx) return;
    hzIdx = idx;
    tabs.forEach((t, i) => {
      t.classList.toggle('on', i === idx);
      t.setAttribute('aria-current', String(i === idx));
    });
    const strip = $('.hz-tabs');
    strip.scrollLeft = tabs[idx].offsetLeft - strip.offsetLeft - (strip.clientWidth - tabs[idx].offsetWidth) / 2;
    $('.hz-count').textContent = pad(idx + 1) + ' / ' + pad(hzSlides.length);
  }

  function setupHz() {
    if (tween) {
      tween.scrollTrigger.kill();
      tween.kill();
      tween = null;
    }
    track.style.transform = '';
    section.style.height = '';
    section.style.removeProperty('--hz-vh');
    pinned = canPin();
    section.classList.toggle('is-pinned', pinned);
    if (pinned) {
      gsap.registerPlugin(ScrollTrigger);
      setSizes();
      tween = gsap.to(track, {
        x: () => -distance(),
        ease: 'none',
        onUpdate: applyParallax,
        scrollTrigger: {
          trigger: section,
          start: 'top top',
          end: () => '+=' + distance(),
          scrub: 0.9,
          invalidateOnRefresh: true,
          onRefreshInit: setSizes,
          onUpdate: applyParallax
        }
      });
      ScrollTrigger.refresh();
    }
    applyParallax();
    if (arriveAt) arriveAt.scrollIntoView({ behavior: 'instant' });
  }

  function goToSlide(i) {
    i = Math.min(hzSlides.length - 1, Math.max(0, i));
    const left = i * scroller.clientWidth;
    const behavior = reducedMotion() ? 'auto' : 'smooth';
    if (pinned) window.scrollTo({ top: section.getBoundingClientRect().top + window.scrollY + left, behavior: behavior });
    else scroller.scrollTo({ left: left, behavior: behavior });
  }

  scroller.addEventListener('scroll', () => {
    if (pinned || frame) return;
    frame = requestAnimationFrame(() => { frame = 0; applyParallax(); });
  });
  tabs.forEach((t, i) => t.addEventListener('click', () => goToSlide(i)));
  on('hzPrev', () => goToSlide(hzIdx - 1));
  on('hzNext', () => goToSlide(hzIdx + 1));

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(setupHz, 160);
  });
  setupHz();
  setTimeout(setupHz, 600);
  if (document.fonts) document.fonts.ready.then(setupHz);

  /* ---------- Intro loader: camera iris ---------- */
  const loader = $('.loader');
  if (loader.hidden) return;

  const root = document.documentElement;
  const photo = $('#ld-photo');
  const lines = $$('#ld-blades line');
  const shots = $$('.ld-shot', photo);
  const count = $('#ld-count');

  function setIris(R, rot) {
    const N = 8;
    const pts = [];
    for (let k = 0; k < N; k++) {
      const a = rot + k * (Math.PI * 2 / N);
      pts.push([50 + R * Math.cos(a), 50 + R * Math.sin(a)]);
    }
    photo.style.clipPath = 'polygon(' + pts.map((p) => p[0].toFixed(2) + '% ' + p[1].toFixed(2) + '%').join(',') + ')';
    lines.forEach((line, k) => {
      const a = pts[k];
      const b = pts[(k + 1) % N];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const len = Math.hypot(dx, dy) || 1;
      line.setAttribute('x1', a[0].toFixed(2));
      line.setAttribute('y1', a[1].toFixed(2));
      line.setAttribute('x2', (b[0] + dx / len * 80).toFixed(2));
      line.setAttribute('y2', (b[1] + dy / len * 80).toFixed(2));
    });
  }

  function beginExit() {
    count.textContent = '100';
    try { localStorage.setItem('markography-intro', '1'); } catch (e) {}
    loader.classList.add('is-exit');
    site.classList.remove('is-loading');
    setTimeout(() => {
      loader.remove();
      root.style.overflow = '';
      setupHz();
    }, 1150);
  }

  const reduce = reducedMotion();
  const MIN = reduce ? 300 : 1200; // short, so it never keeps people from the page
  const MAX = 2500;
  const SHOT = 620;
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const easeIn = (t) => t * t * t;
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const t0 = performance.now();
  let lastShot = -1;
  let exitAt = 0;
  let exitR = 44;

  root.style.overflow = 'hidden';
  requestAnimationFrame(function tick(now) {
    const el = Math.max(0, now - t0);
    let R;
    if (!exitAt) {
      const done = (el >= MIN && document.readyState === 'complete') || el >= MAX;
      count.textContent = String(Math.round(Math.min(done ? 1 : 0.97, el / MIN) * 100)).padStart(3, '0');
      const k = reduce ? 0 : Math.floor(el / SHOT);
      const c = el % SHOT;
      if (k !== lastShot) {
        lastShot = k;
        shots.forEach((s, i) => { s.style.opacity = i === k % shots.length ? '1' : '0'; });
        $('#ld-frame').textContent = 'FRAME ' + pad((k % shots.length) + 1);
      }
      if (reduce) R = 46;
      else if (c < 190) R = 3 + 41 * easeOut(c / 190);
      else if (c < 450) R = 44 + 2.5 * Math.sin((c - 190) / 260 * Math.PI);
      else R = 44 - 41 * easeIn((c - 450) / (SHOT - 450));
      if (done && (reduce || (c >= 190 && c < 450))) { exitAt = now; exitR = R; beginExit(); }
    } else {
      R = exitR + (82 - exitR) * easeInOut(Math.min(1, (now - exitAt) / 950));
    }
    setIris(R, -0.4 + (R / 54) * 0.85);
    if (!exitAt || now - exitAt < 1200) requestAnimationFrame(tick);
  });
})();
