# Product Requirements Document (PRD)
## Lightweight QR Menu & Billing System for South Indian Restaurants

**Version:** 1.0 (MVP)  
**Target Users:** Small-scale South Indian Restaurants (Darshinis, Udupi Hotels, Tiffin Centers, Messes, Biryani Joints)  
**Deployment Model:** Isolated 1-Repo + 1-Firebase Project per Restaurant (cloned from a Master GitHub Template Repository)

---

## 1. Product Vision & Goals
Deliver an ultra-lightweight, near-zero-maintenance web application that lets small South Indian restaurants launch a fast digital QR menu and simple daily billing system at **$0/month** (or negligible free-tier usage), with **under 5 minutes of onboarding effort**.

### Key Principles
- **Zero Server Maintenance:** Static hosting on GitHub Pages + serverless Firebase backend.
- **No Build Tooling:** Plain HTML, CSS, and Vanilla JavaScript (ES Modules via CDN). No `npm`, no Webpack/Vite, no dependency breakage over time.
- **Owner Isolation:** Each restaurant owns its own GitHub account and Firebase project, ensuring completely isolated free-tier quotas and data ownership.
- **Effortless Onboarding:** Pre-bundled South Indian `.webp` starter photos + conditional LLM JSON bulk import when setting up a blank menu.

---

## 2. User Roles & Authentication

| Role | Access Method | Capabilities |
| :--- | :--- | :--- |
| **Customer** | Public URL / QR Code (No Login) | View-only access to menu, category filtering, local keyword search, Veg/Non-Veg/Egg filtering. |
| **Restaurant Staff** | 6-Digit Daily Rotating Code (backed by Firebase Anonymous Auth + Firestore Rule validation) | Create customer bills/orders, print bills/KOT, view today's bills & sales summary. **Cannot** edit menu, prices, Sold Out status, or staff codes. |
| **Restaurant Owner (Admin)** | Google (Gmail) Sign-In via Firebase Auth | Full access: all Staff capabilities + Add/Edit/Delete menu items & prices, **1-tap Sold Out toggle**, upload custom dish photos, initial Bulk JSON Import, generate/rotate today's 6-digit Staff Code, view historical sales. |

### Zero-Backend 6-Digit Daily Staff Code Mechanism
Because there is no backend server:
1. Only the **Owner** (logged in via verified Gmail) can read/write `/private/staffAccess` (`{ code: "482910", expiresAt: <End-of-Day Timestamp> }`).
2. Each morning (or anytime), the Owner generates/views today's **6-digit code** inside `admin.html` and shares it with staff.
3. Staff open `admin.html`, select **"Staff Login"**, and enter today's 6-digit code.
4. The app signs the device in silently via `signInAnonymously()` and writes `/staff_sessions/{uid}` with the entered 6-digit code.
5. Firestore Security Rules validate that `submittedCode == private/staffAccess.code` AND `private/staffAccess.expiresAt > request.time`.
6. At midnight (or immediately when the Owner clicks **"Rotate Code"**), all previous staff sessions automatically expire at the database level.

---

## 3. Functional Requirements

### 3.1 Customer App (`index.html`) — Public View-Only Menu
1. **Menu Display:**
   - Restaurant name, optional tagline/timings header.
   - Horizontal scrollable **Category Tabs** (e.g., *Tiffin, Dosas, Meals, Biryani, Beverages*).
   - **Diet Filter Chips:** All | 🟢 Veg | 🔴 Non-Veg | 🟡 Egg.
   - **Instant Search Bar:** Client-side JavaScript search across dish names/descriptions (**0 extra Firestore reads**).
2. **Dish Cards / Rows:**
   - Displays Veg/Non-Veg/Egg indicator, dish name, price (`₹`), optional short description.
   - **Optional Photos:**
     - If `image` is present: renders crisp thumbnail with native `loading="lazy"`.
     - If `image` is `null`: renders a clean, compact text-only row (ideal for 25+ dosa varieties).
   - **Sold Out State:** Items with `available: false` show a clear `"Sold Out"` badge and muted styling.
3. **Performance:**
   - Fetches entire menu in **1 Firestore read** (`config/menu`).
   - Targets `< 1.5s` initial load on 4G mobile networks.

### 3.2 Owner & Staff Portal (`admin.html`)

#### A. Login & Role View
- **Owner Login:** `"Sign in with Google"` button (`GoogleAuthProvider`).
- **Staff Login:** `"Enter 6-Digit Daily Staff Code"` input. When logged in as Staff, all Menu Editing, Sold Out toggles, Bulk Import, and Passcode Manager tabs are hidden and blocked at the database level.

