// POST /api/assistant: a question and the earlier turns of the conversation in,
// server-sent events out. Questions are never logged.
const { getConfig } = require("../services/assistant/config");
const { takeRequest } = require("../services/assistant/limits");
const { answer } = require("../services/assistant/answer");

const MAX_ANSWER_CHARS = 6000; // of an earlier answer sent back as history

// The newest turns, or null when the request is not one we accept.
const readMessages = (body, config) => {
  const messages = body?.messages;
  if (!Array.isArray(messages) || !messages.length) return null;
  const recent = messages.slice(-config.maxHistoryMessages);
  const ok = recent.every(
    (m) => ["user", "assistant"].includes(m?.role) && typeof m.content === "string" && m.content.trim(),
  );
  if (!ok || recent[recent.length - 1].role !== "user") return null;
  return recent.map(({ role, content }) => ({
    role,
    content: role === "user" ? content.trim() : content.slice(0, MAX_ANSWER_CHARS),
  }));
};

const readerOf = (req, config) => {
  const forwarded = config.trustProxy && req.get("x-forwarded-for");
  return forwarded ? forwarded.split(",").pop().trim() : req.socket.remoteAddress;
};

exports.getStatus = (req, res) => {
  res.json({ connected: Boolean(getConfig().apiKey) });
};

// A form on another website can post to us without asking the browser first;
// JSON cannot. CORS_ORIGINS, when set, also limits which sites may ask.
const fromElsewhere = (req) => {
  const allowed = (process.env.CORS_ORIGINS || "").split(",").filter(Boolean);
  const origin = req.get("origin");
  return Boolean(origin) && allowed.length > 0 && !allowed.includes("*") && !allowed.includes(origin);
};

exports.postQuestion = async (req, res) => {
  if (!req.is("application/json")) return res.status(415).json({ error: "bad_request" });
  if (fromElsewhere(req)) return res.status(403).json({ error: "bad_request" });
  const config = getConfig();
  if (!config.apiKey) return res.status(503).json({ error: "not_connected" });

  const messages = readMessages(req.body, config);
  if (!messages) return res.status(400).json({ error: "bad_request" });
  if (messages.some((m) => m.role === "user" && m.content.length > config.maxQuestionChars)) {
    return res.status(400).json({ error: "too_long", limit: config.maxQuestionChars });
  }
  if (!takeRequest(readerOf(req, config), config)) {
    return res.status(429).json({ error: "rate_limited" });
  }

  // Stop paying for an answer nobody is waiting for.
  const gone = new AbortController();
  res.on("close", () => gone.abort());
  const signal = AbortSignal.any([gone.signal, AbortSignal.timeout(config.timeoutMs)]);

  res.set({
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders();
  const emit = (event) => res.write(`data: ${JSON.stringify(event)}\n\n`);

  try {
    const locale = req.body.locale === "en" ? "en" : "ar";
    await answer({ config, messages, locale, emit, signal });
  } catch (error) {
    if (!gone.signal.aborted) {
      // The code and status only, never the question or the provider's reply.
      console.error("Assistant failed:", error.code || error.name, error.status || "");
      const known = ["timeout", "provider_account", "provider_error"];
      emit({ type: "error", error: known.includes(error.code) ? error.code : "server_error" });
    }
  }
  res.end();
};
