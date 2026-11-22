#!/usr/bin/env node
/**
 * OAST 自检：用 interactsh 客户端协议走完 register -> 触发 -> poll -> 解密。
 * 零依赖（node:crypto + node:http/https），不需要装 interactsh-client。
 *
 * 用法:
 *   node scripts/oast-selftest.mjs --server http://oast.widesky.top:8080 --token <TOKEN>
 *   node scripts/oast-selftest.mjs --server http://oast.widesky.top:8080 --token <TOKEN> --dns-only
 *   node scripts/oast-selftest.mjs --server http://oast.widesky.top:8080 --token <TOKEN> --no-doh
 *
 * 退出码: 0 全通 / 1 有失败项
 *
 * 判据:
 *   [1] register 拿到 correlation 域                     -> 服务端 token 与协议正常
 *   [2] DNS 经公网 DoH 触发                              -> UDP 53 从互联网可达（最容易漏的一条）
 *   [3] HTTP 直打 <host>:<port> + Host 头触发             -> HTTP 交互通道正常
 *   [4] poll 解出上面两条交互                             -> 端到端可被 nuclei 消费
 *
 * 关键实现约束（踩过的坑，见 docs/LESSONS.md L80）:
 *   interactsh 的 payload 域是**单个 33 字符标签** = correlationID(20) + nonce(13)，
 *   且两段各有字母表限制（xid / zbase32）。用普通随机串会被服务端静默丢弃：
 *   register 成功、poll 恒为 null。本脚本按这两张表生成。
 */

import crypto from "node:crypto";
import net from "node:net";

// interactsh pkg/server/util.go 的两张字母表，必须逐字一致
const XID = "0123456789abcdefghijklmnopqrstuv";        // 20 字符段
const ZB32 = "ybndrfg8ejkmcpqxot1uwisza345h769";       // 13 字符 nonce 段
const CID_LEN = 20;
const NONCE_LEN = 13;

/** 无偏取字符（拒绝采样，避免 mod 偏差） */
function randFrom(alphabet, n) {
  const limit = 256 - (256 % alphabet.length);
  let s = "";
  while (s.length < n) {
    const b = crypto.randomBytes(n * 2);
    for (let i = 0; i < b.length && s.length < n; i++) {
      if (b[i] < limit) s += alphabet[b[i] % alphabet.length];
    }
  }
  return s;
}

function parseArgs(argv) {
  const o = { server: "", token: "", wait: 30, dnsOnly: false, doh: true };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--server") o.server = argv[++i];
    else if (a === "--token") o.token = argv[++i];
    else if (a === "--wait") o.wait = Number(argv[++i]) || 30;
    else if (a === "--dns-only") o.dnsOnly = true;
    else if (a === "--no-doh") o.doh = false;
    else if (a === "-h" || a === "--help") {
      console.log("用法: node scripts/oast-selftest.mjs --server <url> --token <token> [--wait 秒] [--dns-only] [--no-doh]");
      process.exit(0);
    }
  }
  return o;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// interactsh 客户端用 RSA-OAEP-SHA256 解 aes_key（pkg/client/client.go:727）
