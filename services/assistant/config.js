// The assistant's settings. They come from the environment only (.env, see
// .env.example). The key stays on the server: never send it to the browser.
require("dotenv").config();

const number = (name, fallback) => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

// Read on each request, so tests can change the environment.
exports.getConfig = () => ({
  baseUrl: (process.env.AI_BASE_URL || "https://api.melious.ai/v1").replace(/\/+$/, ""),
  apiKey: process.env.AI_API_KEY || "",
  // Why these two: docs/MODEL-ADVICE.md.
  model: process.env.AI_MODEL || "gemma-4-31b",
  fallbackModel: process.env.AI_FALLBACK_MODEL || "qwen3.5-397b-a17b",
  // "none" switches reasoning off. Empty sends nothing.
  reasoningEffort: process.env.AI_REASONING_EFFORT ?? "none",
  webSearch: process.env.AI_WEB_SEARCH !== "off",
  maxQuestionChars: number("AI_MAX_QUESTION_CHARS", 1000),
  maxHistoryMessages: number("AI_MAX_HISTORY_MESSAGES", 8),
  maxAnswerTokens: number("AI_MAX_ANSWER_TOKENS", 1500),
  maxToolRounds: number("AI_MAX_TOOL_ROUNDS", 4),
  timeoutMs: number("AI_TIMEOUT_MS", 90000),
  perReaderPerHour: number("AI_LIMIT_PER_READER_PER_HOUR", 20),
  perDay: number("AI_LIMIT_PER_DAY", 500),
  // Set to 1 only behind a proxy you run, to tell readers apart by its header.
  trustProxy: process.env.AI_TRUST_PROXY === "1",
});
