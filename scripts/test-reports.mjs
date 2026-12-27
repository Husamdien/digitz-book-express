// Tests the reports against a small fake GitHub on this computer: no token, no network,
// and no issue is ever made. Run: node scripts/test-reports.mjs
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const folder = mkdtempSync(join(tmpdir(), "rusul-reports-"));
process.env.USERS_FILE = join(folder, "users.json");
const require = createRequire(import.meta.url);
const auth = require("../services/auth.js");
const { toIssue } = require("../services/reports.js");
const EMAIL = "reader@example.org";
await auth.setUser(EMAIL, "a password for tests");
const token = auth.tokenFor(EMAIL);

// What it was asked, and what it answers next.
const seen = [];
let reply = null;
const created = (res) => {
  res.writeHead(201, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ number: 7, html_url: "https://github.example/issues/7", user: { login: "someone" } }));
};
// The same server stands in for the provider that writes down speech.
const heard = [];
let speech = null;
const github = createServer((req, res) => {
  if (req.url === "/v1/audio/transcriptions") {
    const parts = [];
    req.on("data", (part) => parts.push(part));
    req.on("end", async () => {
      const form = await new Response(Buffer.concat(parts), { headers: { "content-type": req.headers["content-type"] } }).formData();
      heard.push({ authorization: req.headers.authorization, name: form.get("file").name, size: form.get("file").size, model: form.get("model"), language: form.get("language") });
      if (speech) return speech(res);
      res.end(JSON.stringify({ text: " القائمة لا تفتح " }));
    });
    return;
  }
  let body = "";
  req.on("data", (part) => (body += part));
  req.on("end", () => {
    seen.push({ url: req.url, method: req.method, authorization: req.headers.authorization, body: JSON.parse(body) });
    (reply || created)(res);
  });
});
await new Promise((done) => github.listen(0, "127.0.0.1", done));

const children = [];
let port = 4300 + Math.floor(Math.random() * 500);
const start = async (extra = {}) => {
  port += 1;
  const child = spawn("node", ["app.js"], {
    cwd: root,
    // An empty token, not a missing one: a real .env must never be used here.
    env: {
      PATH: process.env.PATH,
      PORT: String(port),
      USERS_FILE: process.env.USERS_FILE,
      GITHUB_API_URL: `http://127.0.0.1:${github.address().port}`,
      GITHUB_ISSUES_TOKEN: "",
      GITHUB_ISSUES_REPO: "owner/name",
      REPORTS_PER_READER_PER_HOUR: "100",
      REPORTS_TIMEOUT_MS: "400",
      CORS_ORIGINS: "",
      AI_API_KEY: "",
      AI_BASE_URL: `http://127.0.0.1:${github.address().port}/v1`,
      REPORTS_IMAGES_DIR: "",
      PUBLIC_API_URL: "",
      ...extra,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  children.push(child);
  let log = "";
  child.stderr.on("data", (part) => (log += part));
  await new Promise((done) => child.stdout.on("data", (part) => String(part).includes("Server is running") && done()));
  const url = `http://127.0.0.1:${port}/api/reports`;
  return {
    url,
    log: () => log,
    status: async () => (await fetch(url)).json(),
    send: async (body, headers = {}) => {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...headers },
        body: typeof body === "string" ? body : JSON.stringify(body),
      });
      return { status: response.status, ...(await response.json()) };
    },
  };
};
const report = { text: "زر الرجوع لا يعمل", about: [["الصفحة", "/sura/2/255"]] };

