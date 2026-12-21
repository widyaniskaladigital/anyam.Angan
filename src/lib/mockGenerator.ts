import type {
  DbmlColumn,
  DbmlSchema,
  MockDatasets,
  MockRow,
} from "../types/studio";

// Deterministic Mulberry32 PRNG for reproducible test datasets
function createRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ID_NAMES = [
  "Budi Santoso",
  "Siti Rahmawati",
  "Dimas Pratama",
  "Nadia Kusuma",
  "Raka Wijaya",
  "Dewi Lestari",
  "Fajar Nugroho",
  "Ayu Kartika",
  "Hendra Gunawan",
  "Putri Maharani",
  "Reza Pahlevi",
  "Intan Permata",
];

const GLOBAL_NAMES = [
  "Maya Chen",
  "Lucas Miller",
  "Hannah Park",
  "Daniel Brooks",
  "Sofia Alvarez",
  "Noah Patel",
  "Emma Novak",
  "Liam O'Connor",
];

const ID_PRODUCTS = [
  "Kopi Susu Gula Aren",
  "Americano Dingin",
  "Matcha Latte",
  "Croissant Mentega",
  "Roti Bakar Keju",
  "Teh Lychee Segar",
  "Espresso Double",
  "Pasta Aglio Olio",
  "Sandwich Ayam Asap",
  "Brownies Panggang",
];

const GLOBAL_PRODUCTS = [
  "Iced Oat Latte",
  "Cold Brew Reserve",
  "Almond Croissant",
  "Matcha Whisked",
  "Artisan Sourdough",
  "Classic Espresso",
];

const ID_CATEGORIES = [
  "Minuman Kopi",
  "Non-Kopi",
  "Pastry & Bakery",
  "Makanan Utama",
  "Snack Ringan",
];

const ID_CITIES = [
  "Jl. Sudirman No. 18, Jakarta",
  "Jl. Dago Atas No. 42, Bandung",
  "Jl. Malioboro No. 7, Yogyakarta",
  "Jl. Pemuda No. 25, Surabaya",
  "Jl. Sunset Road No. 9, Bali",
];

const STATUS_WORDS = ["paid", "pending", "preparing", "completed", "cancelled"];
const PAYMENT_METHODS = ["qris", "transfer_bank", "kartu_debit", "tunai"];
const ROLES = ["pelanggan", "kasir", "barista", "admin"];

function pick<T>(arr: T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length)];
}

