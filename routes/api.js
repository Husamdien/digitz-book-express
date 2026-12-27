const express = require("express");
const router = express.Router();
const {
  getQuranModel,
  getQuranIndex,
  getWithTashkeel,
  getSuraDetails,
  getScraper,
  getRoots,
  getMaqayis,
} = require("../controllers/quranController");
const { getStatus, postQuestion } = require("../controllers/assistantController");
const { getStatus: getReportStatus, postReport, postImage, getImage } = require("../controllers/reportController");
const { postRecording } = require("../controllers/transcribeController");
const { postLogin, getMe } = require("../controllers/authController");
const { requireLogin } = require("../services/auth");
//
router.get("/api/quran-model", getQuranModel);
router.get("/api/quran-index", getQuranIndex);
router.get("/api/with-tashkeel", getWithTashkeel);
router.get("/api/view/sura-details/:fileName", getSuraDetails);
router.get(`/api/scrape/:word`, getScraper);
router.get("/api/roots", getRoots);
router.get("/api/maqayis/:root", getMaqayis);
router.get("/api/assistant", getStatus);
router.post("/api/assistant", requireLogin, postQuestion);
router.get("/api/reports", getReportStatus);
router.post("/api/reports", requireLogin, postReport);
// Read only after the login: nobody else can make the server take in megabytes.
router.post("/api/reports/images", requireLogin, express.raw({ type: "image/jpeg", limit: "3mb" }), postImage);
router.get("/api/reports/images/:name", getImage);
// Two minutes, also as Safari records them.
router.post("/api/transcribe", requireLogin, express.raw({ type: "audio/*", limit: "2500kb" }), postRecording);
router.post("/api/login", postLogin);
router.get("/api/me", requireLogin, getMe);

module.exports = router;
