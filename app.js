(() => {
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

  async function api(path, options = {}) {
    const res = await fetch(path, {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  }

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

  function renderCategories() {
    const categories = state.categories;
    els.categoryGrid.innerHTML = categories.map((cat) => `
      <button class="category-card ${cat.tint}" type="button" data-category="${escapeHtml(cat.name)}">
        <img src="${escapeHtml(cat.image)}" alt="${escapeHtml(cat.name)}">
        <div class="category-meta"><strong>${escapeHtml(cat.name)}</strong><small>${cat.count} Products</small></div>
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

    if (!products.length) {
      els.productGrid.innerHTML = '<p class="empty-state">No products found. Try a different search or category.</p>';
      return;
    }

    els.productGrid.innerHTML = products.map((product) => {
      const line = state.cart.lines.find((item) => item.productId === product.id);
      const action = line
        ? `<div class="stepper" aria-label="Quantity for ${escapeHtml(product.name)}">
             <button type="button" class="qty-btn" data-action="dec" data-id="${product.id}" aria-label="Decrease quantity">-</button>
             <b>${line.qty}</b>
             <button type="button" class="qty-btn" data-action="inc" data-id="${product.id}" aria-label="Increase quantity">+</button>
           </div>`
        : `<button class="btn btn-outline btn-card add-to-cart" type="button" data-id="${product.id}">+ Add to Cart</button>`;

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
            <button type="button" class="qty-btn small" data-cart-action="dec" data-id="${line.productId}" aria-label="Decrease ${escapeHtml(line.product.name)}">-</button>
            <span>${line.qty}</span>
            <button type="button" class="qty-btn small" data-cart-action="inc" data-id="${line.productId}" aria-label="Increase ${escapeHtml(line.product.name)}">+</button>
            <button type="button" class="remove-btn" data-cart-action="remove" data-id="${line.productId}">Remove</button>
          </div>
        </div>
        <b class="cart-line-total">${money(line.lineTotal)}</b>
      </div>
    `).join('');
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  async function loadCatalog() {
    const data = await api('/api/catalog');
    state.products = data.products || [];
    state.categories = data.categories || [];
    renderCategories();
    renderProducts();
  }

  async function loadCart() {
    state.cart = await api('/api/cart');
    renderCart();
    renderProducts();
  }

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
    document.getElementById('checkout-name').focus();
  }

  function closeCheckout() {
    els.checkoutModal.hidden = true;
  }

  async function addToCart(productId) {
    state.cart = await api('/api/cart/items', { method: 'POST', body: JSON.stringify({ productId, qty: 1 }) });
    renderCart();
    renderProducts();
    const product = state.products.find((p) => p.id === productId);
    showToast(`${product ? product.name : 'Item'} added to cart.`);
  }

  async function updateCartQty(productId, qty) {
    state.cart = await api(`/api/cart/items/${encodeURIComponent(productId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ qty }),
    });
    renderCart();
    renderProducts();
  }

  async function removeCartItem(productId) {
    state.cart = await api(`/api/cart/items/${encodeURIComponent(productId)}`, { method: 'DELETE' });
    renderCart();
    renderProducts();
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

    document.addEventListener('click', async (event) => {
      const addBtn = event.target.closest('.add-to-cart');
      if (addBtn) {
        try { await addToCart(addBtn.dataset.id); } catch (error) { showToast(error.message, 'error'); }
        return;
      }

      const qtyBtn = event.target.closest('.qty-btn[data-action]');
      if (qtyBtn) {
        const line = state.cart.lines.find((item) => item.productId === qtyBtn.dataset.id);
        const current = line ? line.qty : 0;
        const next = qtyBtn.dataset.action === 'inc' ? current + 1 : current - 1;
        try { await updateCartQty(qtyBtn.dataset.id, next); } catch (error) { showToast(error.message, 'error'); }
        return;
      }

      const cartAction = event.target.closest('[data-cart-action]');
      if (cartAction) {
        const id = cartAction.dataset.id;
        const action = cartAction.dataset.cartAction;
        try {
          if (action === 'remove') await removeCartItem(id);
          if (action === 'inc') {
            const line = state.cart.lines.find((item) => item.productId === id);
            await updateCartQty(id, (line?.qty || 0) + 1);
          }
          if (action === 'dec') {
            const line = state.cart.lines.find((item) => item.productId === id);
            await updateCartQty(id, (line?.qty || 0) - 1);
          }
        } catch (error) {
          showToast(error.message, 'error');
        }
        return;
      }

      const filterTarget = event.target.closest('[data-category]');
      if (filterTarget && (filterTarget.classList.contains('category-card') || filterTarget.classList.contains('filter-link') || filterTarget.closest('#nav-categories'))) {
        event.preventDefault();
        state.activeCategory = filterTarget.dataset.category;
        document.querySelectorAll('details[open]').forEach((d) => { d.open = false; });
        renderProducts();
        document.getElementById('shop').scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });

    els.searchForm.addEventListener('submit', (event) => {
      event.preventDefault();
      state.search = els.searchInput.value.trim();
      renderProducts();
      document.getElementById('shop').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    els.searchInput.addEventListener('input', () => {
      state.search = els.searchInput.value.trim();
      renderProducts();
    });

    els.newsletterForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const email = document.getElementById('email').value.trim();
      try {
        await api('/api/newsletter', { method: 'POST', body: JSON.stringify({ email }) });
        setMessage(els.newsletterMessage, 'Thanks! You are subscribed for fresh picks.', 'success');
        els.newsletterForm.reset();
      } catch (error) {
        setMessage(els.newsletterMessage, error.message, 'error');
      }
    });

    els.checkoutForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const form = new FormData(els.checkoutForm);
      const payload = Object.fromEntries(form.entries());
      try {
        const order = await api('/api/orders', { method: 'POST', body: JSON.stringify(payload) });
        closeCheckout();
        els.checkoutForm.reset();
        await loadCart();
        showToast(`Order ${order.id} confirmed!`);
        els.ordersList.innerHTML = renderOrder(order);
        document.getElementById('orders-email').value = payload.email;
        document.getElementById('orders').scrollIntoView({ behavior: 'smooth', block: 'start' });
      } catch (error) {
        setMessage(els.checkoutMessage, error.message, 'error');
      }
    });

    els.ordersForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const email = document.getElementById('orders-email').value.trim();
      try {
        const data = await api(`/api/orders?email=${encodeURIComponent(email)}`);
        if (!data.orders.length) {
          els.ordersList.innerHTML = '<p class="empty-state">No orders found for that email address.</p>';
          return;
        }
        els.ordersList.innerHTML = data.orders.map(renderOrder).reverse().join('');
      } catch (error) {
        els.ordersList.innerHTML = `<p class="form-message error">${escapeHtml(error.message)}</p>`;
      }
    });
  }

  function renderOrder(order) {
    const items = order.items.map((item) => `<li>${escapeHtml(item.name)} x ${item.qty} <span>${money(item.price * item.qty)}</span></li>`).join('');
    const date = new Date(order.createdAt).toLocaleString();
    return `
      <article class="order-result">
        <div class="order-result-head">
          <div>
            <strong>Order ${escapeHtml(order.id)}</strong>
            <p>${escapeHtml(date)} · ${escapeHtml(order.status)}</p>
          </div>
          <b>${money(order.total)}</b>
        </div>
        <ul class="order-result-items">${items}</ul>
        <p class="order-result-meta">Delivery to: ${escapeHtml(order.customer.address)}</p>
      </article>
    `;
  }

  async function init() {
    bindEvents();
    try {
      await Promise.all([loadCatalog(), loadCart()]);
    } catch (error) {
      els.productGrid.innerHTML = `<p class="empty-state">Could not load the store. Make sure the backend is running with <code>npm start</code>, then refresh. (${escapeHtml(error.message)})</p>`;
      els.categoryGrid.innerHTML = '';
      console.error(error);
    }
  }

  init();
})();
