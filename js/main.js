import { initSurface } from './surface.js';
import { initGuard, initHeatmap } from './demos.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

initSurface(document.querySelector('.hero'), reducedMotion);
initGuard(document.querySelector('.guard'), reducedMotion);
initHeatmap(document.querySelector('.heatmap'));

/* Header: solid once past the hero, and marks the current section */
const header = document.querySelector('.site-header');
new IntersectionObserver((entries) => header.classList.toggle('solid', !entries.at(-1).isIntersecting), { rootMargin: '-90px 0px 0px' })
  .observe(document.querySelector('.hero'));

const markScrolled = () => header.classList.toggle('scrolled', scrollY > 12);
addEventListener('scroll', markScrolled, { passive: true });
markScrolled();

const navLinks = [...document.querySelectorAll('.site-header nav a[href^="#"]')];
const spy = new IntersectionObserver((entries) => {
  for (const e of entries) {
    const link = navLinks.find((a) => a.hash === `#${e.target.id}`);
    if (!link) continue;
    if (e.isIntersecting) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
}, { rootMargin: '-45% 0px -54%' });
navLinks.forEach((a) => spy.observe(document.querySelector(a.hash)));

/* Skills: pick one to see where it was used */
const PLACES = {
  research: ['Guarded adaptive AI', '#research'],
  trainer: ['AI sales role-play trainer', '#trainer'],
  vibration: ['Vibration data reconstruction', '#vibration'],
  lifeline: ['Lifeline Link', '#lifeline'],
  mama: ["Mama Henry's", '#mama-henrys'],
  rush: ['Obstacle Rush', '#obstacle-rush'],
  cert: ['AWS Cloud Practitioner certification', '#credentials'],
};
const answer = document.querySelector('.skill-answer');
const skillButtons = [...document.querySelectorAll('[data-used]')];
function chooseSkill(button) {
  skillButtons.forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
  const label = document.createElement('span');
  label.textContent = `Where I've used ${button.textContent}`;
  const links = button.dataset.used.split(' ').map((key) => {
    const a = document.createElement('a');
    [a.textContent, a.href] = PLACES[key];
    return a;
  });
  answer.replaceChildren(label, ...links);
}
skillButtons.forEach((b) => b.addEventListener('click', () => chooseSkill(b)));
chooseSkill(skillButtons[0]);

/* Copy email */
const copy = document.querySelector('[data-copy]');
copy.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(copy.dataset.copy);
    copy.textContent = 'Copied';
  } catch {
    copy.textContent = 'Select the address to copy it';
  }
  setTimeout(() => { copy.textContent = 'Copy address'; }, 2200);
});
