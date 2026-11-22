import { createDrawer, element, kh, play, select, selectAll } from './ui.js';
import { setupBag } from './bag.js';
import { setupCollections, setupProduct } from './catalog.js';
import { setupLanguageSwitcher } from './language.js';

function setupNavigation() {
  const nav = select('.navbar');
  if (!nav) return;
  const desktop = selectAll('.navbar-items a', nav);
  const currentPath = location.pathname.endsWith('/') ? location.pathname + 'index.html' : location.pathname;
  desktop.forEach(link => {
    if (new URL(link.href).pathname === currentPath) link.setAttribute('aria-current', 'page');
  });

  const contact = select('.icon .contact-link', nav);
  contact?.setAttribute('aria-label', kh ? 'ទំនាក់ទំនង' : 'Contact');

  const menuButton = select('#menu-btn', nav);
  if (menuButton) {
    const menu = createDrawer(kh ? 'ម៉ឺនុយ' : 'Menu', 'store-menu');
    const menuLinks = element('nav', 'menu-links');
    menuLinks.setAttribute('aria-labelledby', 'store-menu-title');
    [...desktop, contact].filter(Boolean).forEach(source => {
      const link = element('a', '', source.textContent.trim() || source.getAttribute('aria-label'));
      link.href = source.href;
      if (source.hasAttribute('aria-current')) link.setAttribute('aria-current', 'page');
      menuLinks.append(link);
    });
    menu.append(menuLinks);
    menuButton.setAttribute('aria-label', kh ? 'បើកម៉ឺនុយ' : 'Open menu');
    menuButton.setAttribute('aria-haspopup', 'dialog');
    menuButton.setAttribute('aria-controls', menu.id);
    menuButton.addEventListener('click', () => menu.showModal());
    menuButton.hidden = false;
    nav.classList.add('menu-ready');
  }

  const top = select('.button-up');
  const topLink = top?.querySelector('a');
  if (topLink) {
    topLink.setAttribute('aria-label', kh ? 'ត្រឡប់ទៅខាងលើ' : 'Back to top');
  }
  const update = () => {
    nav.classList.toggle('has-shadow', window.scrollY > 10);
    top?.classList.toggle('is-visible', window.scrollY > 600);
  };
  let queued = false;
  window.addEventListener('scroll', () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      update();
    });
  }, { passive: true });
  update();
}

function setupHero() {
  const hero = select('.editorial-hero');
  if (!hero) return;
  const slides = selectAll('.editorial-slide', hero);
  const controls = select('.editorial-controls', hero);
  const buttons = selectAll('button', controls);
  let current = 0;

  function showSlide(index) {
    if (index === current) return;
    slides[current].hidden = true;
    buttons[current].setAttribute('aria-pressed', 'false');
    slides[index].hidden = false;
    play(slides[index], 'is-entering');
    buttons[index].setAttribute('aria-pressed', 'true');
    current = index;
  }

  controls.hidden = false;
  buttons.forEach((control, index) => control.addEventListener('click', () => showSlide(index)));
  controls.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const direction = event.key === 'ArrowLeft' ? -1 : 1;
    let next = (current + direction + buttons.length) % buttons.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = buttons.length - 1;
    showSlide(next);
    buttons[next].focus();
  });
  play(slides[0], 'is-entering');
}

function setupContact() {
  const form = select('#contact-message');
  if (!form) return;
  form.addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(form);
    const subject = encodeURIComponent('Message from ' + data.get('name'));
    const body = encodeURIComponent(data.get('message') + '\n\nReply to: ' + data.get('email'));
    select('#contact-status').textContent = 'Send the draft from your email app when it opens.';
    location.href = form.action + '?subject=' + subject + '&body=' + body;
  });
}

function setupMotion() {
  const media = selectAll('.product img, .featured-categories-item img, .img-grid-item img, .gallery img');
  media.forEach((image, index) => {
    if (index >= 4) image.loading = 'lazy';
    image.decoding = 'async';
  });
  selectAll('.product > a, .featured-categories-item a').forEach(link => {
    const image = select('img', link);
    const productName = select('.product-info a', link.parentElement)?.textContent.trim();
    if (image && !image.alt && productName) image.alt = productName;
  });
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('storefront-reveal');
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.14 });
  selectAll('.product, .featured-categories-item, .img-grid, .testimonials, .instagram-gallery').forEach(node => observer.observe(node));
}

setupNavigation();
setupLanguageSwitcher();
setupHero();
setupCollections();
setupProduct(setupBag());
setupContact();
setupMotion();
