import { registerSchema } from "@app/contracts";
import { describe, expect, it } from "vitest";

describe("registration contract", () => {
  it("normalizes input in the browser runtime", () => {
    const parsed = registerSchema.parse({
      name: "  Ada Lovelace  ",
      email: "  Ada@Example.COM ",
      password: "correct horse battery",
    });

    expect(parsed).toEqual({
      name: "Ada Lovelace",
      email: "ada@example.com",
      password: "correct horse battery",
    });
  });

  it("rejects unknown fields such as role", () => {
    const result = registerSchema.safeParse({
      name: "Ada Lovelace",
      email: "ada@example.com",
      password: "correct horse battery",
      role: "ADMIN",
    });

    expect(result.success).toBe(false);
  });
});
