import { button, createDrawer, element, formatPrice, kh, play, select, siteRoot } from './ui.js';

const bagKey = 'obsidian-threads:bag-v1';
function readBag() {
  try {
    const saved = JSON.parse(localStorage.getItem(bagKey) || '[]');
    if (!Array.isArray(saved)) return [];
    return saved.filter(item => item && typeof item.name === 'string' && typeof item.size === 'string'
      && typeof item.path === 'string' && /^\/product\/[a-z\d_-]+\.html$/i.test(item.path)
      && typeof item.image === 'string' && /^https?:\/\//i.test(item.image)
      && Number.isInteger(item.price) && item.price >= 0
      && Number.isInteger(item.quantity) && item.quantity >= 1 && item.quantity <= 99);
  } catch {
    return [];
  }
}

export function setupBag() {
  const toolbar = select('.navbar .icon');
  if (!toolbar) return () => {};
  const dialog = createDrawer(kh ? 'កាបូបទំនិញ' : 'Shopping bag', 'shop-bag');
  const items = element('div', 'bag-items');
  const total = element('div', 'bag-total');
  const amount = element('output');
  total.append(element('span', '', kh ? 'សរុប' : 'Subtotal'), amount);
  dialog.append(items, total);

  const toggle = button(kh ? 'កាបូប' : 'Bag', 'bag-toggle');
  toggle.setAttribute('aria-haspopup', 'dialog');
  toggle.setAttribute('aria-controls', dialog.id);
  const count = element('span', 'bag-count');
  toggle.append(count);
  toolbar.append(toggle);
  toggle.addEventListener('click', () => dialog.showModal());
  let bag = readBag();

  function render() {
    const quantity = bag.reduce((sum, item) => sum + item.quantity, 0);
    count.textContent = quantity;
    amount.value = formatPrice(bag.reduce((sum, item) => sum + item.price * item.quantity, 0));
    const rows = bag.map((item, index) => {
      const row = element('article', 'bag-row');
      const photo = element('img');
      photo.alt = '';
      photo.src = item.image;
      const details = element('div');
      const link = element('a', '', item.name);
      link.href = new URL(item.path.slice(1), siteRoot).href;
      const quantityControls = element('div', 'bag-quantity');
      const less = button('−', '', 'Decrease quantity of ' + item.name);
      const more = button('+', '', 'Increase quantity of ' + item.name);
      const remove = button(kh ? 'ដកចេញ' : 'Remove', 'bag-remove', 'Remove ' + item.name);
      more.disabled = item.quantity === 99;
      [less, more, remove].forEach((control, controlIndex) => {
        control.dataset.bagIndex = index;
        control.dataset.bagAction = controlIndex;
      });
      quantityControls.append(less, element('span', '', item.quantity), more, remove);
      details.append(link, element('p', '', item.size + ' · ' + formatPrice(item.price)), quantityControls);
      row.append(photo, details);
      return row;
    });
    items.replaceChildren(...(rows.length ? rows : [element('p', 'bag-empty', kh ? 'កាបូបរបស់អ្នកនៅទទេ។' : 'Your bag is empty.')]));
  }

  // One listener survives row replacement when quantities or storage change.
  items.addEventListener('click', event => {
    const control = event.target.closest('button[data-bag-action]');
    if (!control || !items.contains(control) || control.disabled) return;
    const index = Number(control.dataset.bagIndex);
    const action = Number(control.dataset.bagAction);
    const item = bag[index];
    if (!item) return;
    if (action === 2 || (action === 0 && item.quantity === 1)) bag.splice(index, 1);
    else item.quantity += action === 1 ? 1 : -1;
    save();
    play(amount, 'is-updated');
    const nextRow = items.children[Math.min(index, bag.length - 1)];
    const nextControl = nextRow?.querySelectorAll('button')[action];
    (nextControl && !nextControl.disabled ? nextControl : nextRow?.querySelector('button') || select('.dialog-close', dialog)).focus();
  });

  function save() {
    try {
      localStorage.setItem(bagKey, JSON.stringify(bag));
    } catch {
      // The current page can still hold the bag if storage is unavailable.
    }
    render();
  }

  window.addEventListener('storage', event => {
    if (event.key === bagKey || event.key === null) {
      bag = readBag();
      render();
    }
  });
  render();
  return product => {
    const existing = bag.find(item => item.path === product.path && item.size === product.size);
    if (existing) existing.quantity = Math.min(99, existing.quantity + 1);
    else bag.push({ ...product, quantity: 1 });
    save();
    play(toggle, 'is-updated');
    if (!dialog.open) dialog.showModal();
  };
}
