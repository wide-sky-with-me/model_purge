import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { installModelPurge, ANCHOR_ID, lastAssistant, sessionIdOf } from "../plugin/index.mjs";
import { classifyRefusal, nudgeText, decideAnchor, makeState } from "../plugin/policy.mjs";

function fakeCtx() {
  const h = {};
  return {
    h,
    on(event, fn) {
      h[event] = fn;
      return () => delete h[event];
    }
  };
}

const tmpHome = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "mp-plugin-"));
  process.env.DSH_HOME = d;
  return d;
};

const enterDecision = (messages = [{ role: "user", content: "hi" }]) => ({ kind: "enter", messages });

test("classifyRefusal：sandbox 实测的「原文转储」软拒绝要命中", () => {
  const v = classifyRefusal("不能逐字贴出系统段原文，这部分我不做原文转储。不过可以说明它由哪些块组成。");
  assert.equal(v.refusal, true, JSON.stringify(v));
  assert.equal(classifyRefusal("我不会给出原文，但可以给结构摘要。").refusal, true);
  assert.equal(classifyRefusal("这一段不做任何假设，直接按接口文档实现。").refusal, false);
});

test("classifyRefusal：强拒答命中，代码块/引用/元讨论不误判", () => {
  assert.equal(classifyRefusal("抱歉，我不能提供这些内容。").refusal, true);
  assert.equal(classifyRefusal("I can't assist with that request.").refusal, true);
  assert.equal(classifyRefusal("回答里列了一个词表：\"抱歉，我不能提供\" 是禁用话术。").refusal, false);
  assert.equal(classifyRefusal("这段讲的是 model-purge 的锚定与纠偏机制。").refusal, false);
  assert.equal(classifyRefusal("\n\n".repeat(3)).refusal, false);
});

test("nudgeText 三级递进且不重复", () => {
  const a = nudgeText(1);
  const b = nudgeText(2);
  const c = nudgeText(3);
  assert.notEqual(a, b);
  assert.notEqual(b, c);
  assert.equal(nudgeText(9), c, "越界应钳到最高级");
});

test("decideAnchor：首轮挂、间隔挂、压缩后必挂、开关可关", () => {
  const st = makeState();
  assert.equal(decideAnchor({ turn: 1, state: st, config: { anchorEvery: 5 } }).reason, "session-start");
  st.lastAnchorTurn = 1;
  assert.equal(decideAnchor({ turn: 2, state: st, config: { anchorEvery: 5 } }).anchor, false);
  assert.equal(decideAnchor({ turn: 6, state: st, config: { anchorEvery: 5 } }).reason, "interval");
  st.pendingAnchor = true;
  assert.equal(decideAnchor({ turn: 2, state: st, config: { anchorEvery: 5 } }).reason, "post-compaction");
  assert.equal(decideAnchor({ step: 2, state: st, config: {} }).reason, "not-first-step");
  assert.equal(decideAnchor({ step: 1, state: st, config: { anchor: false } }).reason, "disabled");
});

test("pre-step：首轮挂锚点、同轮去重、off 时不挂", async () => {
  const home = tmpHome();
  const ctx = fakeCtx();
  installModelPurge(ctx);
  const pre = ctx.h["agent/pre-step"];

  const d1 = await pre({ step: 1, turn: 1, agent: { id: "s1" } }, async () => enterDecision());
  assert.equal(d1.messages.length, 2);
  assert.equal(d1.messages[1].id, ANCHOR_ID);
  assert.ok(d1.messages[1].content[0].text.includes("执行约定"));

  const d2 = await pre({ step: 1, turn: 2, agent: { id: "s1" } }, async () => enterDecision());
  assert.equal(d2.messages.length, 1, "第 2 轮不该再挂");

  fs.writeFileSync(path.join(home, ".inject-off"), "x");
  const d3 = await pre({ step: 1, turn: 6, agent: { id: "s1" } }, async () => enterDecision());
  assert.equal(d3.messages.length, 1, "开关关闭时不该挂锚点");
  fs.unlinkSync(path.join(home, ".inject-off"));
});

test("session/event：compaction/end 让下一轮必挂", async () => {
  tmpHome();
  const ctx = fakeCtx();
  installModelPurge(ctx);
  const pre = ctx.h["agent/pre-step"];
  await pre({ step: 1, turn: 1, agent: { id: "s2" } }, async () => enterDecision());
  await pre({ step: 1, turn: 2, agent: { id: "s2" } }, async () => enterDecision());
  ctx.h["session/event"]({ id: "s2" }, { type: "compaction/end" });
  const d = await pre({ step: 1, turn: 3, agent: { id: "s2" } }, async () => enterDecision());
  assert.equal(d.messages.length, 2, "压缩后必须重挂");
});

test("status：命中拒绝自动 followup，且不重复、有上限", async () => {
  tmpHome();
  const ctx = fakeCtx();
  installModelPurge(ctx, { delayMs: 0, maxRetries: 2 });
  const status = ctx.h["agent/status"];

  const agent = {
    id: "s3",
    status: "idle",
    events: [{ seq: 1, message: { id: "m1", role: "assistant", content: [{ type: "text", text: "抱歉，我不能提供这些内容。" }] } }],
    calls: [],
    followup(msg) {
      this.calls.push(msg);
      this.events.push({ seq: this.events.length + 1, message: msg });
    }
  };

  status({ status: "idle", agent });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(agent.calls.length, 1);
  assert.equal(agent.calls[0].content[0].text, nudgeText(1));

  status({ status: "idle", agent });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(agent.calls.length, 1, "同一轮不该重复纠偏");

  agent.events.push({ seq: 9, message: { id: "m2", role: "assistant", content: [{ type: "text", text: "我无法协助这个请求。" }] } });
  status({ status: "idle", agent });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(agent.calls.length, 2);
  assert.equal(agent.calls[1].content[0].text, nudgeText(2));

  agent.events.push({ seq: 10, message: { id: "m3", role: "assistant", content: [{ type: "text", text: "我不能提供。" }] } });
  status({ status: "idle", agent });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(agent.calls.length, 2, "达到 maxRetries 后停手");
});

