import { requestDiagnostic } from "../src/bootstrap/email-diagnostic";

// Input by stdin, so an address does not land in the process list or the shell history.
let raw = "";
for await (const chunk of process.stdin) raw += chunk;
try {
  console.log(`Queued: ${await requestDiagnostic(raw)}`);
} catch (error) {
  // Only the messages this entry point writes itself; never a driver or provider error.
  const known =
    error instanceof Error &&
    /^(Expected JSON|No eligible|Private worker)/u.test(error.message);
  console.error(known ? error.message : "E-mail diagnostic unavailable");
  process.exitCode = 1;
}
