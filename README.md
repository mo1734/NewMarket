# FreshMart

A grocery storefront with a static frontend and a Node.js backend.

## What it includes

- Storefront UI (`index.html`, `styles.css`, `app.js`) that loads products/categories from the API
- Node.js backend (`server.js`, no external dependencies) serving:
  - static frontend files
  - product catalog API
  - cookie-based cart API
  - order checkout API
  - newsletter signup API
- JSON data store at `data/db.json` (products, categories, carts, orders, newsletter)

## Run locally

Requires Node.js 18+.

```bash
npm start
```

Then open: http://localhost:3000

For auto-restart during development (Node 18+):

```bash
npm run dev
```

## API

- `GET /api/health` - health check
- `GET /api/catalog` - categories + products
- `GET /api/products?search=&category=` - list/filter products
- `GET /api/products/:id` - get product
- `POST /api/products` - create product (JSON body)
- `PUT /api/products/:id` - update product
- `DELETE /api/products/:id` - delete product
- `GET /api/cart` - current cart (cookie-based)
- `POST /api/cart/items` - add item `{ "productId": "p1", "qty": 1 }`
- `PATCH /api/cart/items/:productId` - set qty `{ "qty": 2 }` (0 removes)
- `DELETE /api/cart/items/:productId` - remove item
- `POST /api/cart/clear` - clear cart
- `POST /api/orders` - place order `{ "name", "email", "phone", "address" }`
- `GET /api/orders?email=` - list orders (filter by email)
- `POST /api/newsletter` - subscribe `{ "email" }`

## Notes

- Cart identity is stored in an HttpOnly cookie (`freshmart_cart`).
- Data is persisted to `data/db.json` on disk (simple file-based store for local/demo use).
- If Node.js is not installed, install it from https://nodejs.org/ and rerun `npm start`.
