const nodeCrypto = require("crypto");

function toB64(buf) {
  return Buffer.from(buf).toString("base64");
}

function fromB64(str) {
  return Buffer.from(String(str || ""), "base64");
}

function createEphemeralKeyPair() {
  const { publicKey, privateKey } = nodeCrypto.generateKeyPairSync("x25519");
  return {
    publicKeyDerB64: toB64(publicKey.export({ format: "der", type: "spki" })),
    privateKeyDerB64: toB64(privateKey.export({ format: "der", type: "pkcs8" })),
    privateKeyObject: privateKey,
    publicKeyObject: publicKey
  };
}

function deriveSharedKey(localPrivateKeyOrB64, peerPublicKeyDerB64, context = "KUR-ZK-V1") {
  const privKey = typeof localPrivateKeyOrB64 === "string"
    ? nodeCrypto.createPrivateKey({ key: fromB64(localPrivateKeyOrB64), format: "der", type: "pkcs8" })
    : localPrivateKeyOrB64;

  const pubKey = nodeCrypto.createPublicKey({
    key: fromB64(peerPublicKeyDerB64),
    format: "der",
    type: "spki"
  });

  const secret = nodeCrypto.diffieHellman({ privateKey: privKey, publicKey: pubKey });
  return nodeCrypto.hkdfSync("sha256", secret, Buffer.alloc(0), Buffer.from(context, "utf8"), 32);
}

function encryptPacket(sharedKey32, plaintext, aadObj = {}) {
  const key = Buffer.isBuffer(sharedKey32) ? sharedKey32 : Buffer.from(sharedKey32);
  if (key.length !== 32) {
    throw new Error("SHARED_KEY_MUST_BE_32_BYTES");
  }
  const iv = nodeCrypto.randomBytes(12);
  const aad = Buffer.from(JSON.stringify(aadObj), "utf8");
  const cipher = nodeCrypto.createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(aad);

  const ciphertext = Buffer.concat([
    cipher.update(Buffer.from(String(plaintext), "utf8")),
    cipher.final()
  ]);
  const tag = cipher.getAuthTag();

  return {
    v: "ZK-GCM-V1",
    ivB64: toB64(iv),
    tagB64: toB64(tag),
    ciphertextB64: toB64(ciphertext),
    aadB64: toB64(aad)
  };
}

function decryptPacket(sharedKey32, packet) {
  const key = Buffer.isBuffer(sharedKey32) ? sharedKey32 : Buffer.from(sharedKey32);
  if (key.length !== 32) {
    throw new Error("SHARED_KEY_MUST_BE_32_BYTES");
  }
  if (!packet || packet.v !== "ZK-GCM-V1") {
    throw new Error("UNSUPPORTED_PACKET_VERSION");
  }
  const iv = fromB64(packet.ivB64);
  const tag = fromB64(packet.tagB64);
  const ciphertext = fromB64(packet.ciphertextB64);
  const aad = packet.aadB64 ? fromB64(packet.aadB64) : Buffer.alloc(0);

  const decipher = nodeCrypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAAD(aad);
  decipher.setAuthTag(tag);

  const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return plain.toString("utf8");
}

module.exports = {
  createEphemeralKeyPair,
  deriveSharedKey,
  encryptPacket,
  decryptPacket
};
