import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

type TokenIdentity = { organizationId: string; githubUserId: bigint };

function associatedData({ organizationId, githubUserId }: TokenIdentity) {
  return Buffer.from(JSON.stringify(["devopsai-github-token-v1", organizationId, githubUserId.toString()]));
}

export function encryptGitHubToken(token: string, key: Buffer, identity: TokenIdentity) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(associatedData(identity));
  const ciphertext = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return ["v1", nonce.toString("base64url"), ciphertext.toString("base64url"),
    cipher.getAuthTag().toString("base64url")].join(".");
}

export function decryptGitHubToken(envelope: string, key: Buffer, identity: TokenIdentity) {
  try {
    const [version, encodedNonce, encodedToken, encodedTag, ...extra] = envelope.split(".");
    if (version !== "v1" || !encodedNonce || !encodedToken || !encodedTag || extra.length) {
      throw new Error();
    }
    const nonce = Buffer.from(encodedNonce, "base64url");
    const tag = Buffer.from(encodedTag, "base64url");
    if (nonce.length !== 12 || tag.length !== 16) throw new Error();
    const decipher = createDecipheriv("aes-256-gcm", key, nonce, { authTagLength: 16 });
    decipher.setAAD(associatedData(identity));
    decipher.setAuthTag(tag);
    return Buffer.concat([
      decipher.update(Buffer.from(encodedToken, "base64url")), decipher.final(),
    ]).toString("utf8");
  } catch {
    throw new Error("GitHub credential could not be decrypted");
  }
}
