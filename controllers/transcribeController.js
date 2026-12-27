// POST /api/transcribe: a short recording in, its words out. Only with an account.
const { createLimit } = require("../services/assistant/limits");
const { fromElsewhere } = require("../services/requestOrigin");
const { TYPES, getConfig, transcribe } = require("../services/transcribe");

const takeRecording = createLimit();

exports.postRecording = async (req, res) => {
  if (fromElsewhere(req)) return res.status(403).json({ error: "bad_request" });
  const config = getConfig();
  if (!config.apiKey) return res.status(503).json({ error: "not_connected" });
  const type = TYPES.find((item) => req.is(item));
  if (!type || !Buffer.isBuffer(req.body) || !req.body.length) return res.status(415).json({ error: "bad_request" });
  if (!takeRecording(req.userEmail, config)) {
    return res.status(429).json({ error: takeRecording.isDayFull(config) ? "day_full" : "rate_limited" });
  }
  try {
    // Arabic, or let the model hear for itself. Told "en" it would translate Arabic speech.
    const language = req.query.language === "ar" ? "ar" : "";
    res.json({ text: await transcribe(req.body, type, language, config) });
  } catch (error) {
    console.error("Transcription failed:", error.name, error.status || "");
    res.status(502).json({ error: "not_heard" });
  }
};
