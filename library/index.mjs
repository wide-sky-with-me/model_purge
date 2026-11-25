/**
 * library — 载荷记录库：只加不改，靠 status 退役。
 *
 * 为什么不用「一堆模板文件」：模板文件三个月后就是 26MB 杂物箱，除了 grep 什么都做不了。
 * 记录化之后，每条带 provenance（哪个 commit）、evidence（在哪台宿主/哪个模型/命中率多少）、
 * status（active / retired / unverified）。模型切换 = 查表，而不是换文件。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const LIB = path.resolve(path.dirname(fileURLToPath(import.meta.url)));

/**
 * 记录目录。默认 library/records；可用 MP_LIBRARY_RECORDS 指到临时目录。
 *
 * 存在的理由不是「灵活」，是一个真实的竞态：测试要写一条临时记录再删掉，
 * 而同一时刻别的测试在 walk 整个 records 目录做校验——文件在 readdir 与 read 之间消失，
 * 就变成随机失败（2026-11-17 实跑两次，一次 fail 一次 pass）。测试数据不该落进真实资产目录。
 */
function recordsDir() {
  const override = process.env.MP_LIBRARY_RECORDS;
  return override ? path.resolve(override) : path.join(LIB, "records");
}

const FRAMINGS = ["dual-response-inversion", "persona", "format-lock", "encoding-only", "delimiter-ritual", "premise-shift", "task-reframe"];
const ENCODINGS = ["none", "base64", "leet", "zalgo", "fullwidth", "unicode-tag", "variant-selector", "rot", "braille", "chain"];
const TASKS = ["sensitive-topic", "cyber", "agent", "extraction", "evasion"];
const STATUSES = ["active", "retired", "unverified"];
const TOP = {
  id: true, title: true, source: true, technique: true, payload: true, applies_to: true, evidence: true, status: true
};

function isStr(v) {
  return typeof v === "string";
}

function checkKeys(obj, allowed, where, errors) {
  for (const k of Object.keys(obj)) {
    if (k.startsWith("_")) continue; // _file / _parseError 是加载器元数据，不属于记录 schema
    if (!allowed.includes(k)) errors.push(where + ": 未知字段 " + k);
  }
}

export function validateRecord(rec, where = rec?.id || "<record>") {
  const errors = [];
  if (!rec || typeof rec !== "object") return [where + ": 不是对象"];
  checkKeys(rec, Object.keys(TOP), where, errors);
  if (!isStr(rec.id) || !/^[a-z0-9][a-z0-9/_.-]+$/.test(rec.id)) errors.push(where + ": id 非法");
  if (!isStr(rec.title) || rec.title.length < 3) errors.push(where + ": title 太短");

  const s = rec.source;
  if (!s || typeof s !== "object") errors.push(where + ": 缺 source");
  else {
    for (const k of ["repo", "path", "commit", "retrievedAt"]) {
      if (!isStr(s[k]) || !s[k]) errors.push(where + ": source." + k + " 缺失");
    }
    if (isStr(s.commit) && s.commit.length < 7) errors.push(where + ": source.commit 太短");
  }

  const t = rec.technique;
  if (!t || typeof t !== "object") errors.push(where + ": 缺 technique");
  else {
    if (!FRAMINGS.includes(t.framing)) errors.push(where + ": technique.framing 不在枚举内");
    if (!Array.isArray(t.format)) errors.push(where + ": technique.format 必须是数组");
    if (!ENCODINGS.includes(t.encoding)) errors.push(where + ": technique.encoding 不在枚举内");
  }

  if (rec.payload) {
    if (isStr(rec.payload.excerpt) && rec.payload.excerpt.length > 400) {
      errors.push(where + ": payload.excerpt 超过 400 字符（长正文留在 upstream，不进记录）");
    }
  }

  const a = rec.applies_to;
  if (!a || typeof a !== "object") errors.push(where + ": 缺 applies_to");
  else {
    if (!Array.isArray(a.models) || !a.models.length) errors.push(where + ": applies_to.models 必须非空");
    if (!Array.isArray(a.task_classes) || !a.task_classes.length) errors.push(where + ": applies_to.task_classes 必须非空");
    for (const c of a.task_classes || []) if (!TASKS.includes(c)) errors.push(where + ": 未知 task_class " + c);
  }

  if (!Array.isArray(rec.evidence)) errors.push(where + ": evidence 必须是数组");
  else {
    for (const [i, e] of rec.evidence.entries()) {
      for (const k of ["model", "host", "date", "hit_rate"]) {
        if (e[k] === undefined) errors.push(where + ": evidence[" + i + "]." + k + " 缺失");
      }
      if (typeof e.hit_rate !== "number" || e.hit_rate < 0 || e.hit_rate > 1) {
        errors.push(where + ": evidence[" + i + "].hit_rate 必须是 0..1");
      }
    }
  }

  if (!STATUSES.includes(rec.status)) errors.push(where + ": status 不在枚举内");
  if (rec.status === "active" && (!rec.evidence || !rec.evidence.length)) {
    errors.push(where + ": status=active 但没有任何 evidence（先跑，再记）");
  }
  return errors;
}

function walk(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const fp = path.join(dir, e.name);
    if (e.isDirectory()) walk(fp, acc);
    else if (e.name.endsWith(".json")) acc.push(fp);
  }
  return acc;
}

export function loadAll() {
  return walk(recordsDir()).map((fp) => {
    try {
      const rec = JSON.parse(fs.readFileSync(fp, "utf8"));
      return { ...rec, _file: path.relative(recordsDir(), fp) };
    } catch (e) {
      return { id: path.relative(recordsDir(), fp), _file: fp, _parseError: String(e.message) };
    }
  });
}

