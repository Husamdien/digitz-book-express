// Speech to text, by the provider of the assistant (OpenAI-compatible). The recording goes
// there from our server, so the key stays here. Neither it nor the text is kept or logged.
const { getConfig: getAssistant } = require("./assistant/config");

const number = (name, fallback) => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

exports.getConfig = () => {
  const { apiKey, baseUrl } = getAssistant();
  return {
    apiKey: process.env.AI_SPEECH === "off" ? "" : apiKey,
    baseUrl,
    // Why this one: docs/MODEL-ADVICE.md.
    model: process.env.AI_SPEECH_MODEL || "whisper-large-v3",
    fallbackModel: process.env.AI_SPEECH_FALLBACK_MODEL || "whisper-large-v3-turbo",
    timeoutMs: number("AI_SPEECH_TIMEOUT_MS", 60000),
    perReaderPerHour: number("AI_SPEECH_LIMIT_PER_READER_PER_HOUR", 20),
    perDay: number("AI_SPEECH_LIMIT_PER_DAY", 100),
  };
};
exports.canTranscribe = () => Boolean(exports.getConfig().apiKey);

// What browsers record: Chrome and Firefox webm or ogg, Safari mp4. The name tells the provider.
const NAMES = { "audio/webm": "speech.webm", "audio/ogg": "speech.ogg", "audio/mp4": "speech.mp4" };
exports.TYPES = Object.keys(NAMES);

const ask = async (model, data, type, language, config) => {
  const form = new FormData();
  form.append("file", new Blob([data], { type }), NAMES[type]);
  form.append("model", model);
  form.append("response_format", "json");
  form.append("temperature", "0"); // what was said, no guesses
  if (language) form.append("language", language);
  const response = await fetch(`${config.baseUrl}/audio/transcriptions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${config.apiKey}` },
    body: form,
    redirect: "error",
    signal: AbortSignal.timeout(config.timeoutMs),
  });
  if (!response.ok) throw Object.assign(new Error("The provider refused"), { status: response.status });
  return String((await response.json()).text || "").trim();
};

exports.transcribe = async (data, type, language, config) => {
  try {
    return await ask(config.model, data, type, language, config);
  } catch (error) {
    // Only when the model itself is down: a wrong key stays wrong.
    if (!(error.status >= 500)) throw error;
    return ask(config.fallbackModel, data, type, language, config);
  }
};
