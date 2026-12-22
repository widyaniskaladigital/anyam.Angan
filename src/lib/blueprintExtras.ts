import type {
  DbmlSchema,
  GeneratedFile,
  StudioProject,
  UiReusableComponent,
  UiStyleConfig,
} from "../types/studio";
import {
  buildPageInitialHtml,
  createDefaultUiComponents,
  exportUiComponentDocMarkdown,
  toPascalCase,
} from "./uiComponentLibrary";
import {
  buildFrameworkStylesheet,
  CSS_FRAMEWORKS,
  DEFAULT_UI_STYLE_CONFIG,
} from "./uiFrameworkStyles";
import {
  FRONTEND_FRAMEWORKS,
  generateFrontendScaffoldFiles,
  resolveFrontendFramework,
} from "./frontendFrameworks";

function slugify(str: string): string {
  return (
    str
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "app"
  );
}

/**
 * Generates SQL auth tables migration (roles, users, sessions, audit logs).
 */
export function buildAuthMigrationSql(): string {
  return `-- 002_create_auth_tables.sql
-- Sistem Autentikasi, Session Refresh Token, RBAC & Audit Trail

CREATE TABLE IF NOT EXISTS auth_roles (
  id SERIAL PRIMARY KEY,
  code VARCHAR(40) UNIQUE NOT NULL,
  name VARCHAR(80) NOT NULL,
  permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS auth_users (
  id SERIAL PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(160) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role_id INT NOT NULL REFERENCES auth_roles(id),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS auth_sessions (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  refresh_token_hash TEXT UNIQUE NOT NULL,
  user_agent VARCHAR(255),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS auth_audit_logs (
  id SERIAL PRIMARY KEY,
  user_id INT REFERENCES auth_users(id) ON DELETE SET NULL,
  action VARCHAR(80) NOT NULL,
  entity VARCHAR(80),
  entity_id VARCHAR(80),
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_auth_users_email ON auth_users(email);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_auth_audit_created ON auth_audit_logs(created_at DESC);
`;
}

/**
 * Generates reverse-order rollback SQL for safe down migrations.
 */
export function buildRollbackMigrationSql(schema: DbmlSchema): string {
  const tableDrops = [...schema.tables]
    .reverse()
    .map((t) => `DROP TABLE IF EXISTS ${t.name} CASCADE;`)
    .join("\n");
  return `-- 999_rollback_all.sql
-- Hati-hati: skrip ini menghapus tabel aplikasi & autentikasi secara berurutan.
${tableDrops}
DROP TABLE IF EXISTS auth_audit_logs CASCADE;
DROP TABLE IF EXISTS auth_sessions CASCADE;
DROP TABLE IF EXISTS auth_users CASCADE;
DROP TABLE IF EXISTS auth_roles CASCADE;
`;
}

/**
 * Generates auth roles & starter account seed instructions (no real plaintext passwords).
 */
export function buildAuthSeedSql(projectName: string): string {
  const domain = slugify(projectName) + ".local";
  return `-- 001_auth_seed.sql
-- Seeder role RBAC dasar untuk ${projectName}
INSERT INTO auth_roles (code, name, permissions)
VALUES
  ('admin', 'Administrator', '["*"]'::jsonb),
  ('manager', 'Manajer Operasional', '["read:*", "create:*", "update:*", "approve:*"]'::jsonb),
  ('operator', 'Operator', '["read:*", "create:records"]'::jsonb)
ON CONFLICT (code) DO NOTHING;

-- Buat akun admin awal lewat script database/seed.ts dengan env var:
-- ADMIN_SEED_EMAIL=admin@${domain}
-- ADMIN_SEED_PASSWORD=<set_di_env_lokal>
-- Jangan pernah commit password asli ke dalam file SQL!
`;
}

/**
 * Builds the complete production-ready blueprint additions:
 * migrations, rollbacks, seeders, login/auth/RBAC backend + frontend,
 * CRUD API routes, reusable UI components & docs, CSS framework config,
 * package.json, Docker, API spec & deployment guide.
 */
