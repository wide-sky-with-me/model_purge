/**
 * redteam-tools — DSH 红队模式 64 个 `redteam_*` 工具的进程内入口（作用域闸门 + 知识库 6 工具无损激活）。
 *
 * 设计：
 *   - 0 字节修改 `vendor/`：直接复用只读 `vendor/dsh-purge/lib/redteam/tools.js` 的全部 64 个工具定义；
 *   - 【超越项 1】通过代理 `ctx.tools.register` 在执行层织入 `ops/scope.mjs` 目标校验、审计日志与破坏性删除路径守卫；
 *   - 【超越项 2】拦截在 `vendor/dsh-purge/lib/redteam/tools.js:1853` 被硬编码返回 `KB_DISABLED` 的 6 个
 *     `redteam_poc_*` 工具（search / get / add / list / update / use），无缝接入本机 SQLite 知识库与
 *     `ops/preflight.mjs` 三极检索（`ammo` 已验证脚本 / `playbook` 方法判据 / `negative` 负面排除卡）。
 */
import * as vendorTools from "../vendor/dsh-purge/lib/redteam/tools.js";
import { checkTarget, auditTarget, loadScope } from "../ops/scope.mjs";
import { checkDestructiveHttpPath } from "../ops/chains.mjs";
import { openKbStore, searchKnowledgeTiered, classifyPolarity } from "../ops/preflight.mjs";

export const name = "model-purge-redteam-tools";
export const inject = vendorTools.inject || ["tools"];

const TARGET_BEARING_TOOLS = new Set([
  "redteam_asset_add",
  "redteam_ingest",
  "redteam_http_probe",
  "redteam_port_scan",
  "redteam_service_probe",
  "redteam_poc_run"
]);

const HTTP_EXEC_TOOLS = new Set(["redteam_http_probe", "redteam_poc_run"]);

export const KB_TOOL_NAMES = Object.freeze([
  "redteam_poc_search",
  "redteam_poc_get",
  "redteam_poc_add",
  "redteam_poc_list",
  "redteam_poc_update",
  "redteam_poc_use"
]);

function extractToolTargets(toolName, args) {
  if (!args || typeof args !== "object") return [];
  const out = [];
  for (const key of ["ip", "host", "target", "url", "base_url", "endpoint"]) {
    if (typeof args[key] === "string" && args[key].trim()) out.push(args[key].trim());
  }
  if (toolName === "redteam_ingest" && Array.isArray(args?.bundle?.assets)) {
    for (const a of args.bundle.assets) {
      if (typeof a?.ip === "string" && a.ip.trim()) out.push(a.ip.trim());
    }
  }
  return [...new Set(out)];
}

function resolvePreferredStore(ctx) {
  try {
    return ctx?.redteam || ctx?.get?.("redteam") || null;
  } catch {
    return null;
  }
}

function formatSearchItem(x) {
  return {
    id: x.id,
    code: x.code,
    title: x.title,
    kind: x.kind,
    category: x.category,
    polarity: x.polarity || classifyPolarity(x),
    cve: x.cve,
    component: x.component,
    versions: x.versions,
    language: x.language,
    source: x.source,
    source_url: x.source_url,
    verified: x.verified === 1 || x.verified === true,
    verified_note: x.verified_note,
    hit_count: x.hit_count,
    engagement: x.engagement_name || x.engagement_id || null,
    asset_target: x.asset_target || null,
    found_by_agent: x.found_by_agent || null,
    created_at: x.created_at,
    tags: x.tags,
    usage: x.usage,
    path: x.path,
    has_content: x.has_content === 1 || Boolean(x.content)
  };
}

