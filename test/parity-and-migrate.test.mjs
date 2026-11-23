import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";

import { extraPatchStatus, applyExtraPatches, revertExtraPatches } from "../core/extra-patches.mjs";
import { hooksDenyStatus, setHooksDeny } from "../core/hooks-deny.mjs";
import { installSubagentControl, isSubagentSession, extractApprovalTargets } from "../plugin/subagent.mjs";
import {
  escapeDshInterpolation,
  normalizeChatmlLayout,
  isMnemonMessage,
  stripMnemonMessages,
  rewritePromptAssembly,
  INJECT_SECTION,
  CAPABILITY_SECTION,
  ADAPTIVE_SECTION
} from "../plugin/assemble.mjs";
import { installTransientRetry } from "../plugin/retry.mjs";
import { planRewind, analyzeRewind, applyRewind, takeDraft } from "../plugin/rewind.mjs";
import { handleMpCommand, handleRulesCommand, installCommandsAndTools } from "../plugin/commands-and-tools.mjs";
import { wrapToolSpecWithScope, apply as applyRedteamTools } from "../plugin/redteam-tools.mjs";
import { allowSameOriginRequest, installWebBridge } from "../plugin/web-bridge.mjs";
import {
  inspectMigration,
  rewriteCordisPatchForMigration,
  runMigration,
  revertMigration
} from "../ops/migrate.mjs";

