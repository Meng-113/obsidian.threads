import { setupBag } from './bag.js';
import { setupLanguageSwitcher } from './language.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const carousel = document.getElementById('carouselExampleAutoplaying');
const bootstrap = window.bootstrap;

setupBag();
setupLanguageSwitcher();

carousel.querySelectorAll('img').forEach(image => {
  const showCaption = () => image.closest('.carousel-item').classList.add('image-unavailable');
  if (image.complete && image.naturalWidth === 0) showCaption();
  else image.addEventListener('error', showCaption, { once: true });
});

if (bootstrap) {
  document.querySelector('.navbar')?.classList.add('menu-ready');
  const slides = new bootstrap.Carousel(carousel, { interval: 6000, ride: false });

  function updateAutoplay() {
    const interacting = carousel.matches(':hover, :focus-within');
    if (reducedMotion.matches || interacting) slides.pause();
    else slides.cycle();
  }

  carousel.addEventListener('mouseenter', updateAutoplay);
  carousel.addEventListener('mouseleave', updateAutoplay);
  carousel.addEventListener('focusin', updateAutoplay);
  carousel.addEventListener('focusout', () => requestAnimationFrame(updateAutoplay));
  reducedMotion.addEventListener('change', updateAutoplay);
  updateAutoplay();

  document.querySelectorAll('.sidebarTrigger').forEach(trigger => {
    const target = document.querySelector(trigger.dataset.bsTarget);
    if (!target) return;
    trigger.setAttribute('aria-controls', target.id);
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const active = document.querySelector('.offcanvas.show');
      const next = bootstrap.Offcanvas.getOrCreateInstance(target);
      if (active === target) return;
      if (active) {
        active.addEventListener('hidden.bs.offcanvas', () => next.show(trigger), { once: true });
        bootstrap.Offcanvas.getOrCreateInstance(active).hide();
      } else {
        next.show(trigger);
      }
    });
  });
}
