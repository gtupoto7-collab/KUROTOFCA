const nodeCrypto = require("crypto");

function createKeyVerifier(envSecret = process.env.KUR_KEY_PEPPER || "CHANGE_ME_IN_ENV") {
  function commitKey(plainKey) {
    const salt = nodeCrypto.randomBytes(16).toString("hex");
    const derived = nodeCrypto.scryptSync(String(plainKey || ""), `${envSecret}:${salt}`, 64).toString("hex");
    return `scrypt$${salt}$${derived}`;
  }

  function verifyCommitment(plainKey, commitment) {
    const parts = String(commitment || "").split("$");
    if (parts.length !== 3 || parts[0] !== "scrypt") return false;
    const [, salt, expectedHex] = parts;
    const actual = nodeCrypto.scryptSync(String(plainKey || ""), `${envSecret}:${salt}`, 64);
    const expected = Buffer.from(expectedHex, "hex");
    if (actual.length !== expected.length) return false;
    return nodeCrypto.timingSafeEqual(actual, expected);
  }

  return { commitKey, verifyCommitment };
}

module.exports = { createKeyVerifier };
