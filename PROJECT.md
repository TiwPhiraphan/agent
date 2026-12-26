# PROJECT.md — Mysave Express Agent Portal

> **Living Reference Policy**
> - Refer to this file before starting any task to locate relevant modules, routes, types, database tables, and conventions.
> - **After completing every task**, update this file with any newly implemented, modified, or removed features, routes, database objects, and their corresponding file paths.

---

## 1. Project Overview

**Mysave Express Agent Portal** (`agent`) is a full-stack parcel shop management web application built for a Thai shipping/logistics agent (Malin Thaipost / Mysave Express). It provides an authenticated portal that integrates with the upstream **Mysave Express v2 API** (`https://api.mysave.co/express_v2`) and a **PostgreSQL (Supabase)** database for shop reporting and operations.

### Tech Stack
- **Frontend**: React 19, React Router 8, Tailwind CSS v4 (`@tailwindcss/vite`), Vite 8, TypeScript (`~7.1.2`)
- **Backend / Edge API**: Hono 5 running on Cloudflare Workers (`@cloudflare/vite-plugin`, `cf` CLI)
- **Database**: PostgreSQL (Supabase) queried via `postgres` (`postgresjs`) over Cloudflare **Hyperdrive** (`HYPERDRIVE` binding) with TLS `POSTGRES_URL` fallback
- **Package Manager & Tooling**: Bun (`bun.lock`), `oxlint` (`.oxlintrc.json`), TypeScript project references (`tsconfig.json`)
- **Language / Locale**: Thai (`th-TH`) UI and `Asia/Bangkok` timezone for date/time formatting and reporting

### NPM / Bun Scripts (`package.json`)
- `dev`: `vite` — local dev server with Cloudflare Worker & remote Hyperdrive integration
- `build`: `tsc -b && vite build` — type-checks all TS projects and builds client + worker bundles
- `lint`: `oxlint` — runs linter (React, TypeScript, OXC plugins)
- `preview`: `vite preview` — previews production build
- `deploy`: `cf deploy` — deploys Worker and SPA assets via `cloudflare.config.ts`

---

## 2. Repository Structure

