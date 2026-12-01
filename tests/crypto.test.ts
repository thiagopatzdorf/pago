import { beforeAll, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { decryptForOrg, encryptForOrg } from "@/lib/crypto";

beforeAll(() => {
  process.env.PAGO_MASTER_KEY = randomBytes(32).toString("base64");
});

describe("cifra por organização", () => {
  const orgA = "11111111-1111-1111-1111-111111111111";
  const orgB = "22222222-2222-2222-2222-222222222222";

  it("decifra na mesma organização", () => {
    const blob = encryptForOrg(orgA, "senha-do-certificado");
    expect(decryptForOrg(orgA, blob).toString()).toBe("senha-do-certificado");
  });

  it("não decifra em outra organização", () => {
    const blob = encryptForOrg(orgA, Buffer.from("pfx"));
    expect(() => decryptForOrg(orgB, blob)).toThrow();
  });

  it("detecta adulteração", () => {
    const blob = encryptForOrg(orgA, "x");
    blob[blob.length - 1] ^= 1;
    expect(() => decryptForOrg(orgA, blob)).toThrow();
  });
});
