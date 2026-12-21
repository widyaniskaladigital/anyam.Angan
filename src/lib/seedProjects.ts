import type { StudioProject } from "../types/studio";
import { parseDbml } from "./dbmlParser";
import { createDefaultDbObjects } from "./dbObjects";
import { generateMockData } from "./mockGenerator";
import { dbmlToNosqlJson } from "./nosqlSchema";
import { createComplexErpProject } from "./complexSeed";

const CAFE_DBML = `// Skema Sistem Pemesanan Kafe & Inventaris
Enum order_status {
  pending
  paid
  preparing
  completed
  cancelled
}

Table users {
  id int [pk, increment]
  full_name varchar(120) [not null]
  email varchar(160) [unique, not null]
  role varchar(40) [not null]
  phone varchar(24)
  created_at timestamp [default: 'now()']
}

Table categories {
  id int [pk, increment]
  name varchar(80) [unique, not null]
  description text
}

Table products {
  id int [pk, increment]
  category_id int [not null]
  sku varchar(32) [unique, not null]
  name varchar(120) [not null]
  price decimal(12,2) [not null]
  stock int [not null, default: 0]
  is_active boolean [default: true]
}

Table orders {
  id int [pk, increment]
  order_code varchar(32) [unique, not null]
  customer_id int [not null]
  cashier_id int
  status order_status [not null, default: 'pending']
  total_amount decimal(12,2) [not null]
  created_at timestamp [default: 'now()']
}

Table order_items {
  id int [pk, increment]
  order_id int [not null]
  product_id int [not null]
  qty int [not null]
  subtotal decimal(12,2) [not null]
}

Table payments {
  id int [pk, increment]
  order_id int [unique, not null]
  method varchar(40) [not null]
  amount decimal(12,2) [not null]
  paid_at timestamp [default: 'now()']
}

Ref: products.category_id > categories.id
Ref: orders.customer_id > users.id
Ref: orders.cashier_id > users.id
Ref: order_items.order_id > orders.id
Ref: order_items.product_id > products.id
Ref: payments.order_id - orders.id
`;

const CLINIC_DBML = `// Skema Klinik Rawat Jalan & Apotek
Table patients {
  id int [pk, increment]
  medical_no varchar(32) [unique, not null]
  full_name varchar(120) [not null]
  phone varchar(24)
  address text
  created_at timestamp [default: 'now()']
}

Table doctors {
  id int [pk, increment]
  full_name varchar(120) [not null]
  specialty varchar(80) [not null]
  room_no varchar(16)
}

Table visits {
  id int [pk, increment]
  patient_id int [not null]
  doctor_id int [not null]
  visit_date date [not null]
  status varchar(32) [not null, default: 'waiting']
  diagnosis text
}

Table prescriptions {
  id int [pk, increment]
  visit_id int [not null]
  medicine_name varchar(120) [not null]
  qty int [not null]
  dosage varchar(80)
}

Ref: visits.patient_id > patients.id
Ref: visits.doctor_id > doctors.id
Ref: prescriptions.visit_id > visits.id
`;

