import { Pool, type PoolClient, type QueryResult } from "pg";
import type { applicationDatabaseConfig } from "./config";
import type { QueryExecutor } from "./data-client";
import { createHttpExecutor } from "./http";
import { withDatabaseIdentity, type DatabaseIdentity } from "./transaction";

let localPool: Pool | undefined;

/**
 * Every hosted environment uses Neon's HTTPS driver. Local review mode (a PostgreSQL server on this
 * computer) uses a small pool with the same per-query identity and transaction rules.
 */
export function createExecutor(
  config: ReturnType<typeof applicationDatabaseConfig>,
  identity: DatabaseIdentity,
): QueryExecutor {
  if (!config.localReview) return createHttpExecutor(config, identity);
  localPool ??= new Pool(config);
  const pool = localPool;
  return (sql, values) =>
    withDatabaseIdentity<PoolClient, QueryResult>(pool, identity, (connection) =>
      connection.query(sql, values),
    );
}