try {
  const off = await start();
  assert.deepEqual(await off.status(), { connected: false, images: false, speech: false });
  assert.equal((await off.send(report)).error, "not_connected");

  const api = await start({ GITHUB_ISSUES_TOKEN: "secret-for-tests" });
  assert.deepEqual(await api.status(), { connected: true, images: false, speech: false });

  // Only someone with an account.
  for (const Authorization of ["", "Bearer x.y"]) {
    const { status, error } = await api.send(report, { Authorization });
    assert.deepEqual([status, error], [401, "login_required"]);
  }
  assert.equal(seen.length, 0);

  // A report becomes an issue, which says nothing about its writer.
  assert.deepEqual(await api.send(report), { status: 201, number: 7, url: "https://github.example/issues/7" });
  const [{ url, method, authorization, body }] = seen;
  assert.deepEqual([url, method, authorization], ["/repos/owner/name/issues", "POST", "Bearer secret-for-tests"]);
  assert.equal(body.title, "زر الرجوع لا يعمل");
  assert.deepEqual(body.labels, ["user report"]);
  // An app from before still says which kind it is: that changes nothing.
  assert.deepEqual(toIssue({ kind: "wish", text: "x" }), toIssue({ text: "x" }));
  assert.match(body.body, /زر الرجوع لا يعمل[^]*\/sura\/2\/255/);
  assert.ok(!JSON.stringify(body).includes("reader"));

  // What is not a report goes nowhere.
  for (const wrong of [
    {},
    { ...report, text: "  " },
    { ...report, text: 5 },
    { ...report, about: "x" },
    { ...report, about: [["a", 1]] },
    { ...report, about: Array(7).fill(["a", "b"]) },
    { ...report, about: [["a", "b".repeat(301)]] },
  ]) assert.equal((await api.send(wrong)).status, 400, JSON.stringify(wrong));
  assert.equal((await api.send({ ...report, text: "ا".repeat(2001) })).error, "too_long");
  assert.equal((await api.send("text=a", { "Content-Type": "application/x-www-form-urlencoded" })).status, 415);
  assert.equal(seen.length, 1);

  // The words of a reader stay words.
  const { title, body: text } = toIssue({
    text: "@kaisbitar see #12 ![x](https://a.example/p.png) <img src=x> [l](u)\n# head\n`code` ~~~ owner/name#3",
    about: [["الصفحة\n# x", "/a@b"]],
  });
  // GitHub shows a title as plain text; only names and numbers could do something there.
  assert.doesNotMatch(title, /@\w|#\d/);
  const tricks = toIssue({ text: "www.evil.example GH-1 1234567890abcdef\r\r- a: b\r\n1. x\n---" }).body.split("\n\n")[0];
  assert.doesNotMatch(tricks, /www\.|GH-\d|[0-9a-f]{7}|\r|^> (-|\d\.)/m);
  assert.ok(tricks.split("\n").every((line) => line.startsWith("> ")));
  assert.doesNotMatch(text, /@\w|#\d|<img|(^|[^\\])!\[|[^\\]\]\(|:\/\/|^# /m);
  assert.ok(text.split("\n\n")[0].split("\n").every((line) => line.startsWith("> ")));
  assert.equal([...toIssue({ text: "ا".repeat(300) }).title].length, 71);

  // GitHub does not take it, or says nothing: the reader hears so, the log no secret.
  reply = (res) => res.writeHead(401).end("{}");
  assert.deepEqual(await api.send(report), { status: 502, error: "not_sent" });
  reply = () => {};
  assert.deepEqual(await api.send(report), { status: 502, error: "no_answer" });
  reply = null;
  assert.doesNotMatch(api.log(), /secret-for-tests|زر الرجوع|reader@/);

  const strict = await start({ GITHUB_ISSUES_TOKEN: "t", REPORTS_PER_READER_PER_HOUR: "1", CORS_ORIGINS: "https://rusul.example, https://two.example" });
  assert.equal((await strict.send(report, { Origin: "https://elsewhere.example" })).status, 403);
  assert.equal((await strict.send(report, { Origin: "https://two.example" })).status, 201);
  assert.equal((await strict.send(report)).error, "rate_limited");
  const day = await start({ GITHUB_ISSUES_TOKEN: "t", REPORTS_PER_DAY: "1" });
  reply = (res) => res.writeHead(401).end("{}");
  for (let i = 0; i < 3; i += 1) assert.equal((await day.send(report)).error, "not_sent"); // these do not count
  reply = null;
  assert.equal((await day.send(report)).status, 201);
  assert.equal((await day.send(report)).error, "day_full");

  // A repository that is no owner/name switches it off.
  const odd = await start({ GITHUB_ISSUES_TOKEN: "t", GITHUB_ISSUES_REPO: "a/b/../../user" });
  assert.equal((await odd.status()).connected, false);

  // A picture of the screen.
  const pictures = join(folder, "pictures");
  const full = await start({ GITHUB_ISSUES_TOKEN: "t", REPORTS_IMAGES_DIR: pictures, PUBLIC_API_URL: "https://api.example/", AI_API_KEY: "speech-key", AI_SPEECH_LIMIT_PER_READER_PER_HOUR: "4" });
  assert.deepEqual(await full.status(), { connected: true, images: true, speech: true });
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7)]);
  const post = async (path, body, type, headers = {}) => {
    const response = await fetch(full.url.replace("reports", path), { method: "POST", headers: { "Content-Type": type, Authorization: `Bearer ${token}`, ...headers }, body });
    return { status: response.status, ...(await response.json()) };
  };
  assert.equal((await post("reports/images", jpeg, "image/jpeg", { Authorization: "" })).status, 401);
  assert.equal((await post("reports/images", Buffer.from("<script>alert(1)</script>".repeat(9)), "image/jpeg")).status, 415);
  assert.equal((await post("reports/images", jpeg, "image/svg+xml")).status, 415);
  assert.equal((await post("reports/images", Buffer.concat([jpeg, Buffer.alloc(3.2 * 1024 * 1024)]), "image/jpeg")).error, "too_large");
  const { image } = await post("reports/images", jpeg, "image/jpeg");
  assert.match(image, /^[0-9a-f]{32}\.jpg$/);
  // Closed to all until its report goes out, and again when that fails.
  assert.deepEqual(readdirSync(pictures), [`${image}.waiting`]);
  assert.equal((await fetch(`${full.url}/images/${image}`)).status, 404);
  reply = (res) => res.writeHead(422).end("{}");
  assert.equal((await full.send({ ...report, image })).error, "not_sent");
  assert.deepEqual(readdirSync(pictures), [`${image}.waiting`]);
  reply = null;
  // The answer got lost and the app sends again: one issue.
  const mark = "0d4f7a52-6a3e-4b1e-9d53-1f2e3a4b5c6d";
  const before = seen.length;
  const twice = await Promise.all([1, 2].map(() => full.send({ ...report, image, mark })));
  assert.deepEqual([...twice, await full.send({ ...report, image, mark })].map(({ status, number }) => [status, number]), Array(3).fill([201, 7]));
  assert.equal(seen.length, before + 1);
  assert.equal((await full.send({ ...report, mark: "<x>" })).status, 400);
  assert.ok(seen.at(-1).body.body.includes(`![لقطة الشاشة](https://api.example/api/reports/images/${image})`));
  for (const wrong of ["0".repeat(32) + ".jpg", "../users.json", 5, null]) assert.equal((await full.send({ ...report, image: wrong })).status, 400);
  const shown = await fetch(`${full.url}/images/${image}`);
  assert.deepEqual([shown.status, shown.headers.get("content-type"), shown.headers.get("x-content-type-options")], [200, "image/jpeg", "nosniff"]);
  for (const other of ["..%2Fusers.json", "x.jpg", "0".repeat(32) + ".jpg"]) assert.equal((await fetch(`${full.url}/images/${other}`)).status, 404);

  const small = await start({ GITHUB_ISSUES_TOKEN: "t", REPORTS_IMAGES_DIR: pictures, PUBLIC_API_URL: "https://api.example", REPORTS_IMAGES_MAX_MB: "0.0001" });
  assert.equal((await fetch(`${small.url}/images`, { method: "POST", headers: { "Content-Type": "image/jpeg", Authorization: `Bearer ${token}` }, body: jpeg })).status, 507);

  // Dictation.
  const sound = Buffer.alloc(500, 3);
  assert.equal((await post("transcribe", sound, "audio/webm", { Authorization: "" })).status, 401);
  assert.deepEqual(await post("transcribe?language=ar", sound, "audio/webm;codecs=opus"), { status: 200, text: "القائمة لا تفتح" });
  assert.deepEqual([heard[0].authorization, heard[0].name, heard[0].size, heard[0].language], ["Bearer speech-key", "speech.webm", 500, "ar"]);
  assert.equal((await post("transcribe?language=xx", sound, "audio/mp4")).status, 200);
  assert.deepEqual([heard[1].name, heard[1].language], ["speech.mp4", null]);
  assert.equal((await post("transcribe", sound, "audio/wav")).status, 415);
  assert.equal((await post("transcribe", "{}", "application/json")).status, 415);
  speech = (res) => (heard.at(-1).model === "whisper-large-v3" ? res.writeHead(503).end("{}") : res.end(JSON.stringify({ text: "نعم" })));
  assert.equal((await post("transcribe", sound, "audio/ogg")).text, "نعم");
  assert.deepEqual(heard.slice(-2).map(({ model }) => model), ["whisper-large-v3", "whisper-large-v3-turbo"]);
  speech = (res) => res.writeHead(403).end("{}");
  assert.deepEqual(await post("transcribe", sound, "audio/ogg"), { status: 502, error: "not_heard" });
  assert.equal(heard.length, 5); // no second try with a key that may not
  speech = null;
  assert.equal((await post("transcribe", sound, "audio/ogg")).error, "rate_limited");
  assert.doesNotMatch(full.log(), /القائمة|speech-key/);

  console.log("Reports, pictures and dictation: all checks passed.");
} finally {
  children.forEach((child) => child.kill());
  github.closeAllConnections();
  github.close();
  rmSync(folder, { recursive: true });
}
