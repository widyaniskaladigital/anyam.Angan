<div align="center">

# Rangka

**Studio Arsitektur Sistem Bisnis End-to-End · End-to-End Business System Architecture Studio**

Rancang sistem bisnis utuh dari alur proses **BPMN**, skema **DBML/NoSQL**, data uji **SQLite WASM & Mongo**, antarmuka **GrapesJS & Monaco**, hingga **blueprint proyek multi-platform siap pakai** — lengkap dengan **Asisten AI**, **Tour presentasi bersuara (TTS)**, **Mode Gelap**, dan **dwibahasa penuh (ID / EN)**.

Design complete business systems from **BPMN** workflows, **DBML/NoSQL** schemas, live **SQLite WASM & Mongo** mock data, **GrapesJS & Monaco** visual UI, to **production-ready multi-platform blueprints** — with **AI Assistant**, **voiced presentation Tour (TTS)**, **Dark Mode**, and **full bilingual UI (ID / EN)**.

[![React](https://img.shields.io/badge/React-19-2563EB?style=flat-square&logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![License](https://img.shields.io/badge/Bilingual-ID_%7C_EN-10B981?style=flat-square)](#english-documentation)

**[🇮🇩 Dokumentasi Bahasa Indonesia](#-dokumentasi-bahasa-indonesia)** · **[🇬🇧 English Documentation](#-english-documentation)** · **[📸 Galeri Screenshot / Screenshots](#-galeri-screenshot--screenshot-gallery)**

</div>

---

## 📸 Galeri Screenshot · Screenshot Gallery

| Sambutan Awal & Pilih Bahasa · First-Visit Welcome | 1. BPMN Studio (Bahasa Indonesia) |
| :---: | :---: |
| ![Sambutan Awal & Pilihan Bahasa Rangka](./docs/screenshots/01-welcome-modal.png) | ![Studio BPMN Rangka dalam Bahasa Indonesia](./docs/screenshots/02-bpmn-id.png) |
| *Tampil sekali saja saat kunjungan pertama untuk memilih bahasa ID atau EN.* | *Multi-diagram BPMN (hingga 100 diagram enterprise), swimlane, Call Activity, dan Tour TTS.* |

| 2. DBML & Clean ERD (English) | 3. Mock Data & Query Console (ID) |
| :---: | :---: |
| ![DBML Editor and Orthogonal ERD in English](./docs/screenshots/03-dbml-en.png) | ![Mock Data SQL dan NoSQL Studio](./docs/screenshots/04-mock-data-id.png) |
| *Monaco DBML editor paired with orthogonal non-overlapping ERD routing & cardinality badges.* | *Data uji terintegrasi relasi FK, engine SQLite 3 WASM (`sql.js`) & Mongo (`mingo`), serta ekspor.* |

| 4. Visual App & Reusable Components (EN) | 5. Project Blueprint & AI Skills (Dark Mode) |
| :---: | :---: |
| ![Visual App Reusable Components and Design Tokens](./docs/screenshots/05-visual-app-en.png) | ![Project Architect Studio in Dark Mode](./docs/screenshots/06-project-dark.png) |
| *Component docs, design tokens, 8 Frontend Frameworks × 5 CSS stacks, GrapesJS & Monaco.* | *Scoped Web + Mobile + Desktop configs, traceability audit, 23 AI skills & `.zip` blueprint export.* |

<div align="center">

| Tampilan Mobile Responsif · Mobile Responsive (`390×844`) |
| :---: |
| <img src="./docs/screenshots/07-mobile-responsive.png" alt="Rangka Mobile Responsive View" width="300" /> |
| *Navigasi ringkas, pengalih panel Daftar/Kanvas/Properti, dan toolbar bebas overflow.* |

</div>

---

<a id="-dokumentasi-bahasa-indonesia"></a>
## 🇮🇩 Dokumentasi Bahasa Indonesia

### Apa itu Rangka?

**Rangka** adalah ruang kerja arsitektur sistem bisnis end-to-end berbasis web untuk analis sistem, arsitek perangkat lunak, tech lead, dan tim produk. Mulai dari memetakan proses bisnis hingga mengekspor paket blueprint kode lengkap (migrasi, seeder, autentikasi RBAC, komponen reusable, konfigurasi multi-platform, serta koleksi `SKILL.md` untuk agen AI), semuanya terhubung dalam satu proyek yang konsisten.

### Fitur Utama

- **Dwibahasa Penuh (`ID` / `EN`) + Sambutan Awal Sekali Tampil**
  - Saat pertama kali dibuka, modal sambutan menampilkan pilihan **Bahasa Indonesia** dan **English** dengan pratinjau langsung.
  - Pilihan tersimpan di `localStorage` (`rangka_lang_v1` & `rangka_welcome_seen_v1`), sehingga modal sambutan **hanya tampil pada kunjungan pertama** dan tidak mengganggu sesi berikutnya.
  - Tombol switch **`ID` / `EN`** di bilah atas langsung mengubah bahasa seluruh antarmuka, menyinkronkan **Asisten AI** (prompt & instruksi sistem di server), **Cerita Tour AI**, dan tag suara **TTS** (`id-ID` / `en-US`).
- **Alur Kerja 5 Tahap yang Terhubung**
  1. **BPMN** — Multi-diagram (mendukung proyek enterprise 100 diagram lintas 10 domain), swimlane CRUD, komponen reusable & Call Activity dengan penjabaran alur (`Jabarkan`) serta deteksi siklus.
  2. **DBML** — Sinkronisasi otomatis dari BPMN, editor kode Monaco dengan autocomplete, diagram ERD orthogonal bebas bentrok, konversi dua arah SQL (`DBML`) ↔ NoSQL (`JSON` / validator MongoDB), serta objek terprogram (View, Procedure, Trigger).
  3. **Mock Data** — Generator dataset otomatis yang menjaga integritas Foreign Key (1:1, 1:N, N:M), toggle default **SQL / NoSQL**, Query Console live menggunakan **SQLite 3 WASM (`sql.js`)** dan **Mongo Engine (`mingo`)**, konverter query dua arah SQL ↔ MongoDB, serta impor/ekspor SQL/NoSQL/CSV.
  4. **Visual App** — Daftar route halaman, pustaka komponen reusable lengkap dengan dokumentasi & kontrak props, token desain, builder drag-and-drop **GrapesJS**, **Monaco Editor**, dan pilihan kombinasi **8 Frontend Frameworks** (`React + Vite`, `Next.js`, `Vue`, `Nuxt`, `SvelteKit`, `Angular`, `Astro`, `Vanilla`) × **5 CSS Frameworks** (`Tailwind`, `Bootstrap 5`, `Bulma`, `Pico`, `Custom`).
  5. **Proyek (Blueprint)** — Checklist target platform (**Web**, **Mobile**, **Desktop**) dengan scope terisolasi per platform (teknologi base, pola folder, testing, keamanan, cakupan target), **Audit Keterlacakan End-to-End**, bundel **AI Skills (`.ai/skills/**/SKILL.md`)** + `AGENTS.md`, spesifikasi arsitektur `.md`, dan ekspor **Blueprint `.zip` lengkap** (migrasi, rollback, seeder, auth JWT/RBAC, CRUD API, docs, CI/CD, dan Dockerfile).
- **Tour Presentasi Interaktif & TTS**
  - Mode **Fokus Tab** maupun **Tour Utuh** lintas tahap 1–5 yang menjelaskan tujuan dan detail sampai level kolom (PK/FK/tipe data), demo query live, serta navigasi halaman UI otomatis.
  - Mendukung suara gratis bawaan browser (**Chrome Web Speech API**), **Gemini AI TTS**, atau provider **TTS Kustom**.
- **Asisten AI & Provider Terpisah yang Aman**
  - Pengaturan provider **AI Generate** dan **AI TTS** terpisah langsung di panel drawer.
  - API key disimpan aman di sisi server (variabel lingkungan / Secrets) dan tidak pernah dikirim ke browser. Endpoint kustom dilindungi validasi URL anti-SSRF.
- **Dark Mode & Responsif Multi-Perangkat**
  - Pengalih tema **Terang / Gelap** yang mencakup kanvas, editor Monaco, pratinjau komponen, dan drawer AI.
  - Nyaman digunakan di **Mobile** (`390px`), **Laptop** (`1280px`), hingga **Layar Besar** (`1920px+`) berkat pengalih panel khusus layar kecil.

### Menjalankan Secara Lokal

```bash
# 1. Pasang dependensi
npm install

# 2. Salin variabel lingkungan (opsional untuk fitur AI server-side)
cp .env.example .env

# 3. Jalankan mode pengembangan (Express + Vite di port 3000)
npm run dev
```

Buka `http://localhost:3000` di browser Anda.

### Skrip yang Tersedia

| Perintah | Deskripsi |
| --- | --- |
| `npm run dev` | Menjalankan server pengembangan Express + Vite (`tsx server.ts`) pada port `3000`. |
| `npm run build` | Membuild frontend Vite (`dist/`) dan membundle backend Express (`server.js`). |
| `npm run start` | Menjalankan hasil build produksi (`node server.js`). |
| `npm run lint` | Menjalankan pengecekan tipe TypeScript (`tsc --noEmit`). |
| `npx tsx --test src/lib/studioCore.test.ts` | Menjalankan 38 unit test inti (DBML, BPMN, SQLite/Mongo, i18n, scaffold, multi-platform). |

### Variabel Lingkungan (`.env`)

| Variabel | Wajib | Keterangan |
| --- | :---: | --- |
| `GEMINI_API_KEY` | Opsional | Kunci API Gemini di sisi server untuk Asisten AI, Cerita Tour AI, dan Gemini TTS. |
| `OPENAI_API_KEY` | Opsional | Kunci API untuk provider OpenAI-compatible. |
| `OPENAI_API_BASE` | Opsional | Base URL endpoint OpenAI-compatible (mis. `https://api.openai.com/v1`). |
| `OPENAI_MODEL` | Opsional | Model default untuk provider OpenAI-compatible (mis. `gpt-4o-mini`). |
| `CUSTOM_AI_API_KEY` | Opsional | Kunci API endpoint AI Generate kustom yang diatur melalui UI Rangka. |
| `CUSTOM_TTS_API_KEY` | Opsional | Kunci API endpoint AI TTS kustom yang diatur melalui UI Rangka. |
| `APP_URL` | Opsional | URL publik aplikasi saat di-deploy (diisi otomatis pada lingkungan Cloud). |

---

<a id="-english-documentation"></a>
## 🇬🇧 English Documentation

### What is Rangka?

**Rangka** is a web-based, end-to-end business system architecture studio built for system analysts, software architects, tech leads, and product teams. It bridges process modeling and downloadable production code—connecting BPMN workflows, relational/NoSQL schemas, live mock data, reusable visual UI foundations, multi-platform project configurations, and curated AI agent skills inside a single cohesive workspace.

### Key Highlights

- **Full Bilingual Support (`ID` / `EN`) + One-Time Welcome Selector**
  - First-time visitors are greeted with a clean **Welcome & Language Selector** modal to preview and pick **Bahasa Indonesia** or **English**.
  - Selection is persisted in `localStorage` (`rangka_lang_v1` and `rangka_welcome_seen_v1`), ensuring the welcome screen appears **strictly once**.
  - The global **`ID` / `EN`** switch in the header updates interface copy immediately and synchronizes **AI Assistant** prompts/responses (`/api/ai/assist`), **AI Tour storytelling** (`/api/ai/tour-story`), and **TTS voice language tags** (`id-ID` / `en-US`).
- **5-Stage Connected Architecture Pipeline**
  1. **BPMN** — Multi-diagram workflow modeling (includes a 100-diagram enterprise ERP sample across 10 domains), swimlane CRUD, reusable DB actions, Call Activity links, flow expansion, and cycle detection.
  2. **DBML** — One-click BPMN-to-DBML sync, Monaco editor with autocomplete, orthogonal non-overlapping ERD routing, bidirectional SQL (`DBML`) ↔ NoSQL (`JSON` / Mongo validator) switching, plus views, procedures, and triggers.
  3. **Mock Data** — FK-consistent synthetic dataset generation (`1:1`, `1:N`, `N:M`), default **SQL / NoSQL** engine toggle, live **SQLite 3 WASM (`sql.js`)** and **Mongo Engine (`mingo`)** query consoles, two-way SQL ↔ MongoDB query converter, and SQL/NoSQL/CSV import-export.
  4. **Visual App** — Route manager, reusable component foundation with interactive previews and prop contracts, design tokens, **GrapesJS** drag-and-drop builder, **Monaco Editor**, and live switching across **8 Frontend Frameworks** (`React + Vite`, `Next.js`, `Vue`, `Nuxt`, `SvelteKit`, `Angular`, `Astro`, `Vanilla`) × **5 CSS Frameworks** (`Tailwind`, `Bootstrap 5`, `Bulma`, `Pico`, `Custom`).
  5. **Project (Blueprint)** — Multi-platform target checklist (**Web**, **Mobile**, **Desktop**) with isolated per-platform scopes (base stack, folder pattern, testing, security, coverage targets), **End-to-End Traceability Audit**, curated **AI Skills (`.ai/skills/**/SKILL.md`)** + `AGENTS.md`, downloadable architecture spec (`.md`), and full **Blueprint `.zip` export** (migrations, rollbacks, seeders, JWT/RBAC auth, CRUD API, UI docs, CI/CD, and Dockerfile).
- **Interactive Tour & Voice Narration (TTS)**
  - Run either a **Tab Focus** walkthrough or a **Full Tour** across all 5 stages with field-level DBML highlights (data type, length, PK/FK), live mock query execution, and automated UI route navigation.
  - Supports free built-in browser speech (**Web Speech API**), **Gemini AI TTS**, or a **custom TTS provider**.
- **Separate, Server-Side AI & TTS Providers**
  - Configure **AI Generate** and **AI TTS** providers independently from the slide-over drawer.
  - API keys remain safely on the server via environment variables/Secrets and are never exposed to the browser. Custom endpoints pass strict anti-SSRF URL validation.
- **Dark Mode & Responsive Design**
  - Clean **Light / Dark** theme toggle synchronized across canvas diagrams, Monaco editors, component previews, and drawers.
  - Purpose-built layouts for **Mobile** (`390px`), **Laptop** (`1280px`), and **Large Screens** (`1920px+`) with dedicated mobile pane switchers.

### Getting Started Locally

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables (optional for server-side AI features)
cp .env.example .env

# 3. Start the development server (Express + Vite on port 3000)
npm run dev
```

Visit `http://localhost:3000` in your browser.

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Starts the Express + Vite development server (`tsx server.ts`) on port `3000`. |
| `npm run build` | Builds the Vite frontend (`dist/`) and bundles the Express backend (`server.js`). |
| `npm run start` | Runs the production bundle (`node server.js`). |
| `npm run lint` | Runs TypeScript type-checking (`tsc --noEmit`). |
| `npx tsx --test src/lib/studioCore.test.ts` | Runs all 38 unit tests (DBML, BPMN, SQLite/Mongo drivers, i18n parity, scaffolding, multi-platform). |

### Environment Variables (`.env`)

| Variable | Required | Description |
| --- | :---: | --- |
| `GEMINI_API_KEY` | Optional | Server-side Gemini API key powering AI Assistant, AI Tour Story, and Gemini TTS. |
| `OPENAI_API_KEY` | Optional | API key for OpenAI-compatible external providers. |
| `OPENAI_API_BASE` | Optional | Base URL for OpenAI-compatible endpoints (e.g., `https://api.openai.com/v1`). |
| `OPENAI_MODEL` | Optional | Default model identifier (e.g., `gpt-4o-mini`). |
| `CUSTOM_AI_API_KEY` | Optional | API key for a custom AI generation endpoint configured inside the Rangka UI. |
| `CUSTOM_TTS_API_KEY` | Optional | API key for a custom AI TTS endpoint configured inside the Rangka UI. |
| `APP_URL` | Optional | Public URL when deployed (auto-injected in cloud environments). |

---

<div align="center">

Dibangun dengan fokus pada kejelasan arsitektur, kualitas kode, dan pengalaman bilingual yang mulus.  
Built for architectural clarity, code quality, and a seamless bilingual workflow.

</div>
