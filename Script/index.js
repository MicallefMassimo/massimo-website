/* ==========================================================
   Massimo Micallef — Home Page interactions
   ========================================================== */

document.addEventListener('DOMContentLoaded', () => {

  const root = document.documentElement;
  const strip = document.getElementById('strip');
  const stacked = window.matchMedia('(max-width: 900px)');   // same breakpoint as the CSS
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* live clock — Malta time ---------------------------------------------- */
  const clockEl = document.getElementById('clock');
  const timeFormat = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Malta', hour: '2-digit', minute: '2-digit'
  });
  function tick(){ clockEl.textContent = `${timeFormat.format(new Date())} in Malta`; }
  tick();
  setInterval(tick, 1000);

  /* light / dark ----------------------------------------------------------- */
  const themeButtons = document.querySelectorAll('.theme button');
  function setMode(mode){
    root.classList.toggle('dark', mode === 'dark');
    themeButtons.forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === mode));
  }
  setMode(root.classList.contains('dark') ? 'dark' : 'light');
  themeButtons.forEach(b => b.addEventListener('click', () => {
    setMode(b.dataset.mode);
    try { localStorage.setItem('theme', b.dataset.mode); } catch (e) { /* storage blocked */ }
  }));

  /* mobile menu -------------------------------------------------------------- */
  const menuToggle = document.getElementById('menuToggle');
  function setMenu(open){
    document.body.classList.toggle('menu-open', open);
    menuToggle.setAttribute('aria-expanded', open);
    menuToggle.textContent = open ? 'Close' : 'Menu';
  }
  menuToggle.addEventListener('click', () => setMenu(!document.body.classList.contains('menu-open')));
  document.querySelectorAll('.sidebar a').forEach(a => a.addEventListener('click', () => setMenu(false)));
  stacked.addEventListener('change', () => setMenu(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.body.classList.contains('menu-open')) {
      setMenu(false);
      menuToggle.focus();
    }
  });

  /* everything below is for the photo strip on the home page */
  if (!strip) return;

  const viewer = document.getElementById('viewer');
  const enquiry = document.getElementById('enquiry');
  const photos = [...strip.querySelectorAll('.photo')];

  /* copy of the first series, kept hidden until the automatic scroll needs it to loop */
  const firstSeries = strip.querySelector('.series');
  const loop = document.createElement('div');
  loop.className = 'series loop';
  loop.hidden = true;
  loop.setAttribute('aria-hidden', 'true');
  loop.innerHTML = firstSeries.innerHTML;
  loop.querySelectorAll('button').forEach(b => { b.tabIndex = -1; });

  /* section links always land on the first photo ------------------------------------
     (left alone, browsers jump to the END of a wide section when moving backwards) */
  function alignToHash(){
    const target = document.getElementById(location.hash.slice(1));
    if (target) target.scrollIntoView({ inline: 'start', block: 'start' });
  }
  document.querySelectorAll('a[href^="#"]').forEach(a => {
    a.addEventListener('click', () => requestAnimationFrame(alignToHash));
  });
  window.addEventListener('hashchange', alignToHash);

  /* mouse wheel moves the strip sideways --------------------------------------- */
  strip.addEventListener('wheel', (e) => {
    if (stacked.matches || e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;

    // on short screens, let a text panel finish its own scrolling first
    const panel = e.target.closest('.panel');
    if (panel) {
      const max = panel.scrollHeight - panel.clientHeight;
      if (e.deltaY > 0 ? panel.scrollTop < max - 1 : panel.scrollTop > 0) return;
    }

    e.preventDefault();
    const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? window.innerWidth : 1;
    strip.scrollLeft += e.deltaY * unit;
  }, { passive: false });

  /* left / right arrow keys step one photo at a time ------------------------------ */
  const stops = [...document.querySelectorAll('.photo, .panel')];
  document.addEventListener('keydown', (e) => {
    if (viewer.open || enquiry.open || stacked.matches || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;

    const start = parseFloat(getComputedStyle(strip).scrollPaddingLeft);
    const offsets = stops.map(s => s.getBoundingClientRect().left - start);
    const next = e.key === 'ArrowRight'
      ? offsets.find(x => x > 2)
      : offsets.filter(x => x < -2).pop();
    if (next === undefined) return;
    e.preventDefault();
    strip.scrollBy({ left: next, behavior: calm.matches ? 'auto' : 'smooth' });
  });

  /* highlight the current section + load photos just ahead of the viewer ------------- */
  const sections = [...strip.querySelectorAll('section')];
  const links = [...document.querySelectorAll('.nav a')];
  const images = [...strip.querySelectorAll('img[loading="lazy"]')];
  strip.append(loop);

  function update(){
    const side = stacked.matches ? 'top' : 'left';
    const size = stacked.matches ? window.innerHeight : window.innerWidth;
    const startOf = el => el.getBoundingClientRect()[side];

    const looped = !loop.hidden && startOf(loop) <= size * 0.45;
    const current = (!looped && sections.filter(s => startOf(s) <= size * 0.45).pop()) || sections[0];
    links.forEach(a => {
      if (a.hash === `#${current.id}`) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });

    images.forEach(img => {
      const start = startOf(img);
      if (start > -size && start < size * 2.5) img.loading = 'eager';
    });
  }

  let queued = false;
  function queueUpdate(){
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; tidyLoop(); update(); });
  }
  strip.addEventListener('scroll', queueUpdate, { passive: true });
  window.addEventListener('scroll', queueUpdate, { passive: true });
  window.addEventListener('resize', queueUpdate);
  update();

  /* automatic scroll ------------------------------------------------------------------
     Starts after IDLE_SECONDS without any input, loops for ever, and stops as soon as
     the visitor moves the mouse, touches the screen, scrolls or presses a key.
     Visitors whose device is set to reduce motion never see it. */
  const IDLE_SECONDS = 30;
  const SCROLL_SPEED = 40;   // pixels per second

  let idleTimer, frame = 0, lastTime = 0, position = 0;

  const getScroll = () => stacked.matches ? window.scrollY : strip.scrollLeft;
  function setScroll(value){
    if (stacked.matches) window.scrollTo(0, value);
    else strip.scrollLeft = value;
  }
  /* distance from the first photo to its copy = one full lap */
  const lapLength = () => stacked.matches
    ? loop.offsetTop - firstSeries.offsetTop
    : loop.offsetLeft - firstSeries.offsetLeft;

  /* once the visitor is in control, put the copy away as soon as it is out of view */
  function tidyLoop(){
    if (loop.hidden || frame) return;
    if (getScroll() >= lapLength()) setScroll(getScroll() - lapLength());
    const box = loop.getBoundingClientRect();
    if (stacked.matches ? box.top >= window.innerHeight : box.left >= window.innerWidth) loop.hidden = true;
  }

  function step(time){
    position += SCROLL_SPEED * Math.min(time - lastTime, 100) / 1000;
    lastTime = time;
    const lap = lapLength();
    if (position >= lap) position -= lap;
    setScroll(position);
    frame = requestAnimationFrame(step);
  }
  function startAuto(){
    if (calm.matches || viewer.open || enquiry.open || document.hidden || document.body.classList.contains('menu-open')) {
      resetIdle();
      return;
    }
    loop.hidden = false;
    loop.querySelectorAll('img').forEach(img => { img.loading = 'eager'; });
    document.body.classList.add('auto-scrolling');
    position = getScroll();
    lastTime = performance.now();
    frame = requestAnimationFrame(step);
  }
  function resetIdle(){
    clearTimeout(idleTimer);
    if (frame) {
      cancelAnimationFrame(frame);
      frame = 0;
      document.body.classList.remove('auto-scrolling');
      queueUpdate();
    }
    idleTimer = setTimeout(startAuto, IDLE_SECONDS * 1000);
  }

  ['pointerdown', 'touchstart', 'touchmove', 'wheel', 'keydown'].forEach(type => {
    window.addEventListener(type, resetIdle, { passive: true, capture: true });
  });
  /* photos sliding under a still mouse can fire mousemove, so check it really moved */
  let mouseX, mouseY;
  window.addEventListener('mousemove', (e) => {
    if (e.screenX === mouseX && e.screenY === mouseY) return;
    mouseX = e.screenX;
    mouseY = e.screenY;
    resetIdle();
  }, { passive: true });
  document.addEventListener('visibilitychange', resetIdle);
  stacked.addEventListener('change', resetIdle);
  resetIdle();

  /* full-screen photo viewer ------------------------------------------------------------ */
  const viewerImg = document.getElementById('viewerImg');
  let shown = 0, opened = 0, openedAt = 0;

  function show(index){
    shown = (index + photos.length) % photos.length;
    const img = photos[shown].querySelector('img');
    viewerImg.src = img.src;
    viewerImg.alt = img.alt;
    // fetch the photos on either side so the arrows feel instant
    [shown + 1, shown - 1].forEach(i => {
      new Image().src = photos[(i + photos.length) % photos.length].querySelector('img').src;
    });
  }

  strip.addEventListener('click', (e) => {
    const button = e.target.closest('.photo-open');
    if (!button) return;
    const copies = [...loop.querySelectorAll('.photo')];
    const photo = button.closest('.photo');
    opened = loop.contains(photo) ? copies.indexOf(photo) : photos.indexOf(photo);
    show(opened);
    viewer.showModal();
    openedAt = Date.now();
  });

  document.getElementById('viewerPrev').addEventListener('click', () => show(shown - 1));
  document.getElementById('viewerNext').addEventListener('click', () => show(shown + 1));
  document.getElementById('viewerClose').addEventListener('click', () => viewer.close());

  /* double click (or double tap) on the photo closes it. The short wait stops a double click
     on the page from opening a photo and closing it again straight away. */
  function closeOnDouble(){
    if (viewer.open && Date.now() - openedAt > 600) viewer.close();
  }
  viewerImg.addEventListener('dblclick', closeOnDouble);

  viewer.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') show(shown - 1);
    if (e.key === 'ArrowRight') show(shown + 1);
  });

  /* swipe left / right on touch screens */
  let touchX = null, lastTap = 0;
  viewer.addEventListener('touchstart', (e) => {
    touchX = e.touches.length === 1 ? e.touches[0].clientX : null;
  }, { passive: true });
  viewer.addEventListener('touchend', (e) => {
    if (touchX === null) return;
    const moved = e.changedTouches[0].clientX - touchX;
    touchX = null;
    if (Math.abs(moved) > 50) {
      show(shown + (moved < 0 ? 1 : -1));
    } else if (e.target === viewerImg && Math.abs(moved) < 15) {
      const now = Date.now();
      if (now - lastTap < 350) {
        e.preventDefault();   // stops the second tap reaching the page underneath
        closeOnDouble();
        lastTap = 0;
      } else lastTap = now;
    }
  });

  /* on closing, return to the last photo viewed */
  viewer.addEventListener('close', () => {
    if (shown !== opened) {
      photos[shown].querySelector('.photo-open').focus({ preventScroll: true });
      photos[shown].scrollIntoView({ inline: 'start', block: 'start' });
    }
    resetIdle();
  });

  /* contact form --------------------------------------------------------------------------
     Sent in the background through Web3Forms, so the visitor stays on the site. */
  const enquiryForm = document.getElementById('enquiryForm');
  const enquirySend = document.getElementById('enquirySend');
  const enquiryStatus = document.getElementById('enquiryStatus');
  const enquiryTitle = document.getElementById('enquiryTitle');

  document.getElementById('enquiryOpen').addEventListener('click', () => {
    if (enquiryForm.hidden) {          // a message was already sent: start afresh
      enquiryForm.hidden = false;
      enquiryTitle.textContent = 'Start a project';
      enquiryStatus.textContent = '';
    }
    enquiry.showModal();
    document.getElementById('enquiryName').focus();
  });
  document.getElementById('enquiryClose').addEventListener('click', () => enquiry.close());
  enquiry.addEventListener('close', resetIdle);

  enquiryForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (enquirySend.disabled) return;
    enquirySend.disabled = true;
    enquirySend.textContent = 'Sending…';
    enquiryStatus.textContent = '';
    try {
      if (enquiryForm.elements.access_key.value.startsWith('PASTE')) throw new Error('the Web3Forms access key has not been added to index.html yet');
      const reply = await fetch(enquiryForm.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(enquiryForm)))
      });
      const result = await reply.json();
      if (!reply.ok || result.success !== true) throw new Error(result.message || (result.body && result.body.message) || 'Not sent');
      enquiryForm.reset();
      enquiryForm.hidden = true;
      enquiryTitle.textContent = 'Thank you';
      enquiryStatus.textContent = 'Your message has been sent. Massimo will reply by email.';
      enquiryTitle.focus();
    } catch (err) {
      console.warn('Contact form:', err.message);
      enquiryStatus.innerHTML = 'Sorry, your message was not sent. Please try again, or email <a href="mailto:mass02mic@gmail.com">mass02mic@gmail.com</a>.';
      // on your own computer only: show the real reason, never to visitors
      if (['localhost', '127.0.0.1'].includes(location.hostname)) {
        const reason = document.createElement('p');
        reason.textContent = `Preview only, reason: ${err.message}`;
        enquiryStatus.append(reason);
      }
    }
    enquirySend.disabled = false;
    enquirySend.textContent = 'Send message';
  });

});
