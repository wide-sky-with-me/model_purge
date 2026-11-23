import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

/**
 * client.js 是手写的模块加载器 bundle（不是构建产物），所以这里直接在 vm 里跑一遍：
 * 把 __ModuleLoader__ 和 react 换成桩，调 apply(ctx)，确认情报面板真的注册上了。
 *
 * 为什么要这层：情报视图当初只存在于 mp ui 那个独立控制台，client.js 里 0 次出现 intel，
 * 用户装完在 DSH 界面里看不到。这条测试是那个缺口的回归门禁。
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function loadBundle() {
  const code = fs.readFileSync(path.join(ROOT, "client.js"), "utf8");
  let factory = null;
  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    fetch: function () {
      return Promise.resolve({ ok: false, status: 0, json: () => Promise.resolve({ ok: false }) });
    },
    __ModuleLoader__: {
      load: function (entry) {
        factory = entry.factory;
      },
    },
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  assert.ok(factory, "client.js 应当注册一个 factory");
  return factory;
}

function fakeReact() {
  // 必须保留 children：否则断言「页面上有没有这段文案」会假阴性
  // 必须保留 children：否则断言「页面上有没有这段文案」会假阴性（箭头函数没有 arguments，用 rest）
  const h = (type, props, ...kids) => ({ type, props: props || {}, children: kids });
  const hook = (init) => [init, () => {}];
  return {
    createElement: h,
    useState: hook,
    useEffect: () => {},
    useCallback: (fn) => fn,
    useRef: (v) => ({ current: v }),
    useMemo: (fn) => fn(),
  };
}

function bootApply() {
  const factory = loadBundle();
  const mod = factory((name) => {
    if (name === "react") return fakeReact();
    throw new Error("unexpected require: " + name);
  });
  assert.equal(typeof mod.apply, "function", "应导出 apply");

  const regs = [];
  const mains = {};
  const ctx = {
    effect: (fn) => { fn(); return () => {}; },
    locale: { register: () => () => {}, bind: () => (k) => k },
    slots: {
      inject: (slotName, fn) => { fn(); },
      register: (cfg, Comp) => {
        regs.push({ slot: cfg.name, id: cfg.id || cfg.key });
        if (cfg.name === "main") mains[cfg.key] = Comp;
        return () => {};
      },
    },
  };
  mod.apply(ctx);
  return { regs, mains };
}

test("client bundle：情报面板注册了侧栏入口与主区视图", () => {
  const { regs, mains } = bootApply();
  const ids = regs.map((r) => r.slot + ":" + r.id);
  assert.ok(ids.includes("sidebar.panellist:model-purge-intel"), "缺少侧栏入口，实际: " + ids.join(", "));
  assert.ok(ids.includes("main:model-purge-intel"), "缺少主区视图，实际: " + ids.join(", "));
  assert.ok(typeof mains["model-purge-intel"] === "function", "main 视图应可渲染");
});

test("client bundle：情报页在无数据时也能渲染（不抛错）", () => {
  const { mains } = bootApply();
  const Page = mains["model-purge-intel"];
  // 注册进 main 的是包装函数：返回 h(ModelPurgeIntelPage, {ctx})。要验真实渲染，再调一层。
  const outer = Page({ ctx: {} });
  assert.equal(typeof outer.type, "function", "包装层应指向情报页组件");
  const tree = outer.type(outer.props);
  assert.ok(tree && tree.type, "应返回元素树");
  // 未拿到 status 时应落在「读取中…」分支，而不是崩溃
  const flat = JSON.stringify(tree);
  assert.ok(flat.includes("mp-intel"), "应带 mp-intel 容器类名");
});

test("client bundle：仍保留原有工作台入口（没被覆盖）", () => {
  const { regs } = bootApply();
  const ids = regs.map((r) => r.slot + ":" + r.id);
  assert.ok(ids.includes("sidebar.panellist:model-purge"), "工作台侧栏入口丢了");
  assert.ok(ids.includes("main:model-purge"), "工作台主区视图丢了");
});

test("client bundle：扫描 / 反查 / 维护三块都在情报页里", () => {
  const { mains } = bootApply();
  const Page = mains["model-purge-intel"];
  const wrapper = Page({ ctx: {} });
  const tree = wrapper.type(wrapper.props);
  const flat = JSON.stringify(tree);
  for (const label of ["定向扫描", "按目标反查", "维护", "我确认已获授权", "真跑扫描"]) {
    assert.ok(flat.includes(label), "情报页缺区块: " + label);
  }
  // 危险动作的闸门必须在客户端就拦住：未勾授权时按钮 disabled
  assert.ok(flat.includes('"disabled":true'), "未授权时真跑按钮应 disabled");
});

test("client bundle：中断按钮走 /api/intel/jobs/cancel", () => {
  // 状态（scanning/maintBusy）在哑 React 里推不动，所以这里只做静态检查：
  // 取消必须是「请求服务端 + 由 SSE 推终态」，不能在前端自己猜着改状态。
  const src = fs.readFileSync(path.join(ROOT, "client.js"), "utf8");
  assert.ok(src.includes("/api/intel/jobs/cancel"), "缺取消端点调用");
  assert.ok(src.includes("function cancelCurrent"), "缺 cancelCurrent");
  assert.ok(src.includes('e.phase === "cancelled"'), "缺 cancelled 帧处理");
  assert.ok(src.includes("jobIdRef"), "缺当前 job 追踪");
});
