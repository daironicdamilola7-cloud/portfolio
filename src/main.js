import '@fontsource-variable/familjen-grotesk';
import '@fontsource-variable/source-serif-4';
import './site.css';

import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { mountHeadTurn } from './headturn.js';

gsap.registerPlugin(ScrollTrigger);

const mm = gsap.matchMedia();

// ---------- Hero character ----------
const canvas = document.querySelector('#head');
mountHeadTurn(canvas, {
  sprite: '/hero/headturn.webp',
  meta: '/hero/headturn.json',
  still: { sprite: '/hero/headturn-still.webp', meta: '/hero/headturn-still.json' },
})
  .then(() => {
    // Phones and reduce-motion: the portrait just appears.
    if (matchMedia('(prefers-reduced-motion: no-preference) and (hover: hover) and (pointer: fine)').matches) {
      gsap.fromTo(canvas, { opacity: 0 }, { opacity: 1, duration: 0.6, ease: 'power1.out' });
    }
  })
  .catch(() => {
    // Without the sprite the portrait is simply left out; the page still works.
    canvas.closest('figure')?.setAttribute('hidden', '');
  });

// ---------- Motion, only when it's welcome ----------
// The hero intro is plain CSS (site.css). Here: gentle, one-time reveals for
// the screenshots and cards. Text never animates.
mm.add('(prefers-reduced-motion: no-preference)', () => {
  gsap.utils.toArray('[data-reveal]').forEach((el) => {
    gsap.from(el, {
      opacity: 0,
      y: 24,
      duration: 0.9,
      ease: 'power2.out',
      scrollTrigger: { trigger: el, start: 'top 88%', once: true },
    });
  });
});

// ---------- Section rail: the current step and the ones you've passed ----------
// Measured live on every scroll, so late layout changes (fonts, images) can't
// leave it pointing at the wrong section.
const steps = [...document.querySelectorAll('.rail__step')];
const sections = steps.map((a) => document.querySelector(a.getAttribute('href')));
let current = -1;

function setActive(index) {
  if (index === current) return;
  current = index;
  steps.forEach((step, i) => {
    step.classList.toggle('is-done', i < index);
    if (i === index) step.setAttribute('aria-current', 'location');
    else step.removeAttribute('aria-current');
  });
}

function activeIndex() {
  const doc = document.documentElement;
  // At the very bottom the last section is current, even if it's short.
  if (window.scrollY + window.innerHeight >= doc.scrollHeight - 4) return sections.length - 1;
  // A section is current once its top passes 40% of the screen. Contact is
  // short, so it counts as soon as its heading is in the top three quarters.
  const last = sections.length - 1;
  if (sections[last].getBoundingClientRect().top <= window.innerHeight * 0.75) return last;
  const line = window.innerHeight * 0.4;
  let index = 0;
  sections.forEach((section, i) => {
    if (section.getBoundingClientRect().top <= line) index = i;
  });
  return index;
}

let queued = false;
function update() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    setActive(activeIndex());
  });
}

window.addEventListener('scroll', update, { passive: true });
window.addEventListener('resize', update);
window.addEventListener('load', update);
document.fonts?.ready.then(update);
update();
