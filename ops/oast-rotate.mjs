/**
 * OAST token 轮换（I-7）。
 *
 * 为什么需要一层：interactsh 的 token 是**对称共享口令**，一个值存在三处
 * （服务器 systemd unit、本机 intel/oast.json、以及历史遗留的 /tmp 副本）。
 * 手改三步的失败模式是「静默失效」：nuclei 注册失败不会让扫描报错，
 * 只会让所有 OAST 模板不响，你看到的是一份「跑完了、没有盲漏洞」的报告。
 *
 * 这里的顺序是刻意的：
 *   先改服务端并重启 → **用新 token 跑自检** → 通过才写本地 → 清残留副本。
 * 反过来（先写本地）会在自检失败时把两边都留在不一致状态，还要再修一轮。
 * 自检不通过则自动回滚服务端到旧 token。
 *
 * 外部依赖全部走注入（runRemote / verify / runningCheck），
 * 这样测试不用真连 ssh 也能覆盖「成功 / 自检失败回滚 / 有任务在跑」三条路径。
 */

import crypto from "node:crypto";

/** interactsh 的 token 就是普通随机串；48 hex 与现网一致。 */
export function newToken(bytes = 24) {
  return crypto.randomBytes(bytes).toString("hex");
}

/** 远程脚本里的单引号转义：值全部当字面量，不做 shell 展开。 */
function shq(v) {
  return "'" + String(v).replace(/'/g, "'\\''") + "'";
}

export function buildRotatePlan({ ssh = "", key = "", unit = "", server = "", token = "" } = {}) {
  const missing = [];
  if (!ssh) missing.push("ssh（user@host）");
  if (!unit) missing.push("unit（远端 systemd 单元路径）");
  if (!server) missing.push("server（OAST 地址）");
  if (!token) missing.push("token（新值）");
  if (missing.length) {
    return {
      ok: false,
      reason: "incomplete",
      missing,
      note: "缺配置。先 mp intel oast set --ssh yhr@<host> --key ~/.ssh/x.pem --unit /etc/systemd/system/interactsh.service",
    };
  }
  return {
    ok: true,
    ssh,
    key,
    unit,
    server,
    steps: [
      "读远端 unit 里的旧 token（留作回滚）",
      "把 unit 里的 -t 换成新值",
      "daemon-reload + restart interactsh",
      "用新 token 跑 scripts/oast-selftest.mjs（必须 5/5）",
      "通过 → 写本机 intel/oast.json；失败 → 用旧 token 回滚并重启",
      "清远端 /tmp/oast-token.txt 残留副本",
    ],
  };
}

/** 换 token 并重启。echo 出旧值，供回滚使用。 */
export function stageScript({ unit, token }) {
  return [
    "set -e",
    "UNIT=" + shq(unit),
    "NEW=" + shq(token),
    'OLD=$(sudo grep -o -- "-t [A-Za-z0-9_-]*" "$UNIT" | head -1 | cut -d" " -f2)',
    'if [ -z "$OLD" ]; then echo "NO_OLD_TOKEN"; exit 3; fi',
    'echo "OLD_TOKEN=$OLD"',
    'sudo sed -i "s|-t $OLD|-t $NEW|" "$UNIT"',
    "sudo systemctl daemon-reload",
    "sudo systemctl restart interactsh",
    "sleep 3",
    'ACTIVE=$(systemctl is-active interactsh || true)',
    'echo "ACTIVE=$ACTIVE"',
    '[ "$ACTIVE" = "active" ]',
  ].join("\n");
}

/** 回滚：把 unit 改回旧值并重启。 */
export function rollbackScript({ unit, oldToken }) {
  return [
    "set -e",
    "UNIT=" + shq(unit),
    "OLD=" + shq(oldToken),
    'CUR=$(sudo grep -o -- "-t [A-Za-z0-9_-]*" "$UNIT" | head -1 | cut -d" " -f2)',
    'sudo sed -i "s|-t $CUR|-t $OLD|" "$UNIT"',
    "sudo systemctl daemon-reload",
    "sudo systemctl restart interactsh",
    "sleep 3",
    'echo "ACTIVE=$(systemctl is-active interactsh || true)"',
  ].join("\n");
}

export function cleanupScript() {
  return 'sudo rm -f /tmp/oast-token.txt; echo "CLEANED=1"';
}

/**
 * 执行轮换。
 * @param {object} o
 * @param {(script:string)=>{ok:boolean,stdout:string,stderr:string,code:number}} o.runRemote
 * @param {(server:string,token:string)=>{ok:boolean,output:string}} o.verify
 * @param {()=>Promise<{running:number}>} [o.runningCheck]
 * @param {(o:{server:string,token:string})=>void} [o.persist]
 */
export async function rotateOastToken(o = {}) {
  const token = o.token || newToken();
  const plan = buildRotatePlan({ ssh: o.ssh, key: o.key, unit: o.unit, server: o.server, token });
  if (!plan.ok) return plan;
  if (o.dryRun) return { ok: true, dryRun: true, plan, token };

  const runRemote = o.runRemote;
  const verify = o.verify;
  if (typeof runRemote !== "function" || typeof verify !== "function") {
    return { ok: false, reason: "no-runner", note: "内部错误：缺少 runRemote / verify" };
  }

  // 1) 别在扫描进行中轮换：重启会清空在途注册，正在跑的 OAST 全部落空
  if (typeof o.runningCheck === "function") {
    try {
      const st = await o.runningCheck();
      if (st && st.running > 0 && !o.force) {
        return {
          ok: false,
          reason: "jobs-running",
          running: st.running,
          note: "有 " + st.running + " 个任务在跑；重启会清空在途注册。等它结束或加 --force",
        };
      }
    } catch {
      /* 查不到就当没有（控制台没起时无法查） */
    }
  }

  // 2) 改服务端
  const staged = runRemote(stageScript({ unit: plan.unit, token }));
  if (!staged.ok) {
    return { ok: false, reason: "remote-failed", stage: "set-token", stderr: String(staged.stderr || "").slice(0, 800), code: staged.code };
  }
  const m = /OLD_TOKEN=([A-Za-z0-9_-]+)/.exec(String(staged.stdout || ""));
  const oldToken = m ? m[1] : "";

  // 3) 自检：这才是判据。注册不通时任何扫描的「未发现」都不可信
  const v = verify(plan.server, token);
  if (v.ok) {
    if (typeof o.persist === "function") o.persist({ server: plan.server, token });
    const cleaned = runRemote(cleanupScript());
    return {
      ok: true,
      token,
      oldTokenMasked: oldToken ? oldToken.slice(0, 4) + "…" : "",
      verified: true,
      cleaned: cleaned.ok,
    };
  }

  // 4) 自检不过 → 回滚，别把系统留在半改状态
  let rolledBack = false;
  if (oldToken) {
    const rb = runRemote(rollbackScript({ unit: plan.unit, oldToken }));
    rolledBack = rb.ok;
  }
  return {
    ok: false,
    reason: "verify-failed",
    rolledBack,
    verifyOutput: String(v.output || "").slice(-1200),
    note: rolledBack ? "已回滚到旧 token，本机配置未改" : "回滚也失败了，需要手工把 unit 的 -t 改回旧值",
  };
}
