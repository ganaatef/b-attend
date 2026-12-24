/**
 * i18n parity checker — compare Arabic and English translation files
 * AND scan TSX/TS source files for t() calls referencing missing keys.
 * Run: npx tsx scripts/check-missing-translations.ts
 * Or: npm run i18n:check
 */
import { readFileSync, readdirSync, statSync } from "fs";
import { resolve, join, relative } from "path";

const enPath = resolve("messages/en.json");
const arPath = resolve("messages/ar.json");

const enRaw = readFileSync(enPath, "utf-8");
const arRaw = readFileSync(arPath, "utf-8");

const en = JSON.parse(enRaw);
const ar = JSON.parse(arRaw);

function flatten(obj: Record<string, any>, prefix = ""): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "object" && value !== null && !Array.isArray(value)) {
      Object.assign(result, flatten(value, fullKey));
    } else {
      result[fullKey] = String(value);
    }
  }
  return result;
}

const enFlat = flatten(en);
const arFlat = flatten(ar);

const enKeys = new Set(Object.keys(enFlat));
const arKeys = new Set(Object.keys(arFlat));

let parityFailed = false;
let missingInAr = 0;
let missingInEn = 0;
const arMissingList: string[] = [];
const enMissingList: string[] = [];

for (const key of enKeys) {
  if (!arKeys.has(key)) {
    arMissingList.push(key);
    missingInAr++;
  }
}

for (const key of arKeys) {
  if (!enKeys.has(key)) {
    enMissingList.push(key);
    missingInEn++;
  }
}

// Check for Chinese characters in Arabic values
const chineseRegex = /[\u4e00-\u9fff]/;
let chineseCount = 0;
const chineseMatches: string[] = [];
for (const [key, value] of Object.entries(arFlat)) {
  if (chineseRegex.test(value)) {
    chineseMatches.push(`${key}: "${value}"`);
    chineseCount++;
  }
}

// Check for raw key patterns that might be rendered in JSX
const rawKeyPatterns = [
  /^\w+\.\w+$/, // e.g. "branches.count"
  /^[a-z]+\.[a-zA-Z]+$/, // e.g. "dashboard.title"
];

console.log("=== TeamLano i18n Parity Check ===\n");
console.log(`English keys: ${enKeys.size}`);
console.log(`Arabic keys:  ${arKeys.size}`);
console.log(`Missing in Arabic: ${missingInAr}`);
console.log(`Missing in English: ${missingInEn}`);
console.log(`Chinese chars in Arabic: ${chineseCount}`);
console.log();

if (arMissingList.length > 0) {
  console.log("❌ Keys missing from Arabic (first 30):");
  arMissingList.slice(0, 30).forEach((k) => console.log(`   ${k}`));
  if (arMissingList.length > 30) console.log(`   ... and ${arMissingList.length - 30} more`);
  console.log();
}

if (enMissingList.length > 0) {
  console.log("⚠️  Keys missing from English (first 30):");
  enMissingList.slice(0, 30).forEach((k) => console.log(`   ${k}`));
  if (enMissingList.length > 30) console.log(`   ... and ${enMissingList.length - 30} more`);
  console.log();
}

if (chineseMatches.length > 0) {
  console.log("❌ Chinese characters found in Arabic translations:");
  chineseMatches.forEach((m) => console.log(`   ${m}`));
  console.log();
}

if (missingInAr === 0 && missingInEn === 0 && chineseCount === 0) {
  console.log("✅ EN/AR parity check passed.\n");
} else {
  console.log("❌ EN/AR parity check failed. Fix the issues above.\n");
  parityFailed = true;
}

// ─── Phase 2: Scan TSX/TS source files for t() calls with missing keys ───
// next-intl uses namespaced t(): useTranslations("ns") → t("key") resolves to "ns.key"
// We need to detect the namespace per-file and prefix bare keys accordingly.

