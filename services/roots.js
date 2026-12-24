// Which root a word of the Quran belongs to.
//
// roots.json lists the words of each root without vowels (`words`). Where one
// spelling belongs to two roots, the vowelled word decides (`forms`): قُلْ is
// قول, قَلَّ is قلل. `kind` marks what is not a root: a particle or pronoun, a
// name, or separate letters. After a change run `npm run check:roots`.
//
// The marks are only taken off to look a word up, never in the text itself.
const entries = require("../storage/deliverables/roots.json");

const bare = (word) => word.replace(/[\u064B-\u0652\u0670]/g, "");

const byForm = new Map();
const byWord = new Map();
for (const { root, words, forms } of entries) {
  for (const word of words.split(" ")) if (word) byWord.set(word, root);
  for (const form of (forms || "").split(" ")) if (form) byForm.set(form, root);
}

const rootOf = (word) => byForm.get(word) ?? byWord.get(bare(word)) ?? null;

module.exports = { entries, bare, rootOf };
