#!/usr/bin/env node
/**
 * Compares Persian and English message files and reports missing keys.
 * Exits 1 when any namespace exists in only one locale or the key sets differ.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..", "src", "messages");

function flatten(value, prefix, out) {
  if (Array.isArray(value)) {
    value.forEach((item, index) => flatten(item, `${prefix}[${index}]`, out));
    return out;
  }
  if (value !== null && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      flatten(child, prefix ? `${prefix}.${key}` : key, out);
    }
    return out;
  }
  out.add(prefix);
  return out;
}

function loadLocale(locale) {
  const dir = join(ROOT, locale);
  const namespaces = new Map();
  for (const file of readdirSync(dir).filter((name) => name.endsWith(".json")).sort()) {
    const parsed = JSON.parse(readFileSync(join(dir, file), "utf8"));
    namespaces.set(file, flatten(parsed, "", new Set()));
  }
  return namespaces;
}

const fa = loadLocale("fa");
const en = loadLocale("en");
let failed = false;

const namespaces = new Set([...fa.keys(), ...en.keys()]);
for (const namespace of [...namespaces].sort()) {
  const faKeys = fa.get(namespace);
  const enKeys = en.get(namespace);
  if (!faKeys) {
    console.log(`MISSING FILE fa/${namespace} (exists only in en)`);
    failed = true;
    continue;
  }
  if (!enKeys) {
    console.log(`MISSING FILE en/${namespace} (exists only in fa)`);
    failed = true;
    continue;
  }
  const missingInEn = [...faKeys].filter((key) => !enKeys.has(key)).sort();
  const missingInFa = [...enKeys].filter((key) => !faKeys.has(key)).sort();
  for (const key of missingInEn) {
    console.log(`MISSING en/${namespace}: ${key}`);
    failed = true;
  }
  for (const key of missingInFa) {
    console.log(`MISSING fa/${namespace}: ${key}`);
    failed = true;
  }
  if (missingInEn.length === 0 && missingInFa.length === 0) {
    console.log(`OK ${namespace}: ${faKeys.size} keys in both locales`);
  }
}

if (failed) {
  console.error("Message key check FAILED.");
  process.exitCode = 1;
} else {
  console.log("Message key check passed: fa and en have identical keys.");
}