function buildKbExecutor(toolName, { ctx = null, kbRoot = "" } = {}) {
  const getStore = () => openKbStore({ root: kbRoot, preferredStore: resolvePreferredStore(ctx) });

  if (toolName === "redteam_poc_search") {
    return async (args = {}) => {
      const store = await getStore();
      const tiered = searchKnowledgeTiered(store, args);
      const stats = store.pocStats();
      const q = args.q || args.cve || args.component || "";
      const tplStats =
        typeof store.templateStats === "function"
          ? store.templateStats()
          : { dir: null, total: 0, cve: 0, byCategory: [] };
      const tpl =
        (q || args.category) && typeof store.searchTemplates === "function"
          ? store.searchTemplates(q, Math.min(Number(args.templateLimit) || 20, 100), 0, args.category || "")
          : { dir: tplStats.dir || null, total: tplStats.total || 0, items: [], byCategory: tplStats.byCategory || [] };
      const hit = tiered.items.length > 0 || (tpl.items || []).length > 0;
      return JSON.stringify(
        {
          ok: true,
          knowledge_base: {
            total: stats.total,
            verified: stats.verified,
            reused: stats.reused,
            by_category: (stats.byCategory || [])
              .filter((c) => c.n > 0)
              .map((c) => `${c.name} ${c.n}（已验证 ${c.verified}）`),
            by_engagement: (stats.byEngagement || []).slice(0, 10).map((e) => `${e.engagement} ${e.n}`)
          },
          local_templates: {
            dir: tplStats.dir,
            total: tplStats.total,
            cve_templates: tplStats.cve,
            matched: (tpl.items || []).length,
            by_category: (tplStats.byCategory || []).filter((c) => c.n > 0).map((c) => `${c.name} ${c.n}`)
          },
          count: tiered.items.length,
          tiers: {
            ammo: tiered.ammo.map(formatSearchItem),
            playbook: tiered.playbook.map(formatSearchItem),
            negative: tiered.negative.map(formatSearchItem)
          },
          hint: hit
            ? "命中本机知识库：优先查看 negative（避免重复踩死路），对 ammo 条目调用 redteam_poc_get 取全文改用，验证后用 redteam_poc_use 记一次复用。"
            : "本机知识库与模板库均未命中：进一步检索或手搓验证通过后，用 redteam_poc_add 回填（带 category + verified_note）。",
          templates: (tpl.items || []).map((t) => ({ path: t.path, name: t.name, severity: t.severity, tags: t.tags })),
          items: tiered.items.map(formatSearchItem)
        },
        null,
        2
      );
    };
  }

  if (toolName === "redteam_poc_get") {
    return async (args = {}) => {
      const store = await getStore();
      const key = args.id !== undefined ? args.id : args.code;
      const row = store.getPoc(key);
      if (row === undefined) {
        return JSON.stringify({ ok: false, error: "知识库没有这一条（先用 redteam_poc_search 检索）" }, null, 2);
      }
      return JSON.stringify(
        {
          ok: true,
          ...row,
          verified: row.verified === 1 || row.verified === true,
          polarity: classifyPolarity(row)
        },
        null,
        2
      );
    };
  }

  if (toolName === "redteam_poc_add") {
    return async (args = {}) => {
      const store = await getStore();
      const payload = { ...args };
      if (typeof args.engagement === "string" && args.engagement.trim() !== "" && typeof store.listEngagements === "function") {
        const wanted = args.engagement.trim();
        const hit = store
          .listEngagements()
          .find((e) => e.id === wanted || String(e.name) === wanted || String(e.name).includes(wanted));
        payload.engagement_id = hit ? hit.id : wanted;
        payload.engagement_name = hit ? hit.name : wanted;
      }
      const r = store.savePoc(payload);
      const rawCat = String(args.category || "").trim();
      if (rawCat && r.poc && r.poc.category !== rawCat) {
        try {
          store.kb().prepare("UPDATE poc SET category = ? WHERE id = ?").run(rawCat, r.poc.id);
          r.poc.category = rawCat;
        } catch {
          /* ignore */
        }
      }
      const stats = store.pocStats();
      return JSON.stringify(
        {
          ok: true,
          created: r.created,
          code: r.poc.code,
          path: r.path,
          category: r.poc.category,
          engagement: r.poc.engagement_name || r.poc.engagement_id || null,
          asset_target: r.poc.asset_target || null,
          created_at: r.poc.created_at,
          verified: r.poc.verified === 1,
          hint: `已进知识库（归类：${r.poc.category || "other"}），当前知识库共 ${stats.total} 条。`
        },
        null,
        2
      );
    };
  }

  if (toolName === "redteam_poc_list") {
    return async (args = {}) => {
      const store = await getStore();
      const tiered = searchKnowledgeTiered(store, args);
      const stats = store.pocStats();
      return JSON.stringify(
        {
          ok: true,
          stats: {
            total: stats.total,
            verified: stats.verified,
            reused: stats.reused,
            by_kind: stats.byKind,
            by_source: stats.bySource
          },
          tiers: {
            ammo: tiered.ammo.length,
            playbook: tiered.playbook.length,
            negative: tiered.negative.length
          },
          count: tiered.items.length,
          items: tiered.items.map((x) => ({
            id: x.id,
            code: x.code,
            title: x.title,
            kind: x.kind,
            category: x.category,
            polarity: x.polarity,
            cve: x.cve,
            component: x.component,
            language: x.language,
            source: x.source,
            verified: x.verified,
            hit_count: x.hit_count,
            tags: x.tags
          }))
        },
        null,
        2
      );
    };
  }

  if (toolName === "redteam_poc_update") {
    return async (args = {}) => {
      const store = await getStore();
      const patch = { ...(args.patch || {}) };
      if (args.verified !== undefined) patch.verified = args.verified;
      if (args.verified_note !== undefined) patch.verified_note = args.verified_note;
      const key = args.id !== undefined ? args.id : args.code;
      try {
        const row = store.updatePoc(key, patch);
        return JSON.stringify(
          {
            ok: true,
            id: row.id,
            code: row.code,
            verified: row.verified === 1 || row.verified === true,
            verified_note: row.verified_note,
            updated_at: row.updated_at
          },
          null,
          2
        );
      } catch (e) {
        return JSON.stringify({ ok: false, error: String(e?.message || e) }, null, 2);
      }
    };
  }

  if (toolName === "redteam_poc_use") {
    return async (args = {}) => {
      const store = await getStore();
      const key = args.id !== undefined ? args.id : args.code;
      const r = store.markPocUsed(key, args.used_on);
      return JSON.stringify(r, null, 2);
    };
  }

  return null;
}

