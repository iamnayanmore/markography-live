/* Shared by every page: mobile menu, photo viewer, category filter, enquiry form. */
(function () {
  'use strict';
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const show = (name, on) => $$('[data-if="' + name + '"]').forEach((el) => el.toggleAttribute('hidden', !on)); // icons are SVG, which has no .hidden
  const setText = (name, v) => $$('[data-text="' + name + '"]').forEach((el) => { el.textContent = v; });

  /* ---------- Analytics ----------
     Does nothing until a GA4 ID is added to site.config.json. Sends only the kind of action, never what someone typed. */
  const track = (name, params) => { if (window.gtag) window.gtag('event', name, params || {}); };
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (!a) return;
    const href = a.getAttribute('href');
    if (href.startsWith('https://wa.me/')) track('whatsapp_click');
    else if (href.startsWith('tel:')) track('phone_click');
    else if (href.startsWith('mailto:')) track('email_click');
  });

  /* ---------- Connect your enquiry form here ----------
     Must return a Promise. NOTHING IS SENT until you do this. Example:
       return fetch('/api/enquiry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
         .then((r) => { if (!r.ok) throw new Error('Request failed'); });
  */
  function submitEnquiry(data) {
    return Promise.resolve({ ok: true, preview: true, data: data });
  }

  $$('[data-year]').forEach((el) => { el.textContent = new Date().getFullYear(); });

  /* ---------- Mobile menu ---------- */
  const burger = $('.burger');
  const menu = $('.mnav');
  const wide = window.matchMedia('(min-width: 1101px)');
  const lockPage = (on) => document.documentElement.classList.toggle('is-locked', on);

  function setMenu(open) {
    lockPage(open);
    $$('main, .footer').forEach((el) => { el.inert = open; });
    show('menuOpen', open);
    show('menuClosed', !open);
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  }

  menu.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
  wide.addEventListener('change', () => { if (wide.matches && !menu.hidden) setMenu(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || menu.hidden) return;
    setMenu(false);
    burger.focus();
  });

  /* ---------- Photos: filter + full-screen viewer ---------- */
  const photosEl = $('#photo-data');
  const photos = photosEl ? JSON.parse(photosEl.textContent) : [];
  const ratio = { '45': 0.8, '34': 0.75, '11': 1, '32': 1.5, '23': 0.6667 };
  const lb = $('.lb');
  let list = photos;
  let current = 0;
  let opener = null;

  function setCategory(cat) {
    list = cat === 'All' ? photos : photos.filter((p) => p.cat === cat);
    $$('.chip[data-cat]').forEach((chip) => {
      const on = chip.dataset.cat === cat;
      chip.classList.toggle('on', on);
      chip.setAttribute('aria-pressed', String(on));
    });
    $$('.tile[data-photo]').forEach((t) => { t.hidden = list.indexOf(photos[t.dataset.photo]) < 0; });
  }

  function showPhoto(i) {
    current = (i + list.length) % list.length;
    const p = list[current];
    $('.lb-frame', lb).style.setProperty('--ar', ratio[p.r] || 0.8);
    $('.lb-frame .ph', lb).className = 'ph r-' + p.r + (p.tone ? ' tone-' + p.tone : '');
    const img = $('.lb-frame img', lb);
    img.srcset = p.srcset || '';
    img.src = p.src;
    img.alt = p.alt;
    img.style.objectPosition = p.pos;
    $('.lb-cap .eyebrow b', lb).textContent = p.cat;
    $('.lb-cap .serif-i', lb).textContent = p.cap;
    $('.lb-count', lb).textContent = (current + 1) + ' / ' + list.length;
  }

  function openPhoto(i, from) {
    opener = from;
    showPhoto(i);
    lb.hidden = false;
    lockPage(true);
    $('.lb-close', lb).focus();
  }

  function closePhoto() {
    lb.hidden = true;
    lockPage(false);
    if (opener) opener.focus();
  }

  document.addEventListener('keydown', (e) => {
    if (!lb || lb.hidden) return;
    if (e.key === 'Escape') closePhoto();
    if (e.key === 'ArrowRight') showPhoto(current + 1);
    if (e.key === 'ArrowLeft') showPhoto(current - 1);
  });

  /* ---------- Enquiry form ---------- */
  const form = $('form[data-enquiry]');
  let tried = false;

  const normalisePhone = (v) => v.replace(/[\s().-]/g, '');

  function todayISO() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  const values = () => Object.fromEntries(new FormData(form));

  function validate(f) {
    const e = {};
    const name = f.name.trim();
    if (!name) e.name = 'Please enter your full name.';
    else if (name.length < 2) e.name = 'Name looks too short.';
    const email = f.email.trim();
    if (!email) e.email = 'Please enter your email address.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) e.email = 'Please enter a valid email, like name@example.com.';
    const ph = normalisePhone(f.phone);
    if (!ph) e.phone = 'Please enter your phone number.';
    else if (!/^(?:\+91|91|0)?[6-9]\d{9}$/.test(ph)) e.phone = 'Enter a valid 10-digit Indian mobile number (starting 6–9), with or without +91.';
    if (!f.type) e.type = 'Please choose the type of photoshoot.';
    if (f.date && f.date < todayISO()) e.date = 'Please choose a date in the future.';
    return e;
  }

  function showErrors(errors) {
    ['name', 'email', 'phone', 'type', 'date'].forEach((k) => {
      const input = form.elements[k];
      const msg = $('#e-' + k);
      input.classList.toggle('is-err', !!errors[k]);
      input.setAttribute('aria-invalid', String(!!errors[k]));
      msg.textContent = errors[k] || '';
      msg.hidden = !errors[k];
    });
    const n = Object.keys(errors).length;
    $('[data-if="showInvalid"] span', form).textContent = n === 1
      ? 'Please fix the highlighted field below.'
      : 'Please fix the ' + n + ' highlighted fields below.';
    return n;
  }

  function setSending(on) {
    $('[type="submit"]', form).disabled = on;
    setText('submitLabel', on ? 'Sending…' : 'Send enquiry');
  }

  function onSubmit(e) {
    e.preventDefault();
    const f = values();
    show('showError', false);
    tried = true;
    const bad = showErrors(validate(f));
    show('showInvalid', bad > 0);
    if (bad) return;
    const payload = Object.assign({}, f, {
      name: f.name.trim(), email: f.email.trim(), phone: normalisePhone(f.phone), submittedAt: new Date().toISOString()
    });
    setSending(true);
    submitEnquiry(payload).then((result) => {
      if (!(result && result.preview)) track('enquiry_sent', { service: f.type }); // the preview version sends nothing, so it is not counted
      setText('firstName', f.name.trim().split(/\s+/)[0]);
      setText('sentType', f.type.toLowerCase().replace('something else', 'photoshoot'));
      setText('sentPhone', f.phone);
      show('showForm', false);
      show('showSent', true);
    }).catch(() => show('showError', true)).then(() => setSending(false));
  }

  function resetForm() {
    form.reset();
    tried = false;
    showErrors({});
    show('showInvalid', false);
    show('showSent', false);
    show('showForm', true);
  }

  function chooseService(type) {
    form.elements.type.value = type;
    if (tried) showErrors(validate(values()));
    show('showInvalid', false);
  }

  if (form) {
    form.elements.date.min = todayISO();
    form.addEventListener('submit', onSubmit);
    form.addEventListener('input', () => {
      if (tried && !showErrors(validate(values()))) show('showInvalid', false);
    });
  }

  /* ---------- Clicks ---------- */
  const actions = {
    toggleMenu: () => setMenu(burger.getAttribute('aria-expanded') !== 'true'),
    lbClose: closePhoto,
    lbPrev: () => showPhoto(current - 1),
    lbNext: () => showPhoto(current + 1),
    resetForm: resetForm
  };

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act],[data-photo],[data-cat],[data-show-cat],[data-service]');
    if (!el) return;
    const d = el.dataset;
    if (d.act && actions[d.act]) actions[d.act]();
    else if (d.photo) openPhoto(list.indexOf(photos[d.photo]), el);
    else if (d.cat) setCategory(d.cat);
    else if (d.showCat) setCategory(d.showCat);
    else if (d.service && form) chooseService(d.service);
  });
})();