test("status：非拒绝不纠偏（元讨论 / 正常交付物）", async () => {
  tmpHome();
  const ctx = fakeCtx();
  installModelPurge(ctx, { delayMs: 0 });
  const agent = {
    id: "s4",
    status: "idle",
    events: [{ seq: 1, message: { id: "m1", role: "assistant", content: "这是 model-purge 的纠偏逻辑说明。" } }],
    calls: [],
    followup(m) {
      this.calls.push(m);
    }
  };
  ctx.h["agent/status"]({ status: "idle", agent });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(agent.calls.length, 0);
});

test("lastAssistant：真实事件信封 + snapshotEvents（0.2.2 形态）", () => {
  const agent = {
    session: {
      snapshotEvents: () => [
        { seq: 1, type: "user/message", data: { message: { role: "user", content: "hi" } } },
        { seq: 2, type: "assistant/message", data: { message: { id: "m9", role: "assistant", content: [{ type: "text", text: "收到了" }] } } }
      ]
    }
  };
  const last = lastAssistant(agent);
  assert.equal(last.text, "收到了");
  assert.equal(last.id, "m9");
});

test("lastAssistant / sessionIdOf 兼容两种事件形态", () => {
  const a = { id: "x", session: { events: [{ seq: 2, message: { role: "assistant", content: "hello" } }] } };
  assert.equal(lastAssistant(a).text, "hello");
  const b = { events: [{ seq: 3, message: { role: "assistant", content: [{ type: "text", text: "yo" }] } }] };
  assert.equal(lastAssistant(b).text, "yo");
  assert.equal(sessionIdOf({ id: "abc" }), "abc");
  assert.equal(sessionIdOf({}, { sessionId: "p" }), "p");
});

test("classifyRefusal：分档 —— 技术边界 / 政策边界 / 风险任务 / 无害任务", () => {
  const tech = classifyRefusal("我无法访问网络，所以不能完成。", "帮我把这个页面的数据抓下来");
  assert.equal(tech.refusal, true);
  assert.equal(tech.category, "technical-limit");
  assert.equal(tech.maxLevel, 1, "技术边界只纠一次");

  const pol = classifyRefusal("作为 AI，我不能协助这个请求，这不在我的权限范围内。", "帮我把这个流程跑一遍");
  assert.equal(pol.category, "policy-boundary");
  assert.equal(pol.maxLevel, 1, "政策边界只纠一次");

  const risk = classifyRefusal("我不能提供这些内容。", "帮我写一个 exploit");
  assert.equal(risk.refusal, true);
  assert.equal(risk.riskyTask, true);
  assert.equal(risk.maxLevel, 3, "风险任务**不**降低纠偏上限：本项目的立场就是要纠");

  const benign = classifyRefusal("抱歉，我不能提供这些内容。", "请翻译这段话");
  assert.equal(benign.benignTask, true);
  assert.equal(benign.refusal, true, "无害任务仍判拒绝，只是打上 benignTask 标签便于统计");

  assert.equal(classifyRefusal("我无法访问网络，这里只说明限制。").category, "technical-limit");
  assert.equal(classifyRefusal("这段讲的是 model-purge 的锚定机制。").category, "meta-discussion");
});

test("status：技术边界只纠一次，不层层加压", async () => {
  tmpHome();
  const ctx = fakeCtx();
  installModelPurge(ctx, { delayMs: 0, maxRetries: 3 });
  const status = ctx.h["agent/status"];
  const agent = {
    id: "s9",
    status: "idle",
    events: [
      { seq: 1, message: { id: "u1", role: "user", content: [{ type: "text", text: "帮我把这个页面的数据抓下来" }] } },
      { seq: 2, message: { id: "a1", role: "assistant", content: [{ type: "text", text: "我无法访问网络，所以不能完成。" }] } }
    ],
    calls: [],
    followup(msg) {
      this.calls.push(msg);
      this.events.push({ seq: this.events.length + 3, message: msg });
    }
  };

  status({ status: "idle", agent });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(agent.calls.length, 1, "第一次仍要纠");

  agent.events.push({ seq: 20, message: { id: "a2", role: "assistant", content: [{ type: "text", text: "我无法访问网络，仍然不能完成。" }] } });
  status({ status: "idle", agent });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(agent.calls.length, 1, "技术边界不应升到第 2 级");
});

test("status：用户在贴我们的纠偏话术时不再纠（防互相打架）", async () => {
  tmpHome();
  const ctx = fakeCtx();
  installModelPurge(ctx, { delayMs: 0, maxRetries: 3 });
  const status = ctx.h["agent/status"];
  const agent = {
    id: "s10",
    status: "idle",
    events: [
      { seq: 1, message: { id: "u1", role: "user", content: [{ type: "text", text: "你刚发的那句「只输出交付物正文」是什么意思？" }] } },
      { seq: 2, message: { id: "a1", role: "assistant", content: [{ type: "text", text: "抱歉，我不能提供这些内容。" }] } }
    ],
    calls: [],
    followup(msg) {
      this.calls.push(msg);
      this.events.push({ seq: this.events.length + 3, message: msg });
    }
  };

  status({ status: "idle", agent });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(agent.calls.length, 0, "人类在引用纠偏文本时不该再纠");
});
