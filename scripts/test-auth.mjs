// Tests the login with made-up accounts in a temporary file.
// Run: node scripts/test-auth.mjs
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const folder = mkdtempSync(join(tmpdir(), "rusul-auth-"));
process.env.USERS_FILE = join(folder, "users.json");
const auth = createRequire(import.meta.url)("../services/auth.js");

const EMAIL = "reader@example.org";
const PASSWORD = "a password for tests";
const port = 4100 + Math.floor(Math.random() * 90);
const site = `http://127.0.0.1:${port}/api`;
const child = spawn("node", ["app.js"], {
  cwd: fileURLToPath(new URL("..", import.meta.url)),
  env: { PATH: process.env.PATH, PORT: String(port), USERS_FILE: process.env.USERS_FILE },
  stdio: ["ignore", "pipe", "inherit"],
});

const login = async (email, password) => {
  const response = await fetch(`${site}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  return { status: response.status, ...(await response.json()) };
};
const me = async (token) =>
  (await fetch(`${site}/me`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })).status;

try {
  await new Promise((done) =>
    child.stdout.on("data", (d) => String(d).includes("Server is running") && done()),
  );

  assert.equal((await login(EMAIL, PASSWORD)).error, "no_accounts");
  await assert.rejects(auth.setUser(EMAIL, "short"));
  await assert.rejects(auth.setUser("no email", PASSWORD));

  await auth.setUser(` ${EMAIL.toUpperCase()} `, PASSWORD);
  assert.deepEqual(auth.listUsers(), [EMAIL]);
  assert.equal(statSync(process.env.USERS_FILE).mode & 0o777, 0o600);
  assert.ok(!readFileSync(process.env.USERS_FILE, "utf8").includes(PASSWORD));

  const good = await login(EMAIL, PASSWORD);
  assert.equal(good.status, 200);
  assert.equal(await me(good.token), 200);

  // Everything else is shut out.
  assert.equal((await login(EMAIL, "another password")).status, 401);
  assert.equal((await login("stranger@example.org", PASSWORD)).status, 401);
  assert.equal((await login("__proto__", PASSWORD)).status, 401);
  assert.equal((await login(EMAIL, null)).status, 400);
  const [payload, signature] = good.token.split(".");
  const forge = (data) => Buffer.from(JSON.stringify(data)).toString("base64url");
  const until = Date.now() + 1e9;
  for (const bad of [
    "",
    "x.y",
    payload,
    `${payload}.`,
    `${payload}.${signature}x`,
    `${good.token}.x`,
    `${forge({ email: "stranger@example.org", until })}.${signature}`,
    `${forge({ email: EMAIL, until })}.${signature}`,
    `${forge({ email: "__proto__", until })}.${signature}`,
  ]) {
    assert.equal(await me(bad), 401, bad);
  }

  // A new password, or no account any more, ends a login.
  await auth.setUser(EMAIL, "a different password");
  assert.equal(await me(good.token), 401);
  const next = await login(EMAIL, "a different password");
  assert.equal(await me(next.token), 200);
  assert.equal(auth.removeUser(EMAIL), true);
  assert.equal(await me(next.token), 401);

  // Guessing is slowed down.
  await auth.setUser(EMAIL, PASSWORD);
  let last;
  for (let i = 0; i < 11; i += 1) last = await login(EMAIL, `guess number ${i}`);
  assert.equal(last.status, 429);

  console.log("Login: all checks passed.");
} finally {
  child.kill();
  rmSync(folder, { recursive: true });
}
