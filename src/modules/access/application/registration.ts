import type { z } from "zod";
import { initialAccess } from "@/modules/administration/application/administration";
import { ApplicationFailure } from "./access";

export type NewAccess = z.infer<typeof initialAccess>;
export interface RegistrationRepository {
  /** Creates the access and its own empty space in one transaction; a used e-mail is a `conflict`. */
  register(input: NewAccess): Promise<void>;
}

/** Long is not enough when the password is the e-mail or one key held down. */
export function easyPassword({ email, password }: NewAccess) {
  const typed = password.toLowerCase();
  const name = email.split("@")[0]!;
  return (
    new Set(typed).size < 5 ||
    typed.includes(email) ||
    (name.length > 4 && typed.replace(name, "").length < 6)
  );
}

/**
 * Open sign-up. Anyone may call it, so it only ever creates a participant with an empty space:
 * role, policy and any other field are refused, not ignored.
 */
export class Registration {
  constructor(
    private readonly repository: RegistrationRepository,
    readonly open: boolean,
  ) {}
  async create(input: unknown) {
    if (!this.open) throw new ApplicationFailure("notFound");
    const parsed = initialAccess.safeParse(input);
    if (!parsed.success || easyPassword(parsed.data))
      throw new ApplicationFailure("invalid");
    await this.repository.register(parsed.data);
  }
}
