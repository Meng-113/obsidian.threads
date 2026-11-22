const select = (selector, root = document) => root.querySelector(selector);
const selectAll = (selector, root = document) => [...root.querySelectorAll(selector)];
const kh = document.documentElement.lang === 'km';
const siteRoot = new URL('../../', import.meta.url);
const pagePath = '/' + location.pathname.slice(siteRoot.pathname.length);
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const formatPrice = cents => currency.format(cents / 100);
const priceInCents = text => {
  const match = text?.match(/\$\s*([\d,]+(?:\.\d{1,2})?)/);
  return match ? Math.round(Number(match[1].replaceAll(',', '')) * 100) : null;
};

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(text, className, label) {
  const node = element('button', className, text);
  node.type = 'button';
  if (label) node.setAttribute('aria-label', label);
  return node;
}

function play(node, className) {
  node.classList.remove(className);
  requestAnimationFrame(() => requestAnimationFrame(() => node.classList.add(className)));
}

function createDrawer(title, id) {
  const dialog = element('dialog', 'storefront-dialog');
  const header = element('div', 'dialog-header');
  const heading = element('h2', '', title);
  heading.id = id + '-title';
  dialog.id = id;
  dialog.setAttribute('aria-labelledby', heading.id);
  const close = button('×', 'dialog-close', kh ? 'បិទ' : 'Close');
  close.autofocus = true;
  close.addEventListener('click', () => dialog.close());
  header.append(heading, close);
  dialog.append(header);
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dialog.close();
  });
  document.body.append(dialog);
  return dialog;
}

export { select, selectAll, kh, siteRoot, pagePath, formatPrice, priceInCents, element, button, play, createDrawer };
