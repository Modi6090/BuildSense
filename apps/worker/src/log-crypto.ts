import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

export const logLimit = 256 * 1024;
export const legacyLogKeyId = "legacy";
const hexKey = /^[a-f\d]{64}$/i;
const keyIdPattern = /^[a-zA-Z0-9_-]{1,40}$/;

export interface LogKeyring {
  writeId: string;
  keys: ReadonlyMap<string, Buffer>;
}

export function logKeyring(key: LogKeyring | Buffer): LogKeyring {
  return Buffer.isBuffer(key) ? { writeId: legacyLogKeyId, keys: new Map([[legacyLogKeyId, key]]) } : key;
}

export function logKeysFromEnv(env: NodeJS.ProcessEnv, token: string): LogKeyring {
  const invalid = () => new Error("Invalid Actions log key configuration");
  if (!env.ACTIONS_LOG_KEYS) {
    if (env.ACTIONS_LOG_WRITE_KEY_ID || !hexKey.test(env.ACTIONS_LOG_KEY ?? "") ||
        env.ACTIONS_LOG_KEY?.toLowerCase() === token.toLowerCase()) throw invalid();
    return logKeyring(Buffer.from(env.ACTIONS_LOG_KEY!, "hex"));
  }
  if (env.ACTIONS_LOG_KEY) throw invalid();
  let value: unknown;
  try { value = JSON.parse(env.ACTIONS_LOG_KEYS); } catch { throw invalid(); }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw invalid();
  const entries = Object.entries(value);
  if (entries.length < 1 || entries.length > 16) throw invalid();
  const keys = new Map<string, Buffer>();
  const seen = new Set([token.toLowerCase()]);
  for (const [id, material] of entries) {
    if (!keyIdPattern.test(id) || typeof material !== "string" ||
        !hexKey.test(material) || seen.has(material.toLowerCase())) throw invalid();
    keys.set(id, Buffer.from(material, "hex"));
    seen.add(material.toLowerCase());
  }
  const writeId = env.ACTIONS_LOG_WRITE_KEY_ID;
  if (!writeId || !keys.has(writeId)) throw invalid();
  return { writeId, keys };
}

function associatedData(organizationId: string, jobId: string, keyId: string) {
  return Buffer.from(JSON.stringify(keyId === legacyLogKeyId
    ? ["job-log-v1", organizationId, jobId]
    : ["job-log-v2", organizationId, jobId, keyId]));
}

export class LogKeyUnavailable extends Error {}

function resolveKey(key: LogKeyring | Buffer, keyId: string) {
  const material = logKeyring(key).keys.get(keyId);
  if (!material) throw new LogKeyUnavailable("log_key_unavailable");
  return material;
}

export function seal(data: Buffer, key: LogKeyring | Buffer, organizationId: string, jobId: string) {
  const { writeId } = logKeyring(key);
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", resolveKey(key, writeId), nonce);
  cipher.setAAD(associatedData(organizationId, jobId, writeId));
  const bytes = Buffer.concat([nonce, cipher.update(data), cipher.final(), cipher.getAuthTag()]);
  return {
    encryptedLog: new Uint8Array(bytes), logKeyId: writeId,
    digest: createHash("sha256").update(data).digest("hex"), logBytes: data.length,
  };
}

export function openLog(encrypted: Uint8Array, key: LogKeyring | Buffer, organizationId: string, jobId: string,
  bytes: number, digest: string, keyId: string | null = null) {
  if (bytes < 0 || bytes > logLimit || encrypted.length !== bytes + 28) throw new Error("invalid_log");
  const id = keyId ?? legacyLogKeyId;
  const decipher = createDecipheriv("aes-256-gcm", resolveKey(key, id), encrypted.subarray(0, 12));
  decipher.setAAD(associatedData(organizationId, jobId, id));
  decipher.setAuthTag(encrypted.subarray(-16));
  const plain = Buffer.concat([decipher.update(encrypted.subarray(12, -16)), decipher.final()]);
  if (createHash("sha256").update(plain).digest("hex") !== digest) {
    plain.fill(0);
    throw new Error("invalid_log");
  }
  return plain;
}
