// Checks the model's words before the reader sees them.
//
// The reader must never take the model's wording for Quran text. So the answer
// only points to verses, as [[2:255]], and the interface shows their text from
// our data. Here:
//   - a reference that does not exist is removed;
//   - Quran text written out by the model is replaced by its reference;
//   - words the model presents as a verse but are not in the Quran are removed;
//   - a link that did not come from this request's web search is removed.
const { spell, suraNumber, findPassage, isRepeated, checkRef } = require("./quran");

const MIN_WORDS = 5; // shorter runs are ordinary speech
const MIN_LETTERS = 15;
const FORMULA_WORDS = 8; // a repeated run this short stays as written

const D = "[0-9٠-٩]";
const WORDS = {
  ar: {
    badRef: "(مرجع غير موجود، حُذف)",
    notQuran: "(نص نسبه المساعد إلى القرآن وليس فيه، حُذف)",
    paraphrase: "(بتعبير المساعد، لا نص آية)",
  },
  en: {
    badRef: "(reference does not exist, removed)",
    notQuran: "(words the assistant presented as Quran but are not in it, removed)",
    paraphrase: "(in the assistant's words, not the verse)",
  },
};

// Arabic letters and their marks.
const ARABIC_WORD = /[\u0610-\u061A\u0620-\u065F\u0670-\u06D3\u06D6-\u06ED]+/g;

// Arabic letters that may carry vowel marks, so قَالَ matches قال.
const marked = (word) => [...word].join("[\\u064B-\\u065F\\u0670]*") + "[\\u064B-\\u065F\\u0670]*";
const either = (...words) => `(?:${words.map(marked).join("|")})`;
const WHO = either("الله", "ربنا", "ربكم", "تعالى", "سبحانه", "وتعالى", "عز", "وجل");

// "Allah says", in the ways a model writes it. قوله alone is not enough: it is
// also said of the Prophet and of authors.
const CLAIM = [
  `[وف]?${either("قال", "يقول")}(?:\\s+${WHO})+[^:\\n«"“„'‘(\\[0-9٠-٩]{0,40}?`,
  `${either("قوله")}(?:\\s+${either("تعالى", "سبحانه", "عز")})(?:\\s+${either("وتعالى", "وجل")})?`,
  `(?:Allah|the Quran|the verse)\\s+(?:says|states|said)(?:\\s+in[^:\\n"“'‘]{0,30})?`,
].join("|");

const QUOTE = `«([^»]+)»|"([^"]{1,600})"|“([^”]+)”|„([^“”]+)[“”]`;
// These mark a quotation only after a claim: they have other uses.
const WEAK_QUOTE = `'([^'\\n]+)'|‘([^’\\n]+)’|\\(([^()\\n0-9]+)\\)`;

const CLAIMED_QUOTE = new RegExp(`((?:${CLAIM})\\s*[:：،,]?\\s*)(?:${QUOTE}|${WEAK_QUOTE})`, "gi");
const CLAIMED_BARE = new RegExp(`((?:${CLAIM})\\s*[:：]\\s*)([^\\n.؟?!«"“„\\[(]+)`, "gi");
const PLAIN_QUOTE = new RegExp(QUOTE, "g");
const ENDS_WITH_CLAIM = new RegExp(`(?:${CLAIM})\\s*[:：،,]?\\s*$`, "i");

