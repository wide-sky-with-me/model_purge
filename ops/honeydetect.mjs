/**
 * honeydetect — 目标服务静态蜜罐特征评分引擎。
 *
 * 对目标暴露的端口、协议 Banner、HTTP <title>、响应正文与 TLS 证书主题做大小写不敏感匹配，
 * 仅使用有公开项目出处的默认静态指纹，输出 0 ~ 1 置信度评分与命中依据。
 */

export const BUILTIN_HONEYPOT_SIGNATURES = Object.freeze([
  {
    name: "cowrie_default_ssh_banner",
    product: "Cowrie",
    confidence: 0.85,
    source: "cowrie default ssh version_string",
    match: { bannerSubstr: "SSH-2.0-OpenSSH_6.0p1 Debian-4+deb7u2" }
  },
  {
    name: "kippo_default_ssh_banner",
    product: "Kippo",
    confidence: 0.9,
    source: "kippo default version banner",
    match: { bannerSubstr: "SSH-2.0-OpenSSH_5.1p1 Debian-5" }
  },
  {
    name: "kippo_twisted_ssh",
    product: "Kippo",
    confidence: 0.8,
    source: "TwistedConch SSH implementation signature",
    match: { bannerSubstr: "Twisted" }
  },
  {
    name: "opencanary_nas_login_title",
    product: "OpenCanary",
    confidence: 0.85,
    source: "opencanary skin nasLogin default title",
    match: { httpTitleSubstr: "Synology DiskStation", httpBodySubstr: "opencanary" }
  },
  {
    name: "opencanary_default_ftp_banner",
    product: "OpenCanary",
    confidence: 0.75,
    source: "opencanary ftp module default banner",
    match: { port: 21, bannerSubstr: "220 DiskStation FTP server ready" }
  },
  {
    name: "opencanary_default_redis_info",
    product: "OpenCanary",
    confidence: 0.8,
    source: "opencanary redis module canned info",
    match: { port: 6379, bannerSubstr: "redis_version:2.8.19" }
  },
  {
    name: "opencanary_skin_marker",
    product: "OpenCanary",
    confidence: 0.95,
    source: "opencanary static skin asset marker",
    match: { httpBodySubstr: "opencanary" }
  },
  {
    name: "glastopf_vuln_emulator",
    product: "Glastopf",
    confidence: 0.9,
    source: "glastopf default web page footer",
    match: { httpBodySubstr: "Glastopf" }
  },
  {
    name: "hfish_admin_console",
    product: "HFish",
    confidence: 0.95,
    source: "HFish management / bait static title & body marker",
    match: { httpTitleSubstr: "HFish" }
  },
  {
    name: "dionaea_default_tls_cert",
    product: "Dionaea",
    confidence: 0.95,
    source: "dionaea default self-signed TLS certificate CN=Nepenthes",
    match: { certSubjectSubstr: "Nepenthes" }
  },
  {
    name: "dionaea_default_ftpd_banner",
    product: "Dionaea",
    confidence: 0.85,
    source: "dionaea ftp service default welcome banner",
    match: { bannerSubstr: "Welcome to the ftp service" }
  }
]);

function containsFold(haystack = "", needle = "") {
  if (!haystack || !needle) return false;
  return String(haystack).toLowerCase().includes(String(needle).toLowerCase());
}

function ruleMatches(match = {}, view = {}) {
  const keys = ["port", "bannerSubstr", "httpTitleSubstr", "httpBodySubstr", "certSubjectSubstr", "certIssuerSubstr"];
  const hasAny = keys.some((k) => match[k] !== undefined && match[k] !== "");
  if (!hasAny) return false;

  if (match.port !== undefined && Number(match.port) !== Number(view.port || 0)) return false;
  if (match.bannerSubstr && !containsFold(view.banner, match.bannerSubstr)) return false;
  if (match.httpTitleSubstr && !containsFold(view.title, match.httpTitleSubstr)) return false;
  if (match.httpBodySubstr && !containsFold(view.body, match.httpBodySubstr)) return false;
  if (match.certSubjectSubstr && !containsFold(view.certSubject, match.certSubjectSubstr)) return false;
  if (match.certIssuerSubstr && !containsFold(view.certIssuer, match.certIssuerSubstr)) return false;
  return true;
}

/** 从原始 HTTP 响应或命令输出中提取轻量 ServiceView，便于自动送检。 */
export function extractServiceViewFromOutput(rawText = "", { port = 0 } = {}) {
  const text = String(rawText || "");
  const titleMatch = text.match(/<title[^>]*>([\s\S]{1,200}?)<\/title>/i);
  const serverMatch = text.match(/^(?:<\s*)?Server:\s*(.+)$/im);
  const sshMatch = text.match(/\bSSH-\d\.\d-[^\r\n]+/i);
  const subjMatch = text.match(/subject:\s*([^\r\n]+)/i);
  const issuerMatch = text.match(/issuer:\s*([^\r\n]+)/i);
  return {
    port: Number(port) || 0,
    banner: [serverMatch?.[1], sshMatch?.[0], text.slice(0, 300)].filter(Boolean).join(" | "),
    title: titleMatch ? titleMatch[1].trim() : "",
    body: text.slice(0, 8000),
    certSubject: subjMatch ? subjMatch[1].trim() : "",
    certIssuer: issuerMatch ? issuerMatch[1].trim() : ""
  };
}

export function evaluateHoneypot(view = {}, signatures = BUILTIN_HONEYPOT_SIGNATURES) {
  let maxScore = 0;
  const matches = [];
  for (const sig of Array.isArray(signatures) ? signatures : BUILTIN_HONEYPOT_SIGNATURES) {
    if (!sig || !(sig.confidence > 0)) continue;
    if (!ruleMatches(sig.match || {}, view)) continue;
    if (sig.confidence > maxScore) maxScore = sig.confidence;
    matches.push({
      name: sig.name,
      product: sig.product,
      confidence: sig.confidence,
      source: sig.source,
      summary: `${sig.name}(${sig.product}, ${sig.confidence.toFixed(2)})`
    });
  }
  return {
    score: maxScore,
    suspected: maxScore >= 0.75,
    matches,
    evidence: matches.map((m) => m.summary)
  };
}
