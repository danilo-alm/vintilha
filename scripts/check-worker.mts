import { Pool } from "pg";
import { databaseConfiguration } from "../src/bootstrap/runtime-config";
import { workerInstanceHealthy } from "../src/adapters/jobs/probe";
import {
  defaultWorkerHealthFile,
  readWorkerHealthFile,
} from "../src/adapters/jobs/health-file";

const pool = new Pool({
  ...databaseConfiguration("worker", process.env),
  max: 1,
  connectionTimeoutMillis: 5000,
});
try {
  const id = await readWorkerHealthFile(
    process.env.WORKER_HEALTH_FILE ?? defaultWorkerHealthFile,
  );
  if (!(await workerInstanceHealthy(pool, id))) throw new Error();
} catch {
  process.exitCode = 1;
} finally {
  await pool.end();
}
