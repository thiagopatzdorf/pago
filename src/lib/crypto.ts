import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

/**
 * Cifra de segredos por organização (certificados A1 e senhas).
 *
 * Formato: versão(1) | iv(12) | tag(16) | ciphertext
 * Chave: HKDF-SHA256(PAGO_MASTER_KEY, salt = orgId, info = "pago:cert:v1").
 * O orgId também entra como AAD, então um blob copiado para outra organização não decifra.
 */
const VERSION = 1;

function masterKey(): Buffer {
  const raw = process.env.PAGO_MASTER_KEY;
  if (!raw) throw new Error("PAGO_MASTER_KEY não configurada");
  const key = Buffer.from(raw, "base64");
  if (key.length < 32) throw new Error("PAGO_MASTER_KEY precisa ter 32 bytes em base64");
  return key;
}

function orgKey(orgId: string): Buffer {
  return Buffer.from(hkdfSync("sha256", masterKey(), Buffer.from(orgId), "pago:cert:v1", 32));
}

export function encryptForOrg(orgId: string, plain: Buffer | string): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", orgKey(orgId), iv);
  cipher.setAAD(Buffer.from(orgId));
  const data = Buffer.concat([cipher.update(typeof plain === "string" ? Buffer.from(plain, "utf8") : plain), cipher.final()]);
  return Buffer.concat([Buffer.from([VERSION]), iv, cipher.getAuthTag(), data]);
}

export function decryptForOrg(orgId: string, blob: Buffer): Buffer {
  if (blob[0] !== VERSION) throw new Error("Versão de cifra desconhecida");
  const iv = blob.subarray(1, 13);
  const tag = blob.subarray(13, 29);
  const data = blob.subarray(29);
  const decipher = createDecipheriv("aes-256-gcm", orgKey(orgId), iv);
  decipher.setAAD(Buffer.from(orgId));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]);
}
