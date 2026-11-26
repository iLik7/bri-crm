import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Enkripsi data sensitif jamaah (NIK, paspor, KK, nama ibu) dengan AES-256-GCM.
 * Kunci hanya ada di env server IDENTITY_ENCRYPTION_KEY (32 byte, base64),
 * jadi kalau database bocor pun, isinya tidak bisa dibaca.
 * Format hasil: v1.<iv>.<tag>.<ciphertext> (semua base64url)
 */
function getKey(): Buffer {
  const raw = process.env.IDENTITY_ENCRYPTION_KEY;
  if (!raw) throw new Error("IDENTITY_ENCRYPTION_KEY belum di-set");
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) throw new Error("IDENTITY_ENCRYPTION_KEY harus 32 byte (base64)");
  return key;
}

export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getKey(), iv);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ["v1", iv.toString("base64url"), tag.toString("base64url"), ct.toString("base64url")].join(".");
}

export function decrypt(payload: string | null | undefined): string | null {
  if (!payload) return null;
  const [v, iv, tag, ct] = payload.split(".");
  if (v !== "v1" || !iv || !tag || !ct) throw new Error("Format ciphertext tidak dikenal");
  const decipher = createDecipheriv("aes-256-gcm", getKey(), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(ct, "base64url")), decipher.final()]).toString("utf8");
}

export function last4(value: string): string {
  const clean = value.replace(/\s+/g, "");
  return clean.slice(-4);
}
