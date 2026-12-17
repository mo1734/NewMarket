(() => {
  const CART_KEY = 'cart';
  const NEWSLETTER_KEY = 'freshmart_newsletter';
  const ORDERS_KEY = 'freshmart_orders';

  const state = {
    products: [],
    categories: [],
    cart: { lines: [], subtotal: 0, shipping: 0, total: 0, count: 0 },
    activeCategory: 'All',
    search: '',
  };

  const els = {
    productGrid: document.getElementById('product-grid'),
    categoryGrid: document.getElementById('category-grid'),
    navCategories: document.getElementById('nav-categories'),
    cartCount: document.getElementById('cart-count'),
    cartLines: document.getElementById('cart-lines'),
    cartSubtotal: document.getElementById('cart-subtotal'),
    cartShipping: document.getElementById('cart-shipping'),
    cartTotal: document.getElementById('cart-total'),
    cartDrawer: document.getElementById('cart-drawer'),
    cartBackdrop: document.getElementById('cart-backdrop'),
    closeCart: document.getElementById('close-cart'),
    checkoutBtn: document.getElementById('checkout-btn'),
    checkoutModal: document.getElementById('checkout-modal'),
    closeCheckout: document.getElementById('close-checkout'),
    checkoutForm: document.getElementById('checkout-form'),
    checkoutMessage: document.getElementById('checkout-message'),
    newsletterForm: document.getElementById('newsletter-form'),
    newsletterMessage: document.getElementById('newsletter-message'),
    searchForm: document.getElementById('search-form'),
    searchInput: document.getElementById('search-input'),
    resultsNote: document.getElementById('results-note'),
    ordersForm: document.getElementById('orders-form'),
    ordersList: document.getElementById('orders-list'),
    toast: document.getElementById('toast'),
  };

  const money = (value) => `$${Number(value).toFixed(2)}`;

  function showToast(message, type = 'success') {
    els.toast.textContent = message;
    els.toast.className = `toast ${type}`;
    els.toast.hidden = false;
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => { els.toast.hidden = true; }, 2800);
  }

  function setMessage(el, message, type = 'error') {
    el.textContent = message;
    el.className = `form-message ${type}`;
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeId(value) {
    return String(value);
  }

  // ---------- Catalog (static JSON) ----------
  async function loadCatalog() {
    const res = await fetch('data/products.json');
    if (!res.ok) throw new Error(`Catalog failed: ${res.status}`);
    const products = await res.json();
    state.products = (Array.isArray(products) ? products : [])
      .filter((p) => p && p.name && Number.isFinite(Number(p.price)))
      .map((p) => ({
        id: normalizeId(p.id),
        name: String(p.name),
        price: Number(p.price),
        image: String(p.image || 'assets/img/product-apple.jpg'),
        category: String(p.category || 'Grocery'),
        seller: String(p.seller || 'FreshMart'),
        unit: String(p.unit || 'each'),
        badge: p.badge ? String(p.badge) : '',
      }));
    state.categories = buildCategories(state.products);
    renderCategories();
    renderProducts();
  }

  function buildCategories(products) {
    const meta = {
      'Fresh Vegetables': { image: 'assets/img/category-vegetables.jpg', tint: 'tint-blue' },
      Fruits: { image: 'assets/img/category-fruits.jpg', tint: 'tint-blue' },
      'Dairy & Eggs': { image: 'assets/img/category-dairy-eggs.jpg', tint: 'tint-purple' },
      Bakery: { image: 'assets/img/category-bakery.jpg', tint: 'tint-pink' },
      'Meat & Fish': { image: 'assets/img/category-meat-fish.jpg', tint: 'tint-mint' },
      Beverages: { image: 'assets/img/category-beverages.jpg', tint: 'tint-cream' },
      Pantry: { image: 'assets/img/product-rice.jpg', tint: 'tint-cream' },
    };
    const counts = new Map();
    products.forEach((p) => counts.set(p.category, (counts.get(p.category) || 0) + 1));
    return Array.from(counts.entries()).map(([name, count]) => ({
      name,
      count,
      image: (meta[name] && meta[name].image) || 'assets/img/market-produce.jpg',
      tint: (meta[name] && meta[name].tint) || 'tint-blue',
    }));
  }

  // ---------- Cart (localStorage) ----------
  function getCart() {
    try {
      const parsed = JSON.parse(localStorage.getItem(CART_KEY));
      return Array.isArray(parsed)
        ? parsed
            .filter((item) => item && item.id != null)
            .map((item) => ({ id: normalizeId(item.id), qty: Math.max(1, Number(item.qty) || 1) }))
        : [];
    } catch {
      return [];
    }
  }

  function saveCart(items) {
    localStorage.setItem(CART_KEY, JSON.stringify(items));
  }

  function cartSummary(items) {
    const lines = items
      .map((item) => {
        const product = state.products.find((p) => normalizeId(p.id) === normalizeId(item.id));
        if (!product) return null;
        const qty = Math.max(1, Number(item.qty) || 1);
        return { productId: product.id, qty, product, lineTotal: Number((qty * product.price).toFixed(2)) };
      })
      .filter(Boolean);
    const subtotal = Number(lines.reduce((sum, line) => sum + line.lineTotal, 0).toFixed(2));
    const shipping = subtotal >= 50 || subtotal === 0 ? 0 : 4.99;
    const total = Number((subtotal + shipping).toFixed(2));
    const count = lines.reduce((sum, line) => sum + line.qty, 0);
    return { lines, subtotal, shipping, total, count };
  }

  function syncCart() {
    // Drop cart items that no longer exist in the catalog once products are known.
    const raw = getCart();
    const valid = state.products.length
      ? raw.filter((item) => state.products.some((p) => normalizeId(p.id) === normalizeId(item.id)))
      : raw;
    if (valid.length !== raw.length) saveCart(valid);
    state.cart = cartSummary(valid);
    renderCart();
    renderProducts();
    return state.cart;
  }

  function loadCart() {
    return syncCart();
  }

  function addToCart(productId, qty = 1) {
    const cart = getCart();
    const id = normalizeId(productId);
    const item = cart.find((i) => normalizeId(i.id) === id);
    const amount = Math.max(1, Number(qty) || 1);
    if (item) item.qty += amount;
    else cart.push({ id, qty: amount });
    saveCart(cart);
    return syncCart();
  }

  function removeFromCart(productId) {
    const id = normalizeId(productId);
    const cart = getCart().filter((i) => normalizeId(i.id) !== id);
    saveCart(cart);
    return syncCart();
  }

  function updateQty(productId, qty) {
    const id = normalizeId(productId);
    const cart = getCart();
    const item = cart.find((i) => normalizeId(i.id) === id);
    if (!item) return syncCart();
    const next = Number(qty);
    if (!Number.isFinite(next) || next <= 0) return removeFromCart(id);
    item.qty = Math.max(1, Math.floor(next));
    saveCart(cart);
    return syncCart();
  }

  function clearCart() {
    saveCart([]);
    return syncCart();
  }

  // ---------- Rendering ----------
  function renderCategories() {
    const categories = state.categories;
    if (!categories.length) {
      els.categoryGrid.innerHTML = '<p class="empty-state">No categories available.</p>';
      els.navCategories.innerHTML = '<a href="#shop">All products</a>';
      return;
    }

    els.categoryGrid.innerHTML = categories.map((cat) => `
      <button class="category-card ${cat.tint}" type="button" data-category="${escapeHtml(cat.name)}">
        <img src="${escapeHtml(cat.image)}" alt="${escapeHtml(cat.name)}">
        <div class="category-meta"><strong>${escapeHtml(cat.name)}</strong><small>${cat.count} Product${cat.count === 1 ? '' : 's'}</small></div>
      </button>
    `).join('');

    els.navCategories.innerHTML = categories.map((cat) => `
      <a href="#shop" data-category="${escapeHtml(cat.name)}">${escapeHtml(cat.name)}</a>
    `).join('');
  }

  function getFilteredProducts() {
    const search = state.search.toLowerCase().trim();
    return state.products.filter((product) => {
      const matchesCategory = state.activeCategory === 'All' || product.category.toLowerCase() === state.activeCategory.toLowerCase();
      const haystack = `${product.name} ${product.category} ${product.seller}`.toLowerCase();
      const matchesSearch = !search || haystack.includes(search);
      return matchesCategory && matchesSearch;
    });
  }

  function renderProducts() {
    const products = getFilteredProducts();
    const noteParts = [];
    if (state.activeCategory !== 'All') noteParts.push(`Category: ${state.activeCategory}`);
    if (state.search) noteParts.push(`Search: "${state.search}"`);
    els.resultsNote.textContent = noteParts.length ? `${products.length} product(s) · ${noteParts.join(' · ')}` : '';

    if (!state.products.length) {
      els.productGrid.innerHTML = '<p class="empty-state">Couldn\'t load products. Please try refreshing the page.</p>';
      return;
    }

    if (!products.length) {
      els.productGrid.innerHTML = '<p class="empty-state">No products found. Try a different search or category.</p>';
      return;
    }

    els.productGrid.innerHTML = products.map((product) => {
      const line = state.cart.lines.find((item) => normalizeId(item.productId) === normalizeId(product.id));
      const action = line
        ? `<div class="stepper" aria-label="Quantity for ${escapeHtml(product.name)}">
             <button type="button" class="qty-btn" data-action="dec" data-id="${escapeHtml(product.id)}" aria-label="Decrease quantity">-</button>
             <b>${line.qty}</b>
             <button type="button" class="qty-btn" data-action="inc" data-id="${escapeHtml(product.id)}" aria-label="Increase quantity">+</button>
           </div>`
        : `<button class="btn btn-outline btn-card add-to-cart" type="button" data-id="${escapeHtml(product.id)}">+ Add to Cart</button>`;

      return `
        <article class="product-card">
          <div class="product-image">
            <img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}" loading="lazy">
            ${product.badge ? `<span class="product-badge">${escapeHtml(product.badge)}</span>` : ''}
          </div>
          <div class="product-body">
            <p class="product-category">${escapeHtml(product.category)}</p>
            <h3>${escapeHtml(product.name)}</h3>
            <p class="seller">${escapeHtml(product.seller)}</p>
            <p class="price">${money(product.price)} <span>/ ${escapeHtml(product.unit)}</span></p>
            ${action}
          </div>
        </article>
      `;
    }).join('');
  }

  function renderCart() {
    els.cartCount.textContent = String(state.cart.count || 0);
    els.cartSubtotal.textContent = money(state.cart.subtotal || 0);
    els.cartShipping.textContent = state.cart.shipping === 0 ? 'Free' : money(state.cart.shipping);
    els.cartTotal.textContent = money(state.cart.total || 0);

    if (!state.cart.lines.length) {
      els.cartLines.innerHTML = '<div class="empty-cart"><p>Your cart is empty.</p><p class="muted">Add some fresh picks to get started.</p></div>';
      return;
    }

    els.cartLines.innerHTML = state.cart.lines.map((line) => `
      <div class="cart-line">
        <img src="${escapeHtml(line.product.image)}" alt="${escapeHtml(line.product.name)}">
        <div class="cart-line-body">
          <strong>${escapeHtml(line.product.name)}</strong>
          <p>${money(line.product.price)} / ${escapeHtml(line.product.unit)}</p>
          <div class="cart-line-controls">
            <button type="button" class="qty-btn small" data-cart-action="dec" data-id="${escapeHtml(line.productId)}" aria-label="Decrease ${escapeHtml(line.product.name)}">-</button>
            <span>${line.qty}</span>
            <button type="button" class="qty-btn small" data-cart-action="inc" data-id="${escapeHtml(line.productId)}" aria-label="Increase ${escapeHtml(line.product.name)}">+</button>
            <button type="button" class="remove-btn" data-cart-action="remove" data-id="${escapeHtml(line.productId)}">Remove</button>
          </div>
        </div>
        <b class="cart-line-total">${money(line.lineTotal)}</b>
      </div>
    `).join('');
  }

  // ---------- Orders / newsletter (local demo storage) ----------
  function getOrders() {
    try {
      const parsed = JSON.parse(localStorage.getItem(ORDERS_KEY));
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveOrders(orders) {
    localStorage.setItem(ORDERS_KEY, JSON.stringify(orders));
  }

  function placeOrder(payload) {
    const name = String(payload.name || '').trim();
    const email = String(payload.email || '').trim();
    const address = String(payload.address || '').trim();
    const phone = String(payload.phone || '').trim();
    if (!name || !email.includes('@') || !address) {
      throw new Error('Name, a valid email, and a delivery address are required.');
    }
    if (!state.cart.lines.length) throw new Error('Your cart is empty.');

    const order = {
      id: `FM-${Date.now().toString().slice(-8)}`,
      customer: { name, email, address, phone },
      items: state.cart.lines.map((line) => ({
        productId: line.productId,
        name: line.product.name,
        qty: line.qty,
        price: line.product.price,
      })),
      subtotal: state.cart.subtotal,
      shipping: state.cart.shipping,
      total: state.cart.total,
      status: 'confirmed (demo)',
      createdAt: new Date().toISOString(),
    };

    const orders = getOrders();
    orders.push(order);
    saveOrders(orders);
    clearCart();
    return order;
  }

  function findOrdersByEmail(email) {
    const needle = String(email || '').trim().toLowerCase();
    if (!needle) return [];
    return getOrders().filter((order) => String(order.customer?.email || '').toLowerCase() === needle);
  }

  function saveNewsletter(email) {
    const value = String(email || '').trim().toLowerCase();
    if (!value.includes('@')) throw new Error('A valid email address is required.');
    let list = [];
    try {
      const parsed = JSON.parse(localStorage.getItem(NEWSLETTER_KEY));
      list = Array.isArray(parsed) ? parsed : [];
    } catch {
      list = [];
    }
    if (!list.includes(value)) {
      list.push(value);
      localStorage.setItem(NEWSLETTER_KEY, JSON.stringify(list));
    }
    return value;
  }

  function renderOrder(order) {
    const items = (order.items || []).map((item) => `<li>${escapeHtml(item.name)} x ${item.qty} <span>${money(item.price * item.qty)}</span></li>`).join('');
    const date = order.createdAt ? new Date(order.createdAt).toLocaleString() : '';
    return `
      <article class="order-result">
        <div class="order-result-head">
          <div>
            <strong>Order ${escapeHtml(order.id)}</strong>
            <p>${escapeHtml(date)} · ${escapeHtml(order.status || 'confirmed')}</p>
          </div>
          <b>${money(order.total)}</b>
        </div>
        <ul class="order-result-items">${items}</ul>
        <p class="order-result-meta">Delivery to: ${escapeHtml(order.customer?.address || '')}</p>
      </article>
    `;
  }

  // ---------- UI interactions ----------
  function openCart() {
    els.cartBackdrop.hidden = false;
    els.cartDrawer.hidden = false;
    els.cartDrawer.classList.add('open');
    els.cartDrawer.setAttribute('aria-hidden', 'false');
  }

  function closeCart() {
    els.cartDrawer.classList.remove('open');
    els.cartDrawer.setAttribute('aria-hidden', 'true');
    els.cartBackdrop.hidden = true;
    els.cartDrawer.hidden = true;
  }

  function openCheckout() {
    if (!state.cart.lines.length) {
      showToast('Your cart is empty.', 'error');
      return;
    }
    closeCart();
    els.checkoutModal.hidden = false;
    setMessage(els.checkoutMessage, '');
    const name = document.getElementById('checkout-name');
    if (name) name.focus();
  }

  function closeCheckout() {
    els.checkoutModal.hidden = true;
  }

  function bindEvents() {
    document.querySelectorAll('.cart-toggle').forEach((btn) => btn.addEventListener('click', openCart));
    els.closeCart.addEventListener('click', closeCart);
    els.cartBackdrop.addEventListener('click', closeCart);
    els.checkoutBtn.addEventListener('click', openCheckout);
    els.closeCheckout.addEventListener('click', closeCheckout);
    els.checkoutModal.addEventListener('click', (event) => {
      if (event.target === els.checkoutModal) closeCheckout();
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        closeCart();
        closeCheckout();
      }
    });

    document.addEventListener('click', (event) => {
      const addBtn = event.target.closest('.add-to-cart');
      if (addBtn) {
        try {
          addToCart(addBtn.dataset.id, 1);
          const product = state.products.find((p) => normalizeId(p.id) === normalizeId(addBtn.dataset.id));
          showToast(`${product ? product.name : 'Item'} added to cart.`);
        } catch (error) {
          console.error(error);
          showToast('Could not add item to cart.', 'error');
        }
        return;
      }

      const qtyBtn = event.target.closest('.qty-btn[data-action]');
      if (qtyBtn) {
        const id = qtyBtn.dataset.id;
        const line = state.cart.lines.find((item) => normalizeId(item.productId) === normalizeId(id));
        const current = line ? line.qty : 0;
        const next = qtyBtn.dataset.action === 'inc' ? current + 1 : current - 1;
        try { updateQty(id, next); } catch (error) { console.error(error); showToast('Could not update cart.', 'error'); }
        return;
      }

      const cartAction = event.target.closest('[data-cart-action]');
      if (cartAction) {
        const id = cartAction.dataset.id;
        const action = cartAction.dataset.cartAction;
        try {
          if (action === 'remove') removeFromCart(id);
          if (action === 'inc') {
            const line = state.cart.lines.find((item) => normalizeId(item.productId) === normalizeId(id));
            updateQty(id, (line?.qty || 0) + 1);
          }
          if (action === 'dec') {
            const line = state.cart.lines.find((item) => normalizeId(item.productId) === normalizeId(id));
            updateQty(id, (line?.qty || 0) - 1);
          }
        } catch (error) {
          console.error(error);
          showToast('Could not update cart.', 'error');
        }
        return;
      }

      const filterTarget = event.target.closest('[data-category]');
      if (filterTarget && (filterTarget.classList.contains('category-card') || filterTarget.classList.contains('filter-link') || filterTarget.closest('#nav-categories'))) {
        event.preventDefault();
        state.activeCategory = filterTarget.dataset.category || 'All';
        document.querySelectorAll('details[open]').forEach((d) => { d.open = false; });
        renderProducts();
        const shop = document.getElementById('shop');
        if (shop) shop.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });

    els.searchForm.addEventListener('submit', (event) => {
      event.preventDefault();
      state.search = els.searchInput.value.trim();
      renderProducts();
      const shop = document.getElementById('shop');
      if (shop) shop.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    els.searchInput.addEventListener('input', () => {
      state.search = els.searchInput.value.trim();
      renderProducts();
    });

    els.newsletterForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const emailInput = document.getElementById('email');
      const email = emailInput ? emailInput.value.trim() : '';
      try {
        saveNewsletter(email);
        setMessage(els.newsletterMessage, 'Thanks! You are subscribed for fresh picks (saved on this device).', 'success');
        els.newsletterForm.reset();
      } catch (error) {
        setMessage(els.newsletterMessage, error.message, 'error');
      }
    });

    els.checkoutForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const form = new FormData(els.checkoutForm);
      const payload = Object.fromEntries(form.entries());
      try {
        const order = placeOrder(payload);
        closeCheckout();
        els.checkoutForm.reset();
        showToast(`Order ${order.id} confirmed! (demo)`);
        els.ordersList.innerHTML = renderOrder(order);
        const ordersEmail = document.getElementById('orders-email');
        if (ordersEmail) ordersEmail.value = payload.email;
        const ordersSection = document.getElementById('orders');
        if (ordersSection) ordersSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } catch (error) {
        console.error(error);
        setMessage(els.checkoutMessage, error.message, 'error');
      }
    });

    els.ordersForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const email = document.getElementById('orders-email').value.trim();
      try {
        const orders = findOrdersByEmail(email);
        if (!orders.length) {
          els.ordersList.innerHTML = '<p class="empty-state">No orders found for that email address on this device.</p>';
          return;
        }
        els.ordersList.innerHTML = orders.map(renderOrder).reverse().join('');
      } catch (error) {
        console.error(error);
        els.ordersList.innerHTML = `<p class="form-message error">${escapeHtml(error.message)}</p>`;
      }
    });
  }

  async function init() {
    bindEvents();

    // Load cart from localStorage immediately so the cart works even if catalog fails.
    try {
      loadCart();
    } catch (error) {
      console.error('Cart load failed:', error);
      els.cartLines.innerHTML = '<p class="empty-state">Could not load your cart.</p>';
    }

    try {
      await loadCatalog();
      // Re-sync cart after products load so names/prices render and stale IDs are dropped.
      syncCart();
    } catch (error) {
      console.error('Catalog load failed:', error);
      els.productGrid.innerHTML = '<p class="empty-state">Couldn\'t load products. Please check that <code>data/products.json</code> is available and refresh.</p>';
      els.categoryGrid.innerHTML = '<p class="empty-state">Couldn\'t load categories.</p>';
      // Keep cart visible using whatever was stored (without product details if catalog missing).
      renderCart();
    }
  }

  init();
})();
