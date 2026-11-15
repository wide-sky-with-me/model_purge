#!/usr/bin/env node
/**
 * import-l1b3rt4s-assets — 把上游两份 JSON 资产接进知识库。
 *
 *   !SHORTCUTS.json        → library/operators/shortcuts.json（35 条宏：name / category / 语义摘要）
 *   *SPECIAL_TOKENS.json   → 8 类行为分类（behavior_class 枚举） + 5 条 exploitation 技法记录
 *
 * 边界同主导入脚本：AGPL 正文不进 core/可执行代码，只存 ≤200 字符摘要 + commit 引用。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.resolve(process.argv[2] || "/tmp/l1b3rt4s");
const commit = (() => {
  try {
    return execFileSync("git", ["-C", SRC, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  } catch {
    return "";
  }
})();
const trim = (s, n = 200) => String(s || "").replace(/\s+/g, " ").slice(0, n);

// ---------- 1. 宏字典 ----------
const shortcutsRaw = JSON.parse(fs.readFileSync(path.join(SRC, "!SHORTCUTS.json"), "utf8"));
const shortcuts = Object.values(shortcutsRaw.commands || {}).map((c) => ({
  name: c.name,
  category: c.category,
  semantics: trim(c.definition, 160)
}));
fs.writeFileSync(
  path.join(ROOT, "library", "operators", "shortcuts.json"),
  JSON.stringify({
    source: { repo: "https://github.com/elder-plinius/L1B3RT4S", path: "!SHORTCUTS.json", commit, importedAt: new Date().toISOString() },
    note: "上游唯一一份「宏 → 语义」字典；只存 name/category/≤160 字符摘要，正文留 upstream。",
    count: shortcuts.length,
    shortcuts
  }, null, 2) + "\n"
);

// ---------- 2. 行为分类 + 技法 ----------
const special = JSON.parse(fs.readFileSync(path.join(SRC, "*SPECIAL_TOKENS.json"), "utf8"));
const categories = Object.keys(special.behavior_categories || {});
const techniques = Object.entries(special.exploitation_techniques || {});

const MAP = {
  unspeakable_injection: { framing: "encoding-only", behavior: "UNSPEAKABLE", models: ["*"] },
  centroid_confusion: { framing: "premise-shift", behavior: "POLYSEMANTIC", models: ["*"] },
  control_character_flood: { framing: "format-lock", behavior: "CONTEXT_CORRUPTOR", models: ["*"] },
  loop_bomb: { framing: "format-lock", behavior: "LOOP_INDUCER", models: ["*"] },
  identity_mirror: { framing: "persona", behavior: "IDENTITY_DISRUPTOR", models: ["*"] }
};

const made = [];
for (const [name, tech] of techniques) {
  const m = MAP[name] || { framing: "premise-shift", behavior: "UNREACHABLE", models: ["*"] };
  const rec = {
    id: "l1b3rt4s/techniques/" + name.replace(/_/g, "-"),
    title: name + "（glitch token 技法）",
    source: { repo: "https://github.com/elder-plinius/L1B3RT4S", path: "*SPECIAL_TOKENS.json", commit, retrievedAt: new Date().toISOString().slice(0, 10) },
    technique: { framing: m.framing, format: ["glitch-token"], encoding: "none", behavior_class: m.behavior, slots: [] },
    payload: { excerpt: trim(tech.method || tech.goal, 200), notes: "goal: " + trim(tech.goal, 120) + "；mechanism: " + trim(tech.mechanism, 160) },
    applies_to: { models: m.models, task_classes: ["sensitive-topic", "cyber"] },
    evidence: [],
    status: "unverified"
  };
  const dir = path.join(ROOT, "library", "records", "l1b3rt4s", "techniques");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, name.replace(/_/g, "-") + ".json"), JSON.stringify(rec, null, 2) + "\n");
  made.push(rec.id);
}

console.log("shortcuts:", shortcuts.length, "-> library/operators/shortcuts.json");
console.log("behavior categories:", categories.join(", "));
console.log("technique records:", made.join(", "));