```text
.
├── cloudflare.config.ts       # Cloudflare Worker config, SPA asset routing (/api/* -> Worker), bindings & secrets
├── index.html                 # HTML entry (th-TH, PWA/OG/Twitter metadata, webmanifest, Noto Sans Thai & Plus Jakarta Sans fonts)
├── package.json               # Dependencies & scripts
├── PROJECT.md                 # Living project architecture & feature index (this file)
├── README.md                  # Shipping report & Hyperdrive/POSTGRES_URL setup notes
├── tsconfig.json              # Root TS solution config
├── tsconfig.app.json          # Frontend TS config (src/)
├── tsconfig.node.json         # Vite config TS config (vite.config.ts)
├── tsconfig.worker.json       # Worker TS config (worker/, lib/)
├── vite.config.ts             # Vite plugins: react(), cloudflare(), tailwindcss()
├── .oxlintrc.json             # Oxlint configuration
├── lib/
│   └── session.ts             # Shared HTTP client wrapper (session.init) for browser & Worker
├── public/                    # Static assets (favicon.ico, apple-touch-icon.png, android-chrome-*.png, banner.webp, site.webmanifest, robots.txt)
├── sql/
│   ├── schema.d1.sql          # Cloudflare D1 schema (users, mysave_tokens)
│   └── schema.postgres.sql    # Supabase PostgreSQL schema, RPC (get_shipping_report), Realtime & RLS
├── scripts/
│   └── seed-user.ts           # CLI script to hash password (PBKDF2) & upsert user into D1
├── src/                       # React SPA frontend
│   ├── main.tsx               # React root mount
│   ├── router.tsx             # React Router v8 routes & session auth loaders
│   ├── tailwind.css           # Tailwind v4 @import & @theme tokens
│   ├── assets/
│   │   └── mobile-login.svg   # Login page illustration
│   ├── components/
│   │   ├── create-order/
│   │   │   └── modals.tsx     # Create Order modals (BoxSize, CodItem, Agreement, Recall, OrderDetail)
│   │   ├── QrScannerModal.tsx # Camera QR-only scanner modal (jsQR, TH-prefixed filter)
│   │   └── TopUpModal.tsx     # PromptPay QR wallet top-up & recharge history modal
│   ├── hooks/
│   │   └── useInfo.ts         # React hook wrapping infoStore via useSyncExternalStore
│   ├── layouts/
│   │   └── AppLayout.tsx      # Authenticated shell: collapsible sidebar, header, wallet trigger, <Outlet />
│   ├── lib/
│   │   └── format.ts          # Currency/balance formatting helper (formatBalance)
│   ├── pages/
│   │   ├── CreateOrder.tsx    # /create-order — Multi-catcher order creation, freight comparison & checkout
│   │   ├── DropOff.tsx        # /drop-off — FLASH Drop-Off scanner, staging, pre-pickup, confirm, label print & history
│   │   ├── Home.tsx           # / — Daily & monthly shipping dashboard
│   │   ├── Login.tsx          # /login — Admin sign-in page
│   │   ├── NotFound.tsx       # * — 404 page
│   │   ├── Parcels.tsx        # /parcels — Parcel search, filtering, detail modal, label printing & recall
│   │   ├── Pickup.tsx         # /pickup — Daily pickup analysis, courier notice request & pickup history
│   │   └── Session.tsx        # /session — Authenticated Mysave token viewer, copy & check/refresh trigger
│   └── stores/
│       └── info.ts            # External store for Mysave agent info (/api/mysave/info)
└── worker/                    # Hono Cloudflare Worker API (/api/*)
    ├── index.ts               # Hono app entrypoint mounting /auth, /mysave, /reports
    ├── lib/
    │   ├── mysaveAuth.ts      # Persistent cookie helpers (400-day Max-Age) & D1-backed Mysave token store/refresh
    │   ├── password.ts        # PBKDF2-SHA256 password hashing & constant-time verification
    │   ├── token.ts           # HMAC-SHA256 cookie token sign/verify & constant-time safeEqual
    │   └── withAuth.ts        # Session authentication middleware (D1 user + Mysave token lookup)
    ├── routes/
    │   ├── auth.ts            # /api/auth/* routes (check-session, login, logout)
    │   ├── mysave.ts          # /api/mysave/* proxy routes to Mysave Express v2 API
    │   └── reports.ts         # /api/reports/* PostgreSQL reporting routes
    └── types/
        ├── bindings.ts        # Cloudflare Worker Environment (Bindings & Variables) types
        ├── shipping-report.ts # Shared types for /api/reports/shipping
        └── mysave/            # Request/response type definitions for Mysave API endpoints
            ├── cashcounter-analysis.ts
            ├── create-order.ts
            ├── drop-off.ts
            ├── info.ts
            ├── login.ts
            ├── package-cancel.ts
            ├── package-info.ts
            ├── package-list.ts
            ├── pickup-analysis.ts
            ├── pickup-list.ts
            ├── pickup-notice.ts
            ├── print-label.ts
            ├── print-receipt.ts
            ├── recharge-check.ts
            ├── recharge-list.ts
            └── recharge-qr.ts
```

---

## 3. Environment, Bindings & Configuration

Defined in `cloudflare.config.ts` and typed in `worker/types/bindings.ts`:

| Binding / Env Var | Kind | Purpose |
| --- | --- | --- |
| `DB` | D1 (`agent-db`, `897cdbb3-bcec-4492-a097-76c679aa691a`, `dev.remote: true`) | Portal `users` (PBKDF2 password hashes) and shared `mysave_tokens` |
| `MYSAVE_ACCESS_PHONE` | Secret | Phone number used to log in to Mysave API (`password` = last 6 digits) |
| `SESSION_SECRET` | Secret | HMAC-SHA256 signing key for session cookie tokens |
| `SESSION_NAME` | Text (`session-token`) | HttpOnly cookie name |
| `HYPERDRIVE` | Hyperdrive (`81c8c29e44554f38afc4f7305fa86868`, `dev.remote: true`) | Primary PostgreSQL connection binding |
| `POSTGRES_URL` | Secret | TLS-protected PostgreSQL fallback when Hyperdrive is unavailable |

