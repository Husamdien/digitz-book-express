require("dotenv").config();

const gloablDir = process.cwd();
const scrapeWebsite = require("../services/scraperService");
const { findEntry, hasOtherSense } = require("../services/maqayisService");

exports.getQuranModel = (req, res) => {
  res.sendFile("./storage/deliverables/quranModel.json", { root: gloablDir });
};

exports.getQuranIndex = (req, res) => {
  res.sendFile("./storage/deliverables/quranIndexModel.json", {
    root: gloablDir,
  });
};

exports.getWithTashkeel = (req, res) => {
  res.sendFile("./storage/resources/allVersesWithTashkeel.json", {
    root: gloablDir,
  });
};

exports.getSuraDetails = (req, res) => {
  res.sendFile(
    `./storage/deliverables/suras-details/${req.params.fileName}.json`,
    { root: gloablDir }
  );
};
//Changelog
exports.getRoots = (req, res) => {
  res.sendFile("./storage/deliverables/roots.json", { root: gloablDir });
};

// null when Ibn Faris has no entry for the root.
exports.getMaqayis = (req, res) => {
  const { root } = req.params;
  res.json(findEntry(root) || (hasOtherSense(root) ? { root, otherSense: true } : null));
};

// What the dictionary site answered. Its entries hardly change, and it is not
// ours: ask it once for a word, not once for every reader.
const answers = new Map();
const MAX_ANSWERS = 2000;
const askDictionaries = (word) => {
  if (!answers.has(word)) {
    if (answers.size >= MAX_ANSWERS) answers.delete(answers.keys().next().value);
    const url = process.env.SCRAPE_URL_FORMAT.replace("{word}", encodeURIComponent(word));
    const answer = scrapeWebsite(url);
    answers.set(word, answer);
    answer.catch(() => answers.delete(word));
  }
  return answers.get(word);
};

exports.getScraper = async (req, res) => {
  const word = String(req.params.word).trim();
  // One Arabic word: this is not a way to send anything else to that site.
  if (!/^[\u0600-\u06FF]{1,30}$/.test(word)) return res.status(400).json({ error: "bad_request" });
  try {
    res.json(await askDictionaries(word));
  } catch (error) {
    console.error("Dictionary site failed:", error.code || error.message);
    res.status(500).json({ error: "Error fetching the website" });
  }
};