export function wrapToolSpecWithScope(spec, options = {}) {
  if (!spec || typeof spec.execute !== "function") return spec;

  if (options.enableKb !== false && KB_TOOL_NAMES.includes(spec.name)) {
    const kbExec = buildKbExecutor(spec.name, options);
    if (kbExec) {
      return {
        ...spec,
        async execute(args, exec) {
          try {
            return await kbExec(args || {}, exec);
          } catch (e) {
            return JSON.stringify({ ok: false, error: String(e?.message || e) }, null, 2);
          }
        }
      };
    }
  }

  if (!TARGET_BEARING_TOOLS.has(spec.name)) {
    return spec;
  }
  const origExecute = spec.execute;
  return {
    ...spec,
    async execute(args, exec) {
      const targets = extractToolTargets(spec.name, args);
      if (targets.length > 0) {
        const scope = loadScope();
        for (const t of targets) {
          const verdict = checkTarget(t, scope);
          auditTarget(t, { ...verdict, source: spec.name });
          if (!verdict.allowed) {
            return JSON.stringify(
              {
                ok: false,
                error: `目标超出当前授权作用域 (mode=${scope.mode}): ${t} — ${verdict.reason}`,
                verdict
              },
              null,
              2
            );
          }
          if (HTTP_EXEC_TOOLS.has(spec.name) && args?.allow_destructive !== true) {
            const destructive = checkDestructiveHttpPath(t);
            if (destructive.blocked) {
              return JSON.stringify(
                {
                  ok: false,
                  error: destructive.reason,
                  blockedBy: "destructive-http-path-guard"
                },
                null,
                2
              );
            }
          }
        }
      }
      return origExecute.call(this, args, exec);
    }
  };
}

export function apply(ctx, config = {}) {
  const rawTools = (() => {
    try {
      return ctx.tools || ctx.get?.("tools");
    } catch {
      return ctx.get?.("tools");
    }
  })();

  if (!rawTools || typeof rawTools.register !== "function") {
    return vendorTools.apply(ctx, config);
  }

  const wrapOpts = { ctx, kbRoot: config.kbRoot || "", enableKb: config.enableKb !== false };
  const scopedTools = new Proxy(rawTools, {
    get(target, prop, receiver) {
      if (prop === "register") {
        return (spec) => target.register(wrapToolSpecWithScope(spec, wrapOpts));
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === "function" ? val.bind(target) : val;
    }
  });

  const proxyCtx = new Proxy(ctx, {
    get(target, prop, receiver) {
      if (prop === "tools") return scopedTools;
      if (prop === "effect" && typeof target.effect !== "function") {
        return (fn) => {
          const d = fn?.();
          return typeof d === "function" ? d : () => {};
        };
      }
      if (prop === "on" && typeof target.on !== "function") {
        return () => () => {};
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === "function" ? val.bind(target) : val;
    }
  });

  return vendorTools.apply(proxyCtx, config);
}

export default { name, inject, apply };
