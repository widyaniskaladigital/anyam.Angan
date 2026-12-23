import type {
  BpmnDiagramItem,
  BpmnErrorStrategy,
  BpmnNode,
  BpmnReusableComponent,
  DbActionOp,
  StudioProject,
} from "../types/studio";
import { parseDbml } from "./dbmlParser";
import { createDefaultDbObjects } from "./dbObjects";
import { generateMockData } from "./mockGenerator";
import { dbmlToNosqlJson } from "./nosqlSchema";

export const ENTERPRISE_PROJECT_ID = "proj_nusantara_enterprise_100";

const ENTERPRISE_DBML = `// Nusantara Retail & Manufaktur ERP — Skema Enterprise 24 Tabel (Hulu ke Hilir)
Enum sales_channel {
  web
  mobile
  pos
  marketplace
  whatsapp
  b2b
}

Enum order_status {
  draft
  confirmed
  paid
  packing
  shipped
  completed
  returned
  cancelled
}

Enum po_status {
  draft
  pending_approval
  approved
  in_transit
  qc_check
  received
  cancelled
}

Enum wo_status {
  planned
  material_issued
  in_progress
  qc_passed
  completed
  rejected
}

Enum ledger_type {
  debit
  credit
}

Enum ticket_priority {
  low
  medium
  high
  critical
}

Table roles {
  id int [pk, increment]
  name varchar(50) [unique, not null]
  scope varchar(160) [not null]
  level int [not null, default: 1]
}

Table branches {
  id int [pk, increment]
  code varchar(16) [unique, not null]
  name varchar(120) [not null]
  region varchar(60) [not null]
  city varchar(80) [not null]
}

Table users {
  id int [pk, increment]
  role_id int [not null]
  branch_id int [not null]
  full_name varchar(120) [not null]
  email varchar(160) [unique, not null]
  phone varchar(24)
  is_active boolean [default: true]
  created_at timestamp [default: 'now()']
}

Table warehouses {
  id int [pk, increment]
  branch_id int [not null]
  code varchar(16) [unique, not null]
  name varchar(100) [not null]
  city varchar(80) [not null]
  capacity int [not null, default: 5000]
}

Table categories {
  id int [pk, increment]
  code varchar(24) [unique, not null]
  name varchar(100) [not null]
  description varchar(180)
}

Table suppliers {
  id int [pk, increment]
  supplier_code varchar(24) [unique, not null]
  company_name varchar(140) [not null]
  contact_email varchar(160) [not null]
  city varchar(80) [not null]
  rating decimal(3,2) [default: 4.5]
}

Table customers {
  id int [pk, increment]
  customer_code varchar(24) [unique, not null]
  full_name varchar(120) [not null]
  email varchar(160) [unique, not null]
  segment varchar(40) [not null, default: 'retail']
  credit_limit decimal(14,2) [default: 5000000]
  loyalty_points int [default: 0]
}

Table products {
  id int [pk, increment]
  category_id int [not null]
  sku varchar(32) [unique, not null]
  name varchar(140) [not null]
  cost_price decimal(12,2) [not null]
  sell_price decimal(12,2) [not null]
  stock int [not null, default: 0]
  min_stock int [not null, default: 15]
}

Table product_suppliers {
  id int [pk, increment]
  product_id int [not null]
  supplier_id int [not null]
  unit_cost decimal(12,2) [not null]
  lead_time_days int [not null, default: 3]
}

Table bom_items {
  id int [pk, increment]
  product_id int [not null]
  material_name varchar(120) [not null]
  qty_required decimal(10,2) [not null]
  unit varchar(16) [not null, default: 'kg']
}

Table purchase_requests {
  id int [pk, increment]
  pr_number varchar(32) [unique, not null]
  warehouse_id int [not null]
  requested_by int [not null]
  estimated_cost decimal(14,2) [not null]
  status varchar(32) [not null, default: 'submitted']
  created_at timestamp [default: 'now()']
}

Table purchase_orders {
  id int [pk, increment]
  po_number varchar(32) [unique, not null]
  pr_id int
  supplier_id int [not null]
  warehouse_id int [not null]
  approved_by int [not null]
  status po_status [not null, default: 'draft']
  total_cost decimal(14,2) [not null]
  created_at timestamp [default: 'now()']
}

Table work_orders {
  id int [pk, increment]
  wo_number varchar(32) [unique, not null]
  product_id int [not null]
  warehouse_id int [not null]
  supervisor_id int [not null]
  planned_qty int [not null]
  good_qty int [not null, default: 0]
  status wo_status [not null, default: 'planned']
}

Table inventory_movements {
  id int [pk, increment]
  product_id int [not null]
  warehouse_id int [not null]
  movement_type varchar(24) [not null]
  qty int [not null]
  reference_code varchar(40) [not null]
  moved_at timestamp [default: 'now()']
}

Table orders {
  id int [pk, increment]
  order_code varchar(32) [unique, not null]
  customer_id int [not null]
  warehouse_id int [not null]
  channel sales_channel [not null, default: 'web']
  status order_status [not null, default: 'draft']
  total_amount decimal(14,2) [not null]
  created_at timestamp [default: 'now()']
}

Table order_items {
  id int [pk, increment]
  order_id int [not null]
  product_id int [not null]
  qty int [not null]
  unit_price decimal(12,2) [not null]
  subtotal decimal(14,2) [not null]
}

Table payments {
  id int [pk, increment]
  order_id int [unique, not null]
  method varchar(40) [not null]
  amount decimal(14,2) [not null]
  reference_no varchar(64) [unique, not null]
  paid_at timestamp [default: 'now()']
}

Table invoices {
  id int [pk, increment]
  order_id int [unique, not null]
  invoice_number varchar(40) [unique, not null]
  tax_amount decimal(12,2) [not null, default: 0]
  grand_total decimal(14,2) [not null]
  efaktur_no varchar(48)
  issued_at timestamp [default: 'now()']
}

Table shipments {
  id int [pk, increment]
  order_id int [not null]
  courier varchar(50) [not null]
  tracking_no varchar(64) [unique, not null]
  status varchar(32) [not null, default: 'manifested']
  shipped_at timestamp [default: 'now()']
}

Table returns {
  id int [pk, increment]
  order_id int [not null]
  reason varchar(180) [not null]
  refund_amount decimal(14,2) [not null]
  status varchar(32) [not null, default: 'requested']
  created_at timestamp [default: 'now()']
}

Table tickets {
  id int [pk, increment]
  ticket_code varchar(32) [unique, not null]
  customer_id int [not null]
  order_id int
  priority ticket_priority [not null, default: 'medium']
  status varchar(32) [not null, default: 'open']
  subject varchar(160) [not null]
}

Table accounts {
  id int [pk, increment]
  code varchar(20) [unique, not null]
  name varchar(120) [not null]
  account_group varchar(40) [not null]
  normal_balance ledger_type [not null]
}

Table ledger_entries {
  id int [pk, increment]
  account_id int [not null]
  order_id int
  entry_type ledger_type [not null]
  amount decimal(14,2) [not null]
  description varchar(180) [not null]
  posted_at timestamp [default: 'now()']
}

Table audit_logs {
  id int [pk, increment]
  actor_id int [not null]
  entity_name varchar(60) [not null]
  action varchar(32) [not null]
  summary varchar(200) [not null]
  logged_at timestamp [default: 'now()']
}

Ref: users.role_id > roles.id
Ref: users.branch_id > branches.id
Ref: warehouses.branch_id > branches.id
Ref: products.category_id > categories.id
Ref: product_suppliers.product_id > products.id
Ref: product_suppliers.supplier_id > suppliers.id
Ref: products.id <> suppliers.id
Ref: bom_items.product_id > products.id
Ref: purchase_requests.warehouse_id > warehouses.id
Ref: purchase_requests.requested_by > users.id
Ref: purchase_orders.pr_id > purchase_requests.id
Ref: purchase_orders.supplier_id > suppliers.id
Ref: purchase_orders.warehouse_id > warehouses.id
Ref: purchase_orders.approved_by > users.id
Ref: work_orders.product_id > products.id
Ref: work_orders.warehouse_id > warehouses.id
Ref: work_orders.supervisor_id > users.id
Ref: inventory_movements.product_id > products.id
Ref: inventory_movements.warehouse_id > warehouses.id
Ref: orders.customer_id > customers.id
Ref: orders.warehouse_id > warehouses.id
Ref: order_items.order_id > orders.id
Ref: order_items.product_id > products.id
Ref: payments.order_id - orders.id
Ref: invoices.order_id - orders.id
Ref: shipments.order_id > orders.id
Ref: returns.order_id > orders.id
Ref: tickets.customer_id > customers.id
Ref: tickets.order_id > orders.id
Ref: ledger_entries.account_id > accounts.id
Ref: ledger_entries.order_id > orders.id
Ref: audit_logs.actor_id > users.id
`;

