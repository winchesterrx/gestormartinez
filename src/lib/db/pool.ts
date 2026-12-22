import mysql from "mysql2/promise";

declare global {
  // eslint-disable-next-line no-var
  var _mysqlPool: mysql.Pool | undefined;
}

const IS_SERVERLESS = Boolean(process.env.VERCEL);

function getConnConfig(): mysql.ConnectionOptions {
  return {
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT || 3306),
    database: process.env.DB_NAME || "abnermartinez",
    user: process.env.DB_USER || "abnermartinez",
    password: process.env.DB_PASSWORD || "",
    charset: "utf8mb4",
    timezone: "Z",
    dateStrings: false,
    connectTimeout: 10000,
  };
}

export function getPool(): mysql.Pool {
  if (!global._mysqlPool) {
    global._mysqlPool = mysql.createPool({
      ...getConnConfig(),
      waitForConnections: true,
      connectionLimit: 2,
      maxIdle: 0,
      idleTimeout: 1000,
      queueLimit: 0,
      enableKeepAlive: false,
    });
  }
  return global._mysqlPool;
}

async function runWithRetry<T>(fn: () => Promise<T>, retries = 3): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastErr = err;
      const code = (err as { code?: string })?.code;
      const isTransient =
        code === "ER_USER_LIMIT_REACHED" ||
        code === "PROTOCOL_CONNECTION_LOST" ||
        code === "ECONNRESET";
      if (!isTransient || attempt === retries - 1) throw err;
      await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
    }
  }
  throw lastErr;
}

/**
 * Em ambiente Serverless (Vercel), abre conexão enxuta, executa e encerra imediatamente
 * no `finally` para nunca deixar conexões "Sleep" zumbis presas no limite da UOL Host (25).
 */
async function withDirectConnection<T>(
  fn: (conn: mysql.Connection) => Promise<T>
): Promise<T> {
  return runWithRetry(async () => {
    const conn = await mysql.createConnection(getConnConfig());
    try {
      return await fn(conn);
    } finally {
      await conn.end().catch(() => {});
    }
  });
}

export async function query<T = unknown>(
  sql: string,
  params?: unknown[]
): Promise<T[]> {
  if (IS_SERVERLESS) {
    return withDirectConnection(async (conn) => {
      const [rows] = await conn.execute(sql, params as never);
      return rows as T[];
    });
  }
  return runWithRetry(async () => {
    const pool = getPool();
    const [rows] = await pool.execute(sql, params as never);
    return rows as T[];
  });
}

export async function queryOne<T = unknown>(
  sql: string,
  params?: unknown[]
): Promise<T | null> {
  const rows = await query<T>(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

export async function execute(
  sql: string,
  params?: unknown[]
): Promise<mysql.ResultSetHeader> {
  if (IS_SERVERLESS) {
    return withDirectConnection(async (conn) => {
      const [result] = await conn.execute(sql, params as never);
      return result as mysql.ResultSetHeader;
    });
  }
  return runWithRetry(async () => {
    const pool = getPool();
    const [result] = await pool.execute(sql, params as never);
    return result as mysql.ResultSetHeader;
  });
}

export async function withTransaction<T>(
  fn: (conn: mysql.Connection) => Promise<T>
): Promise<T> {
  if (IS_SERVERLESS) {
    return withDirectConnection(async (conn) => {
      await conn.beginTransaction();
      try {
        const res = await fn(conn);
        await conn.commit();
        return res;
      } catch (err) {
        await conn.rollback().catch(() => {});
        throw err;
      }
    });
  }
  const pool = getPool();
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const res = await fn(conn);
    await conn.commit();
    return res;
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}
