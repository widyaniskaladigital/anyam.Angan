import type { BpmnDiagramItem, StudioProject } from "../types/studio";
import { parseDbml } from "./dbmlParser";
import { createDefaultDbObjects } from "./dbObjects";
import { generateMockData } from "./mockGenerator";
import { dbmlToNosqlJson } from "./nosqlSchema";

export const ERP_PROJECT_ID = "proj_erp_omnichannel";

const ERP_DBML = `// Skema ERP & Omnichannel Nusantara (Hulu ke Hilir: Pengadaan → Gudang → Order → Bayar → Kirim → Jurnal)
Enum sales_channel {
  web
  pos
  marketplace
  whatsapp
}

Enum order_status {
  draft
  paid
  packing
  shipped
  completed
  returned
}

Enum po_status {
  draft
  approved
  received
  cancelled
}

Enum ledger_type {
  debit
  credit
}

Table roles {
  id int [pk, increment]
  name varchar(50) [unique, not null]
  permissions_scope varchar(160) [not null]
}

Table users {
  id int [pk, increment]
  role_id int [not null]
  full_name varchar(120) [not null]
  email varchar(160) [unique, not null]
  phone varchar(24)
  is_active boolean [default: true]
  created_at timestamp [default: 'now()']
}

Table suppliers {
  id int [pk, increment]
  supplier_code varchar(24) [unique, not null]
  company_name varchar(140) [not null]
  contact_email varchar(160) [not null]
  city varchar(80) [not null]
}

Table warehouses {
  id int [pk, increment]
  code varchar(16) [unique, not null]
  name varchar(100) [not null]
  city varchar(80) [not null]
  capacity int [not null, default: 1000]
}

Table products {
  id int [pk, increment]
  sku varchar(32) [unique, not null]
  name varchar(140) [not null]
  category varchar(60) [not null]
  cost_price decimal(12,2) [not null]
  sell_price decimal(12,2) [not null]
  stock int [not null, default: 0]
  min_stock int [not null, default: 10]
}

Table product_suppliers {
  id int [pk, increment]
  product_id int [not null]
  supplier_id int [not null]
  unit_cost decimal(12,2) [not null]
  lead_time_days int [not null, default: 3]
}

Table purchase_orders {
  id int [pk, increment]
  po_number varchar(32) [unique, not null]
  supplier_id int [not null]
  warehouse_id int [not null]
  approved_by int [not null]
  status po_status [not null, default: 'draft']
  total_cost decimal(12,2) [not null]
  created_at timestamp [default: 'now()']
}

Table orders {
  id int [pk, increment]
  order_code varchar(32) [unique, not null]
  customer_id int [not null]
  warehouse_id int [not null]
  channel sales_channel [not null, default: 'web']
  status order_status [not null, default: 'draft']
  total_amount decimal(12,2) [not null]
  created_at timestamp [default: 'now()']
}

Table order_items {
  id int [pk, increment]
  order_id int [not null]
  product_id int [not null]
  qty int [not null]
  unit_price decimal(12,2) [not null]
  subtotal decimal(12,2) [not null]
}

Table payments {
  id int [pk, increment]
  order_id int [unique, not null]
  method varchar(40) [not null]
  amount decimal(12,2) [not null]
  reference_no varchar(64) [unique, not null]
  paid_at timestamp [default: 'now()']
}

Table shipments {
  id int [pk, increment]
  order_id int [not null]
  courier varchar(50) [not null]
  tracking_no varchar(64) [unique, not null]
  status varchar(32) [not null, default: 'manifested']
  shipped_at timestamp [default: 'now()']
}

Table ledger_entries {
  id int [pk, increment]
  order_id int [not null]
  account_code varchar(20) [not null]
  entry_type ledger_type [not null]
  amount decimal(12,2) [not null]
  description varchar(180) [not null]
  posted_at timestamp [default: 'now()']
}

Ref: users.role_id > roles.id
Ref: product_suppliers.product_id > products.id
Ref: product_suppliers.supplier_id > suppliers.id
Ref: products.id <> suppliers.id
Ref: purchase_orders.supplier_id > suppliers.id
Ref: purchase_orders.warehouse_id > warehouses.id
Ref: purchase_orders.approved_by > users.id
Ref: orders.customer_id > users.id
Ref: orders.warehouse_id > warehouses.id
Ref: order_items.order_id > orders.id
Ref: order_items.product_id > products.id
Ref: payments.order_id - orders.id
Ref: shipments.order_id > orders.id
Ref: ledger_entries.order_id > orders.id
`;