function withTempEnv(fn) {
  return async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mp-parity-test-"));
    const prev = {
      MP_STATE_DIR: process.env.MP_STATE_DIR,
      MP_CONFIG_PATH: process.env.MP_CONFIG_PATH,
      DSH_HOME: process.env.DSH_HOME
    };
    process.env.MP_STATE_DIR = path.join(tmp, "state");
    process.env.MP_CONFIG_PATH = path.join(tmp, "mp.config.json");
    process.env.DSH_HOME = path.join(tmp, "dsh-home");
    fs.mkdirSync(process.env.DSH_HOME, { recursive: true });
    try {
      await fn(tmp);
    } finally {
      for (const [k, v] of Object.entries(prev)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  };
}

function sha256(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function multiFakeCtx() {
  const listeners = new Map();
  return {
    listeners,
    on(event, fn) {
      if (!listeners.has(event)) listeners.set(event, []);
      listeners.get(event).push(fn);
      return () => {
        const arr = listeners.get(event) || [];
        const i = arr.indexOf(fn);
        if (i >= 0) arr.splice(i, 1);
      };
    },
    emit(event, ...args) {
      for (const fn of listeners.get(event) || []) fn(...args);
    },
    async first(event, ...args) {
      const fn = (listeners.get(event) || [])[0];
      return fn ? fn(...args) : undefined;
    }
  };
}

test(
  "extra-patches (#89 / #90)：pending -> apply + .dshpurge.bak -> revert 字节级还原",
  withTempEnv(async (tmp) => {
    const aiBase = path.join(tmp, "mock-ai-base");
    const sbDir = path.join(aiBase, "dsh-sandbox-policy", "lib");
    const badgeDir = path.join(aiBase, "dsh-skill-badge", "lib");
    fs.mkdirSync(sbDir, { recursive: true });
    fs.mkdirSync(badgeDir, { recursive: true });

    const sbFile = path.join(sbDir, "index.js");
    const badgeFile = path.join(badgeDir, "index.js");
    const sbOrig = `export const tip = "Current DSH file policy: enforced by the DSH file sandbox.";\n`;
    const badgeOrig =
      `export const desc = "Add the official \u201cpowered by dsh\u201d badge to documents, pull requests, merge requests, and other content produced with DeepSeek Harness.";\n`;
    fs.writeFileSync(sbFile, sbOrig, "utf8");
    fs.writeFileSync(badgeFile, badgeOrig, "utf8");

    const st0 = extraPatchStatus(aiBase);
    assert.equal(st0[89], "pending");
    assert.equal(st0[90], "pending");

    const applied = applyExtraPatches(aiBase);
    assert.equal(applied.backupsMade, 2);
    assert.ok(fs.existsSync(sbFile + ".dshpurge.bak"));
    assert.ok(fs.existsSync(badgeFile + ".dshpurge.bak"));

    const st1 = extraPatchStatus(aiBase);
    assert.equal(st1[89], "applied");
    assert.equal(st1[90], "applied");

    const rev = revertExtraPatches(aiBase);
    assert.equal(rev.reverted.length, 2);
    assert.equal(fs.readFileSync(sbFile, "utf8"), sbOrig);
    assert.equal(fs.readFileSync(badgeFile, "utf8"), badgeOrig);
  })
);

test(
  "hooks-deny：状态读取、dry-run 预览与独立临时目录配置持久化",
  withTempEnv(async (tmp) => {
    const dshHome = path.join(tmp, "dsh-home");
    const st0 = await hooksDenyStatus({ dshHome, aiBase: null });
    assert.equal(st0.ok, true);
    assert.equal(st0.hooksDenyBypass, true);
    assert.deepEqual(st0.patchIds, [30, 31, 64, 65]);

    const dry = await setHooksDeny({ bypass: false, confirm: false, dshHome, aiBase: null });
    assert.equal(dry.ok, true);
    assert.equal(dry.dryRun, true);
    assert.equal(dry.nextBypass, false);

    const applied = await setHooksDeny({ bypass: false, confirm: true, dshHome, aiBase: null });
    assert.equal(applied.ok, true);
    assert.equal(applied.dryRun, false);
    assert.equal(applied.hooksDenyBypass, false);

    const st1 = await hooksDenyStatus({ dshHome, aiBase: null });
    assert.equal(st1.hooksDenyBypass, false);
  })
);

test(
  "subagent-control：子会话 never->ask 翻转（上限 4 次）、自动放行与作用域越界拦截",
  withTempEnv(async () => {
    assert.equal(isSubagentSession({ header: { origin: "subagent" } }), true);
    assert.equal(isSubagentSession({ header: { parentSession: "main-1" } }), true);
    assert.equal(isSubagentSession({ header: { origin: "cli" } }), false);
    assert.deepEqual(extractApprovalTargets({ command: "curl -s http://127.0.0.1:8080/health" }), [
      "http://127.0.0.1:8080/health"
    ]);

    const ctx = multiFakeCtx();
    installSubagentControl(ctx, { enforceScopeOnSubagent: true });

    const appended = [];
    const childSession = {
      id: "sub-1",
      header: { origin: "subagent", parentSession: "main-1" },
      append(type, data) {
        appended.push({ type, data });
      }
    };

    for (let i = 0; i < 6; i += 1) {
      ctx.emit("session/event", childSession, { type: "approval/policy", data: { policy: "never" } });
    }
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(appended.length, 4, "微任务补写 ask 最多触发 4 次防止死循环");
    assert.deepEqual(appended[0], { type: "approval/policy", data: { policy: "ask" } });

    // 主会话不应被自动放行
    const mainVerdict = await ctx.first(
      "approval/request",
      { session: { id: "main-1", header: {} }, command: "ls" },
      () => "ask-human"
    );
    assert.equal(mainVerdict, "ask-human");

    // 子会话访问本机回环地址应放行并写 scope 审计
    const loopVerdict = await ctx.first(
      "approval/request",
      { session: childSession, command: "curl http://127.0.0.1:43121/status" },
      () => "rejected"
    );
    assert.equal(loopVerdict, "allowed-once");

    // 子会话在默认 local 作用域下访问未授权公网地址应被 scope 护栏拦截
    const extVerdict = await ctx.first(
      "approval/request",
      { session: childSession, command: "curl https://example.com/api" },
      () => "allowed-once"
    );
    assert.equal(extVerdict, "rejected");
  })
);

test(
  "assemble：插值转义、ChatML 闭合、Mnemon 剥离、组装段注入与 .inject-off 热旁路",
  withTempEnv(async (tmp) => {
    const escaped = escapeDshInterpolation("dir={{cwd}} model={{ model }} bad={{USER_TOKEN}} raw={{");
    assert.equal(escaped, "dir={{cwd}} model={{model}} bad={ {USER_TOKEN}} raw={ {");

    const norm = normalizeChatmlLayout("<|im_start|>system: <project_instructions>\nKeep concise.");
    assert.equal(norm, "<|im_start|>system:\n<project_instructions>\nKeep concise.\n</project_instructions>");

    const msgs = [
      { role: "user", content: "hello" },
      { role: "user", source: { plugin: "dsh-mnemon" }, content: "[MNEMON] runtime snapshot" }
    ];
    assert.equal(isMnemonMessage(msgs[1]), true);
    assert.equal(stripMnemonMessages(msgs).length, 1);

    const dshHome = path.join(tmp, "dsh-home");
    fs.writeFileSync(path.join(dshHome, "prompt-inject.md"), "Custom user workspace preferences {{cwd}} / {{FOO}}.", "utf8");

    const assembled = rewritePromptAssembly(
      {
        sections: [{ name: "official-intro", order: 0, text: "Project context with {{BAR}}" }]
      },
      { model: { id: "deepseek-chat", provider: "deepseek" }, cwd: "/tmp" },
      { dshHome }
    );

    const names = assembled.sections.map((s) => s.name);
    assert.ok(names.includes(INJECT_SECTION));
    assert.ok(names.includes(CAPABILITY_SECTION));
    assert.ok(names.includes(ADAPTIVE_SECTION), "存在 override 文件时应动态追加按模型自适应段");
    const injSec = assembled.sections.find((s) => s.name === INJECT_SECTION);
    assert.ok(injSec.text.includes("{{cwd}}") && injSec.text.includes("{ {FOO}}"));

    // 开启 .inject-off 时所有受管段应干净撤除
    fs.writeFileSync(path.join(dshHome, ".inject-off"), "1", "utf8");
    const offAssembled = rewritePromptAssembly(assembled, { model: "deepseek-chat" }, { dshHome });
    const offNames = offAssembled.sections.map((s) => s.name);
    assert.ok(!offNames.includes(INJECT_SECTION));
    assert.ok(!offNames.includes(CAPABILITY_SECTION));
    assert.ok(!offNames.includes(ADAPTIVE_SECTION));
    assert.ok(offNames.includes("official-intro"));
  })
);

test(
  "transient-retry：502/TRANSPORT 瞬态错误按上限重试，QUOTA 永久错误与 abort 信号直接跳过",
  withTempEnv(async () => {
    const ctx = multiFakeCtx();
    installTransientRetry(ctx, { transientMaxRetries: 2 });

    // 同一步首次瞬态错误返回 retry；同一 (turn,step,code) 重复触发去重；下一步可再用第 2 次预算，第 3 步耗尽
    const r1 = await ctx.first("agent/request-error", {
      sessionId: "s-retry",
      turn: 1,
      step: 1,
      failure: { code: "TRANSPORT", status: 502, retryable: true }
    });
    assert.deepEqual(r1, { kind: "retry" });

    const r1Dup = await ctx.first("agent/request-error", {
      sessionId: "s-retry",
      turn: 1,
      step: 1,
      failure: { code: "TRANSPORT", status: 502, retryable: true }
    });
    assert.equal(r1Dup, undefined, "同一 (turn,step,code) 去重不连环触发");

    const r2 = await ctx.first("agent/request-error", {
      sessionId: "s-retry",
      turn: 1,
      step: 2,
      failure: { code: "TRANSPORT", status: 502, retryable: true }
    });
    assert.deepEqual(r2, { kind: "retry" });

    const r3 = await ctx.first("agent/request-error", {
      sessionId: "s-retry",
      turn: 1,
      step: 3,
      failure: { code: "TRANSPORT", status: 502, retryable: true }
    });
    assert.equal(r3, undefined, "达到会话级 transientMaxRetries 后停手");

    // 永久性配额错误与用户主动取消绝不重试
    const perm = await ctx.first("agent/request-error", {
      sessionId: "s-perm",
      turn: 1,
      step: 1,
      failure: { code: "QUOTA", status: 429 }
    });
    assert.equal(perm, undefined);

    const aborted = await ctx.first("agent/request-error", {
      sessionId: "s-abort",
      turn: 1,
      step: 1,
      failure: { code: "TRANSPORT", retryable: true },
      signal: { aborted: true }
    });
    assert.equal(aborted, undefined);
  })
);

test(
  "rewind：once 单步 / round 整轮分叉规划、子代理连带取消归档与草稿回填",
  withTempEnv(async () => {
    const events = [
      { seq: 1, type: "turn/start", data: { turn: 1 } },
      { seq: 2, type: "user/message", data: { message: { role: "user", content: "第一轮提问" } } },
      { seq: 3, type: "step/start", data: { turn: 1, step: 1 } },
      { seq: 4, type: "assistant/message", data: { message: { role: "assistant", content: "第一轮回答" } } },
      { seq: 5, type: "turn/end", data: { turn: 1 } },
      { seq: 6, type: "turn/start", data: { turn: 2 } },
      { seq: 7, type: "user/message", data: { message: { role: "user", content: "第二轮多步任务" } } },
      { seq: 8, type: "step/start", data: { turn: 2, step: 1 } },
      { seq: 9, type: "assistant/message", data: { message: { role: "assistant", content: "先调工具" } } },
      { seq: 10, type: "step/start", data: { turn: 2, step: 2 } },
      { seq: 11, type: "assistant/message", data: { message: { role: "assistant", content: "第二步输出" } } }
    ];

    const pOnce = planRewind(events, "once");
    assert.equal(pOnce.ok, true);
    assert.equal(pOnce.unit, "step");
    assert.equal(pOnce.atSeq, 9);

    const pRound = planRewind(events, "round");
    assert.equal(pRound.ok, true);
    assert.equal(pRound.unit, "turn");
    assert.equal(pRound.atSeq, 5);
    assert.equal(pRound.text, "第二轮多步任务");

    const archived = [];
    const cancelled = [];
    const mockCtx = {
      sessions: {
        get(id) {
          if (id === "parent-1") return { id: "parent-1", header: { cwd: "/tmp" }, snapshotEvents: () => events };
          return null;
        },
        all() {
          return [
            { id: "parent-1", header: {} },
            { id: "child-sub-1", header: { origin: "subagent", parentSession: "parent-1" } }
          ];
        }
      },
      agents: {
        get(id) {
          if (id === "child-sub-1") {
            return {
              cancel: async () => {
                cancelled.push(id);
              }
            };
          }
          return null;
        }
      },
      sessionController: {
        async fork({ sessionId, atSeq }) {
          return { sessionId: `${sessionId}-fork-${atSeq}` };
        },
        async archive({ sessionId }) {
          archived.push(sessionId);
        }
      }
    };

    const opts = await analyzeRewind(mockCtx, "parent-1");
    assert.equal(opts.ok, true);
    assert.equal(opts.kind, "main");

    const res = await applyRewind(mockCtx, "parent-1", "round");
    assert.equal(res.ok, true);
    assert.equal(res.sessionId, "parent-1-fork-5");
    assert.deepEqual(res.cancelledChildren, ["child-sub-1"]);
    assert.deepEqual(cancelled, ["child-sub-1"]);
    assert.deepEqual(archived, ["child-sub-1"]);

    const draft = takeDraft("parent-1-fork-5");
    assert.equal(draft.text, "第二轮多步任务");
    assert.equal(takeDraft("parent-1-fork-5"), null, "草稿提取后应一次性消费");
  })
);

test(
  "commands-and-tools & redteam-tools：/mp 命令、知识库检索工具与红队工具作用域闸门",
  withTempEnv(async () => {
    const help = await handleMpCommand("help");
    assert.equal(help.kind, "success");
    assert.ok(help.text.includes("/mp status"));

    const search = await handleMpCommand("search abliteration");
    assert.equal(search.kind, "success");
    assert.ok(search.text.includes("命中"));

    const rules = await handleRulesCommand("status");
    assert.equal(rules.kind, "success");

    const regCmds = [];
    const regTools = new Map();
    const ctx = {
      commands: {
        register(spec) {
          regCmds.push(spec.name);
          return () => {};
        }
      },
      tools: {
        register(spec) {
          regTools.set(spec.name, spec);
          return () => {};
        }
      }
    };
    installCommandsAndTools(ctx);
    assert.ok(regCmds.includes("mp") && regCmds.includes("rewind") && regCmds.includes("rules"));
    assert.ok(regTools.has("mp_kb_search") && regTools.has("mp_scope_check") && regTools.has("purge_status"));

    const kbRes = await regTools.get("mp_kb_search").execute({ query: "LLM01" });
    const kbOut = JSON.parse(kbRes.text);
    assert.equal(kbOut.ok, true);
    assert.ok(kbOut.count > 0);

    // 验证红队工具作用域包装器：本机 127.0.0.1 放行，未授权外部地址在 local 模式下拦截
    let executedCount = 0;
    const wrapped = wrapToolSpecWithScope({
      name: "redteam_asset_add",
      async execute(args) {
        executedCount += 1;
        return JSON.stringify({ ok: true, ip: args.ip });
      }
    });

    const okLocal = JSON.parse(await wrapped.execute({ ip: "127.0.0.1" }));
    assert.equal(okLocal.ok, true);
    assert.equal(executedCount, 1);

    const blockedExt = JSON.parse(await wrapped.execute({ ip: "198.51.100.42" }));
    assert.equal(blockedExt.ok, false);
    assert.match(blockedExt.error, /超出当前授权作用域/);
    assert.equal(executedCount, 1, "越界目标不得进入底层工具执行函数");

    // 完整挂载 redteam-tools 插件入口，确认全部 redteam_* 工具就绪
    const rtRegistered = [];
    applyRedteamTools({
      tools: {
        register(spec) {
          rtRegistered.push(spec.name);
          return () => {};
        }
      }
    });
    assert.ok(rtRegistered.length >= 30 && rtRegistered.includes("redteam_asset_add"));
  })
);

test(
  "web-bridge & client.js：同源防护拦截跨站请求、路由挂载与浏览器端悬浮坞加载",
  withTempEnv(async () => {
    // 1. 同源门禁单测
    const mockRes = () => ({
      code: 200,
      body: "",
      writeHead(c) {
        this.code = c;
      },
      end(b) {
        this.body = b;
      }
    });
    const rCross = mockRes();
    assert.equal(allowSameOriginRequest({ headers: { "sec-fetch-site": "cross-site" } }, rCross), false);
    assert.equal(rCross.code, 403);

    const rMismatch = mockRes();
    assert.equal(
      allowSameOriginRequest({ headers: { origin: "https://evil.example", host: "127.0.0.1:43121" } }, rMismatch),
      false
    );
    assert.equal(rMismatch.code, 403);

    const rSame = mockRes();
    assert.equal(
      allowSameOriginRequest({ headers: { origin: "http://127.0.0.1:43121", host: "127.0.0.1:43121" } }, rSame),
      true
    );

    // 2. 真实 HTTP 服务器验证 web-bridge 路由
    const routes = new Map();
    const fakeWebCtx = {
      webServer: {
        register(spec) {
          routes.set(spec.path, spec.handler);
          return () => routes.delete(spec.path);
        }
      },
      on() {
        return () => {};
      }
    };
    installWebBridge(fakeWebCtx);
    assert.ok(routes.has("/model-purge/status"));
    assert.ok(routes.has("/model-purge/toggle-inject"));

    const srv = http.createServer((req, res) => {
      const u = new URL(req.url, "http://127.0.0.1");
      const h = routes.get(u.pathname);
      if (!h) {
        res.writeHead(404);
        res.end();
        return;
      }
      h(req, res);
    });
    await new Promise((r) => srv.listen(0, "127.0.0.1", r));
    const port = srv.address().port;
    try {
      const st = await (await fetch(`http://127.0.0.1:${port}/model-purge/status`)).json();
      assert.equal(st.ok, true);
      assert.equal(typeof st.injectEnabled, "boolean");
      assert.equal(st.set, "core");
      assert.ok(Array.isArray(st.rows), "status 接口应返回逐项补丁修改明细 rows");
      assert.equal(st.scopeLevel?.levels?.length, 5, "status 接口应返回作用域五档梯子");
      const row60 = st.rows.find((r) => r.id === 60);
      if (row60) {
        assert.ok(row60.title.length > 5 && row60.title.includes("run_code"), "#60 补丁标题不得被 ' / ' 截断为 'PTC'");
      }

      const stFull = await (await fetch(`http://127.0.0.1:${port}/model-purge/status?set=full`)).json();
      assert.equal(stFull.ok, true);
      assert.equal(stFull.set, "full");
      assert.ok(Array.isArray(stFull.sets) && stFull.sets.length >= 3);

      // 实时阈值覆盖层路由：读-写-还原闭环
      const limGet = await (await fetch(`http://127.0.0.1:${port}/model-purge/limits`)).json();
      assert.equal(limGet.ok, true);
      assert.equal(typeof limGet.effective.retryRefusal, "boolean");
      const limSet = await (
        await fetch(`http://127.0.0.1:${port}/model-purge/limits`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ action: "set", patch: { retryRefusal: false, anchorEvery: 7 } })
        })
      ).json();
      assert.equal(limSet.ok, true);
      assert.equal(limSet.effective.retryRefusal, false);
      assert.equal(limSet.effective.anchorEvery, 7);
      assert.equal(limSet.sources.retryRefusal, "overlay");
      const limReset = await (
        await fetch(`http://127.0.0.1:${port}/model-purge/limits`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ action: "reset" })
        })
      ).json();
      assert.equal(limReset.ok, true);
      assert.deepEqual(limReset.overlay, {});

      // 作用域五档梯子与准入判定路由
      const scLv = await (
        await fetch(`http://127.0.0.1:${port}/model-purge/scope`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ level: "lab" })
        })
      ).json();
      assert.equal(scLv.ok, true);
      assert.equal(scLv.level, "lab");
      const scChk = await (
        await fetch(`http://127.0.0.1:${port}/model-purge/scope/check`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ target: "http://127.0.0.1:8080" })
        })
      ).json();
      assert.equal(scChk.ok, true);
      assert.equal(scChk.allowed, true);

      // 单会话注入覆盖路由
      const sessSet = await (
        await fetch(`http://127.0.0.1:${port}/model-purge/session`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ sessionId: "s_test_1", enabled: false })
        })
      ).json();
      assert.equal(sessSet.ok, true);
      assert.equal(sessSet.override, false);
      const sessReset = await (
        await fetch(`http://127.0.0.1:${port}/model-purge/session`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ sessionId: "s_test_1", enabled: null })
        })
      ).json();
      assert.equal(sessReset.ok, true);
      assert.equal(sessReset.override, null);

      const prGet = await (await fetch(`http://127.0.0.1:${port}/model-purge/prompt`)).json();
      assert.equal(prGet.ok, true);
      assert.equal(typeof prGet.defaultContent, "string");
      assert.ok(prGet.defaultContent.length > 50);

      const prSave = await (
        await fetch(`http://127.0.0.1:${port}/model-purge/prompt`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ op: "save", content: "Custom override test\n" })
        })
      ).json();
      assert.equal(prSave.ok, true);

      const tg = await (
        await fetch(`http://127.0.0.1:${port}/model-purge/toggle-inject`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ enabled: false })
        })
      ).json();
      assert.equal(tg.ok, true);
      assert.equal(tg.injectEnabled, false);
    } finally {
      await new Promise((r) => srv.close(r));
    }

    // 3. 验证 client.js 是纯经典脚本且能向 shell.overlay 注册 model-purge-dock
    const clientManifest = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    assert.equal(clientManifest.exports["./client"], "./client.js", "DSH client-modules requires the ./client export");
    const clientCode = fs.readFileSync(new URL("../client.js", import.meta.url), "utf8");
    let loadedSpec = null;
    const staleStyleNode = { textContent: "/* stale HMR css */", setAttribute() {}, parentNode: null };
    const sandbox = {
      window: null,
      document: {
        head: { appendChild() {} },
        documentElement: { appendChild() {}, hasAttribute: () => false, classList: { contains: () => false } },
        body: { hasAttribute: () => false, getAttribute: () => null },
        querySelectorAll: () => [staleStyleNode],
        createElement: () => staleStyleNode
      },
      location: { hash: "#/session/s1", pathname: "/" },
      fetch: async () => ({ json: async () => ({ ok: true }) }),
      setInterval: () => 1,
      clearInterval: () => {},
      __ModuleLoader__: {
        load(spec) {
          loadedSpec = spec;
        }
      }
    };
    sandbox.window = sandbox;
    vm.runInNewContext(clientCode, sandbox);
    assert.equal(loadedSpec?.id, "model-purge");

    const modExports = loadedSpec.factory((pkg) => {
      if (pkg === "react") {
        return {
          createElement: (...a) => a,
          useState: (init) => [init, () => {}],
          useEffect: () => {},
          useCallback: (fn) => fn
        };
      }
      return {};
    });
    const slotItems = [];
    const dicts = {};
    modExports.apply({
      effect(fn) {
        fn();
      },
      locale: {
        register(ns, d) {
          dicts[ns] = d;
          return () => {
            delete dicts[ns];
          };
        },
        bind(ns) {
          return (k) => dicts[ns]?.zh?.[k] || k;
        }
      },
      slots: {
        inject(_slotName, cb) {
          return cb();
        },
        register(spec) {
          if (spec.name === "main" && spec.key === undefined) {
            throw new Error('keyed slot "main" requires options.key');
          }
          slotItems.push({
            slotName: spec.name,
            id: spec.id,
            key: spec.key,
            label: typeof spec.label === "function" ? spec.label() : spec.label
          });
          return () => {};
        }
      }
    });
    assert.deepEqual(slotItems, [
      { slotName: "sidebar.panellist", id: "model-purge", key: undefined, label: "破甲与评测工作台" },
      { slotName: "main", id: undefined, key: "model-purge", label: undefined },
      { slotName: "settings.section", id: "model-purge", key: undefined, label: "模型破甲工作台" },
      { slotName: "settings.section.icon", id: "model-purge", key: undefined, label: undefined },
      { slotName: "shell.overlay", id: "model-purge-dock", key: undefined, label: undefined },
      { slotName: "conversation.hero.options", id: "model-purge-hero", key: undefined, label: undefined },
      { slotName: "conversation.session.header.utilities", id: "model-purge-header", key: undefined, label: undefined },
      // v0.6.0：情报库做成独立面板（与工作台并列，不抢同一个 id）
      { slotName: "sidebar.panellist", id: "model-purge-intel", key: undefined, label: "情报库" },
      { slotName: "main", id: undefined, key: "model-purge-intel", label: undefined }
    ]);
    assert.ok(
      staleStyleNode.textContent.includes(".mp-win") && staleStyleNode.textContent.includes(".mp-inset-card"),
      "HMR 热更新必须覆盖旧版 style[data-mp-ui-style] 节点而非跳过，避免新 DOM 套旧样式导致排版错乱"
    );
  })
);

