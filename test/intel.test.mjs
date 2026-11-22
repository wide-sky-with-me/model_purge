import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

/**
 * 情报层的离线单测。**不联网** —— KEV 与 NVD 的网络路径由 `mp intel refresh` 手工验证，
 * 这里只固定「解析、映射、版本判定」三件纯函数的事，它们在 CI 里必须稳定可复现。
 */

let mod;
/** 测试用的状态目录：模块读 process.env.MP_STATE_DIR，所以必须在 import 前设好。 */
let stateDir;

async function loadIntel() {
  if (mod) return mod;
  stateDir = fs.mkdtempSync(path.join(os.tmpdir(), "mp-intel-"));
  process.env.MP_STATE_DIR = stateDir;
  mod = await import("../ops/intel.mjs");
  return mod;
}

function writeKev(dir, vulnerabilities) {
  fs.mkdirSync(path.join(dir, "intel"), { recursive: true });
  fs.writeFileSync(
    path.join(dir, "intel", "kev.json"),
    JSON.stringify({ count: vulnerabilities.length, catalogVersion: "test-1", dateReleased: new Date().toISOString(), vulnerabilities })
  );
}

test("intel：产品指纹识别只认高置信形状，不误判普通文本", async () => {
  const { detectProducts } = await loadIntel();

  const nmap = [
    "80/tcp   open  http    Apache httpd 2.4.49",
    "22/tcp   open  ssh     OpenSSH 8.2p1",
    "443/tcp  open  ssl/http nginx 1.18.0",
    "8080/tcp open  http    Apache Tomcat 9.0.31",
    "3306/tcp open  mysql   MySQL 5.7.33",
  ].join("\n");
  const got = detectProducts(nmap).map((x) => x.product);
  for (const want of ["httpd", "OpenSSH", "nginx", "Tomcat", "MySQL"]) {
    assert.ok(got.includes(want), "应识别 " + want + "，实际 " + JSON.stringify(got));
  }

  // 负向：这些都不该产出指纹
  for (const t of ["hello world", "PORT STATE SERVICE", "80/tcp closed http", "random 1.2.3"]) {
    assert.deepEqual(detectProducts(t), [], "不该识别: " + t);
  }
});

test("intel：CVE 描述里的版本范围能正确定界（cmpVersion 字符类回归）", async () => {
  const { descriptionCoversVersion } = await loadIntel();

  const cases = [
    // 上限
    ["Improper escaping in Apache HTTP Server 2.4.59 and earlier allows", "2.4.49", true],
    ["Improper escaping in Apache HTTP Server 2.4.59 and earlier allows", "2.4.60", false],
    ["Improper escaping in Apache HTTP Server 2.4.59 and earlier allows", "2.5.0", false],
    // 区间
    ["In Apache HTTP Server 2.4 releases 2.4.17 to 2.4.38, with MPM", "2.4.30", true],
    ["In Apache HTTP Server 2.4 releases 2.4.17 to 2.4.38, with MPM", "2.4.49", false],
    // before
    ["affects nginx before 1.18.0 releases", "1.17.9", true],
    ["affects nginx before 1.18.0 releases", "1.18.1", false],
    // 下限
    ["OpenSSH 10.6 and later is affected", "10.7", true],
    ["OpenSSH 10.6 and later is affected", "10.0", false],
    // 判不了
    ["no version information at all", "1.0", null],
  ];
  for (const [desc, v, want] of cases) {
    const r = descriptionCoversVersion(desc, v);
    assert.equal(r.applicable, want, desc.slice(0, 40) + " @ " + v + " → " + r.reason);
  }

  // 这条固定住 2026-11-22 的 bug：`[.-p]` 会被当成区间，
  // "2.4.60" 被切成 [2,4,6,0]，于是所有上限判定都失效。
  const r = descriptionCoversVersion("Apache HTTP Server 2.4.59 and earlier", "2.4.60");
  assert.equal(r.applicable, false, "2.4.60 必须超出 2.4.59 上限");
});

