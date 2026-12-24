// What the assistant may read of the Quran, from our own data only.
//
// RED LINE: the text is never changed. `skeleton` makes a temporary copy of the
// letters to search and compare. It is never saved, sent or shown as the text.
const displayed = require("../../storage/deliverables/quranModel.json");
const plain = require("../../storage/resources/allSurasDataRaw.json");
const { entries: roots, rootOf } = require("../roots");
const { lettersOf, textPattern } = require("./spelling");
const suraFiles = require("../../storage/resources/quranIndex.json");

const MAX_VERSES = 20;

const marks = /[\u0610-\u061A\u064B-\u065F\u06D6-\u06ED\u0640]/g;

// Letters only, spelled one way: enough to match a word however it was typed.
const spell = (text) =>
  String(text)
    .replace(/وٰ/g, "ا")
    .replace(marks, "")
    .replace(/\u0670/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي");

// Also without alif and hamza, which the Uthmani and the common spelling write
// differently (العلمين، العالمين), and without spaces (يأيها، يا أيها).
const skeleton = (text) => spell(text).replace(/[اء\s]/g, "").replace(/[^\u0621-\u064A]/g, "");

const byRef = new Map();
const verses = plain.map((verse, i) => {
  const item = {
    ref: `${verse.suraNumber}:${verse.verseNumber}`,
    sura: verse.sura,
    text: displayed[i].verseText,
  };
  byRef.set(item.ref, item);
  return item;
});

const suraNames = suraFiles.filter((name) => !name.startsWith("000")).map((name) => name.slice(3));
const suraNumber = new Map(suraNames.map((name, i) => [spell(name), i + 1]));

// The whole text as one string of letters, to recognise quoted passages.
const addToIndex = (source) => {
  let letters = "";
  const starts = [];
  source.forEach((text) => {
    starts.push(letters.length);
    letters += skeleton(text);
  });
  return { letters, starts };
};
const indexes = [
  addToIndex(plain.map((v) => v.verseText)),
  addToIndex(displayed.map((v) => v.verseText)),
];

// The verses a passage covers, as "2:255" or "2:255-256". null when the Quran
// does not contain it.
const findPassage = (text) => {
  const wanted = skeleton(text);
  if (!wanted) return null;
  for (const { letters, starts } of indexes) {
    const at = letters.indexOf(wanted);
    if (at < 0) continue;
    const verseAt = (position) => {
      let low = 0;
      let high = starts.length - 1;
      while (low < high) {
        const middle = Math.ceil((low + high) / 2);
        if (starts[middle] <= position) low = middle;
        else high = middle - 1;
      }
      return verses[low];
    };
    const first = verseAt(at);
    const last = verseAt(at + wanted.length - 1);
    if (first === last) return first.ref;
    const [sura, verse] = last.ref.split(":");
    return first.ref.startsWith(`${sura}:`) ? `${first.ref}-${verse}` : first.ref;
  }
  return null;
};

// A formula such as إن الله على كل شيء قدير stands in several places.
const isRepeated = (text) => {
  const wanted = skeleton(text);
  return indexes.some(({ letters }) => letters.indexOf(wanted) !== letters.lastIndexOf(wanted));
};

const toNumber = (digits) =>
  Number(String(digits).replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d)));

// "2:255" or "16:8-10", checked against our data. null when it does not exist.
const checkRef = (sura, from, to) => {
  const s = toNumber(sura);
  const a = toNumber(from);
  const b = to ? toNumber(to) : a;
  if (b < a || !byRef.has(`${s}:${a}`) || !byRef.has(`${s}:${b}`)) return null;
  return a === b ? `${s}:${a}` : `${s}:${a}-${b}`;
};

const versesOf = (ref) => {
  const match = String(ref).match(/^\s*([0-9٠-٩]+)\s*:\s*([0-9٠-٩]+)(?:\s*[-–]\s*([0-9٠-٩]+))?\s*$/);
  const checked = match && checkRef(match[1], match[2], match[3]);
  if (!checked) return null;
  const [sura, range] = checked.split(":");
  const [a, b = a] = range.split("-").map(Number);
  return Array.from({ length: b - a + 1 }, (_, i) => byRef.get(`${sura}:${a + i}`));
};

const forModel = (verse) => ({ ref: verse.ref, sura: verse.sura, text: verse.text });

const report = (found) => ({
  total: found.length,
  suras: new Set(found.map((v) => v.sura)).size,
  verses: found.slice(0, MAX_VERSES).map(forModel),
});

const getVerses = (refs) => {
  const list = [].concat(refs || []).slice(0, MAX_VERSES);
  const found = [];
  const unknown = [];
  for (const ref of list) {
    const match = versesOf(ref);
    if (match) found.push(...match);
    else unknown.push(String(ref).slice(0, 20));
  }
  return { verses: found.slice(0, MAX_VERSES).map(forModel), unknown };
};

const searchWords = (query) => {
  const typed = lettersOf(query).slice(0, 100).trim();
  if (typed.length < 2) return { error: "The query needs at least two Arabic letters." };
  // As typed; then الزنى for الزنا; then without the article, بقرة for البقرة.
  const ways = [typed];
  if (!typed.includes(" ")) {
    ways.push(typed.replace(/ا$/, "ى"));
    const bare = typed.replace(/^[وف]?(?:[بك]?ال|لل)/, "");
    if (bare.length > 2) ways.push(bare);
  }
  for (const way of new Set(ways)) {
    const pattern = textPattern(way);
    const found = verses.filter((v) => pattern.test(v.text));
    if (found.length) return { ...(way !== typed && { searched: way }), ...report(found) };
  }
  return {
    ...report([]),
    note: "Nothing in this spelling. Try search_root before saying that the Quran does not have it.",
  };
};

const searchRoot = (root) => {
  const entry = roots.find((item) => spell(item.root) === spell(root).replace(/[\s-]/g, ""));
  if (!entry) return { error: "This root is not in our data." };
  const found = verses.filter((v) => v.text.split(/\s+/).some((word) => rootOf(word) === entry.root));
  return { root: entry.root, ...report(found) };
};

module.exports = {
  spell,
  skeleton,
  suraNumber,
  findPassage,
  isRepeated,
  checkRef,
  getVerses,
  searchWords,
  searchRoot,
};
