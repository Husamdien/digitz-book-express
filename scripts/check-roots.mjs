// Checks storage/deliverables/roots.json against both text files: every word has
// one root, and no spelling is claimed twice. It reads the text, nothing more.
// Usage: npm run check:roots
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { entries, bare, rootOf } = require("../services/roots.js");
const text = [
  ...require("../storage/deliverables/quranModel.json").map((verse) => verse.verseText),
  ...require("../storage/resources/allVersesWithTashkeel.json"),
];

const problems = [];
const KINDS = new Set([undefined, "particle", "name", "letters"]);
const owners = { words: new Map(), forms: new Map() };
const labels = new Set();
for (const entry of entries) {
  if (labels.has(entry.root)) problems.push(`${entry.root} stands in the list twice`);
  labels.add(entry.root);
  if (!KINDS.has(entry.kind)) problems.push(`${entry.root}: unknown kind ${entry.kind}`);
  if (!entry.words && !entry.forms) problems.push(`${entry.root} has no words`);
  for (const list of ["words", "forms"])
    for (const word of (entry[list] || "").split(" ").filter(Boolean)) {
      const other = owners[list].get(word);
      if (other) problems.push(`${word} stands under ${other} and ${entry.root}`);
      owners[list].set(word, entry.root);
    }
}
for (const [form, root] of owners.forms)
  if (owners.words.get(bare(form)) === root) problems.push(`${form} needs no form: ${root} has the spelling`);

const used = { words: new Set(), forms: new Set() };
const counts = new Map();
for (const [i, verse] of text.entries())
  for (const word of verse.split(/\s+/).filter(Boolean)) {
    const root = rootOf(word);
    if (!root) problems.push(`${word} has no root`);
    if (owners.forms.has(word)) used.forms.add(word);
    used.words.add(bare(word));
    // The second half is the same text in the other spelling.
    if (i < text.length / 2) counts.set(root, (counts.get(root) || 0) + 1);
  }
for (const list of ["words", "forms"])
  for (const word of owners[list].keys())
    if (!used[list].has(word)) problems.push(`${word} is not in the text`);

// Words that were counted under another root before December 2026.
const EXAMPLES = {
  قُلْ: "قول", قَلَّ: "قلل", لَهُوَ: "هو", لَهْوٌ: "لهو", مِن: "من", مَنَّ: "منن", عَلَيْهِمْ: "على",
  أَلَمْ: "لم", أَلِيمٌ: "ألم", بِسْمِ: "سمو", يَفْتَرُونَ: "فري", فَهُمْ: "هو", مُّهِينٌ: "هون", نَصِيبٌ: "نصب",
  ءَامَنُوا: "أمن", شَيْءٍ: "شيأ", سَنَةٍ: "سنه", سِنَةٌ: "وسن", يُرِيدُ: "رود", كُفُوًا: "كفأ",
};
const order = (word) => word.normalize("NFD");
const forms = new Map(text.flatMap((verse) => verse.split(/\s+/)).map((word) => [order(word), word]));
for (const [word, root] of Object.entries(EXAMPLES)) {
  const found = rootOf(forms.get(order(word)) ?? word);
  if (found !== root) problems.push(`${word} is ${found}, expected ${root}`);
}
// Totals that published indexes of the Quran agree on.
const TOTALS = { قول: 1722, كون: 1390, علم: 854, ربب: 980, رحم: 339, عمل: 360, قلل: 76, رود: 148, وقي: 258 };
for (const [root, total] of Object.entries(TOTALS))
  if (counts.get(root) !== total) problems.push(`${root}: ${counts.get(root)} words, expected ${total}`);

if (problems.length) {
  console.error([...new Set(problems)].slice(0, 40).join("\n"));
  console.error(`${new Set(problems).size} problems.`);
  process.exit(1);
}
const roots = entries.filter((entry) => !entry.kind).length;
console.log(`Roots: every word has one. ${roots} roots, ${entries.length - roots} particles, names and letters.`);