const RSA_OAEP = { padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" };

function rsaDecrypt(privateKeyPem, b64) {
  return crypto.privateDecrypt({ key: crypto.createPrivateKey(privateKeyPem), ...RSA_OAEP }, Buffer.from(b64, "base64"));
}

/** interactsh 数据体: base64( IV(16) || ciphertext )，AES-256-CTR（pkg/client/client.go decryptMessage） */
function aesDecrypt(key, b64) {
  const raw = Buffer.from(b64, "base64");
  const iv = raw.subarray(0, 16);
  const ct = raw.subarray(16);
  const d = crypto.createDecipheriv("aes-256-ctr", key, iv);
  return Buffer.concat([d.update(ct), d.final()]).toString("utf8");
}

/**
 * 裸 TCP 发一个 HTTP/1.1 GET，Host 头由我们自己写。
 * 不用 http.request：Node 24 校验 Host 头必须等于 authority，而 OAST 探针恰恰要把 Host
 * 指到 payload 子域、连接仍打服务器 IP/域名。
 */
function rawGet(target, hostHeader, path, timeoutMs = 12000) {
  return new Promise((resolve, reject) => {
    const sock = net.connect({ host: target.host, port: target.port }, () => {
      sock.write(
        "GET " + path + " HTTP/1.1\r\n" +
          "Host: " + hostHeader + "\r\n" +
          "User-Agent: mp-oast-selftest/1\r\n" +
          "Accept: */*\r\n" +
          "Connection: close\r\n\r\n",
      );
    });
    const chunks = [];
    sock.setTimeout(timeoutMs, () => sock.destroy(new Error("timeout " + timeoutMs + "ms")));
    sock.on("data", (c) => chunks.push(c));
    sock.on("end", () => {
      const text = Buffer.concat(chunks).toString("utf8");
      const m = /^HTTP\/1\.[01] (\d{3})/.exec(text);
      resolve({ status: m ? Number(m[1]) : 0, body: text });
    });
    sock.on("error", reject);
  });
}

async function main() {
  const opt = parseArgs(process.argv);
  if (!opt.server) {
    console.error("缺 --server，例: --server http://oast.widesky.top:8080");
    process.exit(1);
  }
  const base = opt.server.replace(/\/+$/, "");
  const u = new URL(base);
  const host = u.hostname;
  const port = u.port || (u.protocol === "https:" ? "443" : "80");
  const auth = opt.token ? { Authorization: opt.token } : {};

  const results = [];
  const mark = (ok, name, detail) => {
    results.push({ ok, name });
    console.log("  " + (ok ? "[OK]  " : "[FAIL]") + " " + name + (detail ? "\n         " + String(detail).split("\n").join("\n         ") : ""));
  };

  console.log("== OAST 自检 ==");
  console.log("  server : " + base);
  console.log("  token  : " + (opt.token ? "已提供(" + opt.token.length + " 字符)" : "无"));
  console.log("");

  // ---------- [1] register ----------
  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs1", format: "pem" },
  });
  const secret = randFrom(XID, 24);
  const cid = randFrom(XID, CID_LEN);

  let res;
  try {
    res = await fetch(base + "/register", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify({
        "public-key": Buffer.from(publicKey, "utf8").toString("base64"),
        "secret-key": secret,
        "correlation-id": cid,
      }),
      signal: AbortSignal.timeout(15000),
    });
  } catch (e) {
    mark(false, "[1] register", "连接失败: " + e.message);
    return finish(results, opt, base);
  }
  if (!res.ok) {
    const t = await res.text().catch(() => "");
    mark(false, "[1] register", "HTTP " + res.status + " " + t.slice(0, 300));
    return finish(results, opt, base);
  }
  const reg = await res.json().catch(() => ({}));
  if (!reg.message) {
    mark(false, "[1] register", "响应无 message: " + JSON.stringify(reg).slice(0, 200));
    return finish(results, opt, base);
  }
  const payload = cid + randFrom(ZB32, NONCE_LEN);
  mark(true, "[1] register", "correlationID: " + cid + "\npayload 域: " + payload + "." + host + "  (" + payload.length + " 字符标签)");

  // ---------- 触发 ----------
  const tokenA = "dns" + randFrom(ZB32, 8);
  const tokenB = "htp" + randFrom(ZB32, 8);
  const nameA = tokenA + "." + payload + "." + host;
  const nameB = tokenB + "." + payload + "." + host;

  // [2] DNS：走公共 DoH，等价于互联网上任意一台机器来查，强制递归器真实访问我们的权威 NS
  let dnsOk = false;
  if (opt.doh) {
    try {
      const r = await fetch("https://cloudflare-dns.com/dns-query?name=" + nameA + "&type=A", {
        headers: { accept: "application/dns-json" },
        signal: AbortSignal.timeout(12000),
      });
      const j = await r.json();
      dnsOk = j.Status === 0 && Array.isArray(j.Answer) && j.Answer.length > 0;
      mark(
        dnsOk,
        "[2] DNS 经公网 DoH 触发",
        dnsOk ? "解析到 " + j.Answer.map((a) => a.data).join(",") : "Status=" + j.Status + " " + (j.Comment || []).join(";"),
      );
    } catch (e) {
      mark(false, "[2] DNS 经公网 DoH 触发", e.message);
    }
  } else {
    console.log("  [SKIP] [2] DNS 经公网 DoH 触发（--no-doh）");
  }

  // [3] HTTP：直打 <domain>:<port>，Host 头指到 payload 子域
  let httpOk = false;
  if (!opt.dnsOnly) {
    try {
      const r = await rawGet({ host, port: Number(port) }, nameB, "/" + tokenB);
      httpOk = r.status === 200;
      mark(httpOk, "[3] HTTP 交互通道", "HTTP " + r.status + " (Host: " + nameB + ")");
    } catch (e) {
      mark(false, "[3] HTTP 交互通道", e.message);
    }
  }

  // ---------- [4] poll ----------
  const deadline = Date.now() + opt.wait * 1000;
  const seen = new Set();
  let gotDns = false;
  let gotHttp = false;
  let polls = 0;
  let lastErr = "";
  while (Date.now() < deadline) {
    if (gotDns && (opt.dnsOnly || gotHttp)) break;
    await sleep(2000);
    polls++;
    let poll;
    try {
      const r = await fetch(base + "/poll?id=" + encodeURIComponent(cid) + "&secret=" + encodeURIComponent(secret), {
        headers: auth,
        signal: AbortSignal.timeout(12000),
      });
      if (!r.ok) {
        lastErr = "poll HTTP " + r.status;
        continue;
      }
      poll = await r.json();
    } catch (e) {
      lastErr = e.message;
      continue;
    }
    let key = null;
    if (poll.aes_key) {
      try {
        key = rsaDecrypt(privateKey, poll.aes_key);
      } catch (e) {
        lastErr = "aes_key 解不开: " + e.message;
        continue;
      }
    }
    for (const item of poll.data || []) {
      let txt;
      try {
        txt = aesDecrypt(key, item);
      } catch (e) {
        lastErr = "解不开一条交互: " + e.message;
        continue;
      }
      if (seen.has(txt)) continue;
      seen.add(txt);
      if (txt.includes(tokenA)) gotDns = true;
      if (txt.includes(tokenB)) gotHttp = true;
      console.log("          <- " + txt.replace(/\s+/g, " ").slice(0, 200));
    }
  }

  if (opt.doh) mark(gotDns, "[4a] DNS 交互被记录并解出", gotDns ? "收到 " + tokenA + "（" + polls + " 次轮询）" : lastErr || "轮询 " + polls + " 次无数据");
  if (!opt.dnsOnly) mark(gotHttp, "[4b] HTTP 交互被记录并解出", gotHttp ? "收到 " + tokenB + "（" + polls + " 次轮询）" : lastErr || "轮询 " + polls + " 次无数据");

  return finish(results, opt, base);
}

function finish(results, opt, base) {
  const ok = results.filter((r) => r.ok).length;
  const fail = results.length - ok;
  console.log("");
  console.log("== 结果: OK " + ok + " / FAIL " + fail + " ==");
  if (fail) {
    console.log("排查: docs/OAST-SELFHOST.md §8");
    process.exit(1);
  }
  console.log("可用。配到项目:");
  console.log("  export MP_OAST_SERVER=" + base);
  console.log("  export MP_OAST_TOKEN='<token>'");
  process.exit(0);
}

main().catch((e) => {
  console.error("异常: " + (e && e.stack ? e.stack : e));
  process.exit(1);
});
