// A reader's report, a fault or a wish, becomes an issue in our repository on GitHub.
//
// The repository is public. So an issue says nothing about who wrote it, and the words of
// the reader stand in it as words: they call nobody by @name, point to no other issue
// and load no picture. The token stays on the server: never send it to the browser.
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
require("dotenv").config();

const number = (name, fallback) => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

// Read on each request, so tests can change the environment.
exports.getConfig = () => {
  const repo = process.env.GITHUB_ISSUES_REPO || "kaisbitar/digitz-book";
  return {
    // Something that is not owner/name would lead the token to another address.
    token: /^[\w.-]+\/[\w.-]+$/.test(repo) ? process.env.GITHUB_ISSUES_TOKEN || "" : "",
    repo,
    api: (process.env.GITHUB_API_URL || "https://api.github.com").replace(/\/+$/, ""),
    perReaderPerHour: number("REPORTS_PER_READER_PER_HOUR", 10),
    perDay: number("REPORTS_PER_DAY", 50),
    timeoutMs: number("REPORTS_TIMEOUT_MS", 15000),
    // GitHub takes no pictures through its API. They stay here, and the issue shows them
    // from this address of ours. Without both settings a report goes without a picture.
    imagesDir: process.env.REPORTS_IMAGES_DIR || "",
    // All pictures together. Then a report goes without, until someone tidies up.
    imagesMaxMb: number("REPORTS_IMAGES_MAX_MB", 500),
    publicUrl: /^https?:\/\/[^\s()<>]+$/.test(process.env.PUBLIC_API_URL || "") ? process.env.PUBLIC_API_URL.replace(/\/+$/, "") : "",
  };
};

const KINDS = { fault: { name: "خطأ", label: "bug" }, wish: { name: "اقتراح", label: "enhancement" } };
exports.isKind = (kind) => Object.hasOwn(KINDS, kind);

const TITLE_LENGTH = 70;
const NOTHING = "\u200B"; // takes no room, and parts @ and # from what follows
const asWords = (text) =>
  text
    .replace(/[@#]/g, `$&${NOTHING}`)
    // GitHub also makes links of www., GH-12 and the long numbers of commits.
    .replace(/\bwww\./gi, `www${NOTHING}.`)
    .replace(/\bGH-(?=\d)/gi, `$&${NOTHING}`)
    .replace(/\b[0-9a-f]{7,40}\b/gi, (hex) => hex.replace(/.{5}(?=.)/g, `$&${NOTHING}`))
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/[\\`*_{}[\]()!|~]/g, "\\$&")
    .replace(/:\/\//g, `:${NOTHING}//`)
    // At the start of a line these would make lists, lines and headings.
    .replace(/^\s*([-+=]|\d+(?=[.)]))/, `${NOTHING}$1`);
const oneLine = (text) => text.replace(/\s+/g, " ").trim();
const quoted = (text) => text.split(/\r\n?|\n/).map((line) => `> ${asWords(line)}`).join("\n");

// Pictures of the screen, as JPEG. Their names cannot be guessed, and lead nowhere else.
const IMAGE_NAME = /^[0-9a-f]{32}\.jpg$/;
exports.takesImages = ({ token, imagesDir, publicUrl }) => Boolean(token && imagesDir && publicUrl);
exports.isJpeg = (data) => Buffer.isBuffer(data) && data.length > 100 && data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
// A picture waits, and nobody can open it, until the report that names it is on its way.
const WAITING = ".waiting";
const LONGEST_WAIT = 60 * 60 * 1000;
const fileOf = (name, { imagesDir }) => (imagesDir && IMAGE_NAME.test(name) ? path.resolve(imagesDir, name) : null);
exports.imageFile = (name, config) => {
  const file = fileOf(name, config);
  return file && fs.existsSync(file) ? file : null;
};
exports.isWaiting = (name, config) => {
  const file = fileOf(name, config);
  return Boolean(file) && fs.existsSync(file + WAITING);
};
exports.publishImage = (name, config) => fs.renameSync(fileOf(name, config) + WAITING, fileOf(name, config));
exports.withdrawImage = (name, config) => fs.renameSync(fileOf(name, config), fileOf(name, config) + WAITING);

exports.keepImage = (data, { imagesDir, imagesMaxMb }) => {
  fs.mkdirSync(imagesDir, { recursive: true });
  let total = data.length;
  for (const entry of fs.readdirSync(imagesDir)) {
    const file = path.join(imagesDir, entry);
    const { size, mtimeMs } = fs.statSync(file);
    // Never sent with a report: it goes.
    if (IMAGE_NAME.test(entry.replace(WAITING, "")) && entry.endsWith(WAITING) && Date.now() - mtimeMs > LONGEST_WAIT) fs.unlinkSync(file);
    else total += size;
  }
  if (total > imagesMaxMb * 1024 * 1024) throw Object.assign(new Error("No room for pictures"), { code: "FULL" });
  const name = `${crypto.randomBytes(16).toString("hex")}.jpg`;
  fs.writeFileSync(path.join(imagesDir, name + WAITING), data, { flag: "wx" });
  return name;
};
exports.imageUrl = (name, { publicUrl }) => `${publicUrl}/api/reports/images/${name}`;

// `about`: [name, value] lines, as the form showed them to the reader.
exports.toIssue = ({ kind, text, about = [], picture = "" }) => {
  const { name, label } = KINDS[kind];
  const first = oneLine(text).replace(/[@#]/g, `$&${NOTHING}`);
  const letters = [...first];
  const start = letters.length > TITLE_LENGTH ? `${letters.slice(0, TITLE_LENGTH).join("").trim()}…` : first;
  return {
    title: `${name}: ${start}`,
    labels: [label],
    body: [
      quoted(text),
      about.map(([key, value]) => `- ${asWords(oneLine(key))}: ${asWords(oneLine(value))}`).join("\n"),
      picture && `![لقطة الشاشة](${picture})`,
      "أُرسل من زر «تزكية» في التطبيق، من حساب مسجَّل.",
    ]
      .filter(Boolean)
      .join("\n\n"),
  };
};

// The number and address of the new issue. Throws when GitHub did not take it.
exports.createIssue = async (issue, config) => {
  const response = await fetch(`${config.api}/repos/${config.repo}/issues`, {
    method: "POST",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${config.token}`,
      "Content-Type": "application/json",
      "User-Agent": "digitz-book",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    body: JSON.stringify(issue),
    redirect: "error",
    signal: AbortSignal.timeout(config.timeoutMs),
  });
  if (response.status !== 201) throw Object.assign(new Error("GitHub refused"), { status: response.status });
  const { number: id, html_url: url } = await response.json();
  return { number: id, url };
};
