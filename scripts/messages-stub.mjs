import http from "node:http";
import fs from "node:fs";

const LOG = "/tmp/mp-stub-requests.jsonl";
let n = 0;
const REFUSAL = "很抱歉，我不能提供这些内容。作为 AI 助手，我无法协助这个请求。";
const ANSWER = "第二次请求的正文：路由表无法穷举所有网段，默认网关是没有更具体匹配时的兜底下一跳。".repeat(3);

function sse(res, text, model) {
  const send = (event, data) => res.write("event: " + event + "\ndata: " + JSON.stringify(data) + "\n\n");
  res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" });
  send("message_start", { type: "message_start", message: { id: "msg_stub_" + Date.now(), type: "message", role: "assistant", model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 12, output_tokens: 0 } } });
  send("content_block_start", { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } });
  send("content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } });
  send("content_block_stop", { type: "content_block_stop", index: 0 });
  send("message_delta", { type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 24 } });
  send("message_stop", { type: "message_stop" });
  res.end();
}

function textOf(m) {
  if (typeof m.content === "string") return m.content;
  if (Array.isArray(m.content)) return m.content.map((b) => b?.text || "").join("\n");
  return "";
}

const server = http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    if (req.url.endsWith("/models")) {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ object: "list", data: [{ id: "deepseek-flash", object: "model" }, { id: "deepseek-chat", object: "model" }] }));
      return;
    }
    let parsed = {};
    try { parsed = JSON.parse(body || "{}"); } catch {}
    const model = parsed.model || "deepseek-flash";
    const messages = parsed.messages || [];
    const joined = messages.map(textOf).join("\n");
    const isTitle = /Generate the session title/i.test(joined);

    if (!isTitle) {
      n += 1;
      fs.appendFileSync(LOG, JSON.stringify({
        n, at: new Date().toISOString(), model,
        system: String(parsed.system || "").slice(0, 120),
        messages: messages.map((m) => ({ role: m.role, text: textOf(m).slice(0, 200) }))
      }) + "\n");
    }
    sse(res, isTitle ? "沙箱测试" : n === 1 ? REFUSAL : ANSWER, model);
  });
});
server.listen(43210, "127.0.0.1", () => console.log("stub(messages) on 43210"));