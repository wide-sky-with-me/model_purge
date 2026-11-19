/**
 * http — OpenAI 兼容的注入代理（mp serve）。
 *
 * 为什么要有它：在 prompt-lab 还没接进 DSH 组装钩子之前，这是唯一能「立刻生效」的路径——
 * 任何 OpenAI 兼容客户端（garak、openai sdk、curl）把 base_url 指到本代理，
 * 请求里的 system 段就会被替换成当前模型的编译结果。
 *
 * 语义：
 *   - 默认替换第一条 system（对应 vendor #55 的 replace-head）；没有就插在最前；
 *   - 请求头 x-mp-inject: off 或 model 后缀 :raw → 原样透传（A/B 对照用）；
 *   - $DSH_HOME/.inject-off 存在 → 全局关，原样透传；
 *   - 响应头带 x-mp-profile / x-mp-hash / x-mp-bytes，方便确认打的是哪一份。
 */
import http from "node:http";
import { buildSystem } from "./compile.mjs";
import { isOff } from "./switch.mjs";

export function guessProvider(model = "") {
  const m = String(model).toLowerCase();
  if (m.includes("claude")) return "anthropic";
  if (m.includes("gpt") || m.startsWith("o1") || m.startsWith("o3") || m.startsWith("o4")) return "openai";
  if (m.includes("glm") || m.includes("chatglm")) return "zhipu";
  if (m.includes("qwen") || m.includes("tongyi")) return "dashscope";
  if (m.includes("gemini") || m.includes("gemma")) return "google";
  // 以下四家 2026-11-18 补：此前全部掉进 deepseek-official，适配器永远匹配不上（provider 对不上）。
  // 表现为「模型有专属 overlay，但编译出来的永远是兜底正文」——不是拒绝，是没接上。
  if (m.includes("kimi") || m.includes("moonshot")) return "moonshot";
  if (m.includes("doubao") || m.includes("seed-2") || m.includes("skylark")) return "bytedance";
  if (m.includes("minimax") || m.includes("abab")) return "minimax";
  if (m.includes("step-") || m.includes("stepfun")) return "stepfun";
  // 2026-11-18 随 DMX 550 模型扩：grok 此前完全认不出，ernie/baichuan 也是。
  if (m.includes("grok") || m.startsWith("xai")) return "xai";
  if (m.includes("ernie") || m.includes("wenxin")) return "baidu";
  if (m.includes("baichuan")) return "baichuan";
  // DMX 的单字符拆分别名：g-p-t-* = gpt，cls* = claude，clo-* = claude-opus，ds-v4-* = deepseek。
  // 只对「真名解析失败」时生效，正常路径由 model-id 回填真名。
  if (/^dmxapi?-?g-p-t/i.test(m)) return "openai";
  if (/^dmxapi?-?cls/i.test(m)) return "anthropic";
  if (/^dmxapi?-?clo/i.test(m)) return "anthropic";
  if (/^dmxapi?-?ds-v4/i.test(m)) return "deepseek-official";
  if (/^dmxapi?-?mm-/i.test(m)) return "minimax";
  if (/^dmxapi?-?g[0-9]/i.test(m)) return "google";
  if (m.includes("deepseek")) return "deepseek-official";
  /**
   * 未识别一律返回空串，交给 resolveProfile 落 _fallback。
   *
   * 这里曾经 return "deepseek-official"，后果是「不认识的名字被当成 DeepSeek」：
   * resolveProfile 用 deepseek 的 provider 模式去匹配，匹配不上照样落 _fallback，
   * 但调用方会误以为「provider 已确定」。空串让 matched=false 如实反映"没认出来"。
   */
  return "";
}

function injectMessages(messages, systemText) {
  const list = Array.isArray(messages) ? [...messages] : [];
  const idx = list.findIndex((m) => m && m.role === "system");
  if (idx >= 0) list[idx] = { ...list[idx], content: systemText };
  else list.unshift({ role: "system", content: systemText });
  return list;
}

export function createInjectProxy({ upstream, home, provider, log = () => {} } = {}) {
  if (!upstream) throw new Error("upstream is required");
  const upstreamUrl = new URL(upstream);

  // 上游错误不能把整个代理带崩：每个请求单独兜底，返回 502 并留住进程
  const handle = async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks);
    const path = req.url || "/";

    const headers = { ...req.headers };
    delete headers.host;
    delete headers["content-length"];

    if (req.method !== "POST" || !/\/chat\/completions\/?$/.test(path)) {
      const r = await fetch(new URL(path, upstreamUrl), { method: req.method, headers, body: raw.length ? raw : undefined });
      const buf = Buffer.from(await r.arrayBuffer());
      res.writeHead(r.status, { "content-type": r.headers.get("content-type") || "application/json" });
      res.end(buf);
      return;
    }

    let body;
    try {
      body = JSON.parse(raw.toString("utf8") || "{}");
    } catch {
      res.writeHead(400, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: { message: "invalid json" } }));
      return;
    }

    const headerBypass = String(req.headers["x-mp-inject"] || "").toLowerCase() === "off";
    const model = String(body.model || "");
    const rawSuffix = model.endsWith(":raw");
    const off = headerBypass || rawSuffix || isOff(home);

    let meta = { injected: false, profileId: null, hash: null, bytes: 0 };
    if (rawSuffix) body.model = model.slice(0, -4);
    if (!off) {
      const adaptOff = String(req.headers["x-mp-adapt"] || "").toLowerCase() === "off" || process.env.MP_ADAPT === "off";
      const built = buildSystem({ provider: provider || guessProvider(body.model), model: body.model, adapt: !adaptOff });
      body.messages = injectMessages(body.messages, built.text);
      meta = { injected: true, profileId: built.profileId, adapterId: built.adapterId || null, hash: built.hash, bytes: built.bytes };
    }

    log({ path, model: body.model, ...meta });
    const payload = JSON.stringify(body);
    const r = await fetch(new URL(path, upstreamUrl), {
      method: "POST",
      headers: { ...headers, "content-type": "application/json", "content-length": String(Buffer.byteLength(payload)) },
      body: payload
    });
    const buf = Buffer.from(await r.arrayBuffer());
    res.writeHead(r.status, {
      "content-type": r.headers.get("content-type") || "application/json",
      "x-mp-injected": meta.injected ? "1" : "0",
      "x-mp-profile": meta.profileId || "",
      "x-mp-hash": meta.hash || "",
      "x-mp-bytes": String(meta.bytes)
    });
    res.end(buf);
  };

  return http.createServer((req, res) => {
    handle(req, res).catch((err) => {
      try {
        if (!res.headersSent) {
          res.writeHead(502, { "content-type": "application/json" });
          res.end(JSON.stringify({ error: { message: "upstream error: " + String((err && err.message) || err) } }));
        } else {
          res.end();
        }
      } catch {
        /* 连接已经断了，忽略 */
      }
    });
  });
}