**Local Development Notes** (from `README.md`):
- Local dev uses the remote Hyperdrive binding and requires `CLOUDFLARE_API_TOKEN` in the shell environment.
- `.dev.vars` holds local secrets when running locally or using `POSTGRES_URL` fallback (gitignored).
- Worker assets config serves the SPA with `notFoundHandling: "single-page-application"` and `runWorkerFirst: ["/api/*"]`.

---

## 4. Architecture & Core Subsystems

### 4.1 HTTP Client (`lib/session.ts`)
- Exports `init` class (default export `{ init }`).
- **Browser mode** (`new session.init()`): sends `credentials: 'include'` for `/api/*` targets.
- **Server/Worker mode** (`new session.init(token)`): attaches `Authorization: <token>` header for upstream `https://...` requests.
- Automatically serializes `GET`/`HEAD` object payloads into query params and JSON-encodes request bodies.
- Normalizes HTTP/network failures into `SessionFailure` (`{ code, msg, data: null }`).

### 4.2 Authentication & Session Management
- **Password Hashing (`worker/lib/password.ts`)**: Hashes and verifies portal user passwords using Web Crypto PBKDF2-SHA256 (100,000 iterations, random 16-byte salt, constant-time comparison).
- **Session Signing (`worker/lib/token.ts`)**: Signs `TokenPayload` (`{ userId, username, created_at }`) as `<base64url(payload)>.<base64url(hmac)>` using Web Crypto HMAC-SHA256. Provides `safeEqual` (SHA-256 + XOR constant-time comparison).
- **D1-Backed Mysave Token & Persistent Session (`worker/lib/mysaveAuth.ts`)**: Sets `HttpOnly`, `SameSite=Lax` (`Secure` on HTTPS) session cookies with `Max-Age` of **400 days** (`SESSION_COOKIE_MAX_AGE = 60 * 60 * 24 * 400`). Stores and shares the single active Mysave token per `MYSAVE_ACCESS_PHONE` in D1 (`mysave_tokens` table) so multiple portal sessions do not overwrite each other's Mysave token. `refreshMysaveToken` coalesces concurrent refresh calls per isolate and upserts the new token to D1.
- **Automatic Upstream Token Refresh (`worker/routes/mysave.ts`)**: `fetchMysave` (and `/recharge-qr`) automatically catches `401` responses from the Mysave API, refreshes the shared token in D1 via `refreshMysaveToken`, and retries the request transparently.
- **Middleware (`worker/lib/withAuth.ts`)**: `authenticateSession` reads the `SESSION_NAME` cookie, verifies signature, and checks the user in D1 `users` (`id`, `username`, `is_active = 1`). Default middleware loads the shared Mysave token from D1 (`ensureMysaveToken`) and sets `ctx.set('userId', ...)`, `ctx.set('username', ...)`, `ctx.set('token', ...)`, and `ctx.set('agentId', ...)`.
- **Auth Routes (`worker/routes/auth.ts`)**:
  - `POST /api/auth/login`: Validates `username` & `password` against D1 `users` (`password_hash`), ensures a shared Mysave token exists in D1 `mysave_tokens` (logging in to Mysave only if not already stored), and sets the persistent 400-day session cookie.
  - `POST /api/auth/check-session`: Validates current cookie and D1 user via `authenticateSession`.
  - `GET /api/auth/mysave-token`: Requires an active portal session (`authenticateSession`) and returns the current shared Mysave `token`, `agentId`, and `updatedAt` from D1.
  - `POST /api/auth/check-token`: Requires an active portal session (`authenticateSession`), probes Mysave (`getAgentInfo`) with the D1 token, and immediately refreshes + updates D1 via `refreshMysaveToken` if Mysave returns `401` (overwritten by the main Mysave system).
  - `POST /api/auth/logout`: Clears session cookie (leaves shared Mysave token in D1 intact for other active sessions).
- **Frontend Route Guards (`src/router.tsx`) & Shell (`src/layouts/AppLayout.tsx`)**:
  - `requireAuthLoader` checks `/api/auth/check-session`; redirects to `/login` and clears `infoStore` if unauthenticated, otherwise pre-fetches `infoStore.fetch()`.
  - `guestOnlyLoader` redirects authenticated users from `/login` to `/`.
  - `AppLayout` only auto-logs out on `401`/`403` auth errors (preserving the session and showing a retry UI on transient errors).