test("intel：KEV 产品名别名层 —— httpd 在 KEV 里叫 HTTP Server", async () => {
  const m = await loadIntel();
  writeKev(stateDir, [
    {
      cveID: "CVE-2021-42013",
      vendorProject: "Apache",
      product: "HTTP Server",
      vulnerabilityName: "Apache HTTP Server Path Traversal",
      dateAdded: "2021-11-03",
      knownRansomwareCampaignUse: "Known",
      shortDescription: "path traversal",
      cwes: ["CWE-22"],
    },
    {
      cveID: "CVE-2019-0211",
      vendorProject: "Apache",
      product: "HTTP Server",
      vulnerabilityName: "Apache HTTP Server Privilege Escalation",
      dateAdded: "2021-11-03",
      knownRansomwareCampaignUse: "Unknown",
      shortDescription: "priv esc",
      cwes: ["CWE-416"],
    },
    {
      cveID: "CVE-2022-0543",
      vendorProject: "Redis",
      product: "Debian-specific Redis Servers",
      vulnerabilityName: "Redis Lua sandbox escape",
      dateAdded: "2022-03-28",
      knownRansomwareCampaignUse: "Unknown",
      shortDescription: "lua sandbox",
      cwes: [],
    },
  ]);

  // 按 nmap 的产品名查，必须命中 KEV 的另一种写法
  const a = m.lookupKev({ product: "httpd", vendor: "Apache" });
  assert.equal(a.available, true);
  assert.equal(a.matches.length, 2, "httpd 别名应命中 HTTP Server 两条");
  assert.equal(a.matches[0].cve, "CVE-2021-42013", "勒索标记的排前面");

  const b = m.lookupKev({ product: "redis", vendor: "" });
  assert.equal(b.matches.length, 1, "redis 别名应命中 Debian-specific Redis Servers");

  // 没有别名也不该抛
  const c = m.lookupKev({ product: "unknownproduct-xyz" });
  assert.equal(c.matches.length, 0);

  // 按 CVE 号精确查
  const d = m.lookupKev({ cves: ["cve-2019-0211"] });
  assert.equal(d.matches.length, 1);
  assert.equal(d.matches[0].cve, "CVE-2019-0211");
});

test("intel：KEV 未缓存时静默降级，不抛错", async () => {
  const m = await loadIntel();
  // 指向一个空目录：没有 kev.json
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), "mp-intel-empty-"));
  const prev = process.env.MP_STATE_DIR;
  process.env.MP_STATE_DIR = empty;
  try {
    const st = m.intelStatus();
    assert.equal(st.kev.available, false, "空目录应报不可用");
    const r = m.lookupKev({ product: "httpd" });
    assert.equal(r.available, false);
    assert.deepEqual(r.matches, []);
  } finally {
    process.env.MP_STATE_DIR = prev;
    fs.rmSync(empty, { recursive: true, force: true });
  }
});

test("intel：离线情报简报只出 KEV 段，且末尾带「别编 CVE 号」的约束", async () => {
  const m = await loadIntel();
  writeKev(stateDir, [
    {
      cveID: "CVE-2021-42013",
      vendorProject: "Apache",
      product: "HTTP Server",
      vulnerabilityName: "Apache HTTP Server Path Traversal",
      dateAdded: "2021-11-03",
      knownRansomwareCampaignUse: "Known",
      shortDescription: "path traversal",
      cwes: [],
    },
  ]);
  const r = await m.buildIntelBriefing({ text: "80/tcp open http Apache httpd 2.4.49", online: false });
  assert.ok(r.text.includes("CVE-2021-42013"), "应列出 KEV 命中的 CVE");
  assert.ok(r.text.includes("【漏洞情报】"));
  assert.ok(r.text.includes("不要凭记忆编 CVE 号"), "必须带防止编造的约束");
  assert.equal(r.kevHits, 1);
  assert.equal(r.nvdHits, 0, "离线时不应有 NVD 命中");
});

test("intel：没有识别到指纹时返回空简报", async () => {
  const m = await loadIntel();
  const r = await m.buildIntelBriefing({ text: "nothing to see here", online: false });
  assert.equal(r.text, "");
  assert.deepEqual(r.products, []);
});