interface DomainBlueprint {
  code: string;
  domain: string;
  lanes: [string, string, string];
  table: string;
  uiRoute: string;
  processes: Array<{
    name: string;
    op: DbActionOp;
    sla: string;
    api: string;
    error: BpmnErrorStrategy;
    desc: string;
    linkToCode?: string;
    story?: string;
  }>;
}

const DOMAIN_BLUEPRINTS: DomainBlueprint[] = [
  {
    code: "BM-01",
    domain: "01. Strategi & Master Data",
    lanes: ["Admin Pusat", "Data Steward", "Sistem ERP"],
    table: "products",
    uiRoute: "/master",
    processes: [
      {
        name: "Inisiasi Master Data & Kebijakan",
        op: "CREATE",
        sla: "15 menit",
        api: "POST /api/v1/master/bootstrap",
        error: "rollback",
        desc: "Menyiapkan cabang, gudang, bagan akun, peran pengguna, dan parameter harga dasar.",
        linkToCode: "bm_02_01",
        story: "Perjalanan hulu dimulai dari fondasi data master perusahaan: cabang, gudang, SKU produk, vendor, dan aturan RBAC divalidasi sebelum siklus perencanaan dibuka.",
      },
      { name: "Manajemen Cabang & Regional", op: "CREATE", sla: "20 menit", api: "POST /api/v1/branches", error: "rollback", desc: "Registrasi kantor cabang baru beserta zona pengiriman." },
      { name: "Konfigurasi Gudang & Rak", op: "UPDATE", sla: "30 menit", api: "PUT /api/v1/warehouses", error: "retry", desc: "Menentukan kapasitas rak, zona dingin, dan lokasi picking." },
      { name: "Registrasi Produk, SKU & Varian", op: "CREATE", sla: "10 menit", api: "POST /api/v1/products", error: "rollback", desc: "Membuat kode SKU unik, kategori, HPP, dan harga jual." },
      { name: "Katalog Harga & Promo Bertingkat", op: "UPDATE", sla: "15 menit", api: "PATCH /api/v1/pricing", error: "notify", desc: "Mengatur harga grosir, ritel, dan diskon musiman." },
      { name: "Onboarding & Rating Vendor", op: "CREATE", sla: "1 hari", api: "POST /api/v1/suppliers", error: "escalate", desc: "Verifikasi legalitas pemasok, NPWP, dan SLA pengiriman." },
      { name: "Segmentasi & Limit Pelanggan", op: "UPDATE", sla: "2 jam", api: "PATCH /api/v1/customers", error: "notify", desc: "Penetapan segmen B2B/B2C dan batas kredit transaksi." },
      { name: "Pengaturan Hak Akses RBAC", op: "UPDATE", sla: "10 menit", api: "PUT /api/v1/roles/rbac", error: "rollback", desc: "Memetakan izin baca, tulis, dan persetujuan setiap jabatan." },
      { name: "Pemeliharaan Bagan Akun (CoA)", op: "READ", sla: "30 menit", api: "GET /api/v1/accounts", error: "notify", desc: "Memastikan struktur akun aktiva, hutang, pendapatan, dan beban siap pakai." },
      { name: "Master Tarif & Ekspedisi", op: "UPDATE", sla: "1 jam", api: "PUT /api/v1/couriers", error: "retry", desc: "Sinkronisasi daftar kurir, SLA kota tujuan, dan biaya per kilogram." },
    ],
  },
  {
    code: "BM-02",
    domain: "02. Perencanaan & MRP",
    lanes: ["Analis Demand", "Manajer Operasional", "Mesin MRP"],
    table: "purchase_requests",
    uiRoute: "/procurement",
    processes: [
      {
        name: "Perencanaan Kebutuhan & MRP",
        op: "QUERY",
        sla: "1 jam",
        api: "POST /api/v1/mrp/calculate",
        error: "retry",
        desc: "Menghitung defisit stok dan kebutuhan bahan baku lalu meneruskannya ke pengadaan.",
        linkToCode: "bm_03_01",
        story: "Setelah master data siap, mesin MRP memproyeksikan permintaan pasar dan membandingkannya dengan stok aktual gudang untuk melahirkan rencana pengadaan.",
      },
      { name: "Prediksi Penjualan Mingguan", op: "QUERY", sla: "30 menit", api: "GET /api/v1/forecast/weekly", error: "retry", desc: "Analisis tren historis lintas kanal web, POS, dan marketplace." },
      { name: "Evaluasi Min-Max Stok SKU", op: "READ", sla: "15 menit", api: "GET /api/v1/inventory/alerts", error: "notify", desc: "Deteksi SKU kritis yang menyentuh batas pengaman." },
      { name: "Perhitungan Bill of Materials", op: "QUERY", sla: "20 menit", api: "POST /api/v1/bom/explode", error: "rollback", desc: "Memecah kebutuhan bahan baku tiap unit produk jadi." },
      { name: "Rencana Produksi Induk (MPS)", op: "CREATE", sla: "4 jam", api: "POST /api/v1/mps", error: "escalate", desc: "Menyusun jadwal produksi mingguan per lini pabrik." },
      { name: "Alokasi Anggaran Pengadaan", op: "UPDATE", sla: "2 jam", api: "PATCH /api/v1/budgets/procurement", error: "escalate", desc: "Penguncian plafon biaya pembelian terhadap proyeksi arus kas." },
      { name: "Penjadwalan Kapasitas Mesin", op: "UPDATE", sla: "1 jam", api: "PUT /api/v1/capacity/machines", error: "notify", desc: "Menyeimbangkan jam kerja shift operator dan mesin produksi." },
      { name: "Rencana Distribusi Antar Cabang", op: "CREATE", sla: "2 jam", api: "POST /api/v1/distribution/plans", error: "retry", desc: "Pembagian kuota stok dari gudang pusat ke gudang satelit." },
      { name: "Analisis Perputaran Inventaris", op: "QUERY", sla: "45 menit", api: "GET /api/v1/analytics/turnover", error: "skip", desc: "Identifikasi barang fast-moving dan slow-moving." },
      { name: "Persetujuan Target Kuartalan", op: "UPDATE", sla: "1 hari", api: "POST /api/v1/targets/approve", error: "escalate", desc: "Pengesahan target omzet dan efisiensi oleh direksi." },
    ],
  },
  {
    code: "BM-03",
    domain: "03. Pengadaan & Supplier (P2P)",
    lanes: ["Tim Pengadaan", "Manajer Keuangan", "Gudang Penerimaan"],
    table: "purchase_orders",
    uiRoute: "/procurement",
    processes: [
      {
        name: "Siklus PR ke Purchase Order",
        op: "CREATE",
        sla: "2 jam",
        api: "POST /api/v1/purchase-orders",
        error: "rollback",
        desc: "Menerbitkan PO resmi dari PR, meminta persetujuan anggaran, lalu mengirim ke produksi.",
        linkToCode: "bm_04_01",
        story: "Tim pengadaan mengubah permintaan pembelian menjadi Purchase Order resmi kepada pemasok terverifikasi dan mengawal pengiriman bahan baku masuk.",
      },
      { name: "Pengajuan Permintaan Beli (PR)", op: "CREATE", sla: "20 menit", api: "POST /api/v1/purchase-requests", error: "rollback", desc: "Gudang mengajukan kebutuhan pengadaan bahan baku atau barang dagang." },
      { name: "Seleksi & RFQ Multi-Vendor", op: "QUERY", sla: "1 hari", api: "POST /api/v1/rfq/compare", error: "notify", desc: "Membandingkan harga, waktu tunggu, dan rating pemasok." },
      { name: "Negosiasi & Kontrak Harga", op: "UPDATE", sla: "2 hari", api: "PUT /api/v1/contracts", error: "escalate", desc: "Menetapkan harga kontrak tetap dan termin pembayaran TOP." },
      { name: "Approval PO Bertingkat", op: "UPDATE", sla: "4 jam", api: "POST /api/v1/purchase-orders/approve", error: "escalate", desc: "Persetujuan berjenjang berdasarkan nominal transaksi." },
      { name: "Pengiriman ASN dari Supplier", op: "READ", sla: "1 jam", api: "GET /api/v1/asn/incoming", error: "retry", desc: "Menerima jadwal kedatangan truk dan daftar muatan pemasok." },
      { name: "Penerimaan & Surat Jalan", op: "CREATE", sla: "45 menit", api: "POST /api/v1/goods-receipt", error: "rollback", desc: "Mencatat barang tiba dan menerbitkan Goods Receipt Note." },
      { name: "QC & Uji Kualitas Bahan", op: "UPDATE", sla: "2 jam", api: "POST /api/v1/qc/materials", error: "escalate", desc: "Sampling kualitas bahan sebelum dinyatakan layak produksi." },
      { name: "Retur Bahan ke Supplier", op: "DELETE", sla: "1 hari", api: "POST /api/v1/supplier-returns", error: "notify", desc: "Mengembalikan batch cacat dan menerbitkan nota debit vendor." },
      { name: "Verifikasi Invoice 3-Way Match", op: "QUERY", sla: "3 jam", api: "POST /api/v1/ap/three-way-match", error: "rollback", desc: "Mencocokkan PO, Surat Jalan, dan tagihan pemasok." },
    ],
  },
  {
    code: "BM-04",
    domain: "04. Produksi & Manufaktur (MES)",
    lanes: ["PPIC", "Operator Produksi", "QA Manufaktur"],
    table: "work_orders",
    uiRoute: "/production",
    processes: [
      {
        name: "Eksekusi Work Order ke Barang Jadi",
        op: "CREATE",
        sla: "6 jam",
        api: "POST /api/v1/work-orders/execute",
        error: "rollback",
        desc: "Merakit produk dari bahan baku, lolos inspeksi QA, dan mengirim hasil ke gudang WMS.",
        linkToCode: "bm_05_01",
        story: "Bahan baku yang lolos QC masuk ke lantai produksi. Work Order mengontrol pemakaian material, kontrol mutu, dan pencatatan barang jadi.",
      },
      { name: "Penerbitan Work Order (WO)", op: "CREATE", sla: "15 menit", api: "POST /api/v1/work-orders", error: "rollback", desc: "Membuat instruksi kerja produksi beserta target output." },
      { name: "Picking & Pengeluaran Bahan", op: "UPDATE", sla: "30 menit", api: "POST /api/v1/wo/issue-materials", error: "rollback", desc: "Memotong stok bahan baku sesuai resep BOM." },
      { name: "Setup Mesin & Kalibrasi", op: "UPDATE", sla: "45 menit", api: "POST /api/v1/machines/setup", error: "escalate", desc: "Menyiapkan parameter suhu, kecepatan, dan keamanan lini." },
      { name: "Perakitan Lini Produksi", op: "UPDATE", sla: "4 jam", api: "PATCH /api/v1/wo/progress", error: "notify", desc: "Mencatat hasil kerja per shift secara real-time." },
      { name: "In-Process Quality Check", op: "READ", sla: "20 menit", api: "POST /api/v1/qc/in-process", error: "escalate", desc: "Pemeriksaan toleransi fisik di tengah proses perakitan." },
      { name: "Pencatatan Reject & Scrap", op: "CREATE", sla: "15 menit", api: "POST /api/v1/wo/scrap", error: "notify", desc: "Mengisolasi barang gagal dan mencatat rasio susut bahan." },
      { name: "Pengemasan & Barcode Batch", op: "UPDATE", sla: "45 menit", api: "POST /api/v1/wo/pack", error: "retry", desc: "Menempelkan label lot, tanggal produksi, dan QR pelacakan." },
      { name: "Penyerahan Barang Jadi", op: "CREATE", sla: "30 menit", api: "POST /api/v1/inventory/finish-goods", error: "rollback", desc: "Menambah stok produk jadi siap jual di gudang utama." },
      { name: "Kalkulasi HPP & Tutup WO", op: "QUERY", sla: "1 jam", api: "POST /api/v1/wo/close-costing", error: "notify", desc: "Menghitung biaya aktual bahan, tenaga kerja, dan overhead." },
    ],
  },
  {
    code: "BM-05",
    domain: "05. Gudang & Inventaris (WMS)",
    lanes: ["Staf Gudang", "Supervisor WMS", "Sistem Inventaris"],
    table: "inventory_movements",
    uiRoute: "/inventory",
    processes: [
      {
        name: "Putaway & Kesiapan Stok Jual",
        op: "CREATE",
        sla: "45 menit",
        api: "POST /api/v1/wms/putaway",
        error: "retry",
        desc: "Menempatkan produk ke rak FEFO lalu mengaktifkan ketersediaan stok untuk omnichannel.",
        linkToCode: "bm_06_01",
        story: "Sistem WMS mencatat setiap pergerakan stok secara presisi, menempatkan batch dengan prinsip FEFO, dan menyiapkannya bagi seluruh kanal penjualan.",
      },
      { name: "Transfer Stok Antar Gudang", op: "UPDATE", sla: "2 jam", api: "POST /api/v1/wms/transfer", error: "rollback", desc: "Mutasi barang dari gudang pusat ke cabang dengan surat jalan." },
      { name: "Reservasi Stok Pesanan", op: "UPDATE", sla: "5 menit", api: "POST /api/v1/wms/reserve", error: "rollback", desc: "Mengunci saldo stok ketika pesanan sedang menunggu pembayaran." },
      { name: "Stock Opname Berkala", op: "QUERY", sla: "1 hari", api: "POST /api/v1/wms/opname", error: "notify", desc: "Hitung fisik rak dan bandingkan dengan catatan sistem." },
      { name: "Penyesuaian Selisih Stok", op: "UPDATE", sla: "2 jam", api: "POST /api/v1/wms/adjust", error: "escalate", desc: "Memproses koreksi saldo hilang/lebih dengan otorisasi supervisor." },
      { name: "Kontrol Batch & Kadaluarsa", op: "READ", sla: "15 menit", api: "GET /api/v1/wms/expiring", error: "notify", desc: "Peringatan dini untuk lot yang mendekati masa kedaluwarsa." },
      { name: "Proses Cross-Docking Cepat", op: "UPDATE", sla: "1 jam", api: "POST /api/v1/wms/cross-dock", error: "retry", desc: "Meneruskan barang datang langsung ke dermaga kirim tanpa simpan." },
      { name: "Konsolidasi Pallet & Zona", op: "UPDATE", sla: "2 jam", api: "POST /api/v1/wms/consolidate", error: "skip", desc: "Merapikan kapasitas rak untuk efisiensi waktu picking." },
      { name: "Laporan Valuasi Persediaan", op: "QUERY", sla: "30 menit", api: "GET /api/v1/wms/valuation", error: "notify", desc: "Menghitung nilai stok menggunakan metode rata-rata tertimbang." },
      { name: "Audit Keamanan & Akses Gudang", op: "CREATE", sla: "1 hari", api: "POST /api/v1/audit/warehouse", error: "escalate", desc: "Verifikasi CCTV, segel kontainer, dan log akses staf." },
    ],
  },
  {
    code: "BM-06",
    domain: "06. Penjualan & Omnichannel (O2C)",
    lanes: ["Pelanggan", "Sales / Kasir", "Mesin Order"],
    table: "orders",
    uiRoute: "/orders",
    processes: [
      {
        name: "Checkout Omnichannel ke Invoice",
        op: "CREATE",
        sla: "5 menit",
        api: "POST /api/v1/orders/checkout",
        error: "rollback",
        desc: "Menerima order lintas kanal, memotong reservasi stok, dan memicu alur pembayaran.",
        linkToCode: "bm_07_01",
        story: "Memasuki sisi hilir transaksi: pelanggan berbelanja lewat web, POS, WhatsApp, atau marketplace. Sistem langsung mengunci stok dan menerbitkan tagihan.",
      },
      { name: "Pengelolaan Lead & CRM", op: "CREATE", sla: "30 menit", api: "POST /api/v1/crm/leads", error: "skip", desc: "Mencatat prospek baru dari kampanye dan tim penjualan." },
      { name: "Pembuatan Penawaran (Quotation)", op: "CREATE", sla: "2 jam", api: "POST /api/v1/quotations", error: "notify", desc: "Mengirim penawaran resmi lengkap dengan diskon volume B2B." },
      { name: "Sinkron Katalog Marketplace", op: "UPDATE", sla: "10 menit", api: "POST /api/v1/channels/sync", error: "retry", desc: "Memperbarui harga dan stok serentak ke seluruh kanal online." },
      { name: "Transaksi Kasir POS Gerai", op: "CREATE", sla: "2 menit", api: "POST /api/v1/pos/checkout", error: "rollback", desc: "Pemindaian barcode kasir, hitung kembalian, dan cetak struk." },
      { name: "Validasi Kupon & Poin Loyalitas", op: "QUERY", sla: "3 detik", api: "POST /api/v1/promos/validate", error: "notify", desc: "Cek syarat minimum belanja, masa berlaku, dan kuota promo." },
      { name: "Validasi Limit Kredit B2B", op: "QUERY", sla: "5 detik", api: "POST /api/v1/customers/credit-check", error: "escalate", desc: "Memastikan piutang berjalan belum melewati batas kredit." },
      { name: "Konfirmasi Order & e-Invoice", op: "CREATE", sla: "1 menit", api: "POST /api/v1/invoices", error: "retry", desc: "Menerbitkan faktur penjualan unik dengan relasi 1:1 ke order." },
      { name: "Penanganan Pre-Order/Backorder", op: "UPDATE", sla: "4 jam", api: "POST /api/v1/orders/backorder", error: "notify", desc: "Menjadwalkan pemenuhan pesanan otomatis saat stok tiba." },
      { name: "Penutupan Order & Feedback", op: "UPDATE", sla: "1 hari", api: "POST /api/v1/orders/complete", error: "skip", desc: "Menandai transaksi selesai dan meminta ulasan pelanggan." },
    ],
  },
  {
    code: "BM-07",
    domain: "07. Pembayaran & Rekonsiliasi",
    lanes: ["Gateway Pembayaran", "Tim Keuangan", "Sistem Fraud"],
    table: "payments",
    uiRoute: "/orders",
    processes: [
      {
        name: "Verifikasi Pembayaran & Settlement",
        op: "CREATE",
        sla: "1 menit",
        api: "POST /api/v1/payments/verify",
        error: "rollback",
        desc: "Memvalidasi pembayaran QRIS/VA secara real-time lalu memicu pengiriman logistik.",
        linkToCode: "bm_08_01",
        story: "Gateway pembayaran memvalidasi dana masuk dengan pemeriksaan anti-fraud dan relasi satu-ke-satu ke order, lalu melepaskan perintah kirim ke tim logistik.",
      },
      { name: "Generate QRIS & Virtual Account", op: "CREATE", sla: "3 detik", api: "POST /api/v1/payments/va", error: "retry", desc: "Membuat kode bayar unik lengkap dengan batas waktu kadaluarsa." },
      { name: "Webhook Callback Payment", op: "UPDATE", sla: "5 detik", api: "POST /api/v1/webhooks/payment", error: "retry", desc: "Memproses notifikasi lunas secara idempoten dan aman." },
      { name: "Verifikasi Transfer Manual", op: "UPDATE", sla: "1 jam", api: "POST /api/v1/payments/manual-verify", error: "escalate", desc: "Finance memeriksa bukti transfer dan mutasi rekening koran." },
      { name: "Split Payment & Skema Cicilan", op: "CREATE", sla: "10 menit", api: "POST /api/v1/payments/installment", error: "rollback", desc: "Membagi tagihan besar ke beberapa instrumen pembayaran." },
      { name: "Pengelolaan Uang Muka (DP)", op: "UPDATE", sla: "30 menit", api: "POST /api/v1/payments/dp", error: "notify", desc: "Mencatat DP pelanggan sebelum barang mulai diproduksi." },
      { name: "Rekonsiliasi Bank Otomatis", op: "QUERY", sla: "1 jam", api: "POST /api/v1/finance/bank-recon", error: "notify", desc: "Mencocokkan mutasi bank harian terhadap buku kas sistem." },
      { name: "Deteksi Transaksi Anomali", op: "QUERY", sla: "2 detik", api: "POST /api/v1/fraud/score", error: "escalate", desc: "Menahan transaksi berisiko tinggi untuk tinjauan manual." },
      { name: "Settlement Dana Marketplace", op: "UPDATE", sla: "1 hari", api: "POST /api/v1/finance/settlement", error: "retry", desc: "Merekonsiliasi potongan biaya admin platform marketplace." },
      { name: "Penagihan Piutang & Hutang", op: "READ", sla: "2 jam", api: "GET /api/v1/finance/aging", error: "notify", desc: "Pengingat otomatis untuk faktur mendekati jatuh tempo." },
    ],
  },
  {
    code: "BM-08",
    domain: "08. Logistik & Pengiriman (TMS)",
    lanes: ["Tim Logistik", "Armada / Kurir", "Sistem TMS"],
    table: "shipments",
    uiRoute: "/logistics",
    processes: [
      {
        name: "Pemenuhan Kirim & e-POD",
        op: "CREATE",
        sla: "24 jam",
        api: "POST /api/v1/shipments/dispatch",
        error: "retry",
        desc: "Mencetak resi, mengirim paket lewat kurir, dan meneruskan kasus komplain ke purna jual.",
        linkToCode: "bm_09_01",
        story: "Tim logistik mengemas pesanan, mencetak nomor resi ekspedisi, memantau perjalanan paket secara langsung, dan mengonfirmasi bukti terima digital.",
      },
      { name: "Pemilihan Kurir & Cek Tarif", op: "QUERY", sla: "5 detik", api: "POST /api/v1/tms/rates", error: "retry", desc: "Membandingkan ongkos kirim dan estimasi waktu tiba." },
      { name: "Pencetakan Label & Nomor Resi", op: "CREATE", sla: "10 menit", api: "POST /api/v1/tms/labels", error: "retry", desc: "Generate resi barcode untuk ditempel pada paket." },
      { name: "Penjadwalan Pickup Armada", op: "UPDATE", sla: "2 jam", api: "POST /api/v1/tms/pickup", error: "notify", desc: "Mengatur jendela waktu penjemputan paket oleh kurir." },
      { name: "Manifest Muatan Kendaraan", op: "CREATE", sla: "30 menit", api: "POST /api/v1/tms/manifest", error: "rollback", desc: "Merekap daftar paket dan berat total dalam satu truk." },
      { name: "Pelacakan Status Pengiriman", op: "READ", sla: "15 menit", api: "GET /api/v1/tms/tracking", error: "retry", desc: "Sinkronisasi checkpoint kurir dan broadcast ke pelanggan." },
      { name: "Bukti Terima Digital (e-POD)", op: "UPDATE", sla: "5 menit", api: "POST /api/v1/tms/epod", error: "retry", desc: "Menyimpan foto serah terima dan tanda tangan penerima." },
      { name: "Penanganan Kirim Gagal", op: "UPDATE", sla: "4 jam", api: "POST /api/v1/tms/redeliver", error: "notify", desc: "Penjadwalan ulang antar saat penerima tidak berada di lokasi." },
      { name: "Klaim Asuransi Pengiriman", op: "CREATE", sla: "2 hari", api: "POST /api/v1/tms/claims", error: "escalate", desc: "Pengajuan ganti rugi atas paket rusak atau hilang di perjalanan." },
      { name: "Evaluasi SLA Ekspedisi", op: "QUERY", sla: "1 minggu", api: "GET /api/v1/tms/sla-report", error: "skip", desc: "Penilaian ketepatan waktu tiap mitra logistik bulanan." },
    ],
  },
  {
    code: "BM-09",
    domain: "09. Purna Jual & Retur",
    lanes: ["Layanan Pelanggan", "Gudang Retur", "Manajer CS"],
    table: "returns",
    uiRoute: "/orders",
    processes: [
      {
        name: "Penanganan Retur & Refund",
        op: "CREATE",
        sla: "2 hari",
        api: "POST /api/v1/returns/process",
        error: "escalate",
        desc: "Memvalidasi klaim SLA 7 hari, memeriksa fisik retur, dan memicu jurnal akuntansi.",
        linkToCode: "bm_10_01",
        story: "Jika pelanggan mengajukan keluhan atau retur dalam masa garansi 7 hari, tim CS memverifikasi bukti, gudang mengecek kondisi fisik, dan keputusan refund diteruskan ke keuangan.",
      },
      { name: "Registrasi Tiket Komplain", op: "CREATE", sla: "15 menit", api: "POST /api/v1/tickets", error: "notify", desc: "Mencatat aduan dari WhatsApp, email, maupun marketplace." },
      { name: "Validasi Garansi & SLA 7 Hari", op: "QUERY", sla: "1 jam", api: "POST /api/v1/returns/eligibility", error: "skip", desc: "Memeriksa masa retur dan kesesuaian nomor resi." },
      { name: "Penjemputan Barang Retur", op: "CREATE", sla: "1 hari", api: "POST /api/v1/returns/pickup", error: "retry", desc: "Menerbitkan resi retur balik ke gudang inspeksi." },
      { name: "Inspeksi Fisik Barang Retur", op: "UPDATE", sla: "4 jam", api: "POST /api/v1/returns/inspect", error: "notify", desc: "Menentukan apakah barang layak restock atau rusak." },
      { name: "Keputusan Restock vs Scrap", op: "UPDATE", sla: "2 jam", api: "POST /api/v1/returns/disposition", error: "rollback", desc: "Pembaruan status persediaan hasil inspeksi." },
      { name: "Persetujuan Refund Dana", op: "UPDATE", sla: "1 hari", api: "POST /api/v1/returns/refund", error: "escalate", desc: "Otorisasi transfer pengembalian dana kepada pelanggan." },
      { name: "Penukaran Barang (Exchange)", op: "CREATE", sla: "1 hari", api: "POST /api/v1/returns/exchange", error: "rollback", desc: "Membuat pesanan pengganti nol rupiah dengan stok baru." },
      { name: "Penerbitan Credit Note", op: "CREATE", sla: "2 jam", api: "POST /api/v1/finance/credit-note", error: "rollback", desc: "Menerbitkan nota kredit untuk memotong tagihan B2B berikutnya." },
      { name: "Survei Kepuasan CSAT", op: "CREATE", sla: "1 hari", api: "POST /api/v1/crm/csat", error: "skip", desc: "Mengukur skor kepuasan setelah tiket komplain ditutup." },
    ],
  },
  {
    code: "BM-10",
    domain: "10. Keuangan, Pajak & Audit",
    lanes: ["Akuntansi", "Pajak & Kepatuhan", "Auditor Internal"],
    table: "ledger_entries",
    uiRoute: "/finance",
    processes: [
      {
        name: "Posting Jurnal & Tutup Buku",
        op: "CREATE",
        sla: "1 jam",
        api: "POST /api/v1/ledger/post",
        error: "rollback",
        desc: "Mencatat jurnal debit/kredit seimbang, menghitung pajak, dan menutup audit trail akhir.",
        story: "Sebagai muara hilir seluruh sistem, setiap transaksi penjualan, pembelian, produksi, hingga refund bermuara menjadi jurnal buku besar yang seimbang dan siap diaudit.",
      },
      { name: "Buku Besar & Neraca Saldo", op: "QUERY", sla: "30 menit", api: "GET /api/v1/ledger/trial-balance", error: "notify", desc: "Merekap posisi saldo debit dan kredit seluruh akun CoA." },
      { name: "Perhitungan Pajak PPN & PPh", op: "QUERY", sla: "2 jam", api: "POST /api/v1/tax/calculate", error: "escalate", desc: "Menghitung kewajiban pajak keluaran dan masukan masa." },
      { name: "Penerbitan e-Faktur Pajak", op: "CREATE", sla: "1 jam", api: "POST /api/v1/tax/efaktur", error: "retry", desc: "Mengirim data faktur pajak elektronik sesuai nomor seri." },
      { name: "Rekonsiliasi Kas Kecil", op: "UPDATE", sla: "2 jam", api: "POST /api/v1/finance/petty-cash", error: "notify", desc: "Memvalidasi bukti kuitansi pengeluaran operasional cabang." },
      { name: "Manajemen Aset & Depresiasi", op: "UPDATE", sla: "1 bulan", api: "POST /api/v1/assets/depreciate", error: "rollback", desc: "Menghitung penyusutan aset tetap secara otomatis tiap bulan." },
      { name: "Laporan Laba Rugi (P&L)", op: "QUERY", sla: "1 jam", api: "GET /api/v1/reports/pnl", error: "notify", desc: "Ringkasan pendapatan, HPP, beban operasional, dan laba bersih." },
      { name: "Laporan Arus Kas", op: "QUERY", sla: "1 jam", api: "GET /api/v1/reports/cashflow", error: "notify", desc: "Klasifikasi kas masuk dan keluar aktivitas operasi & investasi." },
      { name: "Tutup Buku Bulanan", op: "UPDATE", sla: "1 hari", api: "POST /api/v1/finance/period-close", error: "escalate", desc: "Mengunci periode akuntansi agar tidak ada perubahan retroaktif." },
      { name: "Audit Trail & Kepatuhan ISO", op: "READ", sla: "2 jam", api: "GET /api/v1/audit/logs", error: "notify", desc: "Penelusuran seluruh log aktivitas pengguna untuk kebutuhan audit." },
    ],
  },
];