#### B. Initial Onboarding — Conditional Bulk JSON Import *(Owner Only)*
- **Trigger:** Automatically displayed (or highlighted via a setup banner) **only when `config/menu` does not exist yet or `items.length === 0`** (kept tucked away under Advanced Settings once a menu is live).
- **Flow:**
  1. Snap photo of physical menu → generate JSON via ChatGPT/Gemini/Claude (which auto-maps common dishes to `/assets/stock/*.webp`).
  2. Paste JSON into the Bulk Import box → click **"Validate & Publish Menu"**.
  3. App validates JSON structure (`categories`, `items`, numeric `price`, valid `vegType`) and writes `config/menu` in 1 Firestore `setDoc()` call.

#### C. Menu Management *(Owner Only)*
- **1-Tap Sold Out Toggle:** Quick switch beside every dish to mark `available: true/false`.
- **Add / Edit / Delete Item by Category:**
  - Fields: `name`, `category`, `price (₹)`, `vegType`, `description`, `available`.
  - **Image Picker (3 options per dish):**
    1. **Choose from Starter Pack:** Modal gallery searching `/assets/stock/` (~40 pre-bundled South Indian `.webp` photos).
    2. **Upload Custom Phone Photo:** Picks file from camera/gallery → client-side `<canvas>` resizes to max `500px` wide `.webp` (~30–40 KB) → uploads to **Firebase Storage** (`menu/{itemId}.webp`) with `cacheControl: "public, max-age=604800"` → saves `getDownloadURL()` into `config/menu`.
    3. **No Photo (`null`):** Compact text-only menu row.

#### D. Quick Billing & Daily Sales Summary *(Owner & Staff)*
- **Quick Bill Builder:**
  - Tap available menu items (with `+` / `-` quantity controls) + optional table number / `"Parcel"` toggle.
  - Auto-calculates item subtotals and total (`₹`).
  - Saves bill to `orders/{orderId}` (`addDoc()`).
- **Browser Print Bill / KOT:**
  - Formatted CSS `@media print` receipt layout (works with standard printers or Bluetooth thermal receipt printers via browser print).
- **Today's Sales Summary:**
  - Queries today's orders (`createdAt >= startOfToday`) to display **Total Orders Today** and **Total Revenue (₹)** + list of today's bills with a re-print button.

#### E. Staff 6-Digit Code Manager *(Owner Only)*
- Displays current 6-digit Staff Code, expiry time, and a **"Generate New 6-Digit Code"** button.

---

## 4. Technical Architecture & Repository Structure

Each restaurant uses a repository created from one **Master Template Repo**:

```text
restaurant-template/
├── index.html                  # Public Customer Menu (Read-Only)
├── admin.html                  # Owner & Staff Portal
├── css/
│   └── styles.css              # Mobile-first CSS + @media print receipt styles
├── js/
│   ├── firebase-config.js      # Restaurant-specific Firebase config + Owner Gmail
│   ├── menu-app.js             # Customer menu rendering, filtering, lazy images
│   ├── admin-auth.js           # Gmail Auth + 6-Digit Staff Code session logic
│   ├── admin-menu.js           # Owner-only Menu CRUD, Starter Gallery, Canvas WebP uploader, Conditional Bulk Import
│   └── admin-billing.js        # Quick Bill builder, Print Receipt, Today's Sales Summary
├── assets/
│   └── stock/                  # ~40 compressed South Indian .webp images (~25-35 KB each)
│       ├── idli.webp
│       ├── masala-dosa.webp
│       ├── vada.webp
│       └── ...
├── firestore.rules             # Database security rules
├── storage.rules               # Firebase Storage security rules
└── PRD.md                      # This document
```

---

## 5. Firestore & Storage Data Schema

### 5.1 `config/menu` (Single Document)
```json
{
  "restaurantName": "Sri Udupi Sagar",
  "currency": "₹",
  "updatedAt": "2025-05-01T09:00:00Z",
  "categories": ["Tiffin", "Dosas", "Meals & Rice", "Beverages"],
  "items": [
    {
      "id": "item_001",
      "name": "Ghee Masala Dosa",
      "description": "Crispy dosa roasted in pure ghee with potato masala",
      "category": "Dosas",
      "price": 85,
      "vegType": "veg",
      "available": true,
      "image": "./assets/stock/masala-dosa.webp"
    }
  ]
}
```

### 5.2 `orders/{orderId}` (Collection)
```json
{
  "billNumber": 102,
  "orderType": "Dine-In",
  "table": "Table 3",
  "items": [
    { "id": "item_001", "name": "Ghee Masala Dosa", "price": 85, "qty": 2 }
  ],
  "total": 170,
  "createdBy": "staff_uid_or_owner_uid",
  "createdAt": "ServerTimestamp"
}
```

### 5.3 `private/staffAccess` (Single Document — Owner Read/Write Only)
```json
{
  "code": "482910",
  "expiresAt": "FirestoreTimestamp(EndOfToday)"
}
```

