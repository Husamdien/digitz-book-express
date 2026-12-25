const { readFileSync } = require("fs");
const path = require("path");

// Ibn Faris, معجم مقاييس اللغة. Built by scripts/build-maqayis.mjs.
let book = null;
const load = () => {
  if (!book) {
    const file = path.join(__dirname, "../storage/resources/maqayis.json");
    book = JSON.parse(readFileSync(file, "utf8"));
  }
  return book;
};

const MIN_LENGTH = 110;
const MAX_LENGTH = 340;

// Where the sense the Quran uses comes later in the entry (أرض opens with a cold
// in the nose), the summary goes on from here after the first sentence.
const CONTINUE_AT = {
  أرض: "وأما الأصل الأول",
  أيي: "وقالوا: الآية العلامة",
  جعل: "وجعلت الشيء صنعته",
  درأ: "وأما المهموز",
  خطأ: "والخطاء من هذا",
  ذكر: "والأصل الآخر: ذكرت",
  عند: "فأما قولهم: زيد عند",
  ظمأ: "ومن المهموز",
  عذب: "وباب آخر لا يشبه الذي قبله: العذاب",
  ملك: "ثم قيل ملك الإنسان",
  صلو: "وأما الثاني: فالصلاة",
  قرأ: "قالوا: ومنه القرآن",
  نصب: "والنصيب: الحظ من الشيء",
  سمو: 'ويقال إن أصل " اسم "',
  سوم: "ومما شذ عن الباب السومة",
  وذر: "والأخرى قولهم",
  صدي: "وتصدى فلان للشيء",
  ذرو: "ومن الباب ذرت الريح",
  حلي: "والأصل الثاني: الحلي",
  سنو: "وأما الذي يدل على الرفعة",
  معي: "والثانية: معى البطن",
  ثبي: "وأما الثبة فالعصبة",
  كلل: "فأما كل فهو اسم موضوع للإحاطة",
  نوأ: "وبالهمز كلمة تدل على النهوض",
  وكأ: "ومن الباب توكأت",
  طفأ: "فإذا همزت كان في معنى آخر",
  صبأ: "يقال: صبأ من دين",
  فتأ: "يقال ما فتئت",
  نسأ: "وإذا همز تغير المعنى",
  ردأ: "والكلمة الأخرى أردأت",
  جفأ: "والجفاء: ما نفاه السيل",
  ملأ: "وإذا همز دل على المساواة",
};

// Whole sentences up to the first line of poetry or gap in the book.
const sentencesOf = (text) => {
  const lines = text.split("\n");
  // "أصول أربعة:" introduces the senses. Later in the entry, a colon at the end
  // of a line introduces poetry.
  const isPoetry = (line, i) =>
    line.includes(" ... ") ||
    (i > 0 && (i > 1 || lines[0].includes(".")) && /:\s*$/.test(lines[i - 1]) && !/\.\s*$/.test(line));
  const poetry = lines.findIndex(isPoetry);
  const prose = (poetry < 0 ? lines : lines.slice(0, poetry)).join(" ");
  // A dot inside {…} or […] does not end a sentence.
  const parts = prose.match(/(?:\{[^}]*\}|\[[^\]]*\]|[^.])+\./g) || [];
  const gap = parts.findIndex((part) => !/[\u0621-\u064A]/.test(part));
  // The words before a gap are cut off in the middle.
  return (gap < 0 ? parts : parts.slice(0, Math.max(gap - 1, 1))).map((part) => part.trim());
};

// Ibn Faris opens an entry with the core sense of the root, then explains it.
// The summary is that opening, in his own words: at least two sentences where
// the entry has them.
const summarize = (root, text) => {
  let sentences = sentencesOf(text);
  const start = text.indexOf(CONTINUE_AT[root]);
  if (start > 0) sentences = [sentences[0], "…", ...sentencesOf(text.slice(start))];

  let summary = "";
  let count = 0;
  for (const sentence of sentences) {
    const next = summary ? `${summary} ${sentence}` : sentence;
    if (count >= 2 && (summary.length >= MIN_LENGTH || next.length > MAX_LENGTH)) break;
    summary = next;
    if (sentence !== "…") count += 1;
  }
  return summary || text.split("\n")[0];
};

exports.findEntry = (root) => {
  const { entries, roots, title, author, edition } = load();
  const heading = Object.hasOwn(roots, root) ? roots[root] : root;
  if (!heading || !Object.hasOwn(entries, heading)) return null;
  const text = entries[heading];
  return { root, heading, summary: summarize(root, text), text, title, author, edition };
};

// The book has an entry with these letters, but for a rare sense that the Quran does not
// use. Not the same as having none: the reader is told which it is.
exports.hasOtherSense = (root) => load().otherSense.includes(root);
