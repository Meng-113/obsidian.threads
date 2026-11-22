import { button, element, pagePath, play, priceInCents, select, selectAll } from './ui.js';

export function setupCollections() {
  const grid = select('.items');
  if (!grid) return;
  const products = selectAll('.product', grid).map(node => ({
    node,
    name: (select('.product-info a', node)?.textContent || select('.product-info p', node)?.textContent || '').trim().toLowerCase(),
    price: priceInCents(select('.product-info > p', node)?.textContent)
  }));
  if (!products.length) return;

  const controls = element('div', 'collection-tools');
  const filterLabel = element('label', '', 'Find in this collection');
  const filter = element('input');
  filter.type = 'search';
  filter.placeholder = 'Search by product name';
  filterLabel.append(filter);
  const sortLabel = element('label', '', 'Sort by');
  const sort = element('select');
  sort.append(new Option('Featured', 'default'), new Option('Price: low to high', 'low'), new Option('Price: high to low', 'high'));
  sortLabel.append(sort);
  const count = element('output');
  count.setAttribute('aria-live', 'polite');
  controls.append(filterLabel, sortLabel, count);
  grid.before(controls);
  const empty = element('p', 'collection-empty', 'No products match that search.');
  grid.append(empty);

  function update() {
    const words = filter.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    let matches = 0;
    for (const product of products) {
      product.node.hidden = !words.every(word => product.name.includes(word));
      if (!product.node.hidden) matches += 1;
    }
    empty.hidden = matches > 0;
    count.value = matches + (matches === 1 ? ' product' : ' products');
  }

  filter.addEventListener('input', update);
  sort.addEventListener('change', () => {
    const ordered = [...products];
    if (sort.value !== 'default') {
      const direction = sort.value === 'low' ? 1 : -1;
      ordered.sort((a, b) => {
        if (a.price === null) return b.price === null ? 0 : 1;
        if (b.price === null) return -1;
        return (a.price - b.price) * direction;
      });
    }
    // Move only when sorting so typing keeps the current position in the page.
    grid.append(...ordered.map(product => product.node), empty);
  });
  update();
}

export function setupProduct(addToBag) {
  const layout = select('.container-item');
  const details = select('.info-item', layout || document);
  if (!layout || !details) return;
  const gallerySource = select('.img-item', layout);
  const photos = gallerySource ? selectAll('img', gallerySource).map(img => img.src) : [];
  const name = select('h1', details)?.textContent.trim() || 'Product';
  const price = priceInCents(select('h1 + p', details)?.textContent);

  if (gallerySource && photos.length) {
    const gallery = element('section', 'product-gallery');
    gallery.setAttribute('aria-label', 'Product photos');
    const stage = element('div', 'gallery-stage');
    const image = element('img');
    image.draggable = false;
    stage.append(image);
    const thumbs = element('div', 'gallery-thumbs');
    let current = -1;
    const controls = photos.map((src, index) => {
      const control = button('', '', 'Show photo ' + (index + 1));
      const thumbnail = element('img');
      thumbnail.alt = '';
      thumbnail.src = src;
      thumbnail.loading = 'lazy';
      control.append(thumbnail);
      control.addEventListener('click', () => showPhoto(index, Math.sign(index - current)));
      thumbs.append(control);
      return control;
    });

    function showPhoto(index, direction = 0) {
      if (index === current) return;
      current = index;
      image.src = photos[index];
      image.alt = name + ', photo ' + (index + 1) + ' of ' + photos.length;
      controls.forEach((control, i) => control.setAttribute('aria-pressed', String(i === index)));
      if (direction) {
        image.style.setProperty('--photo-offset', direction * 20 + 'px');
        play(image, 'is-entering');
      }
    }

    thumbs.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      const direction = event.key === 'ArrowLeft' ? -1 : 1;
      const next = (controls.indexOf(document.activeElement) + direction + photos.length) % photos.length;
      showPhoto(next, direction);
      controls[next].focus();
    });

    gallery.append(stage);
    if (photos.length > 1) {
      gallery.append(thumbs);
      stage.classList.add('has-multiple-photos');
      let start;
      stage.addEventListener('pointerdown', event => {
        if (!event.isPrimary || event.pointerType === 'mouse') return;
        start = { id: event.pointerId, x: event.clientX, y: event.clientY };
      });
      stage.addEventListener('pointercancel', () => { start = undefined; });
      stage.addEventListener('pointerup', event => {
        if (start?.id !== event.pointerId) return;
        const dx = event.clientX - start.x;
        const dy = event.clientY - start.y;
        start = undefined;
        if (Math.abs(dx) < 42 || Math.abs(dx) <= Math.abs(dy) * 1.25) return;
        const direction = dx < 0 ? 1 : -1;
        showPhoto((current + direction + photos.length) % photos.length, direction);
      });
    }
    showPhoto(0);
    gallerySource.before(gallery);
    document.body.classList.add('product-enhanced');
  }

  const add = select('button', details);
  if (!add || price === null || !photos.length) return;
  const sizes = selectAll('.size-option input[type="radio"]', details);
  const sizeGroup = select('.size-option', details);
  const message = element('p', 'size-message');
  message.id = 'size-message';
  message.setAttribute('role', 'status');
  add.before(message);
  sizes.forEach(size => {
    size.hidden = false;
    size.setAttribute('aria-describedby', message.id);
    size.addEventListener('change', () => { message.textContent = ''; });
  });
  if (sizeGroup) {
    sizeGroup.setAttribute('role', 'group');
    sizeGroup.setAttribute('aria-label', 'Select size');
  }
  add.addEventListener('click', () => {
    const selected = sizes.find(size => size.checked);
    if (sizes.length && !selected) {
      message.textContent = 'Choose a size to add this item to your bag.';
      sizes[0].focus();
      return;
    }
    addToBag({
      name,
      size: selected?.labels?.[0]?.textContent.trim() || 'One size',
      path: pagePath,
      price,
      image: photos[0]
    });
  });
}