export function createComplexErpProject(): StudioProject {
  const schema = parseDbml(ERP_DBML);
  const now = new Date().toISOString();

  const bpmnDiagrams: BpmnDiagramItem[] = [
    {
      id: "erp_b1",
      name: "1. Pengadaan & Gudang Masuk",
      description: "Hulu: Deteksi stok minimum, persetujuan PO ke supplier, QC barang masuk, hingga update stok gudang.",
      diagram: {
        lanes: ["Tim Pengadaan", "Manajer Keuangan", "Gudang & Sistem"],
        nodes: [
          { id: "e1_s", type: "start", label: "Stok Menipis", lane: "Tim Pengadaan", x: 56, y: 74, description: "Peringatan otomatis saat stok <= min_stock." },
          { id: "e1_po", type: "db_action", label: "Buat Draft PO", lane: "Tim Pengadaan", x: 186, y: 66, dbOperation: "CREATE", targetTable: "purchase_orders", queryTemplate: "INSERT INTO purchase_orders (po_number, status, total_cost) VALUES ('PO-2026-009', 'draft', 4500000);", description: "Membuat Purchase Order baru ke pemasok." },
          { id: "e1_gw", type: "gateway", label: "PO > 10jt?", lane: "Manajer Keuangan", x: 368, y: 218, description: "Validasi batas otorisasi direktur/manajer." },
          { id: "e1_app", type: "task", label: "Approval PO & Budget", lane: "Manajer Keuangan", x: 520, y: 214, description: "Manajer memverifikasi harga modal dan arus kas." },
          { id: "e1_qc", type: "subprocess", label: "QC & Terima Barang", lane: "Gudang & Sistem", x: 520, y: 368, description: "Pengecekan fisik batch, kuantitas, dan surat jalan." },
          { id: "e1_upd", type: "db_action", label: "Update Stok Gudang", lane: "Gudang & Sistem", x: 706, y: 368, dbOperation: "UPDATE", targetTable: "products", queryTemplate: "UPDATE products SET stock = stock + 50 WHERE id = 1;", description: "Tambah saldo stok barang yang lulus QC." },
          { id: "e1_call", type: "call_activity", label: "Lanjut ke Order & Kirim", lane: "Tim Pengadaan", x: 706, y: 66, linkedDiagramId: "erp_b2", description: "Jika ada backorder pelanggan, lanjutkan pemenuhan pesanan." },
          { id: "e1_end", type: "end", label: "Selesai", lane: "Gudang & Sistem", x: 878, y: 374, description: "Stok siap dijual lintas channel." },
        ],
        edges: [
          { id: "ee1", from: "e1_s", to: "e1_po", label: "Trigger" },
          { id: "ee2", from: "e1_po", to: "e1_gw", label: "Ajukan" },
          { id: "ee3", from: "e1_gw", to: "e1_app", label: "Ya" },
          { id: "ee4", from: "e1_gw", to: "e1_qc", label: "Auto" },
          { id: "ee5", from: "e1_app", to: "e1_qc", label: "Disetujui" },
          { id: "ee6", from: "e1_qc", to: "e1_upd", label: "Lolos QC" },
          { id: "ee7", from: "e1_upd", to: "e1_call", label: "Backorder" },
          { id: "ee8", from: "e1_upd", to: "e1_end", label: "Stok Aman" },
        ],
      },
    },
    {
      id: "erp_b2",
      name: "2. Order, Pembayaran & Kirim",
      description: "Inti Transaksi: Checkout omnichannel, cek stok, bayar & packing paralel, lalu kirim resi ke pelanggan.",
      diagram: {
        lanes: ["Pelanggan / Channel", "Kasir & Keuangan", "Logistik & Sistem"],
        nodes: [
          { id: "e2_s", type: "start", label: "Checkout", lane: "Pelanggan / Channel", x: 52, y: 74, description: "Order masuk dari Web, POS, Marketplace, atau WhatsApp." },
          { id: "e2_read", type: "db_action", label: "Cek Stok Produk", lane: "Logistik & Sistem", x: 170, y: 368, dbOperation: "READ", targetTable: "products", queryTemplate: "SELECT id, name, stock, sell_price FROM products WHERE stock > 0;", description: "Pastikan stok tersedia di gudang terdekat." },
          { id: "e2_gw", type: "gateway", label: "Tersedia?", lane: "Logistik & Sistem", x: 344, y: 374, description: "Cabang stok ada vs backorder." },
          { id: "e2_ord", type: "db_action", label: "Simpan Order", lane: "Kasir & Keuangan", x: 344, y: 214, dbOperation: "CREATE", targetTable: "orders", queryTemplate: "INSERT INTO orders (order_code, channel, status, total_amount) VALUES ('ORD-9001', 'web', 'paid', 350000);", description: "Catat header order dan item pesanan." },
          { id: "e2_and", type: "parallel_gateway", label: "Paralel", lane: "Kasir & Keuangan", x: 516, y: 222, description: "Eksekusi pembayaran dan penyiapan pengiriman bersamaan." },
          { id: "e2_pay", type: "service", label: "Verifikasi Payment", lane: "Kasir & Keuangan", x: 644, y: 214, description: "Validasi QRIS / Virtual Account & buat faktur 1:1." },
          { id: "e2_ship", type: "service", label: "Cetak Resi & Pickup", lane: "Logistik & Sistem", x: 644, y: 368, description: "Generate nomor resi ekspedisi dan jadwal kurir." },
          { id: "e2_msg", type: "message_event", label: "Notif Resi", lane: "Pelanggan / Channel", x: 780, y: 74, description: "Kirim webhook & WhatsApp tracking resi." },
          { id: "e2_link", type: "link_event", label: "Ada Retur?", lane: "Pelanggan / Channel", x: 644, y: 66, linkedDiagramId: "erp_b3", description: "Jika pelanggan komplain/retur, lompat ke alur 3." },
          { id: "e2_note", type: "note", label: "SLA < 24 jam", lane: "Logistik & Sistem", x: 790, y: 370, description: "Order lunas sebelum jam 15:00 wajib kirim hari sama." },
          { id: "e2_end", type: "end", label: "Terkirim", lane: "Pelanggan / Channel", x: 890, y: 74, description: "Pesanan diterima & transaksi selesai." },
        ],
        edges: [
          { id: "e2e1", from: "e2_s", to: "e2_read", label: "Cek" },
          { id: "e2e2", from: "e2_read", to: "e2_gw" },
          { id: "e2e3", from: "e2_gw", to: "e2_ord", label: "Ada" },
          { id: "e2e4", from: "e2_ord", to: "e2_and" },
          { id: "e2e5", from: "e2_and", to: "e2_pay", label: "Bayar" },
          { id: "e2e6", from: "e2_and", to: "e2_ship", label: "Kemas" },
          { id: "e2e7", from: "e2_pay", to: "e2_msg", label: "Lunas" },
          { id: "e2e8", from: "e2_ship", to: "e2_msg", label: "Resi" },
          { id: "e2e9", from: "e2_msg", to: "e2_end" },
          { id: "e2e10", from: "e2_msg", to: "e2_link", label: "Komplain" },
        ],
      },
    },
    {
      id: "erp_b3",
      name: "3. Retur, Refund & Akuntansi",
      description: "Hilir: Pengajuan retur pelanggan, batas SLA 7 hari, refund pembayaran, dan posting jurnal buku besar.",
      diagram: {
        lanes: ["Layanan Pelanggan", "Gudang Retur", "Akuntansi & Audit"],
        nodes: [
          { id: "e3_t", type: "timer_event", label: "SLA 7 Hari", lane: "Layanan Pelanggan", x: 64, y: 74, description: "Batas pengajuan retur setelah barang diterima." },
          { id: "e3_chk", type: "task", label: "Verifikasi Bukti Retur", lane: "Layanan Pelanggan", x: 204, y: 66, description: "Periksa foto unboxing dan nomor resi." },
          { id: "e3_qc", type: "task", label: "Cek Fisik Barang", lane: "Gudang Retur", x: 376, y: 214, description: "Pastikan barang layak restock atau rusak." },
          { id: "e3_upd", type: "db_action", label: "Update Status Order", lane: "Gudang Retur", x: 554, y: 214, dbOperation: "UPDATE", targetTable: "orders", queryTemplate: "UPDATE orders SET status = 'returned' WHERE id = 1;", description: "Tandai order sebagai returned." },
          { id: "e3_jrn", type: "datastore", label: "DB Ledger Entries", lane: "Akuntansi & Audit", x: 554, y: 368, description: "Simpan jurnal debit/kredit refund & HPP." },
          { id: "e3_ref", type: "service", label: "Eksekusi Refund", lane: "Akuntansi & Audit", x: 734, y: 368, description: "Transfer pengembalian dana ke pelanggan." },
          { id: "e3_end", type: "end", label: "Tutup Buku", lane: "Akuntansi & Audit", x: 890, y: 374, description: "Jurnal terrekonsiliasi." },
        ],
        edges: [
          { id: "e3e1", from: "e3_t", to: "e3_chk", label: "Klaim" },
          { id: "e3e2", from: "e3_chk", to: "e3_qc", label: "Valid" },
          { id: "e3e3", from: "e3_qc", to: "e3_upd", label: "Diterima" },
          { id: "e3e4", from: "e3_upd", to: "e3_jrn", label: "Posting" },
          { id: "e3e5", from: "e3_jrn", to: "e3_ref", label: "Balanced" },
          { id: "e3e6", from: "e3_ref", to: "e3_end" },
        ],
      },
    },
  ];

  const sqlObjects = createDefaultDbObjects(schema, "sql");
  const nosqlObjects = createDefaultDbObjects(schema, "nosql");

  return {
    id: ERP_PROJECT_ID,
    name: "ERP & Omnichannel Nusantara",
    description:
      "Blueprint kompleks hulu ke hilir: Pengadaan PO → Gudang & Batch → Order Omnichannel → Pembayaran (1:1) → Pengiriman → Retur & Jurnal Akuntansi.",
    updatedAt: now,
    activeBpmnId: "erp_b1",
    bpmn: bpmnDiagrams[0].diagram,
    bpmnDiagrams,
    reusableComponents: [
      {
        id: "erp_rc1",
        name: "DB Read Stok Produk",
        category: "db",
        nodeType: "db_action",
        dbOperation: "READ",
        targetTable: "products",
        queryTemplate: "SELECT id, sku, name, stock, min_stock FROM products WHERE stock <= min_stock;",
        description: "Ambil produk yang menyentuh batas stok minimum.",
      },
      {
        id: "erp_rc2",
        name: "DB Create Purchase Order",
        category: "db",
        nodeType: "db_action",
        dbOperation: "CREATE",
        targetTable: "purchase_orders",
        queryTemplate: "INSERT INTO purchase_orders (po_number, status, total_cost) VALUES ('PO-NEW', 'draft', 2500000);",
        description: "Buat draf PO baru ke pemasok.",
      },
      {
        id: "erp_rc3",
        name: "DB Update Status Order",
        category: "db",
        nodeType: "db_action",
        dbOperation: "UPDATE",
        targetTable: "orders",
        queryTemplate: "UPDATE orders SET status = 'shipped' WHERE id = 1;",
        description: "Perbarui status pesanan omnichannel.",
      },
      {
        id: "erp_rc4",
        name: "DB Delete Draft PO",
        category: "db",
        nodeType: "db_action",
        dbOperation: "DELETE",
        targetTable: "purchase_orders",
        queryTemplate: "DELETE FROM purchase_orders WHERE status = 'draft' AND id = 1;",
        description: "Batalkan dan hapus draf PO yang kedaluwarsa.",
      },
      {
        id: "erp_rc5",
        name: "Validasi Limit Kredit & RBAC",
        category: "auth",
        nodeType: "service",
        description: "Periksa role manajer/finance dan limit kredit sebelum approval.",
      },
      {
        id: "erp_rc6",
        name: "Webhook Notifikasi Omnichannel",
        category: "notification",
        nodeType: "message_event",
        description: "Broadcast status order dan nomor resi ke marketplace & WhatsApp.",
      },
      {
        id: "erp_rc7",
        name: "Link: Retur & Akuntansi",
        category: "custom",
        nodeType: "call_activity",
        linkedDiagramId: "erp_b3",
        description: "Panggil alur retur, refund, dan jurnal akuntansi.",
      },
    ],
    dbEngine: "sql",
    dbml: ERP_DBML,
    nosqlSchema: dbmlToNosqlJson(schema, "erp_omnichannel_nusantara"),
    dbObjects: [
      {
        id: "erp_v_omzet",
        name: "v_ringkasan_channel",
        type: "view",
        engine: "sql",
        targetTable: "orders",
        description: "Ringkasan total order dan omzet per channel penjualan.",
        code: "CREATE OR REPLACE VIEW v_ringkasan_channel AS\nSELECT channel, COUNT(*) AS total_order, SUM(total_amount) AS omzet FROM orders GROUP BY channel;",
        updatedAt: now,
      },
      ...sqlObjects,
      ...nosqlObjects,
    ],
    lastQuerySql:
      "SELECT channel, COUNT(*) AS total_order, SUM(total_amount) AS omzet FROM orders GROUP BY channel ORDER BY omzet DESC;",
    lastQueryNosql:
      'db.orders.aggregate([\n  { "$group": { "_id": "$channel", "total_order": { "$sum": 1 }, "omzet": { "$sum": "$total_amount" } } },\n  { "$sort": { "omzet": -1 } }\n])',
    erdPositions: {
      roles: { x: 32, y: 32 },
      users: { x: 396, y: 32 },
      suppliers: { x: 760, y: 32 },
      warehouses: { x: 1124, y: 32 },
      product_suppliers: { x: 32, y: 274 },
      products: { x: 396, y: 334 },
      purchase_orders: { x: 760, y: 274 },
      orders: { x: 1124, y: 274 },
      payments: { x: 32, y: 556 },
      order_items: { x: 396, y: 656 },
      shipments: { x: 760, y: 604 },
      ledger_entries: { x: 1124, y: 604 },
    },
    mockSettings: {
      rowCount: 8,
      locale: "id",
      seed: 777,
    },
    mockData: generateMockData(schema, {
      rowCount: 8,
      locale: "id",
      seed: 777,
    }),
    uiPages: [
      {
        id: "erp_p1",
        name: "Ringkasan Eksekutif",
        route: "/dashboard",
        components: [
          { id: "ec_1", type: "navbar", title: "Nusantara ERP", subtitle: "Pengadaan · Gudang · Order · Keuangan", width: "full", visible: true },
          { id: "ec_2", type: "hero", title: "Pusat Kendali Omnichannel", subtitle: "Pantau stok gudang, penjualan lintas kanal, pengiriman, dan arus jurnal secara real-time.", width: "full", accent: "#2563EB", actionType: "navigate", actionTarget: "/orders", visible: true },
          { id: "ec_3", type: "stats", title: "KPI Order & Omzet", tableBinding: "orders", width: "full", visible: true },
          { id: "ec_4", type: "chart", title: "Distribusi Nilai Pesanan", tableBinding: "orders", width: "half", visible: true },
          { id: "ec_5", type: "chart", title: "Status Pengiriman Ekspedisi", tableBinding: "shipments", width: "half", visible: true },
          { id: "ec_6", type: "button", title: "Buka Pengadaan & PO", subtitle: "Kelola PO Supplier & Gudang", width: "third", accent: "#0F172A", actionType: "navigate", actionTarget: "/procurement", visible: true },
          { id: "ec_7", type: "button", title: "Kelola Order & Bayar", subtitle: "Web · POS · Marketplace", width: "third", accent: "#2563EB", actionType: "navigate", actionTarget: "/orders", visible: true },
          { id: "ec_8", type: "button", title: "Buku Besar & Laporan", subtitle: "Jurnal Debit / Kredit", width: "third", accent: "#15803D", actionType: "navigate", actionTarget: "/finance", visible: true },
        ],
      },
      {
        id: "erp_p2",
        name: "Pengadaan & PO Supplier",
        route: "/procurement",
        components: [
          { id: "ep_1", type: "navbar", title: "Nusantara ERP", subtitle: "Modul Hulu: Supplier & Purchase Order", width: "full", visible: true },
          { id: "ep_2", type: "form", title: "Buat Purchase Order Baru", tableBinding: "purchase_orders", width: "half", actionType: "submit_form", visible: true },
          { id: "ep_3", type: "table", title: "Relasi Produk & Supplier (N:M)", tableBinding: "product_suppliers", width: "half", visible: true },
          { id: "ep_4", type: "table", title: "Daftar Purchase Order", tableBinding: "purchase_orders", width: "full", visible: true },
        ],
      },
      {
        id: "erp_p3",
        name: "Order & Pembayaran",
        route: "/orders",
        components: [
          { id: "eo_1", type: "navbar", title: "Nusantara ERP", subtitle: "Modul Transaksi Omnichannel", width: "full", visible: true },
          { id: "eo_2", type: "search", title: "Cari Order / Kode Resi", tableBinding: "orders", width: "full", visible: true },
          { id: "eo_3", type: "table", title: "Pesanan Lintas Channel", tableBinding: "orders", width: "full", visible: true },
          { id: "eo_4", type: "table", title: "Bukti Pembayaran (1:1)", tableBinding: "payments", width: "half", visible: true },
          { id: "eo_5", type: "form", title: "Input Order Cepat", tableBinding: "orders", width: "half", actionType: "submit_form", visible: true },
        ],
      },
      {
        id: "erp_p4",
        name: "Gudang & Pengiriman",
        route: "/logistics",
        components: [
          { id: "el_1", type: "navbar", title: "Nusantara ERP", subtitle: "Modul Distribusi & Logistik", width: "full", visible: true },
          { id: "el_2", type: "card_grid", title: "Katalog & Stok Gudang", tableBinding: "products", width: "full", visible: true },
          { id: "el_3", type: "table", title: "Manifest & Tracking Pengiriman", tableBinding: "shipments", width: "full", visible: true },
        ],
      },
      {
        id: "erp_p5",
        name: "Buku Besar & Laporan",
        route: "/finance",
        components: [
          { id: "ef_1", type: "navbar", title: "Nusantara ERP", subtitle: "Modul Hilir: Akuntansi & Audit", width: "full", visible: true },
          { id: "ef_2", type: "stats", title: "Saldo Jurnal Posting", tableBinding: "ledger_entries", width: "full", visible: true },
          { id: "ef_3", type: "table", title: "Entri Buku Besar (Ledger)", tableBinding: "ledger_entries", width: "full", visible: true },
        ],
      },
    ],
    projectConfig: {
      platform: "monorepo",
      folderPattern: "ddd",
      testing: ["unit", "integration", "e2e", "db-migration", "load"],
      coverageTarget: 90,
      security: ["jwt", "rbac", "rate-limit", "validation", "owasp", "cors", "env-vault"],
      gitFlow: "git-flow",
      cicd: "cloud-run",
      commitConvention: "conventional",
      versionScheme: "semver",
    },
  };
}