function walkDir(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (["node_modules", ".next", "dist", "generated"].includes(entry.name)) continue;
      results.push(...walkDir(full));
    } else if (/\.(tsx?|jsx?)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

// A translator is any variable bound to useTranslations("ns") / getTranslations("ns"):
// `const t = ...`, `const tn = await ...`. Each call `tn("key", ...)` resolves
// against the nearest preceding binding of that name in the same file.
const translatorBindingRegex = /\b(?:const|let)\s+([a-zA-Z_$][\w$]*)\s*=\s*(?:await\s+)?(?:useTranslations|getTranslations)\(\s*["']([a-zA-Z][a-zA-Z0-9_.]*)["']\s*\)/g;

type Binding = { name: string; ns: string; line: number };
type Problem = { file: string; line: number; key: string; resolved: string; reason: string };

const srcDir = resolve("src");
const sourceFiles = walkDir(srcDir);

const missingSourceKeys: Problem[] = [];
const placeholderProblems: Problem[] = [];
const scannedFiles = sourceFiles.length;
let totalTcalls = 0;

/** Top-level ICU argument names in a message: "{count} {count, plural, ...}" → count. */
function placeholderNames(message: string): string[] {
  const names = new Set<string>();
  let depth = 0;
  for (let i = 0; i < message.length; i++) {
    const ch = message[i];
    if (ch === "{") {
      if (depth === 0) {
        const m = /^\{\s*([a-zA-Z_][\w]*)\s*[,}]/.exec(message.slice(i));
        if (m) names.add(m[1]);
      }
      depth++;
    } else if (ch === "}") {
      depth = Math.max(0, depth - 1);
    }
  }
  return [...names];
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

for (const file of sourceFiles) {
  const content = readFileSync(file, "utf8");
  const lines = content.split("\n");

  const bindings: Binding[] = [];
  for (let i = 0; i < lines.length; i++) {
    translatorBindingRegex.lastIndex = 0;
    let m;
    while ((m = translatorBindingRegex.exec(lines[i])) !== null) {
      bindings.push({ name: m[1], ns: m[2], line: i });
    }
  }
  if (bindings.length === 0) continue;
  const names = [...new Set(bindings.map((b) => b.name))];
  const callRegex = new RegExp(`(?<![\\w$.])(${names.map(escapeRegExp).join("|")})\\(\\s*(["'\`])`, "g");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*\/\//.test(line)) continue;
    callRegex.lastIndex = 0;
    let match;
    while ((match = callRegex.exec(line)) !== null) {
      const name = match[1];
      const quote = match[2];
      const binding = [...bindings].reverse().find((b) => b.name === name && b.line <= i)
        ?? bindings.find((b) => b.name === name)!;
      const rest = line.slice(match.index + match[0].length);
      const close = rest.indexOf(quote);
      if (close < 0) continue;
      const rawKey = rest.slice(0, close);
      const after = rest.slice(close + 1);
      totalTcalls++;

      if (quote === "`") {
        // Dynamic key: the static prefix must lead to at least one real key.
        const dollar = rawKey.indexOf("${");
        if (dollar < 0) continue;
        const prefix = `${binding.ns}.${rawKey.slice(0, dollar)}`;
        const hasAny = [...enKeys].some((k) => k.startsWith(prefix));
        if (!hasAny) {
          missingSourceKeys.push({ file: relative(process.cwd(), file), line: i + 1, key: rawKey, resolved: `${prefix}*`, reason: "no key matches this dynamic prefix" });
        }
        continue;
      }

      const key = rawKey;
      if (!/^[a-zA-Z][\w.]*$/.test(key)) continue;
      const resolvedKey = `${binding.ns}.${key}`;
      if (!enKeys.has(resolvedKey)) {
        // Namespace objects (t.raw / t.rich of a group) are not leaf strings.
        const isGroup = [...enKeys].some((k) => k.startsWith(`${resolvedKey}.`));
        if (!isGroup) missingSourceKeys.push({ file: relative(process.cwd(), file), line: i + 1, key, resolved: resolvedKey, reason: "missing" });
        continue;
      }

      // Placeholder check: a message with {placeholders} needs a values argument.
      for (const flat of [enFlat, arFlat]) {
        const needed = placeholderNames(flat[resolvedKey] ?? "");
        if (needed.length === 0) continue;
        const hasValues = /^\s*,/.test(after);
        if (!hasValues) {
          placeholderProblems.push({ file: relative(process.cwd(), file), line: i + 1, key, resolved: resolvedKey, reason: `needs values for {${needed.join("}, {")}}` });
          break;
        }
        // When the values object is written inline on this line, check its names.
        const obj = /^\s*,\s*\{([^{}]*)\}/.exec(after);
        if (obj) {
          const given = new Set(
            obj[1].split(",").map((part) => part.split(":")[0].trim()).filter(Boolean),
          );
          const missing = needed.filter((n) => !given.has(n));
          if (missing.length > 0) {
            placeholderProblems.push({ file: relative(process.cwd(), file), line: i + 1, key, resolved: resolvedKey, reason: `values missing {${missing.join("}, {")}}` });
            break;
          }
        }
      }
    }
  }
}

// EN and AR must use the same placeholder names, or one language renders
// a raw "{name}" (or fails to format) for values passed under the other name.
const placeholderMismatches: string[] = [];
for (const key of enKeys) {
  if (!arKeys.has(key)) continue;
  const enNames = placeholderNames(enFlat[key]).sort().join(",");
  const arNames = placeholderNames(arFlat[key]).sort().join(",");
  if (enNames !== arNames) placeholderMismatches.push(`${key}: en {${enNames}} vs ar {${arNames}}`);
}
if (placeholderMismatches.length > 0) {
  console.log("\n❌ EN/AR placeholder names differ:");
  placeholderMismatches.slice(0, 50).forEach((m) => console.log(`   ${m}`));
  console.log();
}

console.log("=== Source File t() Key Audit ===\n");
console.log(`Scanned: ${scannedFiles} source files`);
console.log(`Total translator calls: ${totalTcalls}`);
console.log(`Keys missing from en.json: ${missingSourceKeys.length}`);
console.log(`Calls missing placeholder values: ${placeholderProblems.length}`);

if (missingSourceKeys.length > 0) {
  console.log("\n❌ Translator calls referencing keys NOT in messages/en.json:");
  for (const { file, line, key, resolved, reason } of missingSourceKeys.slice(0, 50)) {
    console.log(`   ${file}:${line}  →  "${key}" [resolved: ${resolved}] (${reason})`);
  }
  if (missingSourceKeys.length > 50) {
    console.log(`   ... and ${missingSourceKeys.length - 50} more`);
  }
  console.log();
}

if (placeholderProblems.length > 0) {
  console.log("\n❌ Translator calls that do not pass a message's placeholders:");
  for (const { file, line, key, resolved, reason } of placeholderProblems.slice(0, 50)) {
    console.log(`   ${file}:${line}  →  "${key}" [${resolved}] ${reason}`);
  }
  if (placeholderProblems.length > 50) {
    console.log(`   ... and ${placeholderProblems.length - 50} more`);
  }
  console.log();
}

// ─── Final Summary ───

console.log("=== Summary ===");
console.log(`EN keys: ${enKeys.size}  |  AR keys: ${arKeys.size}`);
console.log(`Missing in AR: ${missingInAr}  |  Missing in EN: ${missingInEn}`);
console.log(`Chinese chars in AR: ${chineseCount}`);
console.log(`Source keys missing from JSON: ${missingSourceKeys.length}`);
console.log(`Calls missing placeholder values: ${placeholderProblems.length}`);
console.log(`EN/AR placeholder mismatches: ${placeholderMismatches.length}`);

if (placeholderMismatches.length === 0 && missingInAr === 0 && missingInEn === 0 && chineseCount === 0 && missingSourceKeys.length === 0 && placeholderProblems.length === 0) {
  console.log("\n✅ All checks passed — Arabic and English are in parity, all source keys exist.");
  process.exit(0);
} else {
  console.log("\n❌ Checks failed. Fix the issues above.");
  process.exit(1);
}
