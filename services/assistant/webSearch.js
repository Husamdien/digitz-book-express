// Web search and page reading, through Melious's tools with the same key
// (https://melious.ai/docs/tools, the key needs the kit.tools scope). To use
// another service, replace these two functions; both return
// [{ title, url, content }].
const axios = require("axios");

const run = async (slug, parameters, { baseUrl, apiKey }, signal) => {
  const { data } = await axios.post(
    `${baseUrl}/tools/${slug}/execute`,
    { parameters },
    { headers: { Authorization: `Bearer ${apiKey}` }, timeout: 30000, signal },
  );
  if (!data?.success) throw new Error("tool failed");
  return [].concat(data.result || []);
};

const clean = (results, length) =>
  results
    .filter((r) => /^https?:\/\//.test(r?.url || ""))
    .map((r) => ({
      title: String(r.title || r.url).slice(0, 200),
      url: r.url,
      content: String(r.content || "").slice(0, length),
    }));

exports.searchWeb = async (query, config, signal) =>
  clean(await run("web-search", { query: String(query).slice(0, 400), max_results: 5 }, config, signal), 800);

exports.readPage = async (url, config, signal) =>
  clean(
    (await run("scrape-url", { url }, config, signal)).map((r) => ({ ...r, url: r.url || url })),
    6000,
  );
