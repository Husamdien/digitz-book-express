// Builds storage/resources/maqayis.json from Ibn Faris, معجم مقاييس اللغة.
//
//   node scripts/build-maqayis.mjs <Shamela0021710 file> <JK008008 file>
//
// Both are editions from OpenITI (github.com/OpenITI/0400AH). The first is the
// text we keep, word for word. Its stray headings cut some words in two; the
// second edition decides how those halves join.
import { readFileSync, writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

const [bookFile, otherFile] = process.argv.slice(2)
if (!otherFile) {
  console.error("Usage: node scripts/build-maqayis.mjs <Shamela file> <JK file>")
  process.exit(1)
}
const storage = (path) => fileURLToPath(new URL(`../storage/${path}`, import.meta.url))

// Only for comparing, never kept.
const letters = (text) => text.replace(/[^\u0621-\u063A\u0641-\u064A ]/g, "").replace(/ +/g, " ")
const hamza = (text) => text.replace(/[أإآؤئء]/g, "ء").replace(/ى/g, "ي")

const other = letters(readFileSync(otherFile, "utf8").replace(/\n(~~|# )?/g, " "))
const tail = (text) => letters(text).split(" ").slice(-3).join(" ")
const head = (text) => letters(text).split(" ").slice(0, 3).join(" ")
const join = (a, b) => {
  const glued = other.includes(tail(a) + head(b))
  const spaced = other.includes(`${tail(a)} ${head(b).trimStart()}`)
  return glued && !spaced ? a + b : `${a.trimEnd()} ${b.trimStart()}`
}

const entries = []
let entry = null
let cut = false
let newPage = false
const addText = (text, isNewLine) => {
  if (!entry) return
  const last = entry.lines.length - 1
  if (last < 0) entry.lines.push(text)
  else if (cut) entry.lines[last] = join(entry.lines[last], text)
  // A page break inside a sentence is not a new paragraph.
  else if (!isNewLine || (newPage && !/[.:؟]\s*$/.test(entry.lines[last]))) entry.lines[last] += ` ${text}`
  else entry.lines.push(text)
  cut = false
  newPage = false
}

const body = readFileSync(bookFile, "utf8").split("#META#Header#End#")[1]
for (const raw of body.split("\n")) {
  const line = raw.replace(/\s?ms\d{4}\s?/g, " ")
  if (/PageV\d+P\d+/.test(line)) {
    newPage = true
    continue
  }
  if (line.startsWith("### ")) {
    const title = line.replace(/^### \|+ /, "")
    const root = title.match(/^\(\s*\[?([\u0621-\u064A]{2,6})(?: \\ أ)?\]?\s*\]?\)\s*:?\s*$/)?.[1]
    if (root) {
      entry = { root, lines: [] }
      entries.push(entry)
      cut = false
    } else if (/باب|كتاب|^\[|^\(/.test(title)) entry = null
    else {
      cut = true
      addText(title, false)
      cut = true
    }
  } else if (line.startsWith("~~")) addText(line.slice(2).trim(), false)
  else if (line.startsWith("# ")) addText(line.slice(2).trim(), true)
}
const LETTER_NAMES = {
  الهمزة: "ء", الألف: "ء", الباء: "ب", التاء: "ت", الثاء: "ث", الجيم: "ج", الحاء: "ح", الخاء: "خ",
  الدال: "د", الذال: "ذ", الراء: "ر", الزاء: "ز", الزاي: "ز", السين: "س", الشين: "ش", الصاد: "ص",
  الضاد: "ض", الطاء: "ط", الظاء: "ظ", العين: "ع", الغين: "غ", الفاء: "ف", القاف: "ق", الكاف: "ك",
  اللام: "ل", الميم: "م", النون: "ن", الهاء: "ه", الواو: "و", الياء: "ي",
}
// "الراء والحاء والميم أصل…" names its root. "المعتل" stands for و or ي.
const named = (text) => {
  const found = []
  for (const word of text.replace(/[^\u0621-\u064A ]/g, " ").split(/ +/).slice(0, 14)) {
    const bare = word.replace(/^و?(لل|ا?ل)/, "ال").replace(/^فأما /, "")
    if (LETTER_NAMES[bare]) found.push(LETTER_NAMES[bare])
    else if (/معتل/.test(word)) found.push("*")
    else if (found.length > 1 && !/^(و?ال?حرف|في|المضاعف)/.test(word)) break
  }
  return found.join("")
}

const WEAK = "ويءا"
const byRoot = new Map()
const add = (key, item) => byRoot.has(key) || byRoot.set(key, item)
const complete = entries.filter((item) => letters(item.lines.join("")).trim().length > 15)
for (const item of complete) add(hamza(item.root), item)
// (بكوء) and (حصوى) hold two or three roots that differ in their last letter.
for (const item of complete) {
  const key = hamza(item.root)
  if (key.length === 4 && WEAK.includes(key[2]) && WEAK.includes(key[3]))
    for (const last of new Set([key[2], key[3], "و", "ي"])) add(key.slice(0, 2) + last, item)
}

// Checked by hand: the entry speaks of this root under another spelling.
// Many roots with a hamza stand at the end of the entry without it: "وإذا همز…".
const ALIASES = {
  قرأ: "قري", درأ: "درى", ظمأ: "ظما", سدي: "سدو", نيل: "نول", خطأ: "خطوأ", ربو: "ربى", يدي: "يد",
  نوأ: "نوى", فيأ: "فأ", وكأ: "وكا", طفأ: "طفو", قثأ: "قثا", ضهأ: "ضهي", صبأ: "صبى", فتأ: "فتى", نسأ: "نسي",
  ردأ: "ردى", جفأ: "جفو", ملأ: "ملي",
}

// Particles share letters with a root but not its meaning (بلى, بلي).
const PARTICLES = ["إلى", "ألا", "إلا", "على", "بلى", "حتى", "كلا", "سوى"]

// The entry has only a rare sense, far from the Quran's use of the root.
const OTHER_SENSE = ["شيأ", "حوش", "كين"]

const find = (root) => {
  if (root.length < 3 || [...PARTICLES, ...OTHER_SENSE].includes(root)) return null
  if (ALIASES[root]) return [entries.find((item) => item.root === ALIASES[root]), "alias"]
  const key = hamza(root)
  if (byRoot.has(key)) return [byRoot.get(key), "same"]
  // أبب is listed as أب.
  if (key.length === 3 && key[1] === key[2] && byRoot.has(key.slice(0, 2)))
    return [byRoot.get(key.slice(0, 2)), "doubled"]
  // زلزل is explained under زل, when it is explained at all.
  if (key.length === 4 && key.slice(0, 2) === key.slice(2)) {
    const item = byRoot.get(key.slice(0, 2))
    return item && hamza(letters(item.lines.join(" "))).includes(key) ? [item, "repeated"] : null
  }
  // رضو is listed as رضي. The entry must leave the last letter open ("الحرف
  // المعتل"), or it is another root: نسو is not نسي.
  if (key.length === 3 && "وي".includes(key[2]))
    for (const last of "ويا") {
      const item = byRoot.get(key.slice(0, 2) + last)
      if (item && /^.{0,2}\*?$/.test(named(item.lines[0])) && !WEAK.includes(named(item.lines[0])[2])) return [item, "weak"]
    }
  return null
}

const quranRoots = JSON.parse(readFileSync(storage("deliverables/roots.json"), "utf8"))
const counts = {}
const roots = {}
const none = []
for (const { root, kind } of quranRoots) {
  // A particle has no root, whatever letters it shares with one.
  const [item, how] = (kind === "particle" || kind === "letters" ? null : find(root)) ?? []
  counts[how ?? "none"] = (counts[how ?? "none"] ?? 0) + 1
  roots[root] = item?.root ?? null
  if (!item) none.push(root)
}

const book = {
  title: "معجم مقاييس اللغة",
  author: "أحمد بن فارس (ت 395هـ)",
  edition: "تحقيق عبد السلام محمد هارون، دار الفكر، 1399هـ - 1979م",
  source: "OpenITI 0395IbnFarisQazwini.MucjamMaqayis.Shamela0021710-ara1",
}
// `roots`: our spelling of a Quran root to the book's heading, where it differs.
// null: no entry, even if the book lists the same letters (طه is not a root).
writeFileSync(
  storage("resources/maqayis.json"),
  JSON.stringify({
    ...book,
    otherSense: OTHER_SENSE,
    roots: Object.fromEntries(Object.entries(roots).filter(([a, b]) => a !== b)),
    entries: Object.fromEntries(complete.toReversed().map((item) => [item.root, item.lines.join("\n")]).toReversed()),
  }, null, 1) + "\n",
)
console.log(`${complete.length} entries. Quran roots:`, counts)
if (process.argv.includes("--list")) {
  console.log("Not in the book:", none.join(" "))
  console.log("Other heading:", Object.entries(roots).filter(([a, b]) => b && hamza(a) !== hamza(b) && a.slice(0, 2) !== b).map((pair) => pair.join("←")).join(" "))
}
