'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const DATA_FILE = path.join(ROOT, 'data', 'db.json');

const STATIC_FILES = {
  '/': { file: 'index.html', type: 'text/html; charset=utf-8' },
  '/index.html': { file: 'index.html', type: 'text/html; charset=utf-8' },
  '/styles.css': { file: 'styles.css', type: 'text/css; charset=utf-8' },
  '/app.js': { file: 'app.js', type: 'text/javascript; charset=utf-8' },
  '/favicon.ico': { file: 'assets/favicon.ico', type: 'image/x-icon' },
};

function loadDb() {
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const db = JSON.parse(raw);
    db.products ||= [];
    db.categories ||= [];
    db.orders ||= [];
    db.newsletter ||= [];
    db.users ||= [];
    db.carts ||= {};
    return db;
  } catch (error) {
    console.error('Could not load data/db.json:', error.message);
    process.exit(1);
  }
}

const db = loadDb();

function saveDb() {
  fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2), 'utf8');
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 100_000) {
        reject(new Error('Request body too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function getCookies(req) {
  const header = req.headers.cookie || '';
  return header.split(';').reduce((cookies, part) => {
    const [name, ...rest] = part.trim().split('=');
    if (name) cookies[name] = decodeURIComponent(rest.join('='));
    return cookies;
  }, {});
}

function getCartId(req, res) {
  const cookies = getCookies(req);
  if (cookies.freshmart_cart && db.carts[cookies.freshmart_cart]) return cookies.freshmart_cart;

  const id = randomUUID();
  db.carts[id] = [];
  saveDb();
  res.setHeader('Set-Cookie', `freshmart_cart=${encodeURIComponent(id)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000`);
  return id;
}

function cartItems(id) {
  return (db.carts[id] ||= []);
}

function money(value) {
  return Math.round(Number(value) * 100) / 100;
}

function cartSummary(items) {
  const lines = items
    .map((item) => {
      const product = db.products.find((p) => p.id === item.productId);
      if (!product) return null;
      return { ...item, product, lineTotal: money(item.qty * product.price) };
    })
    .filter(Boolean);
  const subtotal = money(lines.reduce((sum, line) => sum + line.lineTotal, 0));
  const shipping = subtotal >= 50 || subtotal === 0 ? 0 : 4.99;
  return { lines, subtotal, shipping, total: money(subtotal + shipping), count: lines.reduce((sum, line) => sum + line.qty, 0) };
}

function validateProduct(body) {
  const name = String(body.name || '').trim();
  const price = Number(body.price);
  const category = String(body.category || '').trim();
  if (!name || !category || !Number.isFinite(price) || price < 0) return null;
  return {
    id: body.id ? String(body.id).trim() : `p${randomUUID().slice(0, 8)}`,
    name,
    category,
    seller: String(body.seller || 'FreshMart').trim(),
    price: money(price),
    unit: String(body.unit || 'each').trim(),
    image: String(body.image || 'assets/img/product-apple.jpg').trim(),
    badge: String(body.badge || 'Fresh').trim(),
    stock: Number.isFinite(Number(body.stock)) ? Math.max(0, Number(body.stock)) : 0,
  };
}

async function handleApi(req, res, url) {
  const { pathname, searchParams } = url;
  const method = req.method;

  if (pathname === '/api/health' && method === 'GET') {
    return sendJson(res, 200, { ok: true, service: 'freshmart-backend', time: new Date().toISOString() });
  }

  if (pathname === '/api/catalog' && method === 'GET') {
    return sendJson(res, 200, { categories: db.categories, products: db.products });
  }

  if (pathname === '/api/products' && method === 'GET') {
    let products = [...db.products];
    const search = (searchParams.get('search') || '').toLowerCase().trim();
    const category = searchParams.get('category') || '';
    if (search) {
      products = products.filter((p) =>
        [p.name, p.category, p.seller].some((value) => String(value).toLowerCase().includes(search))
      );
    }
    if (category && category.toLowerCase() !== 'all') {
      products = products.filter((p) => p.category.toLowerCase() === category.toLowerCase());
    }
    return sendJson(res, 200, { products, total: products.length });
  }

  if (/^\/api\/products\/[^/]+$/.test(pathname)) {
    const id = decodeURIComponent(pathname.split('/').pop());
    const index = db.products.findIndex((p) => p.id === id);
    if (index === -1) return sendJson(res, 404, { error: 'Product not found' });

    if (method === 'GET') return sendJson(res, 200, db.products[index]);
    if (method === 'PUT') {
      const updated = validateProduct({ ...db.products[index], ...(await readBody(req)), id });
      if (!updated) return sendJson(res, 400, { error: 'Name, category, and a valid price are required' });
      db.products[index] = updated;
      saveDb();
      return sendJson(res, 200, updated);
    }
    if (method === 'DELETE') {
      const [removed] = db.products.splice(index, 1);
      saveDb();
      return sendJson(res, 200, { ok: true, removed });
    }
  }

  if (pathname === '/api/products' && method === 'POST') {
    const product = validateProduct(await readBody(req));
    if (!product) return sendJson(res, 400, { error: 'Name, category, and a valid price are required' });
    if (db.products.some((p) => p.id === product.id)) return sendJson(res, 409, { error: 'Product id already exists' });
    db.products.push(product);
    saveDb();
    return sendJson(res, 201, product);
  }

  if (pathname === '/api/cart' && method === 'GET') {
    return sendJson(res, 200, cartSummary(cartItems(getCartId(req, res))));
  }

  if (pathname === '/api/cart/items' && method === 'POST') {
    const { productId, qty = 1 } = await readBody(req);
    const product = db.products.find((p) => p.id === productId);
    if (!product) return sendJson(res, 404, { error: 'Product not found' });

    const amount = Number(qty);
    if (!Number.isInteger(amount) || amount < 1) return sendJson(res, 400, { error: 'Quantity must be a positive integer' });

    const items = cartItems(getCartId(req, res));
    const line = items.find((item) => item.productId === productId);
    if (line) line.qty += amount;
    else items.push({ productId, qty: amount });
    saveDb();
    return sendJson(res, 200, cartSummary(items));
  }

  if (/^\/api\/cart\/items\/[^/]+$/.test(pathname) && method === 'PATCH') {
    const productId = decodeURIComponent(pathname.split('/').pop());
    const { qty } = await readBody(req);
    const amount = Number(qty);
    if (!Number.isInteger(amount) || amount < 0) return sendJson(res, 400, { error: 'Quantity must be zero or a positive integer' });

    const items = cartItems(getCartId(req, res));
    const index = items.findIndex((item) => item.productId === productId);
    if (index === -1) return sendJson(res, 404, { error: 'Cart item not found' });
    if (amount === 0) items.splice(index, 1);
    else items[index].qty = amount;
    saveDb();
    return sendJson(res, 200, cartSummary(items));
  }

  if (/^\/api\/cart\/items\/[^/]+$/.test(pathname) && method === 'DELETE') {
    const productId = decodeURIComponent(pathname.split('/').pop());
    const items = cartItems(getCartId(req, res));
    const next = items.filter((item) => item.productId !== productId);
    if (next.length === items.length) return sendJson(res, 404, { error: 'Cart item not found' });
    db.carts[getCartId(req, res)] = next;
    saveDb();
    return sendJson(res, 200, cartSummary(next));
  }

  if (pathname === '/api/cart/clear' && method === 'POST') {
    const id = getCartId(req, res);
    db.carts[id] = [];
    saveDb();
    return sendJson(res, 200, cartSummary([]));
  }

  if (pathname === '/api/orders' && method === 'POST') {
    const body = await readBody(req);
    const id = getCartId(req, res);
    const items = cartItems(id);
    if (!items.length) return sendJson(res, 400, { error: 'Your cart is empty' });

    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim();
    const address = String(body.address || '').trim();
    if (!name || !email.includes('@') || !address) {
      return sendJson(res, 400, { error: 'Name, a valid email, and a delivery address are required' });
    }

    const summary = cartSummary(items);
    const order = {
      id: `FM-${Date.now().toString().slice(-8)}`,
      customer: { name, email, address, phone: String(body.phone || '').trim() },
      items: summary.lines.map((line) => ({ productId: line.productId, name: line.product.name, qty: line.qty, price: line.product.price })),
      subtotal: summary.subtotal,
      shipping: summary.shipping,
      total: summary.total,
      status: 'confirmed',
      createdAt: new Date().toISOString(),
    };
    db.orders.push(order);
    db.carts[id] = [];
    saveDb();
    return sendJson(res, 201, order);
  }

  if (pathname === '/api/orders' && method === 'GET') {
    const email = (searchParams.get('email') || '').toLowerCase().trim();
    const orders = email ? db.orders.filter((order) => order.customer.email.toLowerCase() === email) : db.orders;
    return sendJson(res, 200, { orders, total: orders.length });
  }

  if (pathname === '/api/newsletter' && method === 'POST') {
    const { email } = await readBody(req);
    const value = String(email || '').trim().toLowerCase();
    if (!value.includes('@')) return sendJson(res, 400, { error: 'A valid email address is required' });
    if (!db.newsletter.includes(value)) {
      db.newsletter.push(value);
      saveDb();
    }
    return sendJson(res, 201, { ok: true, email: value });
  }

  return sendJson(res, 404, { error: 'API endpoint not found' });
}

function serveStatic(req, res, pathname) {
  const assetMatch = pathname.match(/^\/(assets\/[\w\-./]+\.(?:jpg|jpeg|png|gif|webp|woff2|ico))$/i);
  const entry = STATIC_FILES[pathname] || (assetMatch ? { file: assetMatch[1], type: null } : null);
  if (!entry) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Not found');
  }

  const filePath = path.resolve(ROOT, entry.file);
  if (!filePath.startsWith(ROOT + path.sep) && filePath !== ROOT) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.readFile(filePath, (error, data) => {
    if (error) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('File not found: ' + entry.file);
    }
    const ext = path.extname(filePath).toLowerCase();
    const types = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };
    res.writeHead(200, {
      'Content-Type': entry.type || types[ext] || 'application/octet-stream',
      'Cache-Control': 'public, max-age=3600',
    });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405);
      return res.end('Method not allowed');
    }
    return serveStatic(req, res, url.pathname);
  } catch (error) {
    console.error(error);
    if (!res.headersSent) sendJson(res, 500, { error: 'Internal server error' });
  }
});

server.listen(PORT, () => {
  console.log(`FreshMart backend running at http://localhost:${PORT}`);
});
