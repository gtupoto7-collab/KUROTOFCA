const fs = require("fs");

const source = fs.readFileSync("server.js", "utf8");

const checks = [
  { name: "Helmet security headers", ok: /helmet\s*\(/.test(source) },
  { name: "Rate limiting", ok: /rateLimit\s*\(|createAuthRateLimiter/.test(source) },
  { name: "Password hashing", ok: /argon2|bcrypt|scrypt/.test(source) },
  { name: "Environment configuration", ok: /process\.env/.test(source) },
  { name: "Secure cookies", ok: /secure\s*:\s*true/.test(source) },
  { name: "HTTP-only cookies", ok: /httpOnly\s*:\s*true/.test(source) }
];

console.log("\nKUR-OT-OVCA SECURITY AUDIT\n");
for (const check of checks) {
  console.log(`${check.ok ? "[FOUND]" : "[REVIEW]"} ${check.name}`);
}
console.log("\nNOTE: Static checks do not prove security.");