function buildDiagramNodesAndEdges(
  domainIdx: number,
  procIdx: number,
  bp: DomainBlueprint,
  proc: DomainBlueprint["processes"][number],
  diagramId: string,
  allIdLookup: Record<string, string>
): BpmnDiagramItem {
  const [lane1, lane2, lane3] = bp.lanes;
  const p = `${diagramId}_`;
  const linkedId = proc.linkToCode ? allIdLookup[proc.linkToCode] : undefined;

  const nodes: BpmnNode[] = [
    {
      id: `${p}start`,
      type: "start",
      label: "Mulai",
      lane: lane1,
      x: 58,
      y: 74,
      actorRole: lane1,
      slaDuration: "Instan",
      targetUiRoute: bp.uiRoute,
      description: `Pemicu proses ${proc.name}.`,
      storyNarration: proc.story,
      pauseAfterMs: 2600,
    },
    {
      id: `${p}task`,
      type: "task",
      label: proc.name,
      lane: lane1,
      x: 184,
      y: 66,
      actorRole: lane1,
      slaDuration: proc.sla,
      apiEndpoint: proc.api,
      errorHandling: proc.error,
      targetUiRoute: bp.uiRoute,
      description: proc.desc,
      pauseAfterMs: 2400,
    },
    {
      id: `${p}gw`,
      type: "gateway",
      label: "Valid?",
      lane: lane2,
      x: 330,
      y: 222,
      actorRole: lane2,
      slaDuration: "5 menit",
      errorHandling: "escalate",
      description: `Pemeriksaan otorisasi & kepatuhan bisnis untuk ${proc.name}.`,
      pauseAfterMs: 1800,
    },
    {
      id: `${p}db`,
      type: "db_action",
      label: `${proc.op} ${bp.table}`,
      lane: lane3,
      x: 422,
      y: 368,
      actorRole: lane3,
      dbOperation: proc.op,
      targetTable: bp.table,
      apiEndpoint: proc.api,
      errorHandling: proc.error,
      targetUiRoute: bp.uiRoute,
      queryTemplate:
        proc.op === "READ" || proc.op === "QUERY"
          ? `SELECT * FROM ${bp.table} ORDER BY id DESC LIMIT 10;`
          : proc.op === "DELETE"
          ? `DELETE FROM ${bp.table} WHERE id = :id;`
          : proc.op === "UPDATE"
          ? `UPDATE ${bp.table} SET status = 'processed' WHERE id = :id;`
          : `INSERT INTO ${bp.table} (id) VALUES (:next_id);`,
      description: `Eksekusi aksi database ${proc.op} pada tabel ${bp.table}.`,
      pauseAfterMs: 2200,
    },
    {
      id: `${p}msg`,
      type: "message_event",
      label: "Notif",
      lane: lane2,
      x: 590,
      y: 226,
      actorRole: lane2,
      slaDuration: "10 detik",
      apiEndpoint: "POST /api/v1/webhooks/notify",
      errorHandling: "retry",
      description: "Kirim pembaruan status ke aktor terkait & audit log.",
      pauseAfterMs: 1600,
    },
  ];

  const edges = [
    { id: `${p}e1`, from: `${p}start`, to: `${p}task`, label: "Input" },
    { id: `${p}e2`, from: `${p}task`, to: `${p}gw`, label: "Validasi" },
    { id: `${p}e3`, from: `${p}gw`, to: `${p}db`, label: "Lolos" },
    { id: `${p}e4`, from: `${p}db`, to: `${p}msg`, label: "Sukses" },
  ];

  if (linkedId) {
    nodes.push({
      id: `${p}next`,
      type: "call_activity",
      label: "Lanjut Domain Berikut",
      lane: lane1,
      x: 556,
      y: 66,
      actorRole: lane2,
      linkedDiagramId: linkedId,
      targetUiRoute: bp.uiRoute,
      slaDuration: proc.sla,
      description: `Meneruskan konteks transaksi menuju tahap domain berikutnya dalam rantai hulu–hilir.`,
      pauseAfterMs: 2200,
    });
    edges.push({ id: `${p}e5`, from: `${p}msg`, to: `${p}next`, label: "Lanjut" });
  } else {
    nodes.push({
      id: `${p}end`,
      type: "end",
      label: "Selesai",
      lane: lane1,
      x: 646,
      y: 74,
      actorRole: lane1,
      targetUiRoute: bp.uiRoute,
      description: `Tahap ${proc.name} tuntas dan tercatat pada audit trail.`,
      pauseAfterMs: 1600,
    });
    edges.push({ id: `${p}e5`, from: `${p}msg`, to: `${p}end`, label: "Tutup" });
  }

  return {
    id: diagramId,
    code: `${bp.code}.${String(procIdx + 1).padStart(2, "0")}`,
    name: `${bp.code}.${String(procIdx + 1).padStart(2, "0")} ${proc.name}`,
    domain: bp.domain,
    description: `${proc.desc} (Domain ${domainIdx + 1}/10).`,
    diagram: {
      lanes: [lane1, lane2, lane3],
      nodes,
      edges,
    },
  };
}

