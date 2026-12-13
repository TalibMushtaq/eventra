import { describe, expect, it } from "vitest";
import { loadEnv } from "../src/env.js";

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
      TRUSTED_ORIGINS: ["http://localhost:5173"],
      LOGIN_RATE_LIMIT_MAX: 5,
      LOGIN_RATE_LIMIT_WINDOW_MS: 900_000,
      STORAGE_ENDPOINT: "http://localhost:9000",
      STORAGE_REGION: "us-east-1",
      STORAGE_BUCKET: "event-media",
      STORAGE_ACCESS_KEY_ID: "minioadmin",
      STORAGE_SECRET_ACCESS_KEY: "minioadmin",
      STORAGE_FORCE_PATH_STYLE: true,
      STORAGE_PUBLIC_PATH: "/api/media",
    });
  });

  it("applies development defaults", () => {
    expect(loadEnv({ DATABASE_URL: validEnv.DATABASE_URL })).toMatchObject({
      NODE_ENV: "development",
      PORT: 3000,
      ARGON2_MEMORY_KIB: 19456,
      ARGON2_TIME_COST: 2,
      ARGON2_PARALLELISM: 1,
      TRUSTED_ORIGINS: ["http://localhost:5173"],
      LOGIN_RATE_LIMIT_MAX: 5,
      LOGIN_RATE_LIMIT_WINDOW_MS: 900_000,
    });
  });

  it("parses comma-separated trusted origins", () => {
    expect(
      loadEnv({
        ...validEnv,
        TRUSTED_ORIGINS: "http://localhost:5173, https://tickets.example.com",
      }).TRUSTED_ORIGINS,
    ).toEqual(["http://localhost:5173", "https://tickets.example.com"]);
  });

  it("rejects an invalid trusted origin", () => {
    expect(() => loadEnv({ ...validEnv, TRUSTED_ORIGINS: "not-a-url" })).toThrow(
      /TRUSTED_ORIGINS/,
    );
  });

  it("requires trusted origins in production", () => {
    expect(() => loadEnv({ ...validEnv, NODE_ENV: "production" })).toThrow(/TRUSTED_ORIGINS/);
  });

  it("parses the S3-compatible storage configuration", () => {
    const parsed = loadEnv({
      ...validEnv,
      STORAGE_ENDPOINT: "https://storage.example.com",
      STORAGE_BUCKET: "tickets-media",
      STORAGE_ACCESS_KEY_ID: "key",
      STORAGE_SECRET_ACCESS_KEY: "secret",
      STORAGE_FORCE_PATH_STYLE: "false",
      STORAGE_PUBLIC_PATH: "/media/",
    });

    expect(parsed).toMatchObject({
      STORAGE_ENDPOINT: "https://storage.example.com",
      STORAGE_BUCKET: "tickets-media",
      STORAGE_ACCESS_KEY_ID: "key",
      STORAGE_SECRET_ACCESS_KEY: "secret",
      STORAGE_FORCE_PATH_STYLE: false,
      STORAGE_PUBLIC_PATH: "/media/",
    });
  });

  it("requires explicit storage settings in production", () => {
    const production = {
      ...validEnv,
      NODE_ENV: "production",
      TRUSTED_ORIGINS: "https://tickets.example.com",
    };

    expect(() => loadEnv(production)).toThrow(/STORAGE_ENDPOINT/);
    expect(() =>
      loadEnv({
        ...production,
        STORAGE_ENDPOINT: "https://storage.example.com",
      }),
    ).toThrow(/STORAGE_BUCKET/);
  });

  it("rejects local storage defaults and plain HTTP endpoints in production", () => {
    const production = {
      ...validEnv,
      NODE_ENV: "production",
      TRUSTED_ORIGINS: "https://tickets.example.com",
      STORAGE_ENDPOINT: "https://storage.example.com",
      STORAGE_BUCKET: "tickets-media",
      STORAGE_ACCESS_KEY_ID: "key",
      STORAGE_SECRET_ACCESS_KEY: "secret",
    };

    expect(() =>
      loadEnv({
        ...production,
        STORAGE_ACCESS_KEY_ID: "minioadmin",
      }),
    ).toThrow(/minioadmin/);

    expect(() =>
      loadEnv({
        ...production,
        STORAGE_ENDPOINT: "http://storage.example.com",
      }),
    ).toThrow(/https/);
  });

  it("rejects a storage public path that is not application-relative", () => {
    expect(() =>
      loadEnv({ ...validEnv, STORAGE_PUBLIC_PATH: "https://cdn.example.com/media" }),
    ).toThrow(/STORAGE_PUBLIC_PATH/);
    expect(() =>
      loadEnv({ ...validEnv, STORAGE_PUBLIC_PATH: "//cdn.example.com/media" }),
    ).toThrow(/STORAGE_PUBLIC_PATH/);
    expect(() =>
      loadEnv({ ...validEnv, STORAGE_PUBLIC_PATH: "/api/../media" }),
    ).toThrow(/STORAGE_PUBLIC_PATH/);
  });

  it("rejects production Argon2 parameters below the OWASP baseline", () => {
    expect(() =>
      loadEnv({
        ...validEnv,
        NODE_ENV: "production",
        TRUSTED_ORIGINS: "https://tickets.example.com",
        ARGON2_MEMORY_KIB: "4096",
      }),
    ).toThrow(/ARGON2_MEMORY_KIB/);
    expect(() =>
      loadEnv({
        ...validEnv,
        NODE_ENV: "production",
        TRUSTED_ORIGINS: "https://tickets.example.com",
        ARGON2_TIME_COST: "1",
      }),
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
