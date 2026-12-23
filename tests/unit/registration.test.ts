import { describe, expect, it, vi } from "vitest";
import { registrationOpen } from "@/bootstrap/runtime-config";
import { Registration } from "@/modules/access/application/registration";

const person = {
  name: " Pessoa Sintética ",
  email: "Pessoa@Synthetic.invalid",
  password: "uma frase sintética",
};
const setup = (open = true) => {
  const register = vi.fn(async () => {});
  return { register, registration: new Registration({ register }, open) };
};

describe("open sign-up", () => {
  it("normalizes the e-mail and name before creating", async () => {
    const { register, registration } = setup();
    await registration.create(person);
    expect(register).toHaveBeenCalledWith({
      name: "Pessoa Sintética",
      email: "pessoa@synthetic.invalid",
      password: person.password,
    });
  });
  it.each([
    ["a role", { ...person, role: "administrator" }],
    ["a short password", { ...person, password: "onze-letras" }],
    ["one key held down", { ...person, password: "aaaaaaaaaaaaaaaa" }],
    ["the e-mail as password", { ...person, password: person.email }],
    [
      "the e-mail's name padded",
      {
        ...person,
        email: "pessoalonga@synthetic.invalid",
        password: "pessoalonga12",
      },
    ],
    ["an invalid e-mail", { ...person, email: "pessoa" }],
    ["nothing", null],
  ])("refuses %s", async (_, input) => {
    const { register, registration } = setup();
    await expect(registration.create(input)).rejects.toMatchObject({
      code: "invalid",
    });
    expect(register).not.toHaveBeenCalled();
  });
  it("does not exist while closed", async () => {
    const { register, registration } = setup(false);
    await expect(registration.create(person)).rejects.toMatchObject({
      code: "notFound",
    });
    expect(register).not.toHaveBeenCalled();
  });
  it("opens by default only where data is synthetic", () => {
    expect(registrationOpen({ NODE_ENV: "development" })).toBe(true);
    expect(
      registrationOpen({ NODE_ENV: "development", REGISTRATION: "closed" }),
    ).toBe(false);
    expect(registrationOpen({ NODE_ENV: "production" })).toBe(false);
    expect(
      registrationOpen({ NODE_ENV: "production", REGISTRATION: "open" }),
    ).toBe(true);
  });
});
