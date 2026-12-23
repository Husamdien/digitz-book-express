// POST /api/login and GET /api/me. Emails and passwords are never logged.
const { login, listUsers } = require("../services/auth");

const WINDOW = 15 * 60 * 1000;
const MAX_FAILURES = 10;
const failures = new Map(); // address -> times. In memory, like the other limits.

const addressOf = (req) => {
  const forwarded = process.env.AI_TRUST_PROXY === "1" && req.get("x-forwarded-for");
  return forwarded ? forwarded.split(",").pop().trim() : req.socket.remoteAddress;
};

exports.postLogin = async (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== "string" || typeof password !== "string" || password.length > 200) {
    return res.status(400).json({ error: "bad_request" });
  }
  const now = Date.now();
  for (const [key, times] of failures) {
    const recent = times.filter((time) => now - time < WINDOW);
    if (recent.length) failures.set(key, recent);
    else failures.delete(key);
  }
  const address = addressOf(req);
  if ((failures.get(address)?.length || 0) >= MAX_FAILURES) {
    return res.status(429).json({ error: "too_many_attempts" });
  }
  // Counted before the slow check, so many at once do not slip through.
  failures.set(address, [...(failures.get(address) || []), now]);
  try {
    if (!listUsers().length) return res.status(503).json({ error: "no_accounts" });
    const result = await login(email, password);
    if (!result) return res.status(401).json({ error: "wrong_login" });
    failures.delete(address);
    res.json(result);
  } catch (error) {
    console.error("Login failed:", error.code || error.name);
    res.status(500).json({ error: "server_error" });
  }
};

exports.getMe = (req, res) => res.json({ email: req.userEmail });