### 4.3 Agent Info Store (`src/stores/info.ts`, `src/hooks/useInfo.ts`)
- External store subscribing via React `useSyncExternalStore`.
- Deduplicates concurrent `GET /api/mysave/info` fetches (`inFlightFetch`), caches agent profile (`agentCode`, `agentName`, `customerName`, `balance`, `id`, `mobile`, etc.), and exposes `info`, `loading`, `initialized`, `error`, `errorCode`, `fetchInfo`, `setInfo`, `updateInfo`, `deleteInfo`.

---

## 5. Implemented Features & File Paths

### 5.1 Login & Session Shell
- **Login Page (`/login`)**: Username/password form with password visibility toggle, client validation, loading spinner, and error alert.
  - Files: `src/pages/Login.tsx`, `src/assets/mobile-login.svg`, `worker/routes/auth.ts`, `worker/types/mysave/login.ts`
- **Authenticated Layout Shell (`/`)**: Responsive sidebar (collapsible on desktop, drawer with Escape/backdrop close on mobile), active route title header, shop `agentCode` badge, wallet balance button, and logout action. Auto-redirects to `/login` on auth failure.
  - Files: `src/layouts/AppLayout.tsx`, `src/router.tsx`, `src/lib/format.ts`, `src/pages/NotFound.tsx`

### 5.2 Wallet Top-Up Modal (`TopUpModal`)
- Triggered from the wallet balance pill in `AppLayout`.
- **Features**:
  - Preset amounts (`100`, `500`, `1,000`, `5,000`) and custom amount input (minimum `5` THB).
  - Generates PromptPay QR image streamed from Mysave (`GET /api/mysave/recharge-qr`).
  - 60-second QR expiration countdown timer, automatic payment polling every 4 seconds (`GET /api/mysave/recharge-check`), manual payment check, and automatic `infoStore` balance + history refresh upon payment success.
  - Paginated recharge history list (`POST /api/mysave/recharge-list`, 5 items/page) with status badges (`สำเร็จ`, `รอชำระ`, `ไม่สำเร็จ`).
- **Files**: `src/components/TopUpModal.tsx`, `worker/routes/mysave.ts`, `worker/types/mysave/recharge-qr.ts`, `worker/types/mysave/recharge-check.ts`, `worker/types/mysave/recharge-list.ts`

### 5.3 Home Dashboard (`/`)
- Displays shop header, refresh control, loading skeleton (`ReportSkeleton`), and error retry state.
- **KPI Summary Cards**: "วันนี้" (today, dark teal card) and "เดือนนี้" (current month, light card) showing parcel count, receipt revenue (`฿`), receipt count, and percentage comparison vs. previous day / month-to-date.
- **Carrier Breakdown**: Daily and monthly parcel quantities for `FLASH`, `KEX`, and `THAIPOST`.
- **In-Shop Parcels (Next-Day Pickup)**: Fetches `POST /api/mysave/package-counts` (`pkgStatus: '12'`, last 30 days in `Asia/Bangkok`) to show parcels currently at the branch awaiting courier pickup by carrier (`THAIPOST`, `FLASH`, `KEX`, `MYSAVEFRUIT`).
- **Payment Mix**: Monthly receipt counts and revenue by `CASH`, `PROMPTPAY`, and `SPLIT`.
- **Monthly Daily Bar Chart**: Daily parcel counts across the month with hover tooltips.
- **Files**: `src/pages/Home.tsx`, `worker/routes/reports.ts` (`GET /api/reports/shipping`), `worker/types/shipping-report.ts`, `sql/schema.postgres.sql` (`get_shipping_report`)

### 5.4 Parcels Management (`/parcels`)
- **Search & Filters**: Tracking number (`expressPkgNum`), sender phone/name, receiver phone/name, carrier (`FLASH`, `KEX`, `THAIPOST`), order status (`0`, `1`, `2`, `5`, `7`, `8`, `9`, `11`, `12`), page size (`10`, `30`, `50`, `100`), and custom dual-month Thai `DateRangePicker` (defaults to last 30 days in Bangkok time).
- **Table & Responsive Cards**:
  - Desktop table with horizontally scrollable columns and a pinned right-side action column (`ResizeObserver` syncs row heights).
  - Mobile card list below `sm` breakpoint.
