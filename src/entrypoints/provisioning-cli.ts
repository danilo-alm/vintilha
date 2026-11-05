import { readProvisioningInput } from "../bootstrap/provisioning-input";
import {
  formatProvisioningFailure,
  formatProvisioningSuccess,
} from "../bootstrap/provisioning-diagnostics";
import { ProvisioningFailure } from "../modules/access/application/provisioning";

export async function runProvisioningCli(administrator: boolean) {
  try {
    if (process.stdin.isTTY) throw new ProvisioningFailure(["emptyInput"]);
    const input = await readProvisioningInput(process.stdin);
    const { provisionDevelopmentAccess } =
      await import("../bootstrap/provisioning");
    const result = await provisionDevelopmentAccess(
      process.env,
      input,
      administrator,
    );
    console.log(formatProvisioningSuccess(result, administrator, process.env));
  } catch (error) {
    console.error(formatProvisioningFailure(error, administrator, process.env));
    process.exitCode = 1;
  }
}
