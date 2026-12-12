import { meResponseSchema, registerSchema } from "@app/contracts";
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

  it("validates the current-user response contract", () => {
    const parsed = meResponseSchema.parse({
      user: {
        id: "123e4567-e89b-42d3-a456-426614174000",
        name: "Ada Lovelace",
        email: "ada@example.com",
        role: "USER",
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    });

    expect(parsed.user.role).toBe("USER");
  });
});