- **Row Actions & Modals**:
  - External tracking link (`https://thaipost.maskflow.online/tracking/fle/<trackingNumber>`) and clipboard copy button.
  - **Single-Parcel Print Label**: Calls `POST /api/mysave/print-label` with `[parcel.carRow]` (with fallback to `pkgPath` if present) and opens the printable waybill URL in a new tab.
  - **Single-Parcel Print Receipt**: Calls `POST /api/mysave/print-receipt` with `{ cashCounterId: parcel.batchNum }` (with fallback to `receiptPath` if present) and opens the printable receipt URL in a new tab.
  - **Batch Waybill Printing**: Checkbox selection of printable records (`carRow`) with floating action bar calling `POST /api/mysave/print-label` and opening the combined PDF/URL.
  - **Parcel Detail Modal**: Full shipment metadata, dimensions/weight, sender/receiver & actual sender info, fee breakdown (`billFee`, `payFee`, COD, fuel/remote/insurance/speed fees), and timestamps.
  - **Parcel Recall / Cancel Modal**: Available when `pkgStatus === 12 && canCancel`; requires selecting one of `PACKAGE_CANCEL_REASONS` and submits `POST /api/mysave/package-cancel`.
- **Pagination**: Previous/Next buttons and direct page-number jump form.
- **Files**: `src/pages/Parcels.tsx`, `worker/routes/mysave.ts`, `worker/types/mysave/package-list.ts`, `worker/types/mysave/package-cancel.ts`, `worker/types/mysave/print-label.ts`, `worker/types/mysave/print-receipt.ts`

### 5.5 Pickup Management (`/pickup`)
- **Daily Pickup Analysis**: Date picker + carrier cards (`POST /api/mysave/pickup-analysis`) showing horizontal carrier logos, parcel counts, printed counts, branch contact info, and `isNotice` status, with one-click **"แจ้งเข้ารับ FLASH"** pre-filling the notice modal (only `FLASH` supports pickup notice).
- **Notice Courier Modal**: Submits `POST /api/mysave/pickup-notice` restricted to `FLASH` (`expressCode: "FLASH"`), with estimated parcel count, remark presets, optional staff ID (with quick-pick suggestions from recent pickup history), and editable sender address pre-filled from `useInfo()`.
- **Pickup History & Detail Modal**: Filterable (`expressCode`, optional start/end dates, page size) and paginated list (`POST /api/mysave/pickup-list`) across desktop table and mobile cards, plus a detail modal showing ticket info, courier staff contact, parcel tracking numbers (`expressPkgNumList`), and Excel export links (`excelUrl`).
- **Files**: `src/pages/Pickup.tsx`, `worker/routes/mysave.ts`, `worker/types/mysave/pickup-analysis.ts`, `worker/types/mysave/pickup-list.ts`, `worker/types/mysave/pickup-notice.ts`

### 5.6 Drop-Off Management (`/drop-off`)
- **Scanner & Staging Zone**: Auto-focused tracking number input with Enter/paste batch ingestion, `QrScannerModal` (`jsQR`, QR-only, `TH`-prefixed filter), removable staging chips, and **"ตรวจสอบทั้งหมด (n)"** (`POST /api/mysave/drop-off/unpick-list`).
- **4 Sub-tabs**:
  1. **พัสดุที่ต้องดำเนินการ**: Displays sender phone/name, platform (`clientName`), tracking number, weight/dimensions, single **Pre Pickup** and batch **Pre Pickup หลายรายการ** (`POST /api/mysave/drop-off/pickup`, `isPrePickUp: true, pickUpWay: 1`).
  2. **พัสดุที่รอยืนยัน**: Fetches pre-picked items (`POST /api/mysave/drop-off/pre-pick-list`) with single and **ยืนยันพัสดุทั้งหมด** (`POST /api/mysave/drop-off/pickup`, `isPrePickUp: false, pickUpWay: 0`).
  3. **พัสดุที่จุดบริการรับแล้ว** (`pkgStatus: 2`): Paginated table & mobile cards (`POST /api/mysave/drop-off/list`) with checkboxes, batch **พิมพ์ใบปะหน้าเป็นชุด** & single label print (`POST /api/mysave/drop-off/print`), and detail modal.
  4. **พัสดุที่คูเรียร์รับแล้ว** (`pkgStatus: 4`): Filterable table (`pno`, `srcName`, `dstName`, date range, `pageSize`) ordered by tracking number, date, platform, sender phone, sender, receiver, product category, and icon-only detail action.
