// Finds what is typed in everyday spelling in the text as the Quran writes it:
// الكتاب is الكتٰب there, الليل is الَّيل, الصلاة is الصلوٰة, and يا أيها is one word.
// The same rules as the app: src/utils/wordFilter/regexGenerators.ts. Change both.
//
// The pattern only reads the text; it never changes it.
const MARKS = "[\u064B-\u0652\u0670\u0656-\u065F\u0610-\u061A\u06D6-\u06ED]*";
const DAGGER = "\u0670";
const VOWELS = "[\u064B-\u0652]*";
const TWO_VOWELS = "[\u064B-\u0650\u0652]\u0651?[\u064B-\u0650\u0652]";
const ALEFS = "اأإآٱ";
const HAMZAS = "ءئؤأ";
const SAME = [ALEFS, "هة", "تة", "ىيئء", "وؤ", "ءئؤ"];
// Endings before which a long final ى is typed as an alef: هداكم for هديٰكم.
const ENDING = /^(?:ة|ك|كم|كما|كن|ه|ها|هم|هما|هن|ني|نا)$/;

const letterClass = (char) =>
  `[${[...new Set(char + SAME.filter((group) => group.includes(char)).join(""))].join("")}]`;

// Of بَرِيءٌ and النَّسِيءُ the copy we search has only بَرِيٌ and النَّسِيُ: one vowel is left of
// the hamza. Only for words that end so.
const wordPattern = (word) => {
  const written = writtenPattern(word);
  if (!/.يء$/.test(word)) return written;
  return `(?:${written}|${writtenPattern(word.slice(0, -2))}[يى][\u064B-\u0650](?=\\s|$))`;
};

const writtenPattern = (word) =>
  [...word]
    .map((char, i, chars) => {
      const after = word.slice(i + 1);
      const isAlef = i > 0 && ALEFS.includes(char);
      let letter = letterClass(char);
      if (isAlef) {
        const ways = [DAGGER, letter];
        if (/^[ةه]?$/.test(after)) ways.push(`و${DAGGER}ا?`);
        if (ENDING.test(after)) ways.push(`[ىي]${VOWELS}${DAGGER}`);
        letter = `(?:${ways.join("|")})`;
        // أيّهَ المؤمنون, 24:31.
        if (!after && /[اأ]يه$/.test(word.slice(0, i))) letter += "?";
      }
      if (char === "ل" && chars[i - 1] === "ل" && chars[i - 2] === "ا" && /^[ياذ]/.test(after)) letter += "?";
      if (char === "و" && chars[i - 1] === "و") letter += "?";
      // الموءودة is الموءدة there. Not at the end of a verb: جاءوك is not جاءك.
      if (char === "و" && chars[i - 1] === "ء" && chars[i - 2] === "و" && /^[^ا]/.test(after)) letter += "?";
      // إبراهيم is إِبْرَٰهِمَ in the second sura, without ي.
      if (char === "ي" && after === "م" && /[إا]برا?ه$/.test(word.slice(0, i))) letter += "?";
      // The copy we search lacks some hamzas; a letter beside it has two vowels.
      if (i > 0 && HAMZAS.includes(char)) {
        letter = `(?:${letter}|${TWO_VOWELS}|(?=[ء-ي]${TWO_VOWELS}))`;
      }
      return letter + MARKS;
    })
    .join("");

// Only the letters of what was typed.
const lettersOf = (text) =>
  String(text)
    .replace(/[\u0640\u064B-\u065F\u0670\u0610-\u061A\u06D6-\u06ED]/g, "")
    .replace(/[^\u0621-\u063A\u0641-\u064A\u0671\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const textPattern = (typed) => {
  const words = typed.split(" ");
  const parts = words.map((word, i) => {
    if (i === words.length - 1) return wordPattern(word);
    // يا and ها are written together with the word they call, never apart.
    const call = /^([وف]?)([يه])ا$/.exec(word);
    if (call) return `${wordPattern(call[1])}${call[2]}${VOWELS}${DAGGER}${VOWELS}`;
    return `${wordPattern(word)}${word.endsWith("و") ? "ا?" : ""}\\s+`;
  });
  return new RegExp(parts.join(""));
};

module.exports = { lettersOf, textPattern };
