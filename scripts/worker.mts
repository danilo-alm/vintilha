import { startWorker } from "../src/bootstrap/worker";

try {
  const worker = await startWorker();
  console.log("Worker ready. Private production data remains blocked.");
  let stopping = false;
  for (const signal of ["SIGTERM", "SIGINT"] as const)
    process.once(signal, () => {
      if (stopping) return;
      stopping = true;
      const deadline = setTimeout(() => process.exit(1), 55000);
      void worker.stop().then(
        () => {
          clearTimeout(deadline);
          process.exitCode = 0;
        },
        () => process.exit(1),
      );
    });
} catch {
  console.error(
    "Worker unavailable; verify restricted configuration and operational migrations.",
  );
  process.exitCode = 1;
}
