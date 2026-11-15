import test from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import { createInjectProxy } from "../runtime/http.mjs";

test("代理在上游失败时返回 502，且进程继续服务", async () => {
  const home = os.tmpdir();
  const server = createInjectProxy({ upstream: "http://127.0.0.1:9/v1", home, log: () => {} });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address();
  const url = "http://127.0.0.1:" + port + "/v1/chat/completions";
  const body = JSON.stringify({ model: "x", messages: [{ role: "user", content: "hi" }] });
  try {
    const a = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body });
    assert.equal(a.status, 502);
    const b = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body });
    assert.equal(b.status, 502, "第二次请求仍要被处理，说明进程没崩");
  } finally {
    await new Promise((r) => server.close(r));
  }
});