// Replaces runs of Quran words written outside any quotation marks.
const replaceCopiedText = (text, addRef) => {
  const words = [...text.matchAll(ARABIC_WORD)];
  const spans = [];
  // Words belong to one run only when nothing but spaces or verse stops lie between.
  const joined = (i) =>
    /^[\s\u06D6-\u06ED۝]*$/.test(
      text.slice(words[i - 1].index + words[i - 1][0].length, words[i].index),
    );
  const span = (i, j) => [words[i].index, words[j].index + words[j][0].length];
  const passage = (i, j) => findPassage(text.slice(...span(i, j)));

  for (let i = 0; i + MIN_WORDS <= words.length; i++) {
    let end = i + MIN_WORDS - 1;
    let adjacent = true;
    for (let k = i + 1; k <= end; k++) adjacent &&= joined(k);
    if (!adjacent || !passage(i, end)) continue;
    while (end + 1 < words.length && joined(end + 1) && passage(i, end + 1)) end++;
    const run = text.slice(...span(i, end));
    if (spell(run).replace(/\s/g, "").length < MIN_LETTERS) continue;
    if (end - i < FORMULA_WORDS && isRepeated(run)) {
      i = end;
      continue;
    }
    spans.push([...span(i, end), passage(i, end)]);
    i = end;
  }

  return spans.reduceRight(
    (result, [from, to, ref]) => result.slice(0, from) + addRef(ref) + result.slice(to),
    text,
  );
};

