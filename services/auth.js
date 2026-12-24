// Login for the few people who may use the assistant and save their work.
// There is no sign-up: accounts are made on the server with
// `npm run user -- add name@example.org` and kept in users.json, which git
// ignores. The file holds password hashes, never passwords.
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { promisify } = require("node:util");
// Here too, and by its full path: the account command must find USERS_FILE as the
// server does, from whatever folder it is run.
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const scrypt = promisify(crypto.scrypt);
const COST = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const DAY = 24 * 60 * 60 * 1000;
const TOKEN_LIFE = 30 * DAY;
const MIN_PASSWORD = 12;
exports.MIN_PASSWORD = MIN_PASSWORD;

const file = () => process.env.USERS_FILE || path.join(__dirname, "..", "users.json");
const normal = (email) => String(email || "").trim().toLowerCase();

// Read each time, so a removed account is shut out at once.
const read = () => {
  try {
    return JSON.parse(fs.readFileSync(file(), "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return { secret: null, users: {} };
    throw error;
  }
};
const write = (data) => {
  const temporary = `${file()}.new`;
  fs.writeFileSync(temporary, JSON.stringify(data, null, 2), { mode: 0o600 });
  fs.renameSync(temporary, file());
};

const own = (users, email) => (Object.hasOwn(users, email) ? users[email] : null);

exports.setUser = async (email, password) => {
  const key = normal(email);
  if (!/^[^\s@]+@[^\s@]+$/.test(key)) throw new Error("This is not an email address.");
  if (password.length < MIN_PASSWORD) {
    throw new Error(`The password needs at least ${MIN_PASSWORD} characters.`);
  }
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = (await scrypt(password, salt, 32, COST)).toString("hex");
  const data = read();
  data.secret ||= crypto.randomBytes(32).toString("hex");
  data.users[key] = { salt, hash };
  write(data);
  return key;
};

exports.removeUser = (email) => {
  const data = read();
  const found = Boolean(own(data.users, normal(email)));
  delete data.users[normal(email)];
  if (found) write(data);
  return found;
};

exports.listUsers = () => Object.keys(read().users);

// The hash is part of the key: a new password ends every earlier login.
const sign = (payload, data, user) =>
  crypto.createHmac("sha256", `${data.secret}:${user.hash}`).update(payload).digest("base64url");

const same = (a, b) => {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

const issue = (email, data) => {
  const payload = Buffer.from(
    JSON.stringify({ email, until: Date.now() + TOKEN_LIFE }),
  ).toString("base64url");
  return `${payload}.${sign(payload, data, data.users[email])}`;
};

// For scripts on the server, which can read users.json anyway. Null without an
// account.
exports.tokenFor = (email) => {
  const data = read();
  return own(data.users, normal(email)) ? issue(normal(email), data) : null;
};

// A token, or null when the email or password is wrong.
exports.login = async (email, password) => {
  const data = read();
  const key = normal(email);
  const user = own(data.users, key);
  // The same work for an unknown email, so the time taken tells nothing.
  const hash = await scrypt(String(password), user?.salt || "none", 32, COST);
  if (!user || !same(hash.toString("hex"), user.hash)) return null;
  return { email: key, token: issue(key, data) };
};

// The email behind a token, or null.
const readToken = (token) => {
  const [payload, signature, more] = String(token || "").split(".");
  if (!payload || !signature || more !== undefined) return null;
  try {
    const { email, until } = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    const data = read();
    const user = own(data.users, email);
    if (!user || !same(signature, sign(payload, data, user)) || !(until > Date.now())) return null;
    return email;
  } catch {
    return null;
  }
};

// Lets only people with an account through.
exports.requireLogin = (req, res, next) => {
  const email = readToken((req.get("authorization") || "").replace(/^Bearer /, ""));
  if (!email) return res.status(401).json({ error: "login_required" });
  req.userEmail = email;
  next();
};
