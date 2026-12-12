import { describe, expect, it } from "vitest";
import { loadEnv } from "./env.js";

const validEnv = {
  NODE_ENV: "test",
  PORT: "4000",
  DATABASE_URL: "postgresql://app:app@localhost:5433/tickets_test?schema=public",
};

describe("loadEnv", () => {
  it("parses and coerces valid values", () => {
    expect(loadEnv(validEnv)).toEqual({
      NODE_ENV: "test",
      PORT: 4000,
      DATABASE_URL: validEnv.DATABASE_URL,
      ARGON2_MEMORY_KIB: 19456,
      ARGON2_TIME_COST: 2,
      ARGON2_PARALLELISM: 1,
    });
  });

  it("applies development defaults", () => {
    expect(loadEnv({ DATABASE_URL: validEnv.DATABASE_URL })).toMatchObject({
      NODE_ENV: "development",
      PORT: 3000,
      ARGON2_MEMORY_KIB: 19456,
      ARGON2_TIME_COST: 2,
      ARGON2_PARALLELISM: 1,
    });
  });

  it("rejects production Argon2 parameters below the OWASP baseline", () => {
    expect(() =>
      loadEnv({ ...validEnv, NODE_ENV: "production", ARGON2_MEMORY_KIB: "4096" }),
    ).toThrow(/ARGON2_MEMORY_KIB/);
    expect(() =>
      loadEnv({ ...validEnv, NODE_ENV: "production", ARGON2_TIME_COST: "1" }),
    ).toThrow(/ARGON2_TIME_COST/);
  });

  it("rejects an invalid Argon2 parallelism", () => {
    expect(() => loadEnv({ ...validEnv, ARGON2_PARALLELISM: "0" })).toThrow(/ARGON2_PARALLELISM/);
  });

  it("rejects a missing DATABASE_URL", () => {
    expect(() => loadEnv({ PORT: "3000" })).toThrow(/DATABASE_URL/);
  });

  it("rejects a non-PostgreSQL DATABASE_URL", () => {
    expect(() =>
      loadEnv({ ...validEnv, DATABASE_URL: "mysql://app:app@localhost:3306/tickets_test" }),
    ).toThrow(/postgres/i);
  });

  it("rejects an out-of-range PORT", () => {
    expect(() => loadEnv({ ...validEnv, PORT: "70000" })).toThrow(/PORT/);
  });

  it("rejects an unknown NODE_ENV", () => {
    expect(() => loadEnv({ ...validEnv, NODE_ENV: "staging" })).toThrow(/NODE_ENV/);
  });
});
