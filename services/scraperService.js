require("dotenv").config();

const axios = require("axios");
const cheerio = require("cheerio");

const scrapeWebsite = async (url) => {
  try {
    const response = await axios.get(url, { timeout: 15000 });
    const html = response.data;
    const $ = cheerio.load(html);

    const extractedData = $(process.env.SCRAPE_WEBSITE_CSS_TARGET)
      .map((_, element) => $(element).text().trim())
      .get();

    return extractedData;
  } catch (error) {
    // The caller writes one line about it.
    throw error;
  }
};

module.exports = scrapeWebsite;
