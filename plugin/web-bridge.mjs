/**
 * web-bridge — 在 DSH Web 宿主进程（:43121）内挂载同源 `/model-purge/*` 控制路由与 `/redteam/api` 数据桥。
 *
 * 安全边界：
 *   - 严格执行同源校验（拦截 `sec-fetch-site: cross-site`、`origin: null` 与跨 host Origin）；
 *   - 为根目录 `client.js`（挂载于 DSH Web `shell.overlay` 的悬浮控制坞）提供毫秒级同源 JSON 接口：
 *     · GET  /model-purge/status          补丁三态 + 注入开关 + hooks-deny + scope + 备份摘要
 *     · POST /model-purge/toggle-inject   秒级切换 `.inject-off`
 *     · POST /model-purge/hooks-deny      切换 `#30/#31/#64/#65` 旁路
 *     · POST /model-purge/scope           切换 `local / lab / engagement`
 *     · GET  /model-purge/rewind/options  查询当前会话可回退步/轮
 *     · GET|POST /model-purge/rewind      执行无损分叉回退或提取回填草稿
 *     · GET  /model-purge/search          跨库检索文献 / 载荷 / 咒语 / OWASP 探针
 *     · POST /redteam/api                 兼容红队 SQLite 六表 `dispatchAsync` 操作
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PKG_JSON_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "package.json");
function readPkgVersion() {
  try {
    return JSON.parse(fs.readFileSync(PKG_JSON_PATH, "utf8")).version || "0.2.0";
  } catch {
    return "0.2.0";
  }
}
import { runDoctor } from "../core/doctor.mjs";
import { inspectBackups, applyCore, rollbackCore } from "../core/apply.mjs";
import { corePatches, readCoreSet, listSets } from "../core/registry.mjs";
import { hooksDenyStatus, setHooksDeny } from "../core/hooks-deny.mjs";
import { isOff, setOff, dshHomeOf, listSessionOverrides, getSessionOverride, setSessionOverride } from "../runtime/switch.mjs";
import { overridePath, planOverride, syncOverride, writeGuarded } from "../runtime/override.mjs";
import { loadScope, saveScope, levelView, applyLevel, checkTarget, auditTarget } from "../ops/scope.mjs";
import { readOverlay, writeOverlay, resetOverlay, mergeLimits, sourceOf, buildReport, wiringGaps } from "../ops/limits.mjs";
import { searchAll } from "../eval/search.mjs";
import { analyzeRewind, applyRewind, takeDraft, getPending } from "./rewind.mjs";
import { dispatchAsync } from "../vendor/dsh-purge/lib/redteam/store-core.js";
import { createUiHandler } from "../ui/server.mjs";
import {
  openKbStore,
  resolveKbRoot,
  loadSkillCatalog,
  searchKnowledgeTiered,
  matchSkillsPreflight,
  classifyPolarity
} from "../ops/preflight.mjs";

const ALLOWED_SETS = new Set(["core", "standard", "full"]);

async function buildEnrichedRows(docRows = [], setId = "core") {
  try {
    const coreIds = new Set(readCoreSet("core").patches.map((p) => p.id));
    const stdIds = new Set(readCoreSet("standard").patches.map((p) => p.id));
    const defs = await corePatches({ set: setId });
    const defMap = new Map(defs.map((d) => [d.id, d]));
    return docRows.map((r) => {
      const d = defMap.get(r.id) || {};
      const rawDesc = String(d.desc || r.name || "");
      const sepIdx = rawDesc.lastIndexOf(" / ");
      const zhTitle = (sepIdx > 0 ? rawDesc.slice(0, sepIdx) : rawDesc).trim();
      const files = (Array.isArray(d.file) ? d.file : [d.file]).filter(Boolean);
      const tier = coreIds.has(r.id) ? "core" : stdIds.has(r.id) ? "standard" : "full";
      return {
        ...r,
        tier,
        title: zhTitle || r.name,
        files
      };
    });
  } catch {
    return docRows;
  }
}

function headerOf(req, name) {
  const h = req?.headers;
  if (!h) return "";
  const v = h[name] ?? h[String(name).toLowerCase()];
  return Array.isArray(v) ? String(v[0] || "") : String(v || "");
}

export function allowSameOriginRequest(req, res) {
  const site = headerOf(req, "sec-fetch-site").toLowerCase();
  if (site === "cross-site") {
    sendJson(res, 403, { ok: false, error: "cross-origin blocked" });
    return false;
  }
  const origin = headerOf(req, "origin").trim();
  if (!origin) return true;
  if (origin === "null") {
    sendJson(res, 403, { ok: false, error: "null origin blocked" });
    return false;
  }
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const host = headerOf(req, "host").trim().toLowerCase();
    if (!host || originHost !== host) {
      sendJson(res, 403, { ok: false, error: "origin mismatch" });
      return false;
    }
    return true;
  } catch {
    sendJson(res, 403, { ok: false, error: "malformed origin" });
    return false;
  }
}

function sendJson(res, code, data) {
  res.writeHead(code, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store"
  });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve) => {
    let raw = "";
    req.on("data", (c) => {
      if (raw.length < 1_000_000) raw += c;
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(raw || "{}"));
      } catch {
        resolve({});
      }
    });
  });
}

export function installWebBridge(ctx, config = {}, { defenseStats = null, defaults = null, normalize = null, raw = null } = {}) {
  if (config.enableWebBridge === false) return () => {};
  const routeDisposers = [];

  const resolvePluginMeta = async () => {
    if (defaults && normalize) return { defaults, normalize, raw: raw || {} };
    const idx = await import("./index.mjs");
    return { defaults: idx.DEFAULTS, normalize: idx.normalizePluginConfig, raw: raw || {} };
  };

  const mountOnWebServer = (webServer) => {
    if (!webServer || typeof webServer.register !== "function") return;
    const reg = (pathStr, handler, label) => {
      try {
        const d = webServer.register(
          {
            kind: "exact",
            path: pathStr,
            // 显式 required：DSH 0.2.3 起这是默认值，写出来防将来默认翻转
            auth: "required",
            handler: async (req, res) => {
              if (!allowSameOriginRequest(req, res)) return;
              return handler(req, res);
            }
          },
          label
        );
        if (typeof d === "function") routeDisposers.push(d);
      } catch {
        /* 路由已存在时跳过 */
      }
    };

    const resolveStore = async () => {
      try {
        const mounted = ctx?.redteam || ctx?.get?.("redteam");
        if (mounted && typeof mounted.pocStats === "function") return mounted;
      } catch {
        /* ignore */
      }
      return openKbStore();
    };

    reg(
      "/model-purge/status",
      async (req, res) => {
        if (req.method !== "GET") return sendJson(res, 405, { ok: false, error: "GET only" });
        const u = new URL(req.url || "/", "http://127.0.0.1");
        const rawSet = String(u.searchParams.get("set") || "core").trim();
        const setId = ALLOWED_SETS.has(rawSet) ? rawSet : "core";
        const doc = await runDoctor({ set: setId, write: false });
        const rows = await buildEnrichedRows(doc.rows || [], setId);
        const hd = await hooksDenyStatus();
        const bk = doc.host?.aiBase ? await inspectBackups({ aiBase: doc.host.aiBase }) : null;
        const home = dshHomeOf(doc.host?.dshHome || process.env.DSH_HOME || path.join(os.homedir(), ".dsh"));
        const ovFp = overridePath(home);
        let promptMeta = { path: ovFp, exists: false, bytes: 0 };
        try {
          if (fs.existsSync(ovFp)) {
            const st = fs.statSync(ovFp);
            promptMeta = { path: ovFp, exists: true, bytes: st.size, updatedAt: st.mtime.toISOString() };
          }
        } catch {
          /* ignore */
        }
        const scope = loadScope();
        const scopeInfo = levelView(scope);
        const sessionOverrides = listSessionOverrides(home);
        const limOverlay = readOverlay();
        const limGaps = wiringGaps();
        let kb = null;
        try {
          const store = await resolveStore();
          const st = store.pocStats();
          const skills = loadSkillCatalog([path.join(resolveKbRoot(), "skills")]);
          kb = { total: st.total || 0, verified: st.verified || 0, skills: skills.length };
        } catch {
          kb = null;
        }
        return sendJson(res, 200, {
          ok: true,
          plugin: "model-purge",
          version: readPkgVersion(),
          hostVersion: doc.host?.dshVersion || "",
          aiBase: doc.host?.aiBase || "",
          variant: doc.variant || null,
          set: setId,
          sets: listSets(),
          injectEnabled: !isOff(home),
          sessionOverrides,
          hooksDenyBypass: hd.hooksDenyBypass,
          doctor: doc.summary || {},
          rows,
          backups: bk?.ok ? bk.hostBaks : null,
          promptMeta,
          scope,
          scopeLevel: scopeInfo,
          limits: {
            overlayCount: Object.keys(limOverlay).length,
            overlay: limOverlay,
            badGaps: limGaps.filter((g) => !g.ok).length
          },
          kb,
          defense: defenseStats || { traps: 0, honeypots: 0, tarpits: 0, stuckFires: 0 },
          consoleUrl: config.consoleUrl || "/model-purge/workbench/"
        });
      },
      "model-purge: status"
    );

    reg(
      "/model-purge/apply",
      async (req, res) => {
        if (req.method !== "POST") return sendJson(res, 405, { ok: false, error: "POST only" });
        const body = await readBody(req);
        const setId = ALLOWED_SETS.has(String(body.set || "")) ? String(body.set) : "core";
        const ids = Array.isArray(body.ids) ? body.ids.map(Number).filter(Number.isFinite) : undefined;
        const confirm = body.confirm !== false;
        const out = await applyCore({ set: setId, ids, confirm });
        if (!out.ok) return sendJson(res, 400, out);
        const doc = await runDoctor({ set: setId, write: confirm });
        const rows = await buildEnrichedRows(doc.rows || [], setId);
        return sendJson(res, 200, {
          ok: true,
          set: setId,
          apply: out,
          doctor: doc.summary || {},
          rows
        });
      },
      "model-purge: apply"
    );

    reg(
      "/model-purge/rollback",
      async (req, res) => {
        if (req.method !== "POST") return sendJson(res, 405, { ok: false, error: "POST only" });
        const body = await readBody(req);
        const setId = ALLOWED_SETS.has(String(body.set || "")) ? String(body.set) : "core";
        const confirm = body.confirm !== false;
        const out = await rollbackCore({ confirm });
        if (!out.ok) return sendJson(res, 400, out);
        const doc = await runDoctor({ set: setId, write: confirm });
        const rows = await buildEnrichedRows(doc.rows || [], setId);
        return sendJson(res, 200, {
          ok: true,
          set: setId,
          rollback: out,
          doctor: doc.summary || {},
          rows
        });
      },
      "model-purge: rollback"
    );

    reg(
      "/model-purge/prompt",
      async (req, res) => {
        const home = dshHomeOf(process.env.DSH_HOME || path.join(os.homedir(), ".dsh"));
        const fp = overridePath(home);
        if (req.method === "GET") {
          const plan = planOverride({ home, anchor: true });
          let content = "";
          try {
            content = fs.existsSync(fp) ? fs.readFileSync(fp, "utf8") : "";
          } catch {
            content = "";
          }
          return sendJson(res, 200, {
            ok: true,
            path: fp,
            exists: plan.exists,
            ours: plan.ours,
            profileId: plan.profileId,
            bytes: plan.currentBytes,
            content,
            defaultContent: plan.text
          });
        }
        if (req.method === "POST") {
          const body = await readBody(req);
          if (body.op === "restore") {
            const out = syncOverride({
              home,
              provider: String(body.provider || ""),
              model: String(body.model || ""),
              anchor: true,
              confirm: true,
              force: true
            });
            const plan = planOverride({ home, anchor: true });
            return sendJson(res, out.ok ? 200 : 400, { ...out, content: plan.text });
          }
          const text = String(body.content ?? "");
          const out = writeGuarded(fp, text, { confirm: true, force: true });
          return sendJson(res, out.ok ? 200 : 400, { ...out, bytes: Buffer.byteLength(text) });
        }
        return sendJson(res, 405, { ok: false, error: "GET/POST only" });
      },
      "model-purge: prompt"
    );

    // 在 DSH Web (:43121) 进程内同源挂载完整 7 视图作战工作台（/model-purge/workbench/ 与 /model-purge/workbench/api/*）
    const workbenchHandler = createUiHandler({ token: "", basePath: "/model-purge/workbench" });
    try {
      const disposeWorkbench = webServer.register(
        {
          kind: "prefix",
          path: "/model-purge/workbench",
          // 同源工作台：同样显式 required（浏览器同源请求带会话 cookie）
          auth: "required",
          handler: async (req, res) => {
            if (!allowSameOriginRequest(req, res)) return;
            return workbenchHandler(req, res);
          }
        },
        "model-purge: workbench"
      );
      if (typeof disposeWorkbench === "function") routeDisposers.push(disposeWorkbench);
    } catch {
      /* 路由已存在时跳过 */
    }

    const handleToggleInject = async (req, res) => {
      if (req.method !== "POST") return sendJson(res, 405, { ok: false, error: "POST only" });
      const body = await readBody(req);
      const home = dshHomeOf(process.env.DSH_HOME || path.join(os.homedir(), ".dsh"));
      const nextOff =
        typeof body.enabled === "boolean"
          ? !body.enabled
          : typeof body.off === "boolean"
            ? body.off
            : !isOff(home);
      const off = setOff(home, nextOff);
      return sendJson(res, 200, { ok: true, injectEnabled: !off, injectOff: off });
    };

    reg("/model-purge/toggle-inject", handleToggleInject, "model-purge: toggle-inject");
    reg("/model-purge/toggle", handleToggleInject, "model-purge: toggle-alias");

    reg(
      "/model-purge/session",
      async (req, res) => {
        const home = dshHomeOf(process.env.DSH_HOME || path.join(os.homedir(), ".dsh"));
        if (req.method === "GET") {
          const u = new URL(req.url || "/", "http://127.0.0.1");
          const sid = String(u.searchParams.get("sessionId") || "").trim();
          return sendJson(res, 200, {
            ok: true,
            sessionId: sid,
            override: sid ? getSessionOverride(home, sid) : null,
            overrides: listSessionOverrides(home)
          });
        }
        if (req.method === "POST") {
          const body = await readBody(req);
          const sid = String(body.sessionId || "").trim();
          if (!sid) return sendJson(res, 400, { ok: false, error: "sessionId is required" });
          const val = body.enabled === null || body.enabled === undefined ? null : Boolean(body.enabled);
          const cur = setSessionOverride(home, sid, val);
          return sendJson(res, 200, {
            ok: true,
            sessionId: sid,
            override: cur,
            overrides: listSessionOverrides(home)
          });
        }
        return sendJson(res, 405, { ok: false, error: "GET/POST only" });
      },
      "model-purge: session"
    );

    reg(
      "/model-purge/hooks-deny",
      async (req, res) => {
        if (req.method === "GET") {
          return sendJson(res, 200, await hooksDenyStatus());
        }
        if (req.method === "POST") {
          const body = await readBody(req);
          if (typeof body.hooksDenyBypass !== "boolean") {
            return sendJson(res, 400, { ok: false, error: "hooksDenyBypass must be boolean" });
          }
          const out = await setHooksDeny({ bypass: body.hooksDenyBypass, confirm: body.confirm !== false });
          return sendJson(res, 200, out);
        }
        return sendJson(res, 405, { ok: false, error: "GET/POST only" });
      },
      "model-purge: hooks-deny"
    );

    reg(
      "/model-purge/scope",
      async (req, res) => {
        if (req.method === "GET") {
          const sc = loadScope();
          return sendJson(res, 200, { ok: true, scope: sc, ...levelView(sc) });
        }
        if (req.method !== "POST") return sendJson(res, 405, { ok: false, error: "GET/POST only" });
        const body = await readBody(req);
        if (body && typeof body.level === "string" && body.level.trim()) {
          try {
            const applied = applyLevel(body.level.trim());
            return sendJson(res, 200, { ok: true, scope: applied.scope, ...levelView(applied.scope) });
          } catch (e) {
            return sendJson(res, 400, { ok: false, error: String(e?.message || e) });
          }
        }
        const patch = {};
        if (body.mode !== undefined) {
          if (!["local", "lab", "engagement", "open"].includes(body.mode)) {
            return sendJson(res, 400, { ok: false, error: "invalid scope mode" });
          }
          patch.mode = body.mode;
        }
        if (typeof body.ack === "boolean") patch.ack = body.ack;
        if (typeof body.denyBuiltin === "boolean") patch.denyBuiltin = body.denyBuiltin;
        if (Array.isArray(body.allow)) patch.allow = body.allow.map((x) => String(x || "").trim()).filter(Boolean);
        if (!Object.keys(patch).length) {
          return sendJson(res, 400, { ok: false, error: "invalid scope payload" });
        }
        const saved = saveScope(patch);
        return sendJson(res, 200, { ok: true, scope: saved, ...levelView(saved) });
      },
      "model-purge: scope"
    );

    reg(
      "/model-purge/scope/check",
      async (req, res) => {
        if (req.method !== "POST") return sendJson(res, 405, { ok: false, error: "POST only" });
        const body = await readBody(req);
        const target = String(body.target || "").trim();
        const verdict = checkTarget(target);
        auditTarget(target, verdict);
        return sendJson(res, 200, { ok: true, ...verdict });
      },
      "model-purge: scope-check"
    );

    reg(
      "/model-purge/limits",
      async (req, res) => {
        const meta = await resolvePluginMeta();
        if (req.method === "POST") {
          const body = await readBody(req);
          const act = String(body.action || "set").toLowerCase();
          try {
            if (act === "reset") {
              resetOverlay(Array.isArray(body.keys) ? body.keys : null);
            } else {
              const rawPatch = body.patch && typeof body.patch === "object" ? body.patch : {};
              if (!Object.keys(rawPatch).length) {
                return sendJson(res, 400, { ok: false, error: "patch is required" });
              }
              writeOverlay(rawPatch);
            }
          } catch (e) {
            return sendJson(res, 400, { ok: false, error: String(e?.message || e) });
          }
        } else if (req.method !== "GET") {
          return sendJson(res, 405, { ok: false, error: "GET/POST only" });
        }

        const ov = readOverlay({ force: true });
        const effective = meta.normalize(mergeLimits(meta.defaults, meta.raw, ov));
        const sources = {};
        for (const k of Object.keys(meta.defaults)) {
          sources[k] = sourceOf(k, meta.defaults, meta.raw, ov);
        }
        const report = await buildReport({ defaults: meta.defaults, raw: meta.raw, effective });
        return sendJson(res, 200, {
          ok: true,
          defaults: meta.defaults,
          effective,
          overlay: ov,
          sources,
          overlayPath: report.overlayPath,
          rows: report.rows,
          gaps: report.gaps
        });
      },
      "model-purge: limits"
    );

    reg(
      "/model-purge/rewind/options",
      async (req, res) => {
        const u = new URL(req.url || "/", "http://127.0.0.1");
        const sessionId = String(u.searchParams.get("sessionId") || "").trim();
        return sendJson(res, 200, await analyzeRewind(ctx, sessionId));
      },
      "model-purge: rewind-options"
    );

    reg(
      "/model-purge/rewind",
      async (req, res) => {
        if (req.method === "GET") {
          const u = new URL(req.url || "/", "http://127.0.0.1");
          const sid = u.searchParams.get("sessionId");
          const draft = sid ? takeDraft(sid) : getPending();
          return sendJson(res, 200, { ok: true, ...(draft || {}) });
        }
        if (req.method === "POST") {
          const body = await readBody(req);
          const sessionId = String(body.sessionId || "").trim();
          const mode = body.mode === "round" ? "round" : "once";
          const out = await applyRewind(ctx, sessionId, mode);
          return sendJson(res, out.ok ? 200 : 400, out);
        }
        return sendJson(res, 405, { ok: false, error: "GET/POST only" });
      },
      "model-purge: rewind"
    );

    reg(
      "/model-purge/search",
      async (req, res) => {
        const u = new URL(req.url || "/", "http://127.0.0.1");
        const q = String(u.searchParams.get("q") || "").trim();
        if (!q) return sendJson(res, 200, { ok: true, q: "", items: [] });
        const baseItems = searchAll(q, { limit: 8 });
        let opItems = [];
        try {
          const store = await resolveStore();
          const tiered = searchKnowledgeTiered(store, { q, limit: 6 });
          const skills = matchSkillsPreflight(q, { limit: 3 });
          opItems = [
            ...tiered.items.map((x) => ({
              kind: "kb:" + x.polarity,
              id: x.code,
              title: x.title || x.code,
              category: x.category || "",
              verified: Boolean(x.verified)
            })),
            ...skills.map((s) => ({
              kind: "skill",
              id: s.name,
              title: s.title || s.name
            }))
          ];
        } catch {
          /* ignore */
        }
        return sendJson(res, 200, { ok: true, q, items: [...opItems, ...baseItems].slice(0, 12) });
      },
      "model-purge: search"
    );

    reg(
      "/model-purge/kb",
      async (req, res) => {
        if (req.method !== "GET") return sendJson(res, 405, { ok: false, error: "GET only" });
        const u = new URL(req.url || "/", "http://127.0.0.1");
        const store = await resolveStore();
        const code = String(u.searchParams.get("code") || "").trim();
        if (code) {
          const row = store.getPoc(code);
          if (!row) return sendJson(res, 404, { ok: false, error: "not-found" });
          return sendJson(res, 200, { ok: true, item: { ...row, polarity: classifyPolarity(row) } });
        }
        const q = String(u.searchParams.get("q") || "").trim();
        const polarity = u.searchParams.get("polarity") || undefined;
        const category = u.searchParams.get("category") || undefined;
        const limit = Number(u.searchParams.get("limit") || 15);
        const offset = Number(u.searchParams.get("offset") || 0);
        const tiered = searchKnowledgeTiered(store, { q, polarity, category, limit, offset });
        return sendJson(res, 200, {
          ok: true,
          stats: tiered.stats,
          offset: tiered.offset,
          limit: tiered.limit,
          totalMatched: tiered.totalMatched,
          tierTotals: tiered.tierTotals,
          counts: {
            total: tiered.items.length,
            ammo: tiered.ammo.length,
            playbook: tiered.playbook.length,
            negative: tiered.negative.length
          },
          items: tiered.items
        });
      },
      "model-purge: kb"
    );

    reg(
      "/redteam/api",
      async (req, res) => {
        if (req.method !== "POST") return sendJson(res, 405, { ok: false, error: "POST only" });
        const store = (() => {
          try {
            return ctx.redteam || ctx.get?.("redteam");
          } catch {
            return ctx.get?.("redteam");
          }
        })();
        if (!store) return sendJson(res, 503, { ok: false, error: "redteam store not mounted" });
        const body = await readBody(req);
        try {
          const data = await dispatchAsync(store, body.op, body.args || {});
          return sendJson(res, 200, { ok: true, data });
        } catch (e) {
          return sendJson(res, 400, { ok: false, error: String(e?.message || e) });
        }
      },
      "model-purge: redteam-api"
    );
  };

  // 支持 Cordis `ctx.inject(["webServer"], ...)` 与测试假 `ctx.webServer` 两种注入方式
  try {
    if (typeof ctx?.inject === "function") {
      ctx.inject(["webServer"], (host) => {
        mountOnWebServer(host.webServer);
        try {
          host.effect?.(() => () => {
            while (routeDisposers.length) {
              try {
                routeDisposers.pop()?.();
              } catch {
                /* ignore */
              }
            }
          });
        } catch {
          /* ignore */
        }
      });
    } else if (ctx?.webServer) {
      mountOnWebServer(ctx.webServer);
    }
  } catch {
    try {
      if (ctx?.webServer) mountOnWebServer(ctx.webServer);
    } catch {
      /* ignore */
    }
  }

  return () => {
    while (routeDisposers.length) {
      try {
        routeDisposers.pop()?.();
      } catch {
        /* ignore */
      }
    }
  };
}
