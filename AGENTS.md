# Repository Guidelines

## Stack

ShopLedger runs on Node.js with Express 4, `body-parser`, and CommonJS modules. The browser UI uses plain HTML, CSS, and JavaScript. The app persists data in a JSON file.

## Module Map

- `server.js` serves the UI in `public/`, mounts the API routers, and serves printable invoices.
- `routes/` handles products, orders, customers, and reports.
- `lib/` contains order, inventory, pricing, coupon, tax, khata ledger, invoice, reporting, date, and storage logic.
- `config.js` holds shop settings, GST rates, and coupon definitions. `lib/store.js` reads and writes `data/db.json`.

## Commands

- `npm ci` installs the dependencies pinned in `package-lock.json`.
- `npm start` starts the app on port 3000 by default. Set `PORT` to use another port.
- `node --check routes/orders.js` checks a JavaScript file's syntax without running it.
- `npm test` is a placeholder that exits with an error. There are no build or lint scripts.

## Contribution Rules

- Write characterization tests that capture existing behavior before changing it.
- Change only the module the ticket is about.
- Tests must never read or write `data/db.json`. Use in-memory test data or temporary fixtures.
- Add no dependencies.