export function createSeedProjects(): StudioProject[] {
  const cafeSchema = parseDbml(CAFE_DBML);
  const clinicSchema = parseDbml(CLINIC_DBML);

  const cafeProject: StudioProject = {
    id: "proj_kafe",
    name: "Sistem Pemesanan Kafe & Inventaris",
    description:
      "Alur pemesanan dari pelanggan, verifikasi kasir, pembuatan pesanan di dapur, hingga update stok otomatis.",
    updatedAt: "2026-12-20T10:00:00Z",
    bpmn: {
      lanes: ["Pelanggan", "Kasir & Pembayaran", "Dapur & Sistem"],
      nodes: [
        {
          id: "n1",
          type: "start",
          label: "Mulai",
          lane: "Pelanggan",
          x: 68,
          y: 78,
          description: "Pelanggan membuka menu atau datang ke meja kasir.",
        },
        {
          id: "n2",
          type: "task",
          label: "Pilih Menu & Pesan",
          lane: "Pelanggan",
          x: 162,
          y: 70,
          description: "Memilih produk, varian, dan jumlah pesanan.",
        },
        {
          id: "n3",
          type: "service",
          label: "Cek Stok Produk",
          lane: "Dapur & Sistem",
          x: 162,
          y: 364,
          description: "Validasi ketersediaan stok di database produk.",
        },
        {
          id: "n4",
          type: "gateway",
          label: "Stok Ada?",
          lane: "Dapur & Sistem",
          x: 348,
          y: 366,
          description: "Cabang keputusan berdasarkan ketersediaan stok.",
        },
        {
          id: "n5",
          type: "task",
          label: "Verifikasi Pembayaran",
          lane: "Kasir & Pembayaran",
          x: 454,
          y: 218,
          description: "Konfirmasi QRIS, kartu debit, atau tunai.",
        },
        {
          id: "n6",
          type: "datastore",
          label: "DB Orders & Payments",
          lane: "Dapur & Sistem",
          x: 454,
          y: 364,
          description: "Simpan transaksi, item pesanan, dan bukti bayar.",
        },
        {
          id: "n7",
          type: "task",
          label: "Racik & Siapkan Pesanan",
          lane: "Dapur & Sistem",
          x: 660,
          y: 364,
          description: "Barista memproses antrean pesanan lunas.",
        },
        {
          id: "n8",
          type: "task",
          label: "Terima Pesanan",
          lane: "Pelanggan",
          x: 660,
          y: 70,
          description: "Pelanggan menerima pesanan di konter.",
        },
        {
          id: "n9",
          type: "end",
          label: "Selesai",
          lane: "Pelanggan",
          x: 848,
          y: 78,
          description: "Transaksi ditutup dan stok terbarui.",
        },
      ],
      edges: [
        { id: "e1", from: "n1", to: "n2", label: "" },
        { id: "e2", from: "n2", to: "n3", label: "Kirim" },
        { id: "e3", from: "n3", to: "n4", label: "" },
        { id: "e4", from: "n4", to: "n5", label: "Ya" },
        { id: "e5", from: "n4", to: "n2", label: "Habis" },
        { id: "e6", from: "n5", to: "n6", label: "Lunas" },
        { id: "e7", from: "n6", to: "n7", label: "Antre" },
        { id: "e8", from: "n7", to: "n8", label: "Siap" },
        { id: "e9", from: "n8", to: "n9", label: "" },
      ],
    },
    bpmnDiagrams: [
      {
        id: "bpmn_kafe_order",
        name: "Alur Pemesanan & Kasir",
        description: "Proses utama dari pilih menu, cek stok, pembayaran, hingga penyajian.",
        diagram: {
          lanes: ["Pelanggan", "Kasir & Pembayaran", "Dapur & Sistem"],
          nodes: [
            {
              id: "n1",
              type: "start",
              label: "Mulai",
              lane: "Pelanggan",
              x: 68,
              y: 78,
              description: "Pelanggan membuka menu atau datang ke meja kasir.",
            },
            {
              id: "n2",
              type: "task",
              label: "Pilih Menu & Pesan",
              lane: "Pelanggan",
              x: 162,
              y: 70,
              description: "Memilih produk, varian, dan jumlah pesanan.",
            },
            {
              id: "n3",
              type: "service",
              label: "Cek Stok Produk",
              lane: "Dapur & Sistem",
              x: 162,
              y: 364,
              description: "Validasi ketersediaan stok di database produk.",
            },
            {
              id: "n4",
              type: "gateway",
              label: "Stok Ada?",
              lane: "Dapur & Sistem",
              x: 348,
              y: 366,
              description: "Cabang keputusan berdasarkan ketersediaan stok.",
            },
            {
              id: "n5",
              type: "task",
              label: "Verifikasi Pembayaran",
              lane: "Kasir & Pembayaran",
              x: 454,
              y: 218,
              description: "Konfirmasi QRIS, kartu debit, atau tunai.",
            },
            {
              id: "n6",
              type: "datastore",
              label: "DB Orders & Payments",
              lane: "Dapur & Sistem",
              x: 454,
              y: 364,
              description: "Simpan transaksi, item pesanan, dan bukti bayar.",
            },
            {
              id: "n7",
              type: "task",
              label: "Racik & Siapkan Pesanan",
              lane: "Dapur & Sistem",
              x: 660,
              y: 364,
              description: "Barista memproses antrean pesanan lunas.",
            },
            {
              id: "n8",
              type: "task",
              label: "Terima Pesanan",
              lane: "Pelanggan",
              x: 660,
              y: 70,
              description: "Pelanggan menerima pesanan di konter.",
            },
            {
              id: "n9",
              type: "end",
              label: "Selesai",
              lane: "Pelanggan",
              x: 848,
              y: 78,
              description: "Transaksi ditutup dan stok terbarui.",
            },
          ],
          edges: [
            { id: "e1", from: "n1", to: "n2", label: "" },
            { id: "e2", from: "n2", to: "n3", label: "Kirim" },
            { id: "e3", from: "n3", to: "n4", label: "" },
            { id: "e4", from: "n4", to: "n5", label: "Ya" },
            { id: "e5", from: "n4", to: "n2", label: "Habis" },
            { id: "e6", from: "n5", to: "n6", label: "Lunas" },
            { id: "e7", from: "n6", to: "n7", label: "Antre" },
            { id: "e8", from: "n7", to: "n8", label: "Siap" },
            { id: "e9", from: "n8", to: "n9", label: "" },
          ],
        },
      },
      {
        id: "bpmn_kafe_restock",
        name: "Alur Restock Gudang",
        description: "Pengajuan pembelian bahan baku ketika stok menipis.",
        diagram: {
          lanes: ["Barista", "Manajer & Supplier", "Sistem Inventaris"],
          nodes: [
            { id: "r1", type: "start", label: "Mulai", lane: "Barista", x: 70, y: 78 },
            { id: "r2", type: "service", label: "Deteksi Stok Minimum", lane: "Sistem Inventaris", x: 180, y: 364 },
            { id: "r3", type: "task", label: "Setujui PO Bahan", lane: "Manajer & Supplier", x: 380, y: 218 },
            { id: "r4", type: "datastore", label: "DB Products", lane: "Sistem Inventaris", x: 580, y: 364 },
            { id: "r5", type: "end", label: "Selesai", lane: "Barista", x: 790, y: 78 },
          ],
          edges: [
            { id: "re1", from: "r1", to: "r2", label: "Cek" },
            { id: "re2", from: "r2", to: "r3", label: "Alert" },
            { id: "re3", from: "r3", to: "r4", label: "Kirim Barang" },
            { id: "re4", from: "r4", to: "r5", label: "Stok Masuk" },
          ],
        },
      },
    ],
    activeBpmnId: "bpmn_kafe_order",
    dbEngine: "sql",
    dbml: CAFE_DBML,
    nosqlSchema: dbmlToNosqlJson(cafeSchema, "kafe_rangka"),
    dbObjects: [
      ...createDefaultDbObjects(cafeSchema, "sql"),
      ...createDefaultDbObjects(cafeSchema, "nosql"),
    ],
    lastQuerySql: "SELECT id, order_code, status, total_amount FROM orders ORDER BY id DESC LIMIT 10;",
    lastQueryNosql: 'db.orders.find({ "status": { "$ne": "cancelled" } })',
    erdPositions: {
      users: { x: 40, y: 40 },
      categories: { x: 40, y: 295 },
      products: { x: 310, y: 310 },
      orders: { x: 310, y: 30 },
      order_items: { x: 590, y: 268 },
      payments: { x: 590, y: 30 },
    },
    mockSettings: {
      rowCount: 8,
      locale: "id",
      seed: 108,
    },
    mockData: generateMockData(cafeSchema, {
      rowCount: 8,
      locale: "id",
      seed: 108,
    }),
    uiPages: [
      {
        id: "page_dash",
        name: "Dashboard Utama",
        route: "/dashboard",
        components: [
          {
            id: "c1",
            type: "navbar",
            title: "Kafe Rangka POS",
            subtitle: "Dashboard · Pesanan · Menu · Laporan",
            width: "full",
            accent: "#2563EB",
            actionType: "navigate",
            actionTarget: "/orders/new",
            visible: true,
          },
          {
            id: "c2",
            type: "stats",
            title: "Ringkasan Operasional Hari Ini",
            tableBinding: "orders",
            width: "full",
            accent: "#2563EB",
            visible: true,
          },
          {
            id: "c3",
            type: "chart",
            title: "Grafik Transaksi Pesanan",
            subtitle: "Visualisasi nominal pesanan aktif",
            tableBinding: "orders",
            width: "half",
            accent: "#2563EB",
            visible: true,
          },
          {
            id: "c4",
            type: "card_grid",
            title: "Produk Terlaris",
            subtitle: "Terhubung ke tabel products",
            tableBinding: "products",
            width: "half",
            accent: "#2563EB",
            visible: true,
          },
          {
            id: "c5",
            type: "table",
            title: "Daftar Pesanan Terbaru",
            subtitle: "Baris diambil langsung dari Data Mockup",
            tableBinding: "orders",
            width: "full",
            accent: "#2563EB",
            visible: true,
          },
        ],
      },
      {
        id: "page_menu",
        name: "Katalog Menu",
        route: "/menu",
        components: [
          {
            id: "m1",
            type: "navbar",
            title: "Kafe Rangka POS",
            subtitle: "Katalog Produk",
            width: "full",
            accent: "#2563EB",
            visible: true,
          },
          {
            id: "m2",
            type: "search",
            title: "Cari kopi, pastry, atau SKU...",
            width: "full",
            accent: "#2563EB",
            visible: true,
          },
          {
            id: "m3",
            type: "card_grid",
            title: "Daftar Menu & Stok",
            tableBinding: "products",
            width: "full",
            accent: "#2563EB",
            visible: true,
          },
        ],
      },
      {
        id: "page_form",
        name: "Form Pesanan Baru",
        route: "/orders/new",
        components: [
          {
            id: "f1",
            type: "navbar",
            title: "Kafe Rangka POS",
            subtitle: "Transaksi Kasir",
            width: "full",
            accent: "#2563EB",
            visible: true,
          },
          {
            id: "f2",
            type: "form",
            title: "Buat Pesanan Baru",
            subtitle: "Field dihasilkan otomatis dari tabel orders",
            tableBinding: "orders",
            width: "full",
            accent: "#2563EB",
            visible: true,
          },
          {
            id: "f3",
            type: "button",
            title: "Simpan & Proses Pembayaran",
            width: "full",
            accent: "#2563EB",
            actionType: "submit_form",
            actionTarget: "orders",
            visible: true,
          },
        ],
      },
    ],
    projectConfig: {
      platform: "web-fullstack",
      folderPattern: "feature-based",
      testing: ["unit", "integration", "e2e"],
      coverageTarget: 80,
      security: ["jwt", "rbac", "validation", "rate-limit", "env-vault"],
      gitFlow: "github-flow",
      cicd: "github-actions",
      commitConvention: "conventional",
      versionScheme: "semver",
    },
  };

  const clinicBpmnMain = {
    lanes: ["Pasien", "Resepsionis & Dokter", "Apotek"],
    nodes: [
      { id: "c_n1", type: "start" as const, label: "Datang", lane: "Pasien", x: 100, y: 95 },
      { id: "c_n2", type: "task" as const, label: "Registrasi Pasien", lane: "Resepsionis & Dokter", x: 250, y: 220 },
      { id: "c_n3", type: "task" as const, label: "Pemeriksaan Dokter", lane: "Resepsionis & Dokter", x: 460, y: 220 },
      { id: "c_n4", type: "datastore" as const, label: "DB Visits", lane: "Resepsionis & Dokter", x: 470, y: 350 },
      { id: "c_n5", type: "task" as const, label: "Siapkan Resep Obat", lane: "Apotek", x: 680, y: 350 },
      { id: "c_n6", type: "end" as const, label: "Pulang", lane: "Pasien", x: 860, y: 95 },
    ],
    edges: [
      { id: "c_e1", from: "c_n1", to: "c_n2", label: "KTP" },
      { id: "c_e2", from: "c_n2", to: "c_n3", label: "Antre" },
      { id: "c_e3", from: "c_n3", to: "c_n4", label: "Simpan" },
      { id: "c_e4", from: "c_n3", to: "c_n5", label: "Resep" },
      { id: "c_e5", from: "c_n5", to: "c_n6", label: "Obat" },
    ],
  };

  const clinicProject: StudioProject = {
    id: "proj_klinik",
    name: "Klinik Rawat Jalan & Apotek",
    description:
      "Registrasi pasien, antrean pemeriksaan dokter, penulisan resep, dan penyerahan obat.",
    updatedAt: "2026-12-19T14:30:00Z",
    bpmn: clinicBpmnMain,
    bpmnDiagrams: [
      {
        id: "bpmn_klinik_main",
        name: "Alur Kunjungan & Resep",
        description: "Pendaftaran pasien, pemeriksaan dokter, hingga penyerahan obat.",
        diagram: clinicBpmnMain,
      },
      {
        id: "bpmn_klinik_billing",
        name: "Alur Pembayaran & BPJS",
        description: "Verifikasi klaim asuransi/BPJS dan penerbitan kwitansi.",
        diagram: {
          lanes: ["Pasien", "Kasir Klinik", "Sistem Klaim"],
          nodes: [
            { id: "cb1", type: "start", label: "Mulai", lane: "Pasien", x: 80, y: 78 },
            { id: "cb2", type: "task", label: "Hitung Tagihan", lane: "Kasir Klinik", x: 240, y: 218 },
            { id: "cb3", type: "service", label: "Validasi Klaim BPJS", lane: "Sistem Klaim", x: 460, y: 364 },
            { id: "cb4", type: "end", label: "Lunas", lane: "Pasien", x: 740, y: 78 },
          ],
          edges: [
            { id: "cbe1", from: "cb1", to: "cb2" },
            { id: "cbe2", from: "cb2", to: "cb3", label: "Kirim Klaim" },
            { id: "cbe3", from: "cb3", to: "cb4", label: "Terverifikasi" },
          ],
        },
      },
    ],
    activeBpmnId: "bpmn_klinik_main",
    dbEngine: "sql",
    dbml: CLINIC_DBML,
    nosqlSchema: dbmlToNosqlJson(clinicSchema, "klinik_sehat"),
    dbObjects: [
      ...createDefaultDbObjects(clinicSchema, "sql"),
      ...createDefaultDbObjects(clinicSchema, "nosql"),
    ],
    lastQuerySql: "SELECT id, patient_id, doctor_id, status FROM visits ORDER BY id DESC LIMIT 10;",
    lastQueryNosql: 'db.visits.find({ "status": "waiting" })',
    erdPositions: {
      patients: { x: 40, y: 40 },
      doctors: { x: 40, y: 280 },
      visits: { x: 340, y: 120 },
      prescriptions: { x: 620, y: 120 },
    },
    mockSettings: {
      rowCount: 6,
      locale: "id",
      seed: 202,
    },
    mockData: generateMockData(clinicSchema, {
      rowCount: 6,
      locale: "id",
      seed: 202,
    }),
    uiPages: [
      {
        id: "cl_p1",
        name: "Antrean Kunjungan",
        route: "/visits",
        components: [
          { id: "cl_1", type: "navbar", title: "Klinik Sehat", subtitle: "Antrean · Pasien · Resep", width: "full", visible: true },
          { id: "cl_2", type: "stats", title: "Ringkasan Poli Hari Ini", tableBinding: "visits", width: "full", visible: true },
          { id: "cl_3", type: "table", title: "Daftar Kunjungan Pasien", tableBinding: "visits", width: "full", visible: true },
        ],
      },
    ],
    projectConfig: {
      platform: "web-fullstack",
      folderPattern: "clean-architecture",
      testing: ["unit", "integration", "db-migration"],
      coverageTarget: 85,
      security: ["jwt", "rbac", "validation", "owasp", "cors", "env-vault"],
      gitFlow: "git-flow",
      cicd: "docker-compose",
      commitConvention: "conventional",
      versionScheme: "semver",
    },
  };

  const erpProject = createComplexErpProject();
  return [cafeProject, clinicProject, erpProject];
}