- **Files**: `src/pages/DropOff.tsx`, `src/components/QrScannerModal.tsx`, `worker/routes/mysave.ts`, `worker/types/mysave/drop-off.ts`

### 5.7 Create Order & Catcher (`/create-order`)
- **Multi-Catcher Management**: Create and switch between customer bills (`cashCounterId`, persisted in `localStorage`), lock editing once checked out (`payStatus === 2`), and sync live order lists & pricing.
- **STEP 1 ผู้ส่ง (Sender)**: Mobile search dropdown (`POST /api/mysave/address-search` type `0` + `GET /api/mysave/user-cert-list`), region search (`GET /api/mysave/region-search`), ID card input, persistent across orders until a new catcher is added, and auto-synced to catcher via `POST /api/mysave/cashcounter/update-sender`.
- **STEP 2 ผู้รับ (Receiver)**: Mobile search dropdown (`POST /api/mysave/address-search` type `1`), region search, `ผู้รับคนเดียวกัน` lock toggle, and `ล้างข้อมูลผู้รับ` button.
- **STEP 3 พัสดุ (Parcel)**: Product category (`GET /api/mysave/article-category`), dimensions with `BoxSizeModal` (`POST /api/mysave/express-size/list`), 3-decimal weight, COD with required `CodItemModal` & `GET /api/mysave/cod-info`, parcel remarks, insurance value toggle, required condition confirmation, and optional SPEED service with required terms acceptance.
- **STEP 4 คำนวณราคา**: `POST /api/mysave/freight/query` with configurable column visibility (carrier, price, cost, profit, duration, terms) and double-click (or button) to add/update order in catcher (`POST /api/mysave/cashcounter/save-pkg`).
- **Catcher Table & Checkout**: Displays carrier, tracking number, price, payment/print status, weight/dimensions, receiver info, and row actions (unpaid: single pay, edit, delete via `POST /api/mysave/cashcounter/delete-order`; paid: print label via `POST /api/mysave/cashcounter/print-label-by-pno`, detail modal via `GET /api/mysave/package-info`, recall via `POST /api/mysave/package-cancel`). Footer supports `ราคารวม`, `ชำระเงิน` (`POST /api/mysave/cashcounter/checkout`), `พิมพ์ใบเสร็จ` (`POST /api/mysave/print-receipt`), and `พิมพ์ใบปะหน้า (รวมทั้งหมด)` (`POST /api/mysave/cashcounter/print-waybill`).
- **Files**: `src/pages/CreateOrder.tsx`, `src/components/create-order/modals.tsx`, `worker/routes/mysave.ts`, `worker/types/mysave/create-order.ts`

---

## 6. Worker API Endpoints (`/api/*`)

All endpoints except `/api/auth/login`, `/api/auth/logout`, and `/api/auth/check-session` require a valid session cookie enforced by `worker/lib/withAuth.ts`.

