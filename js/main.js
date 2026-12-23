import { initGuard, initHeatmap } from './demos.js';
import { initRush } from './rush.js';
import { initWaves } from './waves.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

initGuard($('.guard'), reducedMotion);
initHeatmap($('.heatmap'));

/* Rail: mark the section crossing the middle of the screen */
const railLinks = $$('.rail a');
const sections = railLinks.map((a) => $(a.hash));
let heading = 0; // set while the page is on its way to a clicked section
function light(current) {
  railLinks.forEach((a, i) => (i === current ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
}
function arriveSoon() {
  clearTimeout(heading);
  heading = setTimeout(() => { heading = 0; }, 250);
}
function markSection() {
  if (heading) return;
  let current = 0;
  sections.forEach((el, i) => { if (el.getBoundingClientRect().top <= innerHeight / 2) current = i; });
  // The last section may be too short to reach the middle
  if (scrollY > 0 && scrollY + innerHeight >= document.documentElement.scrollHeight - 2) current = sections.length - 1;
  light(current);
}
// A clicked link lights up at once and stays lit until the page gets there
addEventListener('click', (e) => {
  const link = e.target.closest?.('a[href^="#"]');
  const i = link ? railLinks.findIndex((a) => a.hash === link.hash) : -1;
  if (i < 0) return;
  light(i);
  arriveSoon();
});
// Scrolling by hand takes over straight away
['wheel', 'touchmove', 'keydown'].forEach((type) => addEventListener(type, (e) => {
  if (type === 'keydown' && e.key === 'Enter') return;
  clearTimeout(heading);
  heading = 0;
}, { passive: true }));
addEventListener('scroll', () => { if (heading) arriveSoon(); else markSection(); }, { passive: true });
// Also catches layout shifts, such as fonts loading or a phone being turned
new ResizeObserver(markSection).observe(document.body);
addEventListener('resize', markSection);
markSection();

/* Tiles: light the edge nearest the pointer */
addEventListener('pointermove', (e) => {
  const tile = e.target.closest?.('.tile');
  if (!tile) return;
  const r = tile.getBoundingClientRect();
  tile.style.setProperty('--mx', `${e.clientX - r.left}px`);
  tile.style.setProperty('--my', `${e.clientY - r.top}px`);
}, { passive: true });

initRush($('.course'), $('#d-rush'));

/* Sales trainer: a two-choice sample conversation */
{
  const chat = $('.chat');
  const log = chat.querySelector('.chat-log');
  const pick = chat.querySelector('.chat-pick');
  const again = chat.querySelector('.chat-again');
  const opening = log.innerHTML;
  const REPLIES = {
    ask: { buyer: 'Honestly? Their deliveries are always late.', good: true, tip: 'Good question. You found a real problem to solve.' },
    push: { buyer: "I don't think this is for me.", good: false, tip: "Too pushy. You never asked what they need." },
  };
  const line = (kind, name, text) => {
    const p = document.createElement('p');
    const b = document.createElement('b');
    p.className = kind;
    b.textContent = name;
    p.append(b, text);
    return p;
  };
  pick.addEventListener('click', (e) => {
    const button = e.target.closest('[data-reply]');
    if (!button) return;
    const { buyer, good, tip } = REPLIES[button.dataset.reply];
    const feedback = line(good ? 'tip good' : 'tip', 'Feedback', tip);
    log.append(line('seller', 'You', button.textContent.trim()), line('buyer', 'AI buyer', buyer), feedback);
    pick.hidden = true;
    again.hidden = false;
    again.focus({ preventScroll: true });
  });
  again.addEventListener('click', () => {
    log.innerHTML = opening;
    pick.hidden = false;
    again.hidden = true;
    pick.querySelector('button').focus({ preventScroll: true });
  });
}

/* Projects: one at a time, by tab, button, arrow key or swipe */
{
  const deck = $('.deck');
  const slides = [...deck.children];
  const tabs = $$('.tabs [role=tab]');
  const left = (i) => slides[i].offsetLeft - slides[0].offsetLeft;
  let at = 0, settle = 0;
  function mark(i) {
    at = i;
    slides.forEach((s, n) => { s.inert = n !== i; });
    tabs.forEach((t, n) => { t.setAttribute('aria-selected', String(n === i)); t.tabIndex = n === i ? 0 : -1; });
    $('[data-count]').textContent = `${i + 1} of ${slides.length}`;
    $('[data-next] .name').textContent = `: ${tabs[(i + 1) % tabs.length].textContent.trim()}`;
    $('[data-prev]').disabled = i === 0;
  }
  function go(i) {
    const from = at;
    mark((i + slides.length) % slides.length);
    // A long jump starts from the neighbour, so every move is one slide
    if (Math.abs(at - from) > 1) deck.scrollTo({ left: left(at - Math.sign(at - from)), behavior: 'instant' });
    deck.scrollTo({ left: left(at), behavior: reducedMotion ? 'instant' : 'smooth' });
  }
  tabs.forEach((t, i) => t.addEventListener('click', () => go(i)));
  $('.tabs').addEventListener('keydown', (e) => {
    const move = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!move) return;
    e.preventDefault();
    go(at + move);
    tabs[at].focus({ preventScroll: true });
  });
  $('[data-next]').addEventListener('click', () => go(at + 1));
  $('[data-prev]').addEventListener('click', () => go(at - 1));
  // After a swipe, catch up once the cards stop moving
  deck.addEventListener('scroll', () => {
    clearTimeout(settle);
    settle = setTimeout(() => {
      const i = Math.round(deck.scrollLeft / left(1));
      if (i !== at) mark(i);
    }, 120);
  }, { passive: true });
  new ResizeObserver(() => deck.scrollTo({ left: left(at), behavior: 'instant' })).observe(deck);
  mark(0);
}

/* Project details */
$$('[data-open]').forEach((b) => b.addEventListener('click', () => {
  const dialog = document.getElementById(b.dataset.open);
  dialog.showModal();
  dialog.querySelector('.d-body').scrollTop = 0;
  document.documentElement.style.overflow = 'hidden';
}));
$$('dialog').forEach((d) => {
  d.querySelector('.close').addEventListener('click', () => d.close());
  d.addEventListener('click', (e) => { if (e.target === d) {
    const r = d.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
  } });
  d.addEventListener('close', () => { document.documentElement.style.overflow = ''; });
});

/* Skills and projects light each other up */
const skills = $$('[data-used]');
const places = $$('[data-place]');
const status = $('#skill-status');
const TABS = { vibration: '#tab-vibration', lifeline: '#tab-lifeline', trainer: '#tab-trainer', rush: '#tab-obstacle-rush' };
// A project's name in the sentence takes you to its card
function placeLink(place) {
  const a = document.createElement('a');
  const tab = TABS[place.dataset.place] && $(TABS[place.dataset.place]);
  a.textContent = place.textContent.trim();
  a.href = tab ? '#projects' : '#research';
  if (tab) a.addEventListener('click', () => tab.click());
  return a;
}
function choose(button) {
  const isSkill = 'used' in button.dataset;
  const keys = isSkill ? button.dataset.used.split(' ') : [button.dataset.place];
  const lit = [button];
  if (isSkill) lit.push(...places.filter((p) => keys.includes(p.dataset.place)));
  else lit.push(...skills.filter((s) => s.dataset.used.split(' ').includes(keys[0])));
  [...skills, ...places].forEach((b) => {
    b.classList.toggle('lit', lit.includes(b));
    b.setAttribute('aria-pressed', String(b === button));
  });
  const others = lit.slice(1);
  const names = new Intl.ListFormat('en').formatToParts(others.map((b) => b.textContent.trim()));
  if (isSkill) {
    let n = 0;
    status.replaceChildren(`Where I've used ${button.textContent.trim()}: `, ...names.map((p) => (p.type === 'element' ? placeLink(others[n++]) : p.value)), '.');
  } else status.replaceChildren(placeLink(button), ` uses ${names.map((p) => p.value).join('')}.`);
}
[...skills, ...places].forEach((b) => b.addEventListener('click', () => choose(b)));
choose(skills[0]);

/* Copy email */
const copy = $('[data-copy]');
copy.addEventListener('click', async () => {
  const label = copy.querySelector('span');
  const icon = copy.querySelector('use');
  try {
    await navigator.clipboard.writeText(copy.dataset.copy);
    label.textContent = 'Copied';
    icon.setAttribute('href', '#i-check');
  } catch {
    label.textContent = 'Select the address to copy it';
  }
  setTimeout(() => { label.textContent = 'Copy address'; icon.setAttribute('href', '#i-copy'); }, 2200);
});

/* Decoration goes last, so it can never hold up the rest of the page */
initWaves($('.waves'), reducedMotion);
