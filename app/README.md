# The Daily Brew

Café website with an owner dashboard. React + Vite, Node + Express, MongoDB.

## Run it

    npm run setup     # first time only
    npm run dev

- Website: http://localhost:5180
- Owner dashboard: http://localhost:5180/admin
- Owner login: see `server/.env` (created on first start)

The first start downloads MongoDB if needed. Data is stored in `%LOCALAPPDATA%\daily-brew-db`.
To use MongoDB Atlas instead, add `MONGODB_URI=...` to `server/.env`.

## Test

    npm test

## Working now

Menu, cart, ordering (pay at counter), table reservations, owner login.
Dashboard: live orders, revenue and hourly charts, best sellers, inventory,
customers, offers, staff, table QR codes, café name and brand colour.

Offers are managed in the dashboard but not yet applied to the website or prices.
Inventory is updated by hand; orders do not reduce stock.

## Not built yet

Image upload, Razorpay, deployment.