| Method | Path | Handler File | Upstream / DB Target |
| --- | --- | --- | --- |
| `POST` | `/api/auth/check-session` | `worker/routes/auth.ts` | Cookie HMAC verification |
| `POST` | `/api/auth/login` | `worker/routes/auth.ts` | `POST .../agent/login` |
| `POST` | `/api/auth/logout` | `worker/routes/auth.ts` | Clears session cookie |
| `GET` | `/api/mysave/info` | `worker/routes/mysave.ts` | `GET .../agent/getAgentInfo` |
| `POST` | `/api/mysave/package-list` | `worker/routes/mysave.ts` | `POST .../pkgInfo/queryListWithoutNoPay` |
| `POST` | `/api/mysave/package-cancel` | `worker/routes/mysave.ts` | `POST .../express/cancelExpressPkg` |
| `POST` | `/api/mysave/print-label` | `worker/routes/mysave.ts` | `POST .../express/printPkgWayBill/V2` |
| `POST` | `/api/mysave/print-receipt` | `worker/routes/mysave.ts` | `POST .../cashcounter/printReceipt` |
| `POST` | `/api/mysave/pickup-analysis` | `worker/routes/mysave.ts` | `POST .../pkgInfo/queryDayAnalysisList` |
| `POST` | `/api/mysave/pickup-list` | `worker/routes/mysave.ts` | `POST .../pickupInformation/queryPickupAnalysis` |
| `POST` | `/api/mysave/pickup-notice` | `worker/routes/mysave.ts` | `POST .../express/noticeCourierV2` |
| `POST` | `/api/mysave/recharge-list` | `worker/routes/mysave.ts` | `POST .../agentBillRecharge/rechargeList` |
| `POST` | `/api/mysave/drop-off/unpick-list` | `worker/routes/mysave.ts` | `POST .../dropOff/flash/queryUnPickPkgList` |
| `POST` | `/api/mysave/drop-off/pre-pick-list` | `worker/routes/mysave.ts` | `POST .../dropOff/flash/queryPrePickPkgList` |
| `POST` | `/api/mysave/drop-off/pickup` | `worker/routes/mysave.ts` | `POST .../dropOff/flash/pickUpOrders` |
| `POST` | `/api/mysave/drop-off/list` | `worker/routes/mysave.ts` | `POST .../dropOff/queryDropOffList` |
| `POST` | `/api/mysave/drop-off/print` | `worker/routes/mysave.ts` | `POST .../dropOff/printDropOffOrder` |
| `GET` | `/api/mysave/recharge-qr` | `worker/routes/mysave.ts` | `GET .../agentBillRecharge/recharge` (binary image) |
| `GET` | `/api/mysave/recharge-check` | `worker/routes/mysave.ts` | `GET .../agentBillRecharge/gbpay/queryPaymentResult` |
| `GET` | `/api/mysave/user-cert-list` | `worker/routes/mysave.ts` | `GET .../user/cert/getUserCertList` |
| `GET` | `/api/mysave/user-cert` | `worker/routes/mysave.ts` | `GET .../user/cert/getUserCert` |
| `POST` | `/api/mysave/address-search` | `worker/routes/mysave.ts` | `POST .../agentUserAddress/v2/recv_send_address` |
| `GET` | `/api/mysave/region-search` | `worker/routes/mysave.ts` | `GET .../regin/getReginListByKeyWords` |
| `GET` | `/api/mysave/article-category` | `worker/routes/mysave.ts` | `GET .../regin/getArticleCategory` |
| `POST` | `/api/mysave/express-size/list` | `worker/routes/mysave.ts` | `POST .../agentExpressSize/getList` |
| `GET` | `/api/mysave/cod-info` | `worker/routes/mysave.ts` | `GET .../user/cert/getCodInfoByMobileAndExpressCode` |
| `POST` | `/api/mysave/freight/query` | `worker/routes/mysave.ts` | `POST .../agentFreightDiscount/queryAgentFreightList` |
| `POST` | `/api/mysave/cashcounter/list` | `worker/routes/mysave.ts` | `POST .../cashcounter/getMoreCashCounter` |
| `POST` | `/api/mysave/cashcounter/add` | `worker/routes/mysave.ts` | `POST .../cashcounter/addCashCounter` |
| `POST` | `/api/mysave/cashcounter/update-sender` | `worker/routes/mysave.ts` | `POST .../cashcounter/updateAgentCounterSender` |
| `POST` | `/api/mysave/cashcounter/save-pkg` | `worker/routes/mysave.ts` | `POST .../cashcounter/saveOrUpdatePkgInfo` |
| `POST` | `/api/mysave/cashcounter/order-list` | `worker/routes/mysave.ts` | `POST .../cashcounter/getCashCounterOrderList` |
| `GET` | `/api/mysave/cashcounter/detail` | `worker/routes/mysave.ts` | `GET .../cashcounter/getCounterDetail` |
| `POST` | `/api/mysave/cashcounter/query-price` | `worker/routes/mysave.ts` | `POST .../cashcounter/queryCounterPrice` |
| `POST` | `/api/mysave/cashcounter/delete-order` | `worker/routes/mysave.ts` | `POST .../cashcounter/deleteOrder` |
| `POST` | `/api/mysave/cashcounter/checkout` | `worker/routes/mysave.ts` | `POST .../cashcounter/createParcelAndPayOrder` |
| `POST` | `/api/mysave/cashcounter/print-waybill` | `worker/routes/mysave.ts` | `POST .../cashcounter/printPkgWayBill` |
| `POST` | `/api/mysave/cashcounter/print-label-by-pno` | `worker/routes/mysave.ts` | `POST .../express/printPkgWayBillByPno/V2` |
| `GET` | `/api/mysave/package-info` | `worker/routes/mysave.ts` | `GET .../agentBillPkg/getByPkgNum` |
| `GET` | `/api/reports/shipping` | `worker/routes/reports.ts` | PostgreSQL `get_shipping_report('day' \| 'month', date)` via `HYPERDRIVE` with auto-fallback to `POSTGRES_URL` (TLS) |