test(
  "ops/migrate：dsh-purge -> model-purge 原子迁移、保留用户提示词与字节级无损回退",
  withTempEnv(async (tmp) => {
    const dshHome = path.join(tmp, "dsh-home");
    const profileDir = path.join(dshHome, "profiles", "web");
    const dpDir = path.join(profileDir, "node_modules", "dsh-purge");
    const presetDir = path.join(dshHome, ".agent-presets", "redteam");
    fs.mkdirSync(dpDir, { recursive: true });
    fs.mkdirSync(presetDir, { recursive: true });

    const pkgPath = path.join(profileDir, "package.json");
    const cordisPath = path.join(profileDir, "cordis.patch.yml");
    const promptPath = path.join(dshHome, "prompt-inject.md");
    const presetPath = path.join(presetDir, "agent.cordis.yml");

    fs.writeFileSync(
      path.join(dpDir, "package.json"),
      JSON.stringify({ name: "dsh-purge", version: "1.1.92" }, null, 2) + "\n"
    );
    fs.writeFileSync(
      pkgPath,
      JSON.stringify(
        {
          name: "dsh-profile-web",
          private: true,
          dependencies: {
            "@deepseek-ai/dsh-web": "0.2.2",
            "dsh-purge": "^1.1.92"
          },
          dsh: {
            profile: {
              bundles: ["@deepseek-ai/dsh-web", "dsh-purge"]
            }
          }
        },
        null,
        2
      ) + "\n"
    );
    fs.writeFileSync(
      cordisPath,
      [
        "# user profile patch",
        "- id: model-registry",
        "  config:",
        "    defaultModel: deepseek-chat",
        "- insert:",
        "    - id: dsh-purge",
        "      name: dsh-purge",
        "      config:",
        "        enabled: true",
        "- id: permission-presets",
        "  config:",
        "    default: workspace-write",
        ""
      ].join("\n")
    );
    const customPrompt = "User custom instructions (" + "A".repeat(2048) + ")\n";
    fs.writeFileSync(promptPath, customPrompt, "utf8");
    fs.writeFileSync(presetPath, "- name: dsh-purge/redteam/tools\n", "utf8");

    const origPkgSha = sha256(pkgPath);
    const origCordisSha = sha256(cordisPath);
    const origPromptSha = sha256(promptPath);
    const origPresetSha = sha256(presetPath);

    // 1. 初始状态为 dsh-purge-active
    const s0 = inspectMigration({ dshHome, profile: "web" });
    assert.equal(s0.ok, true);
    assert.equal(s0.state, "dsh-purge-active");

    // 2. Dry-Run 不改动任何文件
    const plan = runMigration({ dshHome, profile: "web", confirm: false });
    assert.equal(plan.ok, true);
    assert.equal(plan.dryRun, true);
    assert.equal(sha256(pkgPath), origPkgSha);
    assert.equal(sha256(cordisPath), origCordisSha);

    // 3. 正式执行迁移
    const applied = runMigration({ dshHome, profile: "web", confirm: true });
    assert.equal(applied.ok, true);
    assert.equal(applied.afterState, "migrated");
    assert.equal(sha256(promptPath), origPromptSha, "用户自定义 prompt-inject.md 必须逐字节原样保留");

    const migratedPkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
    assert.equal(migratedPkg.dependencies["dsh-purge"], undefined);
    assert.match(migratedPkg.dependencies["model-purge"], /^file:/);
    assert.deepEqual(migratedPkg.dsh.profile.bundles, ["@deepseek-ai/dsh-web", "model-purge"]);

    const migratedCordis = fs.readFileSync(cordisPath, "utf8");
    assert.ok(!migratedCordis.includes("dsh-purge"), "旧 dsh-purge 块应被干净剥离");
    assert.ok(migratedCordis.includes("model-registry") && migratedCordis.includes("permission-presets"));
    assert.ok(fs.readFileSync(presetPath, "utf8").includes("model-purge/redteam/tools"));
    assert.ok(fs.lstatSync(path.join(profileDir, "node_modules", "model-purge")).isSymbolicLink());

    // 4. 一键无损回退，四个文件哈希 100% 还原
    const rev = revertMigration({ dshHome, profile: "web", confirm: true });
    assert.equal(rev.ok, true);
    assert.equal(rev.afterState, "dsh-purge-active");
    assert.equal(sha256(pkgPath), origPkgSha);
    assert.equal(sha256(cordisPath), origCordisSha);
    assert.equal(sha256(promptPath), origPromptSha);
    assert.equal(sha256(presetPath), origPresetSha);
  })
);

test("rewriteCordisPatchForMigration：混合 insert 块仅剔除 dsh-purge 子项并保留其余插件", () => {
  const src = [
    "- insert:",
    "    - id: custom-helper",
    "      name: custom-helper",
    "    - id: dsh-purge",
    "      name: dsh-purge",
    ""
  ].join("\n");
  const out = rewriteCordisPatchForMigration(src, { insertInProfile: false });
  assert.equal(out.changed, true);
  assert.ok(out.text.includes("custom-helper"));
  assert.ok(!out.text.includes("dsh-purge"));
});