### 5.4 `staff_sessions/{uid}` (Active Staff Devices)
```json
{
  "code": "482910",
  "createdAt": "ServerTimestamp"
}
```

---

## 6. Security Rules

### 6.1 `firestore.rules`
```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    function isOwner() {
      return request.auth != null
        && request.auth.token.email == "REPLACE_WITH_OWNER_GMAIL@gmail.com"
        && request.auth.token.email_verified == true;
    }

    function staffAccess() {
      return get(/databases/$(database)/documents/private/staffAccess).data;
    }

    function isValidStaff() {
      let sessionPath = /databases/$(database)/documents/staff_sessions/$(request.auth.uid);
      return request.auth != null
        && exists(sessionPath)
        && get(sessionPath).data.code == staffAccess().code
        && staffAccess().expiresAt > request.time;
    }

    // Public Menu: Everyone reads; STRICTLY Owner-only for all writes (including Sold Out)
    match /config/menu {
      allow read: if true;
      allow write: if isOwner();
    }

    // Orders / Bills: Owner has full access; Valid Staff can read & create bills
    match /orders/{orderId} {
      allow read, create: if isOwner() || isValidStaff();
      allow update, delete: if isOwner();
    }

    // Staff 6-Digit Daily Code: Strictly Owner only
    match /private/staffAccess {
      allow read, write: if isOwner();
    }

    // Staff Session Registration: Device must submit matching active 6-digit code
    match /staff_sessions/{uid} {
      allow read: if isOwner() || (request.auth != null && request.auth.uid == uid);
      allow create, update: if request.auth != null
        && request.auth.uid == uid
        && request.resource.data.code == staffAccess().code
        && staffAccess().expiresAt > request.time;
      allow delete: if isOwner();
    }

    match /{document=**} {
      allow read, write: if false;
    }
  }
}
```

### 6.2 `storage.rules`
```javascript
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    match /menu/{allPaths=**} {
      allow read: if true;
      allow write: if request.auth != null
        && request.auth.token.email == "REPLACE_WITH_OWNER_GMAIL@gmail.com"
        && request.auth.token.email_verified == true
        && request.resource.size < 1 * 1024 * 1024; // Hard cap 1 MB per compressed image
    }
  }
}
```

---

## 7. Non-Functional Requirements & Quota Limits (Per Restaurant)

| Resource | Free Tier Allowance | Expected Usage (100-item menu, 500 customers/day) | Safety Margin |
| :--- | :--- | :--- | :--- |
| **Firestore Reads** | 50,000 / day | ~1,000 customer reads + ~200 admin reads | ~97% unused |
| **Firestore Writes** | 20,000 / day | ~200–500 bills/day + occasional menu edits | ~97% unused |
| **Firestore Egress** | 10 GiB / month | ~20 KB menu × 30k fetches = ~600 MB/month | ~94% unused |
| **GitHub Pages Bandwidth** | 100 GB / month *(soft)* | Stock `.webp` cached by browsers | >95% unused |
| **Firebase Storage** | 5 GB stored / 1 GB/day download *(Blaze no-cost tier, US region recommended)* | ~3.5 MB (if all 100 items had custom compressed photos) | Requires billing card + $1 budget alert |

---

## 8. Restaurant Onboarding SOP (5-Minute Setup)
1. **GitHub:** Click **"Use this template"** into the restaurant's GitHub account → enable **GitHub Pages**.
2. **Firebase:** Create Firebase project → enable **Firestore**, **Auth** (Google + Anonymous), and **Storage** (US region + $1 billing alert).
3. **Config:** Update `js/firebase-config.js`, `firestore.rules`, and `storage.rules` with the restaurant's `firebaseConfig` & Owner Gmail → publish rules + add GitHub Pages domain to Firebase Auth **Authorized Domains**.
4. **Menu Upload:** Snap physical menu → run LLM prompt to produce JSON → log into `admin.html` via Owner Gmail → paste into the **Initial Setup Bulk Import** → click Publish.
5. **Go Live:** Generate printable QR code pointing to `https://<restaurant>.github.io/`.

---

## 9. Roadmap (Out of Scope for v1)

### Phase 2 (Planned / On Request)
- **Customer Self-Ordering:** Allow customers to place table orders directly from `index.html` (via Anonymous Auth + rate-limiting/App Check).
- **Kitchen Display & Order Status Workflow:** Live status progression (`pending` → `preparing` → `served` → `paid`) across kitchen & cashier tablets via `onSnapshot()`.
- **Multi-Language Support:** Regional South Indian language toggles (Kannada, Tamil, Telugu, Malayalam) for menu item names.
- **GST / Tax & Discount Configuration:** Configurable CGST/SGST line items on printed bills.