function generateColumnValue(
  tableName: string,
  col: DbmlColumn,
  rowIdx: number,
  rng: () => number,
  locale: "id" | "global",
  schema: DbmlSchema
): string | number | boolean | null {
  const cname = col.name.toLowerCase();
  const ctype = col.type.toLowerCase();
  const tlower = tableName.toLowerCase();

  // Enum match
  const matchedEnum = schema.enums.find((e) => e.name === col.type);
  if (matchedEnum && matchedEnum.values.length > 0) {
    return matchedEnum.values[rowIdx % matchedEnum.values.length];
  }

  // Primary key
  if (col.pk) {
    if (ctype.includes("uuid")) {
      const hex = (1000 + rowIdx).toString(16).padStart(4, "0");
      return `a1b2c3d4-0000-4000-8000-00000000${hex}`;
    }
    return rowIdx + 1;
  }

  // Strings & semantics
  if (cname.includes("email")) {
    const names = locale === "id" ? ID_NAMES : GLOBAL_NAMES;
    const base = names[rowIdx % names.length]
      .toLowerCase()
      .replace(/[^a-z\s]/g, "")
      .replace(/\s+/g, ".");
    return `${base}${rowIdx > 11 ? rowIdx : ""}@contoh.id`;
  }
  if (cname.includes("phone") || cname.includes("telepon") || cname.includes("hp")) {
    const mid = String(1000 + Math.floor(rng() * 8999));
    const end = String(1000 + Math.floor(rng() * 8999));
    return locale === "id" ? `0812-${mid}-${end}` : `+1-555-${mid}-${end}`;
  }
  if (cname.includes("address") || cname.includes("alamat")) {
    return pick(ID_CITIES, rng);
  }
  if (cname.includes("code") || cname.includes("kode") || cname.includes("sku")) {
    const prefix = tableName.slice(0, 3).toUpperCase();
    return `${prefix}-${String(1001 + rowIdx)}`;
  }
  if (cname === "role" || cname.includes("peran")) {
    return ROLES[rowIdx % ROLES.length];
  }
  if (cname.includes("method") || cname.includes("metode")) {
    return PAYMENT_METHODS[rowIdx % PAYMENT_METHODS.length];
  }
  if (cname === "status") {
    return STATUS_WORDS[rowIdx % STATUS_WORDS.length];
  }
  if (
    cname.includes("name") ||
    cname.includes("nama") ||
    cname === "title" ||
    cname === "judul"
  ) {
    if (tlower.includes("product") || tlower.includes("menu") || tlower.includes("obat")) {
      const pool = locale === "id" ? ID_PRODUCTS : GLOBAL_PRODUCTS;
      return pool[rowIdx % pool.length];
    }
    if (tlower.includes("categor") || tlower.includes("kategori")) {
      return ID_CATEGORIES[rowIdx % ID_CATEGORIES.length];
    }
    const pool = locale === "id" ? ID_NAMES : GLOBAL_NAMES;
    return pool[rowIdx % pool.length];
  }
  if (cname.includes("note") || cname.includes("catatan") || cname.includes("desc")) {
    return `Catatan otomatis untuk ${tableName} #${rowIdx + 1}`;
  }
  if (cname.includes("step_name")) {
    const steps = ["Terima Pesanan", "Verifikasi Pembayaran", "Proses Dapur", "Serahkan Pesanan"];
    return steps[rowIdx % steps.length];
  }

  // Booleans
  if (ctype.includes("bool")) {
    return rng() > 0.25;
  }

  // Numbers / Money
  if (
    cname.includes("price") ||
    cname.includes("harga") ||
    cname.includes("total") ||
    cname.includes("amount") ||
    cname.includes("nominal") ||
    ctype.includes("decimal") ||
    ctype.includes("numeric")
  ) {
    const unit = locale === "id" ? 1000 : 1;
    return (15 + Math.floor(rng() * 14) * 5) * unit;
  }
  if (cname.includes("stock") || cname.includes("stok")) {
    return 10 + Math.floor(rng() * 90);
  }
  if (cname.includes("qty") || cname.includes("quantity") || cname.includes("jumlah")) {
    return 1 + Math.floor(rng() * 5);
  }
  if (ctype.includes("int")) {
    return Math.floor(rng() * 100) + 1;
  }

  // Dates & Timestamps
  if (ctype.includes("timestamp") || ctype.includes("datetime") || cname.endsWith("_at")) {
    const day = String(1 + (rowIdx % 25)).padStart(2, "0");
    const hour = String(8 + (rowIdx % 11)).padStart(2, "0");
    const min = String((rowIdx * 13) % 60).padStart(2, "0");
    return `2026-12-${day}T${hour}:${min}:00Z`;
  }
  if (ctype === "date" || cname.includes("tanggal")) {
    const day = String(1 + (rowIdx % 25)).padStart(2, "0");
    return `2026-12-${day}`;
  }

  return `${cname}_${rowIdx + 1}`;
}

export function generateMockData(
  schema: DbmlSchema,
  options: { rowCount: number; locale: "id" | "global"; seed: number }
): MockDatasets {
  const rowCount = Math.max(1, Math.min(50, options.rowCount));
  const rng = createRng(options.seed || 42);
  const datasets: MockDatasets = {};

  // Generate base row values for each table
  for (const table of schema.tables) {
    const rows: MockRow[] = [];
    for (let i = 0; i < rowCount; i++) {
      const row: MockRow = {};
      for (const col of table.columns) {
        row[col.name] = generateColumnValue(
          table.name,
          col,
          i,
          rng,
          options.locale,
          schema
        );
      }
      rows.push(row);
    }
    datasets[table.name] = rows;
  }

  // Enforce Foreign Key referential integrity across generated datasets
  for (const ref of schema.refs) {
    // Skip logical many-to-many (<>) refs — junction tables enforce the real FKs
    if (ref.relation === "<>") continue;
    // For ">", fromTable.fromColumn references toTable.toColumn.
    // For "<", toTable.toColumn references fromTable.fromColumn.
    // For "-" (1:1), treat fromTable as the dependent FK side by DBML convention (e.g. payments.order_id - orders.id).
    const childTable = ref.relation === "<" ? ref.toTable : ref.fromTable;
    const childCol = ref.relation === "<" ? ref.toColumn : ref.fromColumn;
    const parentTable = ref.relation === "<" ? ref.fromTable : ref.toTable;
    const parentCol = ref.relation === "<" ? ref.fromColumn : ref.toColumn;

    // Never overwrite a primary key column with a non-PK column
    const childSchema = schema.tables.find((t) => t.name === childTable);
    const childColMeta = childSchema?.columns.find((c) => c.name === childCol);
    if (childColMeta?.pk) continue;

    const childRows = datasets[childTable];
    const parentRows = datasets[parentTable];
    if (!childRows || !parentRows || parentRows.length === 0) continue;

    for (let i = 0; i < childRows.length; i++) {
      const parentVal = parentRows[i % parentRows.length][parentCol];
      if (parentVal !== undefined) {
        childRows[i][childCol] = parentVal;
      }
    }
  }

  return datasets;
}

