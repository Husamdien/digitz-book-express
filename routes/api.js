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
router.post("/api/login", postLogin);
router.get("/api/me", requireLogin, getMe);

module.exports = router;
