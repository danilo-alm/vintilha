import { askProvisioningInput } from "../bootstrap/provisioning-input";
import {
  formatProvisioningFailure,
  formatProvisioningSuccess,
  provisioningPrompts,
} from "../bootstrap/provisioning-diagnostics";

export async function runProvisioningCli(administrator: boolean) {
  try {
    // Questions go to stderr: stdout carries only the result.
    const input = await askProvisioningInput(
      provisioningPrompts(administrator, process.env),
      process.stdin,
      process.stderr,
    );
    const { provisionAccess } = await import("../bootstrap/provisioning");
    const result = await provisionAccess(process.env, input, administrator);
    console.log(formatProvisioningSuccess(result, administrator, process.env));
  } catch (error) {
    console.error(formatProvisioningFailure(error, administrator, process.env));
    process.exitCode = 1;
  }
}