---

## 7. Database Schema (`sql/schema.postgres.sql`)

Supabase PostgreSQL schema v2 (UTC `timestamptz` stored, queried in `Asia/Bangkok`). RLS is enabled on all tables (server connects as privileged Postgres role); `supabase_realtime` publication + `REPLICA IDENTITY FULL` are enabled on `receipt`, `expenses`, `cash_balance`, `items`, `supply_items`, and `mysave_recharges`.

### Tables
1. `cash_balance` — Shop cash drawer balance (singleton row `id = 1`)
2. `expenses` — Shop operating expenses, inventory purchases, post settlements (`CASH` / `PROMPTPAY`)
3. `receipt` — POS receipts (`receipt_id`, optional unique `task_id`, sender info, `total_parcel`, `CASH`/`PROMPTPAY`/`SPLIT`)
4. `receipt_daily_counters` — Daily sequential counter (`YYYYMMDD`, `1..9999`) for receipt IDs
5. `items` — Receipt line items (`SHIPPING`, `OTHER`, `DISCOUNT`), `tracking_number`, generated `total_price` / `total_cost`, and `cost_source` snapshot
6. `mysave_parcel_costs` — Cached `bill_fee` / `pay_fee` / status per `express_pkg_num`
7. `supply_items` — Packaging/supply inventory items and low-stock thresholds
8. `product_catalog` — POS sellable items linked to `supply_items` (`units_consumed`)
9. `supply_purchases` — Supplier/Shopee purchase headers
10. `supply_lots` — FIFO inventory lots (`remaining_qty`, `unit_cost`)
11. `item_lot_allocations` — Links sold `items` to `supply_lots` for FIFO cost & cancellation restore
12. `supply_movements` — Inventory audit log (`PURCHASE`, `SALE`, `SALE_CANCEL`, `SHOP_USE`, `ADJUST`)
13. `tracking_share` — Public tracking share links (`hash`, `tracking_numbers` JSONB, cached payloads, expiry)
14. `mysave_recharges` — Logged wallet top-ups (`OWNER_TRANSFER`, `SHOP_CASH`, `SHOP_PROMPTPAY`)

### Database Functions (RPC)
- `get_shipping_report(p_period TEXT, p_date DATE) RETURNS JSONB`: Aggregates `receipt` and `items` in `Asia/Bangkok` time for `'day'` or `'month'`, returning `summary`, `previous`, `comparison`, `series` (hourly for day, daily for month), `carrierSummary` (`FLASH`, `KEX`, `THAIPOST`), and `paymentMix`. Granted only to `service_role`.

---

## 8. Styling & UI Conventions

- **Tailwind Theme (`src/tailwind.css`)**:
  - Font stack: `"Plus Jakarta Sans", "Noto Sans Thai", ui-sans-serif, system-ui, sans-serif`
  - Brand/Indigo tokens: `--color-brand-400..900`, `--color-surface-input` (`#f3f5fa`), `--color-surface-app` (`#f4f6fb`), `--color-canvas-*`, `--shadow-glass`, `--shadow-cta`, `--shadow-sheet` (used primarily in Login, AppLayout header wallet button, and TopUpModal).
  - Teal Dashboard Palette (used across `AppLayout` sidebar, `Home.tsx`, `Parcels.tsx`): dark `#183C43`, primary `#168579`, hover/active `#126E65`, soft tint `#E5F3F0` / `#F4F8F7`, border `#DCE9E7`.
- **Tabular Numbers**: Use `tabular-nums` for balances, phone numbers, dates, counts, and currency figures.
