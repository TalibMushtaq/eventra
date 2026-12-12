import { describe, expect, it } from "vitest";
import { createArgon2PasswordHasher } from "../argon2-password-hasher.js";

const hasher = createArgon2PasswordHasher({
  ARGON2_MEMORY_KIB: 4096,
  ARGON2_TIME_COST: 1,
  ARGON2_PARALLELISM: 1,
});

describe("Argon2 password hasher", () => {
  it("hashes with Argon2id and verifies the password", async () => {
    const hash = await hasher.hash("correct horse battery");

    expect(hash.startsWith("$argon2id$")).toBe(true);
    await expect(hasher.verify("correct horse battery", hash)).resolves.toBe(true);
    await expect(hasher.verify("wrong password", hash)).resolves.toBe(false);
  });

  it("treats a malformed digest as a failed verification", async () => {
    await expect(hasher.verify("correct horse battery", "not-a-digest")).resolves.toBe(false);
  });
});