exports.createGuard = ({ locale = "ar", allowedUrls = new Set() } = {}) => {
  const say = WORDS[locale] || WORDS.ar;
  const refs = new Set();
  let removed = 0;

  const addRef = (ref) => {
    refs.add(ref);
    return `[[${ref}]]`;
  };
  const reject = (note) => {
    removed += 1;
    return note;
  };
  // What stands after "Allah says" is a verse from our data, or it is not shown
  // as one.
  const claimed = (claim, words) => {
    const ref = findPassage(words);
    if (ref && (words.match(ARABIC_WORD) || []).length >= 2) return `${claim}${addRef(ref)}`;
    return words.match(ARABIC_WORD)
      ? `${claim}${reject(say.notQuran)}`
      : `${claim}${words} ${reject(say.paraphrase)}`;
  };

  const check = (input) => {
    // Links first: only pages the search really returned. Kept links are set
    // aside so nothing below changes them.
    const links = [];
    const keep = (label, url) => `\u0000${links.push([label, url]) - 1}\u0000`;
    let text = String(input).replace(/\[([^\]\n]*)\]\((https?:[^\s)]+)\)/g, (all, label, url) =>
      allowedUrls.has(url) ? keep(label, url) : label,
    );
    text = text.replace(/https?:\/\/[^\s)\]»"<]+/g, (url) => {
      const bare = url.replace(/[.,،؛;:]+$/, "");
      return (allowedUrls.has(bare) ? keep("", bare) : "") + url.slice(bare.length);
    });
    // The reader sees no markdown, so it must not hide a quotation from the check.
    text = text.replace(/\*+|__|`/g, "").replace(/^[ \t]*>[ \t]?/gm, "");

    // ﴿…﴾ and {…} mean "this is Quran".
    text = text.replace(/﴿([^﴾]*)﴾?|\{([^}]*)\}/g, (all, a, b) => {
      const ref = findPassage(a ?? b);
      return ref ? addRef(ref) : reject(say.notQuran);
    });

    text = text.replace(CLAIMED_QUOTE, (all, claim, ...quoted) =>
      claimed(claim, quoted.slice(0, 7).find((q) => q !== undefined)),
    );
    text = text.replace(CLAIMED_BARE, (all, claim, words) => {
      // A reference, or a short remark, is not a quotation.
      if (/[0-9٠-٩]:|\[\[/.test(words) || words.trim().split(/\s+/).length < 3) return all;
      return claimed(claim, words.trim());
    });
    // Other quotations: a verse becomes its reference.
    text = text.replace(PLAIN_QUOTE, (all, ...quoted) => {
      const words = quoted.slice(0, 4).find((q) => q !== undefined);
      const ref = (words.match(ARABIC_WORD) || []).length >= 3 ? findPassage(words) : null;
      return ref ? addRef(ref) : all;
    });

    // References by number: [2:255], (16:8-10), or after سورة, آية, Quran or a
    // sura's name. A time or a ratio stays as written.
    text = text.replace(
      new RegExp(`(\\[\\[|\\[|\\()?(?<!${D}|:)(${D}{1,3}):(${D}{1,3})(?:\\s*[-–]\\s*(${D}{1,3}))?(?!${D}|:)(\\]\\]|\\]|\\))?`, "g"),
      (all, open = "", sura, from, to, close = "", offset, whole) => {
        const before = whole.slice(Math.max(0, offset - 40), offset);
        const meant =
          open ||
          /[\[(][0-9٠-٩:\s،,؛;و–-]*$/.test(before) ||
          /\]\]\s*[،,و]?\s*$/.test(before) ||
          /(?:سورة(?:\s+\S+)?|[اآ]ي[ةه]|Quran|verses?|surah?)\s*[:،]?\s*$/i.test(before) ||
          suraNumber.has(spell(before.trim().split(/\s+/).pop() || ""));
        if (!meant) return all;
        const ref = checkRef(sura, from, to);
        const result = ref ? addRef(ref) : reject(say.badRef);
        // Brackets around the reference go; a bracket of the sentence stays.
        const pair = { "[[": "]]", "[": "]", "(": ")" }[open] === close;
        return pair ? result : `${open}${result}${close}`;
      },
    );
    // [6:12, 6:54]: a list in one pair of brackets, which would read as [[[.
    text = text.replace(
      /\[{1,2}((?:\[\[[^\[\]]+\]\][\s،,؛;و]*(?:and\s+)?){2,})\]{1,2}/g,
      (all, list) => `(${list.trim()})`,
    );
    // References by name: (البقرة: 255).
    text = text.replace(
      new RegExp(`[\\[(](?:سورة\\s+)?([\\u0621-\\u0652 ]{1,20}?)\\s*[:،]\\s*(?:الآية\\s+|آية\\s+)?(${D}{1,3})(?:\\s*[-–]\\s*(${D}{1,3}))?[\\])]`, "g"),
      (all, name, from, to) => {
        const sura = suraNumber.get(spell(name).trim());
        if (!sura) return all;
        const ref = checkRef(sura, from, to);
        return ref ? addRef(ref) : reject(say.badRef);
      },
    );

    text = replaceCopiedText(text, addRef);

    return text.replace(/\u0000(\d+)\u0000/g, (all, i) => {
      const [label, url] = links[i];
      return label ? `[${label}](${url})` : url;
    });
  };

  return {
    check,
    get refs() {
      return [...refs];
    },
    get removed() {
      return removed;
    },
  };
};

// Gathers the stream into lines, so no half-checked quotation is ever sent.
exports.createLineBuffer = (send) => {
  let held = "";
  const count = (text, mark) => text.split(mark).length - 1;
  // Must these lines wait for the next one?
  const unfinished = (text) => {
    const open =
      count(text, "﴿") > count(text, "﴾") ||
      count(text, "«") > count(text, "»") ||
      count(text, "{") > count(text, "}") ||
      count(text, "“") + count(text, "„") > count(text, "”") + (count(text, "„") ? count(text, "“") : 0) ||
      count(text, '"') % 2 === 1;
    const end = text.replace(/[\s*_>]+$/, "");
    const words = end.slice(end.lastIndexOf("\n") + 1).match(ARABIC_WORD) || [];
    return (
      open ||
      ENDS_WITH_CLAIM.test(end.replace(/\*/g, "")) ||
      // A verse that runs on to the next line.
      (/[\u0621-\u065F\u0670-\u06ED]$/.test(end) && words.length >= 3 && Boolean(findPassage(words.slice(-3).join(" "))))
    );
  };

  return {
    push(part) {
      held += part;
      let at = held.lastIndexOf("\n");
      // A quotation that runs over several lines is held until it closes.
      while (at >= 0 && at < 2000 && unfinished(held.slice(0, at + 1))) {
        at = at ? held.lastIndexOf("\n", at - 1) : -1;
      }
      if (at < 0) return;
      send(held.slice(0, at + 1));
      held = held.slice(at + 1);
    },
    flush() {
      if (held) send(held);
      held = "";
    },
  };
};