export function generateCompleteBlueprintExtras(
  project: StudioProject,
  schema: DbmlSchema
): GeneratedFile[] {
  const files: GeneratedFile[] = [];
  const cfg = project.projectConfig;
  const dbEngine = project.dbEngine || "sql";
  const slug = slugify(project.name);
  const styleCfg: UiStyleConfig = project.uiStyleConfig || DEFAULT_UI_STYLE_CONFIG;
  const fwMeta = CSS_FRAMEWORKS[styleCfg.framework];
  const tableNames = schema.tables.map((t) => t.name);
  const uiComponents: UiReusableComponent[] =
    project.uiComponents && project.uiComponents.length > 0
      ? project.uiComponents
      : createDefaultUiComponents(project.name, tableNames);

  // 1. Migrations & Rollback Runner
  if (dbEngine === "sql") {
    files.push({
      path: "database/migrations/002_create_auth_tables.sql",
      language: "sql",
      content: buildAuthMigrationSql(),
    });
    files.push({
      path: "database/migrations/999_rollback_all.sql",
      language: "sql",
      content: buildRollbackMigrationSql(schema),
    });
    files.push({
      path: "database/seeders/001_auth_seed.sql",
      language: "sql",
      content: buildAuthSeedSql(project.name),
    });
    files.push({
      path: "database/migrate.ts",
      language: "ts",
      content: `import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";

async function runMigrations() {
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) throw new Error("DATABASE_URL belum disetel di environment.");
  const pool = new Pool({ connectionString: dbUrl });
  const dir = path.resolve("database/migrations");
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".sql") && !f.startsWith("999_"))
    .sort();

  const client = await pool.connect();
  try {
    await client.query(\`
      CREATE TABLE IF NOT EXISTS _migrations (
        filename VARCHAR(180) PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    \`);
    for (const file of files) {
      const done = await client.query("SELECT 1 FROM _migrations WHERE filename = $1", [file]);
      if (done.rowCount) {
        console.log("Skip (sudah dijalankan):", file);
        continue;
      }
      const sql = fs.readFileSync(path.join(dir, file), "utf-8");
      await client.query("BEGIN");
      await client.query(sql);
      await client.query("INSERT INTO _migrations (filename) VALUES ($1)", [file]);
      await client.query("COMMIT");
      console.log("Migrasi berhasil:", file);
    }
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

runMigrations().catch((err) => {
  console.error("Migrasi gagal:", err);
  process.exit(1);
});
`,
    });
    files.push({
      path: "database/seed.ts",
      language: "ts",
      content: `import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";
import { hashPassword } from "../src/backend/auth/password.js";

async function runSeeders() {
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) throw new Error("DATABASE_URL belum disetel di environment.");
  const pool = new Pool({ connectionString: dbUrl });
  const client = await pool.connect();
  try {
    const dir = path.resolve("database/seeders");
    const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
    for (const file of files) {
      const sql = fs.readFileSync(path.join(dir, file), "utf-8");
      if (sql.trim()) {
        await client.query(sql);
        console.log("Seeder dijalankan:", file);
      }
    }

    const adminEmail = process.env.ADMIN_SEED_EMAIL?.trim();
    const adminPassword = process.env.ADMIN_SEED_PASSWORD?.trim();
    if (adminEmail && adminPassword) {
      const hash = hashPassword(adminPassword);
      await client.query(
        \`INSERT INTO auth_users (full_name, email, password_hash, role_id)
         SELECT $1, $2, $3, id FROM auth_roles WHERE code = 'admin'
         ON CONFLICT (email) DO NOTHING\`,
        ["Administrator", adminEmail, hash]
      );
      console.log("Akun admin awal disiapkan untuk:", adminEmail);
    } else {
      console.log("Lewati seed akun admin (setel ADMIN_SEED_EMAIL & ADMIN_SEED_PASSWORD di .env).");
    }
  } finally {
    client.release();
    await pool.end();
  }
}

runSeeders().catch((err) => {
  console.error("Seeder gagal:", err);
  process.exit(1);
});
`,
    });
  } else {
    files.push({
      path: "database/migrations/001_nosql_indexes.js",
      language: "js",
      content: `// Inisialisasi index & koleksi autentikasi MongoDB untuk ${project.name}
db.createCollection("auth_roles");
db.createCollection("auth_users");
db.auth_users.createIndex({ email: 1 }, { unique: true });
db.createCollection("auth_sessions");
db.auth_sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
${tableNames.map((t) => `db.createCollection("${t}");`).join("\n")}
`,
    });
    files.push({
      path: "database/seeders/001_auth_seed.js",
      language: "js",
      content: `// Seeder RBAC MongoDB (jalankan via mongosh)
db.auth_roles.updateOne(
  { code: "admin" },
  { $set: { code: "admin", name: "Administrator", permissions: ["*"] } },
  { upsert: true }
);
db.auth_roles.updateOne(
  { code: "operator" },
  { $set: { code: "operator", name: "Operator", permissions: ["read:*", "create:records"] } },
  { upsert: true }
);
`,
    });
  }

  // 2. Complete Backend Auth (Password Hash + JWT + Service + Middleware + Express Routes)
  files.push(
    {
      path: "src/backend/config/env.ts",
      language: "ts",
      content: `import "dotenv/config";

export const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT) || 3000,
  databaseUrl: process.env.DATABASE_URL || "",
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || "",
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || "",
  allowedOrigins: (process.env.ALLOWED_ORIGINS || "http://localhost:3000")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
};

export function assertAuthSecrets() {
  if (!env.jwtAccessSecret || !env.jwtRefreshSecret) {
    throw new Error("JWT_ACCESS_SECRET dan JWT_REFRESH_SECRET wajib disetel di environment.");
  }
}
`,
    },
    {
      path: "src/backend/auth/password.ts",
      language: "ts",
      content: `import crypto from "node:crypto";

const KEY_LEN = 64;

export function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(plain, salt, KEY_LEN).toString("hex");
  return \`\${salt}:\${derived}\`;
}

export function verifyPassword(plain: string, stored: string): boolean {
  const [salt, keyHex] = (stored || "").split(":");
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(plain, salt, KEY_LEN);
  const expected = Buffer.from(keyHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}
`,
    },
    {
      path: "src/backend/auth/jwt.ts",
      language: "ts",
      content: `import crypto from "node:crypto";

export interface JwtPayload {
  sub: string;
  email: string;
  role: string;
  exp: number;
  typ: "access" | "refresh";
}

function base64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\\+/g, "-")
    .replace(/\\//g, "_");
}

function signHmac(data: string, secret: string): string {
  return base64Url(crypto.createHmac("sha256", secret).update(data).digest());
}

export function signToken(
  payload: Omit<JwtPayload, "exp">,
  secret: string,
  expiresInSec: number
): string {
  const header = base64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = base64Url(
    JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + expiresInSec })
  );
  const sig = signHmac(\`\${header}.\${body}\`, secret);
  return \`\${header}.\${body}.\${sig}\`;
}

export function verifyToken(token: string, secret: string): JwtPayload | null {
  const parts = (token || "").split(".");
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expected = signHmac(\`\${header}.\${body}\`, secret);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf-8")) as JwtPayload;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}
`,
    },
    {
      path: "src/backend/auth/auth.middleware.ts",
      language: "ts",
      content: `import type { Request, Response, NextFunction } from "express";
import { env } from "../config/env.js";
import { verifyToken, type JwtPayload } from "./jwt.js";

export interface AuthenticatedRequest extends Request {
  user?: JwtPayload;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) {
    return res.status(401).json({ error: "Token autentikasi wajib disertakan." });
  }
  const payload = verifyToken(token, env.jwtAccessSecret);
  if (!payload || payload.typ !== "access") {
    return res.status(401).json({ error: "Token tidak valid atau telah kedaluwarsa." });
  }
  req.user = payload;
  next();
}

export function requireRole(...roles: string[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: "Silakan login terlebih dahulu." });
    }
    if (req.user.role !== "admin" && !roles.includes(req.user.role)) {
      return res.status(403).json({ error: "Anda tidak memiliki izin untuk aksi ini." });
    }
    next();
  };
}
`,
    },
    {
      path: "src/backend/auth/auth.routes.ts",
      language: "ts",
      content: `import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { env } from "../config/env.js";
import { queryDb } from "../db/client.js";
import { hashPassword, verifyPassword } from "./password.js";
import { signToken, verifyToken } from "./jwt.js";
import { requireAuth, type AuthenticatedRequest } from "./auth.middleware.js";

export const authRouter = Router();

const registerSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email().max(160),
  password: z.string().min(8).max(128),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

authRouter.post("/register", async (req, res, next) => {
  try {
    const body = registerSchema.parse(req.body);
    const passwordHash = hashPassword(body.password);
    const result = await queryDb(
      \`INSERT INTO auth_users (full_name, email, password_hash, role_id)
       SELECT $1, $2, $3, id FROM auth_roles WHERE code = 'operator'
       RETURNING id, full_name, email\`,
      [body.fullName, body.email.toLowerCase(), passwordHash]
    );
    res.status(201).json({ user: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

authRouter.post("/login", async (req, res, next) => {
  try {
    const body = loginSchema.parse(req.body);
    const result = await queryDb(
      \`SELECT u.id, u.full_name, u.email, u.password_hash, u.is_active, r.code AS role
       FROM auth_users u
       JOIN auth_roles r ON r.id = u.role_id
       WHERE u.email = $1\`,
      [body.email.toLowerCase()]
    );
    const user = result.rows[0];
    if (!user || !user.is_active || !verifyPassword(body.password, user.password_hash)) {
      return res.status(401).json({ error: "Email atau kata sandi tidak sesuai." });
    }
    const accessToken = signToken(
      { sub: String(user.id), email: user.email, role: user.role, typ: "access" },
      env.jwtAccessSecret,
      15 * 60
    );
    const refreshToken = signToken(
      { sub: String(user.id), email: user.email, role: user.role, typ: "refresh" },
      env.jwtRefreshSecret,
      7 * 24 * 60 * 60
    );
    const tokenHash = crypto.createHash("sha256").update(refreshToken).digest("hex");
    await queryDb(
      \`INSERT INTO auth_sessions (user_id, refresh_token_hash, user_agent, expires_at)
       VALUES ($1, $2, $3, NOW() + INTERVAL '7 days')\`,
      [user.id, tokenHash, String(req.headers["user-agent"] || "").slice(0, 255)]
    );
    await queryDb(\`UPDATE auth_users SET last_login_at = NOW() WHERE id = $1\`, [user.id]);
    res.json({
      accessToken,
      refreshToken,
      user: { id: user.id, fullName: user.full_name, email: user.email, role: user.role },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post("/refresh", async (req, res) => {
  const token = String(req.body?.refreshToken || "");
  const payload = verifyToken(token, env.jwtRefreshSecret);
  if (!payload || payload.typ !== "refresh") {
    return res.status(401).json({ error: "Refresh token tidak valid." });
  }
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const session = await queryDb(
    \`SELECT id FROM auth_sessions
     WHERE refresh_token_hash = $1 AND revoked_at IS NULL AND expires_at > NOW()\`,
    [tokenHash]
  );
  if (!session.rowCount) {
    return res.status(401).json({ error: "Sesi sudah dicabut atau kedaluwarsa." });
  }
  const accessToken = signToken(
    { sub: payload.sub, email: payload.email, role: payload.role, typ: "access" },
    env.jwtAccessSecret,
    15 * 60
  );
  res.json({ accessToken });
});

authRouter.post("/logout", async (req, res) => {
  const token = String(req.body?.refreshToken || "");
  if (token) {
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    await queryDb(\`UPDATE auth_sessions SET revoked_at = NOW() WHERE refresh_token_hash = $1\`, [
      tokenHash,
    ]);
  }
  res.json({ ok: true });
});

authRouter.get("/me", requireAuth, async (req: AuthenticatedRequest, res) => {
  res.json({ user: req.user });
});
`,
    },
    {
      path: "src/backend/db/client.ts",
      language: "ts",
      content:
        dbEngine === "sql"
          ? `import { Pool, type QueryResult } from "pg";
import { env } from "../config/env.js";

export const pool = new Pool({ connectionString: env.databaseUrl });

export async function queryDb(text: string, params?: unknown[]): Promise<QueryResult> {
  return pool.query(text, params);
}
`
          : `// Client helper untuk MongoDB (sesuaikan koneksi di DATABASE_URL)
import { MongoClient } from "mongodb";
import { env } from "../config/env.js";

const client = new MongoClient(env.databaseUrl);
export async function getDb() {
  await client.connect();
  return client.db();
}
`,
    },
    {
      path: "src/backend/middleware/errorHandler.ts",
      language: "ts",
      content: `import type { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    return res.status(400).json({ error: "Validasi input gagal.", issues: err.issues });
  }
  const e = err as Error & { status?: number; code?: string };
  if (e?.code === "23505") {
    return res.status(409).json({ error: "Data duplikat melanggar constraint unik." });
  }
  console.error(e);
  return res.status(e?.status || 500).json({
    error: e?.message || "Terjadi kesalahan internal server.",
  });
}
`,
    }
  );

  // 3. Entity CRUD Routes (up to 24 tables from DBML)
  const entities = tableNames.slice(0, 24);
  for (const table of entities) {
    const tObj = schema.tables.find((t) => t.name === table);
    const pkCol = tObj?.columns.find((c) => c.pk)?.name || "id";
    const writableCols = (tObj?.columns || [])
      .filter((c) => !c.pk && !c.increment)
      .map((c) => c.name);
    files.push({
      path: `src/backend/routes/${table}.routes.ts`,
      language: "ts",
      content: `import { Router } from "express";
import { queryDb } from "../db/client.js";
import { requireAuth, requireRole } from "../auth/auth.middleware.js";

export const ${toPascalCase(table)}Router = Router();
const ALLOWED_COLS = ${JSON.stringify(writableCols)};

${toPascalCase(table)}Router.get("/", requireAuth, async (req, res, next) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 50, 200);
    const offset = Math.max(Number(req.query.offset) || 0, 0);
    const result = await queryDb(
      \`SELECT * FROM ${table} ORDER BY ${pkCol} DESC LIMIT $1 OFFSET $2\`,
      [limit, offset]
    );
    res.json({ items: result.rows, limit, offset });
  } catch (err) {
    next(err);
  }
});

${toPascalCase(table)}Router.get("/:id", requireAuth, async (req, res, next) => {
  try {
    const result = await queryDb(\`SELECT * FROM ${table} WHERE ${pkCol} = $1\`, [req.params.id]);
    if (!result.rowCount) return res.status(404).json({ error: "Data tidak ditemukan." });
    res.json(result.rows[0]);
  } catch (err) {
    next(err);
  }
});

${toPascalCase(table)}Router.post("/", requireAuth, requireRole("admin", "manager", "operator"), async (req, res, next) => {
  try {
    const entries = ALLOWED_COLS.filter((c) => c in (req.body || {})).map((c) => [c, req.body[c]] as const);
    if (!entries.length) return res.status(400).json({ error: "Tidak ada kolom valid untuk disimpan." });
    const cols = entries.map(([c]) => c).join(", ");
    const placeholders = entries.map((_, i) => \`$\${i + 1}\`).join(", ");
    const values = entries.map(([, v]) => v);
    const result = await queryDb(
      \`INSERT INTO ${table} (\${cols}) VALUES (\${placeholders}) RETURNING *\`,
      values
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    next(err);
  }
});

${toPascalCase(table)}Router.delete("/:id", requireAuth, requireRole("admin", "manager"), async (req, res, next) => {
  try {
    const result = await queryDb(\`DELETE FROM ${table} WHERE ${pkCol} = $1 RETURNING ${pkCol}\`, [
      req.params.id,
    ]);
    if (!result.rowCount) return res.status(404).json({ error: "Data tidak ditemukan." });
    res.json({ deleted: result.rows[0] });
  } catch (err) {
    next(err);
  }
});
`,
    });
  }

  // Main Express Server Entrypoint
  files.push({
    path: "src/backend/server.ts",
    language: "ts",
    content: `import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { assertAuthSecrets, env } from "./config/env.js";
import { authRouter } from "./auth/auth.routes.js";
import { errorHandler } from "./middleware/errorHandler.js";
${entities.map((t) => `import { ${toPascalCase(t)}Router } from "./routes/${t}.routes.js";`).join("\n")}

assertAuthSecrets();

const app = express();
app.use(helmet());
app.use(cors({ origin: env.allowedOrigins, credentials: true }));
app.use(express.json({ limit: "1mb" }));
app.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 300 }));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: ${JSON.stringify(project.name)} });
});

app.use("/api/auth", authRouter);
${entities.map((t) => `app.use("/api/${t}", ${toPascalCase(t)}Router);`).join("\n")}

app.use(errorHandler);

app.listen(env.port, "0.0.0.0", () => {
  console.log(\`${project.name} API berjalan di http://localhost:\${env.port}\`);
});
`,
  });

  // 4. Frontend Auth Context, ProtectedRoute, LoginPage & RegisterPage
  files.push(
    {
      path: "src/frontend/auth/AuthContext.tsx",
      language: "tsx",
      content: `import React, { createContext, useContext, useState } from "react";

export interface AuthUser {
  id: number | string;
  fullName: string;
  email: string;
  role: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  accessToken: string | null;
  login: (email: string, password: string) => Promise<void>;
  register: (fullName: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState<string | null>(null);

  const login = async (email: string, password: string) => {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Login gagal.");
    setUser(data.user);
    setAccessToken(data.accessToken);
    setRefreshToken(data.refreshToken);
  };

  const register = async (fullName: string, email: string, password: string) => {
    const res = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fullName, email, password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Registrasi gagal.");
  };

  const logout = async () => {
    await fetch("/api/auth/logout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    }).catch(() => {});
    setUser(null);
    setAccessToken(null);
    setRefreshToken(null);
  };

  return (
    <AuthContext.Provider value={{ user, accessToken, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth harus dipakai di dalam AuthProvider");
  return ctx;
}
`,
    },
    {
      path: "src/frontend/auth/ProtectedRoute.tsx",
      language: "tsx",
      content: `import React from "react";
import { useAuth } from "./AuthContext";

export function ProtectedRoute({
  children,
  fallback,
  roles,
}: {
  children: React.ReactNode;
  fallback: React.ReactNode;
  roles?: string[];
}) {
  const { user } = useAuth();
  if (!user) return <>{fallback}</>;
  if (roles && roles.length > 0 && user.role !== "admin" && !roles.includes(user.role)) {
    return (
      <div className="rk-container">
        <div className="rk-card">
          <h2 className="rk-title">Akses Ditolak</h2>
          <p className="rk-subtitle">Role Anda ({user.role}) tidak memiliki izin untuk halaman ini.</p>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}
`,
    },
    {
      path: "src/pages/LoginPage.tsx",
      language: "tsx",
      content: `import React from "react";
import { AuthLoginCard } from "../components/reusable/AuthLoginCard";
import { useAuth } from "../frontend/auth/AuthContext";

export function LoginPage({ onSuccess }: { onSuccess?: () => void }) {
  const { login } = useAuth();
  return (
    <AuthLoginCard
      title=${JSON.stringify(`Masuk ke ${project.name}`)}
      onLogin={async (email, password) => {
        await login(email, password);
        onSuccess?.();
      }}
    />
  );
}
`,
    },
    {
      path: "src/pages/RegisterPage.tsx",
      language: "tsx",
      content: `import React, { useState } from "react";
import { useAuth } from "../frontend/auth/AuthContext";

export function RegisterPage({ onRegistered }: { onRegistered?: () => void }) {
  const { register } = useAuth();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await register(fullName, email, password);
      onRegistered?.();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="rk-auth-wrap">
      <form onSubmit={handleSubmit} className="rk-card rk-auth-card">
        <h2 className="rk-title">Daftar Akun Baru</h2>
        <div className="rk-field-gap">
          <label className="rk-label">Nama Lengkap</label>
          <input className="rk-input" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
        </div>
        <div className="rk-field-gap">
          <label className="rk-label">Email</label>
          <input className="rk-input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="rk-field-gap">
          <label className="rk-label">Kata Sandi (min 8 karakter)</label>
          <input className="rk-input" type="password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {error ? <p role="alert" className="rk-subtitle" style={{ color: "#DC2626" }}>{error}</p> : null}
        <button type="submit" className="rk-btn rk-btn-primary rk-field-gap" style={{ width: "100%" }}>Daftar</button>
      </form>
    </div>
  );
}
`,
    }
  );

  // 5. Design System Stylesheet, Reusable UI Components & Documentation
  files.push({
    path: "src/styles/design-system.css",
    language: "css",
    content: buildFrameworkStylesheet(styleCfg),
  });
  files.push({
    path: "design/ui-style-config.json",
    language: "json",
    content: JSON.stringify(styleCfg, null, 2),
  });
  files.push({
    path: "design/ui-components.json",
    language: "json",
    content: JSON.stringify(uiComponents, null, 2),
  });

  const frontendFwId = resolveFrontendFramework(styleCfg);
  const frontendFw = FRONTEND_FRAMEWORKS[frontendFwId];
  const isReactVite = frontendFwId === "react-vite";

  files.push(
    ...generateFrontendScaffoldFiles(project, schema, styleCfg, uiComponents)
  );

  const docIndexRows: string[] = [];
  for (const comp of uiComponents) {
    const cls = toPascalCase(comp.name);
    files.push({
      path: `docs/components/${cls}.md`,
      language: "md",
      content: exportUiComponentDocMarkdown(comp),
    });
    docIndexRows.push(`| [${cls}](./${cls}.md) | ${comp.category} | ${comp.description} |`);
  }
  files.push({
    path: "docs/components/README.md",
    language: "md",
    content: `# Landasan Komponen UI — ${project.name}

- **Frontend Framework**: **${frontendFw.label}** (\`${frontendFw.compDir}/\`)
- **CSS Framework**: **${fwMeta.label}**

| Komponen | Kategori | Fungsi |
| --- | --- | --- |
${docIndexRows.join("\n")}
`,
  });

  // Export GrapesJS HTML/CSS output per page
  for (const page of project.uiPages) {
    const pSlug = slugify(page.name);
    files.push({
      path: `design/ui-pages/${pSlug}.html`,
      language: "html",
      content: buildPageInitialHtml(page, project.mockData, schema, styleCfg),
    });
    files.push({
      path: `design/ui-pages/${pSlug}.css`,
      language: "css",
      content: page.customCss || `/* Style halaman ${page.name} */`,
    });
  }

  // 6. Frontend Starter Shell + package.json synced with selected Frontend + CSS stack
  const extraDeps: Record<string, string> = {
    express: "^4.21.2",
    cors: "^2.8.5",
    helmet: "^8.0.0",
    "express-rate-limit": "^7.5.0",
    dotenv: "^16.4.7",
    zod: "^3.24.2",
    ...frontendFw.dependencies,
  };
  if (dbEngine === "sql") {
    extraDeps.pg = "^8.13.1";
  } else {
    extraDeps.mongodb = "^6.12.0";
  }
  if (fwMeta.installPackage) {
    extraDeps[fwMeta.installPackage] = "latest";
  }

  const devDeps: Record<string, string> = {
    "@types/express": "^4.17.21",
    "@types/node": "^22.10.0",
    tsx: "^4.19.2",
    typescript: "^5.7.2",
    ...frontendFw.devDependencies,
  };

  files.push(
    {
      path: "package.json",
      language: "json",
      content: JSON.stringify(
        {
          name: slug,
          version: cfg.versionScheme === "calver" ? "2026.12.0" : "1.0.0",
          private: true,
          type: "module",
          scripts: {
            dev: frontendFw.devScript,
            "dev:api": "tsx src/backend/server.ts",
            build: frontendFw.buildScript,
            start: "node dist/server.js",
            "db:migrate": "tsx database/migrate.ts",
            "db:seed": "tsx database/seed.ts",
            lint: "tsc --noEmit",
            test: "tsx --test tests/unit/*.test.ts",
          },
          dependencies: extraDeps,
          devDependencies: devDeps,
        },
        null,
        2
      ),
    },
    {
      path: "index.html",
      language: "html",
      content: `<!doctype html>
<html lang="id">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${project.name}</title>
  </head>
  <body>
    <div id="root"></div>
    <div id="app"></div>
    <script type="module" src="${isReactVite ? "/src/main.tsx" : "/src/main.ts"}"></script>
  </body>
</html>
`,
    },
    ...(isReactVite
      ? [
          {
            path: "src/main.tsx",
            language: "tsx",
            content: `import React from "react";
import { createRoot } from "react-dom/client";
import "./styles/design-system.css";
import App from "./App";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
`,
          },
          {
            path: "src/App.tsx",
            language: "tsx",
            content: `import React, { useState } from "react";
import { AuthProvider, useAuth } from "./frontend/auth/AuthContext";
import { ProtectedRoute } from "./frontend/auth/ProtectedRoute";
import { LoginPage } from "./pages/LoginPage";
import { RegisterPage } from "./pages/RegisterPage";
import { AppShellNavbar } from "./components/reusable/AppShellNavbar";

function AppShell() {
  const { user, logout } = useAuth();
  const [route, setRoute] = useState("/login");

  if (route === "/register") {
    return <RegisterPage onRegistered={() => setRoute("/login")} />;
  }

  return (
    <ProtectedRoute fallback={<LoginPage onSuccess={() => setRoute("/")} />}>
      <div>
        <AppShellNavbar
          brand=${JSON.stringify(project.name)}
          primaryAction={user ? "Keluar" : "Masuk"}
          onAction={() => logout()}
        />
        <main className="rk-container">
          <div className="rk-card">
            <h1 className="rk-title">Selamat datang, {user?.fullName || "Pengguna"}</h1>
            <p className="rk-subtitle">
              Role aktif: {user?.role} · Stack: ${frontendFw.label} + ${fwMeta.label}
            </p>
          </div>
        </main>
      </div>
    </ProtectedRoute>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}
`,
          },
        ]
      : []),
    {
      path: "Dockerfile",
      language: "dockerfile",
      content: `FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/package*.json ./
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
EXPOSE 3000
CMD ["npm", "start"]
`,
    },
    {
      path: "docs/API_SPEC.md",
      language: "md",
      content: `# Spesifikasi API — ${project.name}

## Autentikasi & Akun
- \`POST /api/auth/register\` — Daftar akun baru (role default: operator)
- \`POST /api/auth/login\` — Masuk & dapatkan Access JWT + Refresh Token
- \`POST /api/auth/refresh\` — Perbarui Access Token dari sesi aktif
- \`POST /api/auth/logout\` — Cabut refresh token aktif
- \`GET /api/auth/me\` — Profil user dari token aktif

## Resource Entitas (${entities.length})
${entities
  .map(
    (t) =>
      `### \`/api/${t}\`\n- \`GET /api/${t}\` (pagination \`limit\`, \`offset\`)\n- \`GET /api/${t}/:id\`\n- \`POST /api/${t}\` (RBAC: admin, manager, operator)\n- \`DELETE /api/${t}/:id\` (RBAC: admin, manager)`
  )
  .join("\n\n")}
`,
    },
    {
      path: "docs/DEPLOYMENT.md",
      language: "md",
      content: `# Panduan Menjalankan & Deploy — ${project.name}

1. Salin environment: \`cp .env.example .env\` lalu isi \`DATABASE_URL\`, \`JWT_ACCESS_SECRET\`, \`JWT_REFRESH_SECRET\`, \`ADMIN_SEED_EMAIL\`, dan \`ADMIN_SEED_PASSWORD\`.
2. Pasang dependensi: \`npm install\`
3. Jalankan migrasi database: \`npm run db:migrate\`
4. Jalankan seeder awal (RBAC + mock data): \`npm run db:seed\`
5. Jalankan frontend & API:
   - API: \`npm run dev:api\`
   - Web: \`npm run dev\`
6. Uji & build produksi: \`npm test && npm run lint && npm run build\`
`,
    }
  );

  return files;
}
