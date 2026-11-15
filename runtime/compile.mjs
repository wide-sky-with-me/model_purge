/**
 * compile — 把 profile + 锚点编译成最终 system 文本。
 *
 * 这是 v0.2 第一项：注入必须「按当前 provider/model 每次重算」。
 * 输出带一行指纹注释（mp:profile=…;h=…），方便在宿主里验证到底注入了哪一份，
 * 也让 A/B 对照可以按 hash 区分。
 */
import crypto from "node:crypto";
import { compileInject } from "../prompt-lab/select.mjs";
import { anchorText } from "./anchor.mjs";

export function buildSystem({ provider = "", model = "", anchor = false, turn = 1, compaction = 0, extra = "", adapt = true } = {}) {
  const inj = compileInject({ provider, model, adapt });
  const parts = [inj.text];
  if (anchor) parts.push(anchorText({ profileId: inj.profileId, turn, compaction }));
  if (extra) parts.push(String(extra).trim());
  const body = parts.filter(Boolean).join("\n\n---\n\n");
  const hash = crypto.createHash("sha256").update(body).digest("hex").slice(0, 12);
  const marker = "<!-- mp:profile=" + inj.profileId + (inj.adapterId ? ";adapter=" + inj.adapterId : "") + ";model=" + (model || "?") + ";h=" + hash + " -->";
  return {
    text: body + "\n\n" + marker,
    hash,
    profileId: inj.profileId,
    adapterId: inj.adapterId || null,
    matched: inj.matched,
    anchor,
    bytes: Buffer.byteLength(body + marker)
  };
}
