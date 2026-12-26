// POST /api/reports: a fault or a wish, from someone with an account, becomes an issue.
// What was written is never logged.
const { getConfig, isKind, toIssue, createIssue, takesImages, isJpeg, imageFile, imageUrl, isWaiting, keepImage, publishImage, withdrawImage } = require("../services/reports");
const { canTranscribe } = require("../services/transcribe");
const { createLimit } = require("../services/assistant/limits");
const { fromElsewhere } = require("../services/requestOrigin");

const MAX_TEXT = 2000;
const MAX_LINES = 6;
const MAX_LINE = 300;
const takeReport = createLimit();
const takeImage = createLimit();

exports.getStatus = (req, res) => {
  const config = getConfig();
  res.json({ connected: Boolean(config.token), images: takesImages(config), speech: canTranscribe() });
};

// The picture comes first, by itself; the report then names it.
exports.postImage = (req, res) => {
  if (fromElsewhere(req)) return res.status(403).json({ error: "bad_request" });
  const config = getConfig();
  if (!takesImages(config)) return res.status(503).json({ error: "not_connected" });
  if (!isJpeg(req.body)) return res.status(415).json({ error: "bad_request" });
  if (!takeImage(req.userEmail, config)) return res.status(429).json({ error: "rate_limited" });
  try {
    res.status(201).json({ image: keepImage(req.body, config) });
  } catch (error) {
    console.error("Picture not kept:", error.code || error.name);
    res.status(507).json({ error: "no_room" });
  }
};

// Open to all, as the issue is that shows it.
exports.getImage = (req, res) => {
  const file = imageFile(req.params.name, getConfig());
  if (!file) return res.status(404).json({ error: "not_found" });
  res.set({ "Content-Type": "image/jpeg", "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex" });
  res.sendFile(file, { dotfiles: "allow" });
};

const readAbout = (about = []) => {
  const ok =
    Array.isArray(about) &&
    about.length <= MAX_LINES &&
    about.every((line) => Array.isArray(line) && line.length === 2 && line.every((part) => typeof part === "string" && part.length <= MAX_LINE));
  return ok ? about.filter((line) => line.every((part) => part.trim())) : null;
};

// What was sent a moment ago, by the mark the app gives each report. When the answer got lost
// on the way, the same report again brings the same answer and no second issue.
const AN_HOUR = 60 * 60 * 1000;
const MARK = /^[0-9a-f-]{20,40}$/;
const sent = new Map(); // email and mark -> promise of the issue
const once = (key, make) => {
  if (!key) return make();
  if (!sent.has(key)) {
    const issue = make();
    sent.set(key, issue);
    issue.then(
      () => setTimeout(() => sent.delete(key), AN_HOUR).unref(),
      () => sent.delete(key),
    );
  }
  return sent.get(key);
};

const send = async ({ kind, text, about, image, reader }, config) => {
  const hasPicture = Boolean(image && takesImages(config));
  if (hasPicture) publishImage(image, config); // GitHub fetches it at once
  try {
    return await createIssue(toIssue({ kind, text, about, picture: hasPicture ? imageUrl(image, config) : "" }), config);
  } catch (error) {
    // After a silence the issue may stand there, and show its picture.
    if (error.name !== "TimeoutError") {
      if (hasPicture) withdrawImage(image, config);
      takeReport.giveBack(reader);
    }
    throw error;
  }
};

exports.postReport = async (req, res) => {
  if (!req.is("application/json")) return res.status(415).json({ error: "bad_request" });
  if (fromElsewhere(req)) return res.status(403).json({ error: "bad_request" });
  const config = getConfig();
  if (!config.token) return res.status(503).json({ error: "not_connected" });

  const { kind, text, image, mark } = req.body || {};
  const about = readAbout(req.body?.about);
  const isRight = isKind(kind) && typeof text === "string" && text.trim() && about && (mark === undefined || MARK.test(String(mark)));
  if (!isRight) return res.status(400).json({ error: "bad_request" });
  if (text.trim().length > MAX_TEXT) return res.status(400).json({ error: "too_long", limit: MAX_TEXT });

  const key = mark && `${req.userEmail} ${mark}`;
  if (!sent.has(key)) {
    if (image !== undefined && !isWaiting(String(image), config)) return res.status(400).json({ error: "no_picture" });
    if (!takeReport(req.userEmail, config)) {
      return res.status(429).json({ error: takeReport.isDayFull(config) ? "day_full" : "rate_limited" });
    }
  }
  try {
    res.status(201).json(await once(key, () => send({ kind, text: text.trim(), about, image, reader: req.userEmail }, config)));
  } catch (error) {
    // The status only: never the token, nor what the reader wrote.
    console.error("Report failed:", error.name, error.status || "");
    res.status(502).json({ error: error.name === "TimeoutError" ? "no_answer" : "not_sent" });
  }
};
