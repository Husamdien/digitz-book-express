// A form on another website can post to us without asking the browser first;
// JSON cannot. CORS_ORIGINS, when set, also limits which sites may ask.
exports.fromElsewhere = (req) => {
  const allowed = (process.env.CORS_ORIGINS || "").split(",").map((item) => item.trim()).filter(Boolean);
  const origin = req.get("origin");
  return Boolean(origin) && allowed.length > 0 && !allowed.includes("*") && !allowed.includes(origin);
};