function escapeSqlValue(val: string | number | boolean | null): string {
  if (val === null || val === undefined) return "NULL";
  if (typeof val === "number") return Number.isFinite(val) ? String(val) : "0";
  if (typeof val === "boolean") return val ? "TRUE" : "FALSE";
  return `'${String(val).replace(/'/g, "''")}'`;
}

export function datasetsToSqlInserts(datasets: MockDatasets): string {
  const lines: string[] = ["-- Data Mockup INSERT SQL (Rangka)", ""];
  for (const [tableName, rows] of Object.entries(datasets)) {
    if (rows.length === 0) continue;
    const cols = Object.keys(rows[0]);
    lines.push(`-- Tabel: ${tableName} (${rows.length} baris)`);
    for (const row of rows) {
      const vals = cols.map((c) => escapeSqlValue(row[c])).join(", ");
      lines.push(`INSERT INTO ${tableName} (${cols.join(", ")}) VALUES (${vals});`);
    }
    lines.push("");
  }
  return lines.join("\n").trim() + "\n";
}

function escapeCsvCell(val: string | number | boolean | null): string {
  if (val === null || val === undefined) return "";
  const str = String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function tableToCsv(rows: MockRow[]): string {
  if (!rows || rows.length === 0) return "";
  const cols = Object.keys(rows[0]);
  const header = cols.map(escapeCsvCell).join(",");
  const body = rows.map((row) => cols.map((c) => escapeCsvCell(row[c])).join(","));
  return [header, ...body].join("\n");
}

export function coerceMockCellValue(
  raw: string,
  colType: string | undefined
): string | number | boolean | null {
  const trimmed = raw.trim();
  if (trimmed === "" || trimmed.toLowerCase() === "null") {
    return trimmed === "" ? "" : null;
  }
  const lowerType = (colType || "").toLowerCase();
  if (lowerType.includes("bool")) {
    if (trimmed.toLowerCase() === "true" || trimmed === "1") return true;
    if (trimmed.toLowerCase() === "false" || trimmed === "0") return false;
  }
  if (
    lowerType.includes("int") ||
    lowerType.includes("decimal") ||
    lowerType.includes("numeric") ||
    lowerType.includes("float") ||
    lowerType.includes("double")
  ) {
    const num = Number(trimmed);
    if (Number.isFinite(num)) return num;
  }
  return raw;
}

export function createBlankMockRow(
  tableColumns: DbmlColumn[],
  existingRows: MockRow[]
): MockRow {
  const nextId =
    existingRows.reduce((max, r) => {
      const n = Number(r.id);
      return Number.isFinite(n) ? Math.max(max, n) : max;
    }, 0) + 1;

  const row: MockRow = {};
  for (const col of tableColumns) {
    const t = col.type.toLowerCase();
    if (col.pk && (t.includes("int") || t.includes("serial"))) {
      row[col.name] = nextId;
    } else if (col.defaultValue !== undefined) {
      row[col.name] = coerceMockCellValue(col.defaultValue, col.type);
    } else if (t.includes("bool")) {
      row[col.name] = false;
    } else if (t.includes("int") || t.includes("decimal") || t.includes("numeric")) {
      row[col.name] = 0;
    } else if (t.includes("timestamp") || t.includes("datetime")) {
      row[col.name] = new Date().toISOString();
    } else if (t === "date") {
      row[col.name] = new Date().toISOString().slice(0, 10);
    } else {
      row[col.name] = "";
    }
  }
  return row;
}
