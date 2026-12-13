import '@fontsource-variable/familjen-grotesk';
import '@fontsource-variable/source-serif-4';
import './site.css';

import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { mountHeadTurn } from './headturn.js';

gsap.registerPlugin(ScrollTrigger);

const root = document.documentElement;
const mm = gsap.matchMedia();

// ---------- Hero character ----------
const canvas = document.querySelector('#head');
mountHeadTurn(canvas, {
  sprite: '/hero/headturn.webp',
  meta: '/hero/headturn.json',
  still: { sprite: '/hero/headturn-still.webp', meta: '/hero/headturn-still.json' },
})
  .then(() => {
    if (matchMedia('(prefers-reduced-motion: no-preference)').matches) {
      gsap.fromTo(canvas, { opacity: 0 }, { opacity: 1, duration: 0.9, ease: 'power1.out' });
    }
  })
  .catch(() => {
    // Without the sprite the portrait is simply left out; the page still works.
    canvas.closest('figure')?.setAttribute('hidden', '');
  });

// ---------- Motion, only when it's welcome ----------
mm.add('(prefers-reduced-motion: no-preference)', () => {
  // The one orchestrated moment: the hero text settles in on load.
  gsap.fromTo(
    '[data-intro]',
    { opacity: 0, y: 14 },
    {
      opacity: 1,
      y: 0,
      duration: 0.6,
      stagger: 0.07,
      ease: 'power2.out',
      onStart: () => root.classList.add('intro-done'),
    },
  );

  // Gentle, one-time reveals for the screenshots and cards. Text never animates.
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

mm.add('(prefers-reduced-motion: reduce)', () => {
  root.classList.add('intro-done');
});

// ---------- Section rail: the current step and the ones you've passed ----------
const steps = [...document.querySelectorAll('.rail__step')];
const sections = steps.map((a) => document.querySelector(a.getAttribute('href')));

function setActive(index) {
  steps.forEach((step, i) => {
    step.classList.toggle('is-done', i < index);
    if (i === index) step.setAttribute('aria-current', 'true');
    else step.removeAttribute('aria-current');
  });
}

sections.forEach((section, i) => {
  ScrollTrigger.create({
    trigger: section,
    start: 'top 45%',
    end: 'bottom 45%',
    onToggle: (self) => self.isActive && setActive(i),
  });
});

// The last section is short, so mark it once the page reaches the bottom.
ScrollTrigger.create({
  start: 'max - 2',
  end: 'max',
  onEnter: () => setActive(sections.length - 1),
  onLeaveBack: () => setActive(sections.length - 2),
});

setActive(0);