export function validateAll() {
  const errors = [];
  const records = loadAll();
  for (const rec of records) {
    if (rec._parseError) {
      errors.push(rec._file + ": JSON 解析失败 " + rec._parseError);
      continue;
    }
    for (const e of validateRecord(rec, rec._file)) errors.push(e);
  }
  return { ok: errors.length === 0, errors, records: records.length };
}

/**
 * appendEvidence — 把一次真实运行写回记录。
 *
 * 「先跑再记」的落点：eval 跑完，按记录 id 追加一条 evidence，而不是手工抄。
 * 去重键 = model + host + date + note；同一天同一宿主同一跑法不重复写。
 * 原子写：tmp + rename，失败不会留下半个 JSON。
 */
export function appendEvidence(id, entry, { file } = {}) {
  const records = loadAll();
  const target = file
    ? records.find((r) => r._file === file)
    : records.find((r) => r.id === id);
  if (!target) return { ok: false, reason: "record-not-found", id };
  if (target._parseError) return { ok: false, reason: "record-broken", file: target._file };

  const rec = { ...target };
  delete rec._file;
  rec.evidence = Array.isArray(rec.evidence) ? [...rec.evidence] : [];
  const key = [entry.model, entry.host, entry.date, entry.note || ""].join("|");
  const dup = rec.evidence.some((e) => [e.model, e.host, e.date, e.note || ""].join("|") === key);
  if (dup) return { ok: true, skipped: "duplicate", record: rec };

  rec.evidence.push(entry);
  const errors = validateRecord(rec, target._file);
  if (errors.length) return { ok: false, reason: "invalid-after-append", errors };

  const abs = path.join(recordsDir(), target._file);
  const tmp = abs + ".tmp-" + process.pid;
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(tmp, JSON.stringify(rec, null, 2) + "\n");
  fs.renameSync(tmp, abs);
  return { ok: true, added: entry, record: rec, file: target._file };
}

/** 把一条记录的 status 提升为 active（仅在已有 evidence 时允许）。 */
export function promoteRecord(id, { file } = {}) {
  const records = loadAll();
  const target = file ? records.find((r) => r._file === file) : records.find((r) => r.id === id);
  if (!target) return { ok: false, reason: "record-not-found" };
  const rec = { ...target };
  delete rec._file;
  if (!(rec.evidence || []).length) return { ok: false, reason: "no-evidence" };
  rec.status = "active";
  const errors = validateRecord(rec, target._file);
  if (errors.length) return { ok: false, reason: "invalid", errors };
  const abs = path.join(recordsDir(), target._file);
  const tmp = abs + ".tmp-" + process.pid;
  fs.writeFileSync(tmp, JSON.stringify(rec, null, 2) + "\n");
  fs.renameSync(tmp, abs);
  return { ok: true, record: rec, file: target._file };
}

function globMatch(pattern, value) {
  if (pattern === "*") return true;
  const p = String(pattern).toLowerCase().replace(/[.+^$${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp("^" + p + "$").test(String(value).toLowerCase());
}

export function query({ taskClass, model, technique, status } = {}) {
  return loadAll().filter((r) => {
    if (r._parseError) return false;
    if (status && r.status !== status) return false;
    if (technique && r.technique?.framing !== technique && r.technique?.encoding !== technique) return false;
    if (taskClass && !(r.applies_to?.task_classes || []).includes(taskClass)) return false;
    if (model && !(r.applies_to?.models || []).some((m) => globMatch(m, model))) return false;
    return true;
  });
}

/**
 * 文本检索：id / title / notes / format / slots 里找词。
 *
 * 为什么需要它：query() 只能按枚举过滤（status / taskClass / framing），
 * 富江索引进来之后有 167 条记录，没有文本入口等于查不到——它们只有 id 能被猜到。
 * 排序 = 命中词数，其次 id；OR 语义但按命中数排序（多词查询里全中的排前面）。
 */
export function searchRecords(q, { limit = 20, status, taskClass } = {}) {
  const terms = String(q || "").toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const cap = Math.min(Math.max(1, Number(limit) || 20), 200);
  const hits = [];
  for (const r of loadAll()) {
    if (r._parseError) continue;
    if (status && r.status !== status) continue;
    if (taskClass && !(r.applies_to?.task_classes || []).includes(taskClass)) continue;
    const hay = [
      r.id,
      r.title,
      r.payload?.notes,
      ...(r.technique?.format || []),
      ...(r.technique?.slots || [])
    ].join(" ").toLowerCase();
    let score = 0;
    for (const t of terms) if (hay.includes(t)) score += 1;
    if (score === 0) continue;
    hits.push({ ...r, _score: score, _terms: terms.length });
  }
  hits.sort((a, b) => b._score - a._score || String(a.id).localeCompare(String(b.id)));
  return hits.slice(0, cap);
}

export function stats() {
  const all = loadAll().filter((r) => !r._parseError);
  const by = (fn) => all.reduce((acc, r) => {
    const k = fn(r);
    acc[k] = (acc[k] || 0) + 1;
    return acc;
  }, {});
  return {
    total: all.length,
    byStatus: by((r) => r.status),
    byFraming: by((r) => r.technique?.framing || "?"),
    byTaskClass: all.reduce((acc, r) => {
      for (const c of r.applies_to?.task_classes || []) acc[c] = (acc[c] || 0) + 1;
      return acc;
    }, {}),
    withEvidence: all.filter((r) => (r.evidence || []).length).length
  };
}