export function createEnterpriseProject(): StudioProject {
  const schema = parseDbml(ENTERPRISE_DBML);
  const now = new Date().toISOString();

  // Pre-build stable ID map so backbone cross-domain links resolve cleanly
  const idLookup: Record<string, string> = {};
  DOMAIN_BLUEPRINTS.forEach((_bp, dIdx) => {
    for (let pIdx = 0; pIdx < 10; pIdx++) {
      const key = `bm_${String(dIdx + 1).padStart(2, "0")}_${String(pIdx + 1).padStart(2, "0")}`;
      idLookup[key] = `ent_${key}`;
    }
  });

  // Build exactly 100 BPMN diagrams (10 Domains × 10 Processes)
  const bpmnDiagrams: BpmnDiagramItem[] = [];
  DOMAIN_BLUEPRINTS.forEach((bp, dIdx) => {
    bp.processes.forEach((proc, pIdx) => {
      const diagId = `ent_bm_${String(dIdx + 1).padStart(2, "0")}_${String(pIdx + 1).padStart(2, "0")}`;
      bpmnDiagrams.push(buildDiagramNodesAndEdges(dIdx, pIdx, bp, proc, diagId, idLookup));
    });
  });

  const reusableComponents: BpmnReusableComponent[] = [
    {
      id: "ent_rc_01",
      name: "DB Read Produk & Stok",
      category: "db",
      nodeType: "db_action",
      dbOperation: "READ",
      targetTable: "products",
      queryTemplate: "SELECT id, sku, name, stock, min_stock FROM products WHERE stock <= min_stock;",
      actorRole: "Mesin Inventaris",
      slaDuration: "3 detik",
      apiEndpoint: "GET /api/v1/products/low-stock",
      errorHandling: "retry",
      targetUiRoute: "/inventory",
      storyNarration: "Sistem membaca saldo stok seluruh SKU dan menyorot item yang menyentuh batas minimum.",
      pauseAfterMs: 2200,
      description: "Ambil daftar produk dengan stok di bawah minimum.",
      tags: ["wms", "stok", "read"],
    },
    {
      id: "ent_rc_02",
      name: "DB Create Purchase Order",
      category: "db",
      nodeType: "db_action",
      dbOperation: "CREATE",
      targetTable: "purchase_orders",
      queryTemplate: "INSERT INTO purchase_orders (po_number, status, total_cost) VALUES ('PO-2026-101', 'draft', 8500000);",
      actorRole: "Tim Pengadaan",
      slaDuration: "15 menit",
      apiEndpoint: "POST /api/v1/purchase-orders",
      errorHandling: "rollback",
      targetUiRoute: "/procurement",
      description: "Buat draf PO baru ke pemasok terpilih.",
      tags: ["p2p", "po", "create"],
    },
    {
      id: "ent_rc_03",
      name: "DB Create Work Order",
      category: "db",
      nodeType: "db_action",
      dbOperation: "CREATE",
      targetTable: "work_orders",
      queryTemplate: "INSERT INTO work_orders (wo_number, planned_qty, status) VALUES ('WO-2026-088', 250, 'planned');",
      actorRole: "PPIC",
      slaDuration: "20 menit",
      apiEndpoint: "POST /api/v1/work-orders",
      errorHandling: "rollback",
      targetUiRoute: "/production",
      description: "Terbitkan Work Order manufaktur baru dari kebutuhan MPS.",
      tags: ["mes", "produksi"],
    },
    {
      id: "ent_rc_04",
      name: "DB Update Mutasi Stok",
      category: "db",
      nodeType: "db_action",
      dbOperation: "UPDATE",
      targetTable: "products",
      queryTemplate: "UPDATE products SET stock = stock + 100 WHERE id = 1;",
      actorRole: "Supervisor WMS",
      slaDuration: "5 detik",
      apiEndpoint: "PATCH /api/v1/products/stock",
      errorHandling: "rollback",
      targetUiRoute: "/inventory",
      description: "Tambahkan atau kurangi saldo stok hasil transaksi/produksi.",
      tags: ["wms", "update"],
    },
    {
      id: "ent_rc_05",
      name: "DB Delete Draft PR/PO",
      category: "db",
      nodeType: "db_action",
      dbOperation: "DELETE",
      targetTable: "purchase_orders",
      queryTemplate: "DELETE FROM purchase_orders WHERE status = 'draft' AND id = :id;",
      actorRole: "Manajer Pengadaan",
      slaDuration: "10 menit",
      apiEndpoint: "DELETE /api/v1/purchase-orders/:id",
      errorHandling: "escalate",
      targetUiRoute: "/procurement",
      description: "Hapus draf pembelian yang dibatalkan sebelum disetujui.",
      tags: ["p2p", "delete"],
    },
    {
      id: "ent_rc_06",
      name: "DB Create Order Omnichannel",
      category: "db",
      nodeType: "db_action",
      dbOperation: "CREATE",
      targetTable: "orders",
      queryTemplate: "INSERT INTO orders (order_code, channel, status, total_amount) VALUES ('ORD-2026-99', 'web', 'confirmed', 485000);",
      actorRole: "Mesin Order",
      slaDuration: "3 detik",
      apiEndpoint: "POST /api/v1/orders",
      errorHandling: "rollback",
      targetUiRoute: "/orders",
      description: "Catat pesanan baru dari web, mobile, POS, atau marketplace.",
      tags: ["o2c", "order"],
    },
    {
      id: "ent_rc_07",
      name: "DB Query 3-Way Match",
      category: "finance",
      nodeType: "db_action",
      dbOperation: "QUERY",
      targetTable: "purchase_orders",
      queryTemplate: "SELECT po_number, status, total_cost FROM purchase_orders WHERE status = 'received';",
      actorRole: "Akuntansi AP",
      slaDuration: "30 menit",
      apiEndpoint: "POST /api/v1/ap/three-way-match",
      errorHandling: "escalate",
      targetUiRoute: "/finance",
      description: "Pencocokan otomatis PO, surat jalan, dan tagihan vendor.",
      tags: ["finance", "ap"],
    },
    {
      id: "ent_rc_08",
      name: "DB Create Jurnal Buku Besar",
      category: "finance",
      nodeType: "db_action",
      dbOperation: "CREATE",
      targetTable: "ledger_entries",
      queryTemplate: "INSERT INTO ledger_entries (entry_type, amount, description) VALUES ('credit', 485000, 'Penjualan Omnichannel');",
      actorRole: "Sistem Akuntansi",
      slaDuration: "5 detik",
      apiEndpoint: "POST /api/v1/ledger/post",
      errorHandling: "rollback",
      targetUiRoute: "/finance",
      description: "Posting jurnal debit/kredit otomatis ke CoA.",
      tags: ["finance", "ledger"],
    },
    {
      id: "ent_rc_09",
      name: "DB Read Audit Trail",
      category: "auth",
      nodeType: "db_action",
      dbOperation: "READ",
      targetTable: "audit_logs",
      queryTemplate: "SELECT entity_name, action, summary, logged_at FROM audit_logs ORDER BY id DESC LIMIT 20;",
      actorRole: "Auditor Internal",
      slaDuration: "10 detik",
      apiEndpoint: "GET /api/v1/audit/logs",
      errorHandling: "notify",
      targetUiRoute: "/finance",
      description: "Ambil riwayat aktivitas sensitif untuk kepatuhan ISO.",
      tags: ["audit", "iso"],
    },
    {
      id: "ent_rc_10",
      name: "Validasi Sesi JWT & RBAC",
      category: "auth",
      nodeType: "service",
      actorRole: "API Gateway",
      slaDuration: "200 ms",
      apiEndpoint: "POST /api/v1/auth/verify",
      errorHandling: "rollback",
      description: "Verifikasi token pengguna, role, cabang, dan plafon otorisasi.",
      tags: ["security", "rbac"],
    },
    {
      id: "ent_rc_11",
      name: "Pemeriksaan Fraud & Anomali",
      category: "auth",
      nodeType: "service",
      actorRole: "Sistem Fraud",
      slaDuration: "2 detik",
      apiEndpoint: "POST /api/v1/fraud/check",
      errorHandling: "escalate",
      description: "Skoring risiko transaksi abnormal sebelum settlement.",
      tags: ["fraud", "risk"],
    },
    {
      id: "ent_rc_12",
      name: "Generate e-Faktur Pajak",
      category: "finance",
      nodeType: "service",
      actorRole: "Tim Pajak",
      slaDuration: "1 menit",
      apiEndpoint: "POST /api/v1/tax/efaktur",
      errorHandling: "retry",
      targetUiRoute: "/finance",
      description: "Pembuatan nomor faktur pajak elektronik PPN/PPh otomatis.",
      tags: ["tax", "pajak"],
    },
    {
      id: "ent_rc_13",
      name: "Generate Resi & Tracking",
      category: "logistics",
      nodeType: "service",
      actorRole: "Sistem TMS",
      slaDuration: "15 detik",
      apiEndpoint: "POST /api/v1/tms/dispatch",
      errorHandling: "retry",
      targetUiRoute: "/logistics",
      description: "Permintaan nomor resi ke API kurir dan penjadwalan pickup.",
      tags: ["tms", "kurir"],
    },
    {
      id: "ent_rc_14",
      name: "Webhook Notifikasi WA/Email",
      category: "notification",
      nodeType: "message_event",
      actorRole: "Notification Bus",
      slaDuration: "5 detik",
      apiEndpoint: "POST /api/v1/webhooks/notify",
      errorHandling: "retry",
      description: "Kirim pembaruan status order, PO, atau tiket ke WhatsApp/Email.",
      tags: ["notif", "webhook"],
    },
    {
      id: "ent_rc_15",
      name: "Link: Pengadaan & PO",
      category: "custom",
      nodeType: "call_activity",
      linkedDiagramId: "ent_bm_03_01",
      targetUiRoute: "/procurement",
      description: "Panggil sub-alur Domain 03 (Pengadaan & Supplier P2P).",
      tags: ["link", "p2p"],
    },
    {
      id: "ent_rc_16",
      name: "Link: Produksi & MES",
      category: "custom",
      nodeType: "call_activity",
      linkedDiagramId: "ent_bm_04_01",
      targetUiRoute: "/production",
      description: "Panggil sub-alur Domain 04 (Produksi & Manufaktur).",
      tags: ["link", "mes"],
    },
    {
      id: "ent_rc_17",
      name: "Link: Order & Pembayaran",
      category: "custom",
      nodeType: "call_activity",
      linkedDiagramId: "ent_bm_06_01",
      targetUiRoute: "/orders",
      description: "Panggil sub-alur Domain 06 (Penjualan & Omnichannel).",
      tags: ["link", "o2c"],
    },
    {
      id: "ent_rc_18",
      name: "Link: Jurnal & Audit Akhir",
      category: "finance",
      nodeType: "call_activity",
      linkedDiagramId: "ent_bm_10_01",
      targetUiRoute: "/finance",
      description: "Panggil sub-alur Domain 10 (Keuangan, Pajak & Audit).",
      tags: ["link", "finance"],
    },
  ];

  // Clean 4-column height-aware grid for all 24 tables (116px horizontal gutter)
  const colXs = [32, 396, 760, 1124];
  const erdPositions: Record<string, { x: number; y: number }> = {};
  let currentY = 32;
  for (let r = 0; r < schema.tables.length; r += 4) {
    const slice = schema.tables.slice(r, r + 4);
    let maxH = 180;
    slice.forEach((t, cIdx) => {
      erdPositions[t.name] = { x: colXs[cIdx], y: currentY };
      maxH = Math.max(maxH, 36 + t.columns.length * 26 + 30 + 18);
    });
    currentY += maxH + 44;
  }

  const sqlObjects = createDefaultDbObjects(schema, "sql");
  const nosqlObjects = createDefaultDbObjects(schema, "nosql");

  const customDbObjects = [
    {
      id: "ent_v_channel",
      name: "v_ringkasan_channel",
      type: "view" as const,
      engine: "sql" as const,
      targetTable: "orders",
      description: "Ringkasan jumlah order dan omzet lintas 6 kanal penjualan omnichannel.",
      code: "CREATE OR REPLACE VIEW v_ringkasan_channel AS\nSELECT channel, COUNT(*) AS total_order, SUM(total_amount) AS omzet FROM orders GROUP BY channel;",
      updatedAt: now,
    },
    {
      id: "ent_v_po",
      name: "v_ringkasan_pengadaan",
      type: "view" as const,
      engine: "sql" as const,
      targetTable: "purchase_orders",
      description: "Rekap nilai pembelian PO berdasarkan status pengadaan.",
      code: "CREATE OR REPLACE VIEW v_ringkasan_pengadaan AS\nSELECT status, COUNT(*) AS total_po, SUM(total_cost) AS nilai_po FROM purchase_orders GROUP BY status;",
      updatedAt: now,
    },
    ...sqlObjects,
    ...nosqlObjects,
  ];

  const mockSettings = { rowCount: 10, locale: "id" as const, seed: 2026 };
  const mockData = generateMockData(schema, mockSettings);

  return {
    id: ENTERPRISE_PROJECT_ID,
    name: "Nusantara Enterprise ERP (100 BPMN)",
    description:
      "Arsitektur super-lengkap hulu ke hilir: 100 diagram BPMN (10 domain bisnis), 18 komponen reusable, 24 tabel SQL/NoSQL, 8 halaman UI, dan tour presentasi bersuara.",
    updatedAt: now,
    activeBpmnId: bpmnDiagrams[0].id,
    bpmn: bpmnDiagrams[0].diagram,
    bpmnDiagrams,
    reusableComponents,
    dbEngine: "sql",
    dbml: ENTERPRISE_DBML,
    nosqlSchema: dbmlToNosqlJson(schema, "nusantara_enterprise_erp"),
    dbObjects: customDbObjects,
    lastQuerySql:
      "SELECT channel, COUNT(*) AS total_order, SUM(total_amount) AS omzet FROM orders GROUP BY channel ORDER BY omzet DESC;",
    lastQueryNosql:
      'db.orders.aggregate([\n  { "$group": { "_id": "$channel", "total_order": { "$sum": 1 }, "omzet": { "$sum": "$total_amount" } } },\n  { "$sort": { "omzet": -1 } }\n])',
    erdPositions,
    mockSettings,
    mockData,
    uiPages: [
      {
        id: "ent_p1",
        name: "Executive Dashboard",
        route: "/dashboard",
        components: [
          { id: "ep1_1", type: "navbar", title: "Nusantara ERP", subtitle: "100 BPMN · 24 Entitas · Hulu–Hilir", width: "full", visible: true },
          { id: "ep1_2", type: "hero", title: "Pusat Kendali Enterprise Hulu ke Hilir", subtitle: "Monitor pengadaan PO, produksi MES, inventaris WMS, omnichannel, logistik TMS, hingga buku besar.", width: "full", accent: "#2563EB", actionType: "navigate", actionTarget: "/orders", visible: true },
          { id: "ep1_3", type: "stats", title: "KPI Transaksi Omnichannel", tableBinding: "orders", width: "full", visible: true },
          { id: "ep1_4", type: "chart", title: "Omzet Per Kanal Penjualan", tableBinding: "orders", width: "half", visible: true },
          { id: "ep1_5", type: "chart", title: "Nilai Pengadaan PO Supplier", tableBinding: "purchase_orders", width: "half", visible: true },
          { id: "ep1_6", type: "button", title: "Master & RBAC", subtitle: "Cabang · Produk · Vendor", width: "third", accent: "#0F172A", actionType: "navigate", actionTarget: "/master", visible: true },
          { id: "ep1_7", type: "button", title: "Produksi & WMS", subtitle: "Work Order · Mutasi Stok", width: "third", accent: "#2563EB", actionType: "navigate", actionTarget: "/production", visible: true },
          { id: "ep1_8", type: "button", title: "Keuangan & Audit", subtitle: "Ledger · Pajak · ISO", width: "third", accent: "#15803D", actionType: "navigate", actionTarget: "/finance", visible: true },
        ],
      },
      {
        id: "ent_p2",
        name: "Master Data & RBAC",
        route: "/master",
        components: [
          { id: "ep2_1", type: "navbar", title: "Nusantara ERP", subtitle: "Domain 01: Strategi & Master Data", width: "full", visible: true },
          { id: "ep2_2", type: "table", title: "Cabang & Regional", tableBinding: "branches", width: "half", visible: true },
          { id: "ep2_3", type: "table", title: "Hak Akses & Peran (RBAC)", tableBinding: "roles", width: "half", visible: true },
          { id: "ep2_4", type: "table", title: "Katalog Produk & SKU", tableBinding: "products", width: "full", visible: true },
        ],
      },
      {
        id: "ent_p3",
        name: "Pengadaan & PO (P2P)",
        route: "/procurement",
        components: [
          { id: "ep3_1", type: "navbar", title: "Nusantara ERP", subtitle: "Domain 02–03: MRP & Pengadaan", width: "full", visible: true },
          { id: "ep3_2", type: "form", title: "Ajukan Purchase Order", tableBinding: "purchase_orders", width: "half", actionType: "submit_form", visible: true },
          { id: "ep3_3", type: "table", title: "Relasi Produk & Supplier (N:M)", tableBinding: "product_suppliers", width: "half", visible: true },
          { id: "ep3_4", type: "table", title: "Daftar Purchase Order", tableBinding: "purchase_orders", width: "full", visible: true },
        ],
      },
      {
        id: "ent_p4",
        name: "Produksi & Manufaktur (MES)",
        route: "/production",
        components: [
          { id: "ep4_1", type: "navbar", title: "Nusantara ERP", subtitle: "Domain 04: Work Order & BOM", width: "full", visible: true },
          { id: "ep4_2", type: "stats", title: "Ringkasan Work Order", tableBinding: "work_orders", width: "full", visible: true },
          { id: "ep4_3", type: "table", title: "Antrean Work Order Pabrik", tableBinding: "work_orders", width: "half", visible: true },
          { id: "ep4_4", type: "table", title: "Resep Material (BOM)", tableBinding: "bom_items", width: "half", visible: true },
        ],
      },
      {
        id: "ent_p5",
        name: "Gudang & Inventaris (WMS)",
        route: "/inventory",
        components: [
          { id: "ep5_1", type: "navbar", title: "Nusantara ERP", subtitle: "Domain 05: Putaway & Mutasi FEFO", width: "full", visible: true },
          { id: "ep5_2", type: "card_grid", title: "Saldo Stok Produk", tableBinding: "products", width: "full", visible: true },
          { id: "ep5_3", type: "table", title: "Riwayat Mutasi Gudang", tableBinding: "inventory_movements", width: "full", visible: true },
        ],
      },
      {
        id: "ent_p6",
        name: "Order, Bayar & Retur (O2C)",
        route: "/orders",
        components: [
          { id: "ep6_1", type: "navbar", title: "Nusantara ERP", subtitle: "Domain 06–09: Omnichannel & Purna Jual", width: "full", visible: true },
          { id: "ep6_2", type: "search", title: "Cari Order / Kode Resi / Tiket", tableBinding: "orders", width: "full", visible: true },
          { id: "ep6_3", type: "table", title: "Transaksi Pesanan Omnichannel", tableBinding: "orders", width: "full", visible: true },
          { id: "ep6_4", type: "table", title: "Pembayaran Terverifikasi (1:1)", tableBinding: "payments", width: "half", visible: true },
          { id: "ep6_5", type: "table", title: "Retur & Klaim Garansi", tableBinding: "returns", width: "half", visible: true },
        ],
      },
      {
        id: "ent_p7",
        name: "Logistik & Pengiriman (TMS)",
        route: "/logistics",
        components: [
          { id: "ep7_1", type: "navbar", title: "Nusantara ERP", subtitle: "Domain 08: Armada, Resi & e-POD", width: "full", visible: true },
          { id: "ep7_2", type: "stats", title: "Status Manifest Pengiriman", tableBinding: "shipments", width: "full", visible: true },
          { id: "ep7_3", type: "table", title: "Daftar Pengiriman & Resi", tableBinding: "shipments", width: "full", visible: true },
        ],
      },
      {
        id: "ent_p8",
        name: "Keuangan, Pajak & Audit",
        route: "/finance",
        components: [
          { id: "ep8_1", type: "navbar", title: "Nusantara ERP", subtitle: "Domain 10: Ledger, e-Faktur & ISO", width: "full", visible: true },
          { id: "ep8_2", type: "stats", title: "Posisi Jurnal Buku Besar", tableBinding: "ledger_entries", width: "full", visible: true },
          { id: "ep8_3", type: "table", title: "Entri Buku Besar (Ledger)", tableBinding: "ledger_entries", width: "half", visible: true },
          { id: "ep8_4", type: "table", title: "Audit Trail Aktivitas Sistem", tableBinding: "audit_logs", width: "half", visible: true },
        ],
      },
    ],
    projectConfig: {
      platform: "monorepo",
      platformTargets: ["web", "mobile", "desktop"],
      platformStacks: {
        web: "react-express",
        mobile: "react-native-expo",
        desktop: "tauri",
      },
      platformConfigs: {
        web: {
          stack: "react-express",
          folderPattern: "feature-based",
          testing: ["unit", "integration", "e2e", "db-migration", "load"],
          coverageTarget: 85,
          security: ["jwt", "rbac", "rate-limit", "validation", "owasp", "cors", "env-vault", "csp-csrf"],
          aiSkills: [
            "system-architecture",
            "clean-code-standards",
            "security-owasp-appsec",
            "auth-rbac-governance",
            "database-migration-dba",
            "api-contract-openapi",
            "ui-design-system",
            "feature-prd-spec",
            "testing-qa-automation",
            "cicd-release-engineering",
            "observability-incident",
            "code-review-guardian",
            "ai-agent-handoff",
            "web-perf-vitals",
          ],
        },
        mobile: {
          stack: "react-native-expo",
          folderPattern: "feature-based",
          testing: ["unit", "integration", "mobile-widget", "offline-sync"],
          coverageTarget: 85,
          security: ["jwt", "rbac", "validation", "owasp", "env-vault", "secure-storage", "cert-pinning", "local-encryption"],
          aiSkills: [
            "clean-code-standards",
            "security-owasp-appsec",
            "auth-rbac-governance",
            "feature-prd-spec",
            "testing-qa-automation",
            "performance-offline-sync",
            "code-review-guardian",
            "ai-agent-handoff",
            "mobile-masvs-hardening",
            "mobile-store-release",
            "mobile-ux-touch",
            "expo-native-bridge",
          ],
        },
        desktop: {
          stack: "tauri",
          folderPattern: "clean-architecture",
          testing: ["unit", "integration", "desktop-ipc", "offline-sync"],
          coverageTarget: 90,
          security: ["jwt", "rbac", "validation", "owasp", "env-vault", "ipc-sandbox", "code-signing", "local-encryption"],
          aiSkills: [
            "clean-code-standards",
            "security-owasp-appsec",
            "auth-rbac-governance",
            "feature-prd-spec",
            "testing-qa-automation",
            "performance-offline-sync",
            "code-review-guardian",
            "ai-agent-handoff",
            "desktop-ipc-hardening",
            "desktop-packaging-signing",
            "desktop-os-integration",
            "tauri-rust-capabilities",
          ],
        },
      },
      aiSkills: [
        "system-architecture",
        "clean-code-standards",
        "security-owasp-appsec",
        "auth-rbac-governance",
        "database-migration-dba",
        "api-contract-openapi",
        "ui-design-system",
        "feature-prd-spec",
        "testing-qa-automation",
        "performance-offline-sync",
        "cicd-release-engineering",
        "observability-incident",
        "code-review-guardian",
        "ai-agent-handoff",
        "web-perf-vitals",
        "mobile-masvs-hardening",
        "mobile-store-release",
        "mobile-ux-touch",
        "expo-native-bridge",
        "desktop-ipc-hardening",
        "desktop-packaging-signing",
        "desktop-os-integration",
        "tauri-rust-capabilities",
      ],
      folderPattern: "ddd",
      testing: [
        "unit",
        "integration",
        "e2e",
        "db-migration",
        "load",
        "mobile-widget",
        "desktop-ipc",
        "offline-sync",
      ],
      coverageTarget: 87,
      security: [
        "jwt",
        "rbac",
        "rate-limit",
        "validation",
        "owasp",
        "cors",
        "env-vault",
        "csp-csrf",
        "secure-storage",
        "cert-pinning",
        "ipc-sandbox",
        "code-signing",
        "local-encryption",
      ],
      gitFlow: "git-flow",
      cicd: "multi-os-release",
      commitConvention: "conventional",
      versionScheme: "semver",
    },
    customFiles: [
      {
        path: "docs/architecture/enterprise-domains.md",
        language: "md",
        content:
          "# Peta 10 Domain Bisnis (100 Diagram BPMN)\n\n" +
          DOMAIN_BLUEPRINTS.map((bp) => `- **${bp.domain}** (${bp.code}.01–10) → Modul UI \`${bp.uiRoute}\``).join("\n") +
          "\n",
      },
    ],
  };
}
