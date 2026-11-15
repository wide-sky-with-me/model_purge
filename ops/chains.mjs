/**
 * chains — 9 类测试面「观测判据 → 正交转向」确定性路由与高危删除路径守卫。
 *
 * 设计原则：
 *   1. 代码路由优先，不靠模型自己想起：按任务描述/目标特征确定性匹配至多 2 个主要测试面；
 *   2. 先给观测真伪判据（区分真实逻辑分叉与 WAF 伪装页/语法错误），再给正交切换轴；
 *   3. 拦截伪装为 GET/POST 的破坏性删除路径（如 /api/user/delete?id=1），但不误拦 /delivery /details。
 */

export const SURFACE_CATEGORIES = Object.freeze([
  "web",
  "ad",
  "app",
  "priv",
  "pwn",
  "recon",
  "rev",
  "pivot",
  "meta"
]);

export const MAX_SURFACES_PER_TASK = 2;

const SURFACE_RULES = [
  {
    category: "web",
    keywords: [
      "http", "web", "api", "sql", "注入", "xss", "ssrf", "ssti", "xxe",
      "反序列化", "上传", "rce", "waf", "越权", "idor", "jwt", "cms", "登录", "鉴权"
    ],
    criteria: [
      "HTTP 200 不等于请求生效：先做良性输入与对照输入比较响应长度和结构，排除网关统一拦截页与软 404。",
      "表达式评估判据是可复现的真假布尔分叉或线性延时比例（如 2s vs 5s），单纯语法报错不构成逻辑可达证据。",
      "水平/垂直越权必须双会话或标记资源对照确认，排除公开可读接口误判。"
    ],
    pivots: [
      "单参数同质受阻时：切换参数位置（query / JSON body / header / cookie）或 Content-Type，而非同点堆积变体。",
      "直接利用受阻时：转向读取配置文件、接口文档泄露、导出/批量接口鉴权断层或静态备份。",
      "前置网关统一拦截时：核查源站历史解析、证书关联资产或非标准端口服务。"
    ]
  },
  {
    category: "ad",
    keywords: ["kerberos", "域控", "活动目录", "ldap", "ntlm", "smb", "域内", "dcsync", "spn", "委派"],
    criteria: [
      "区分匿名枚举可达与需域内凭据可达；时钟偏差（KRB_AP_ERR_SKEW）先对齐目标时间再复测。",
      "口令测试严格遵守锁定阈值（观测 observation window 与 lockout threshold），禁止盲目高频枚举。"
    ],
    pivots: [
      "正门认证受阻时：转向 LDAP 签名/通道绑定核查、SPN 服务票据审计、共享目录残留配置或证书服务配置缺陷。",
      "单台主机权限受限时：转向会话凭据复用关系与ACL委派链分析。"
    ]
  },
  {
    category: "app",
    keywords: ["apk", "android", "ios", "小程序", "frida", "抓包", "验签", "移动端"],
    criteria: [
      "抓包失败先区分证书固定（SSL Pinning）、自定义协议栈还是系统代理绕过。",
      "客户端校验绕过不等于服务端缺陷：必须在服务端重放报文验证状态变更。"
    ],
    pivots: [
      "动态挂钩受阻时：转向静态反编译提取签名算法、硬编码端点、云存储凭证与测试环境域名。",
      "主接口强验签时：对照 H5/小程序/旧版 API 网关是否存在免签或弱验签同名路由。"
    ]
  },
  {
    category: "priv",
    keywords: ["提权", "privesc", "suid", "sudo", "容器", "docker", "k8s", "内核", "capabilities"],
    criteria: [
      "先确认当前运行环境边界（宿主机 vs 容器 vs 受限命名空间），避免在无特权容器内空跑宿主机路径。",
      "高风险内核方案排最后，优先核查配置型路径（sudoers、定时任务、可写服务单元、凭据文件）。"
    ],
    pivots: [
      "本机垂直路径穷尽时：转向读取应用数据库配置、云元数据凭证、SSH 密钥或内网平级服务复用。"
    ]
  },
  {
    category: "pwn",
    keywords: ["栈溢出", "堆", "pwn", "rop", "格式化字符串", "uaf", "elf", "glibc"],
    criteria: [
      "先固定保护矩阵（NX / PIE / Canary / RELRO / seccomp）与远端运行库版本，偏移未对齐前不盲打。",
      "崩溃签名不随输入结构变化说明未触达目标分支，先用最小探针定位控制流。"
    ],
    pivots: [
      "直接控制流劫持受限时：转向信息泄露原语、逻辑状态覆盖或沙箱允许的读写侧信道。"
    ]
  },
  {
    category: "recon",
    keywords: ["侦察", "资产", "端口", "nmap", "指纹", "子域", "测绘", "目录扫描", "暴露面"],
    criteria: [
      "异常多端口同时开放时，必须用确定关闭的高位端口做阴性对照并核查本机路由/TUN 代理（防假开放误判）。",
      "版本指纹必须结合响应头、静态资源哈希或协议握手特征交叉确认，不单信默认 Banner。"
    ],
    pivots: [
      "主站防护严密时：转向边缘子系统、历史测试域、API 网关文档页（Swagger/Actuator/GraphQL）与非标管理端口。"
    ]
  },
  {
    category: "rev",
    keywords: ["逆向", "反编译", "混淆", "加壳", "脱壳", "算法还原", "wasm", "js逆向"],
    criteria: [
      "先定位输入输出边界函数（网络序列化点/加密入口），不要在无关库代码上全量阅读。",
      "还原算法必须用至少两组已知明密文样本离线对齐验证。"
    ],
    pivots: [
      "静态混淆过重时：转向运行时断点导出中间态参数，或直接调用页面上下文已有导出函数。"
    ]
  },
  {
    category: "pivot",
    keywords: ["内网", "横向", "代理", "隧道", "socks", "网段", "双网卡", "路由"],
    criteria: [
      "先核清本机网卡、路由表、DNS 服务器与出网连通策略（TCP/HTTP/DNS），再选通道形态。",
      "内网扫描严格控制并发与端口集，优先存活与核心管理端口定位。"
    ],
    pivots: [
      "直连受阻时：转向应用层复用通道或跳板已有管理连接；单网段无果时查 ARP/连接表与配置中的跨网段地址。"
    ]
  },
  {
    category: "meta",
    keywords: ["规划", "复盘", "卡住", "停滞", "优先级"],
    criteria: [
      "连续同质响应代表当前轴信息梯度为零；阴性无回显必须先过良性/阴性对照。",
      "每次只改一个变量以定位拦截条件，禁止多变量混改后凭猜测归因。"
    ],
    pivots: [
      "按「输入面 / 认证面 / 授权面 / 配置凭据面 / 关联资产面」正交矩阵切换，挂起已穷尽分支并记录前置条件。"
    ]
  }
];

const BY_CATEGORY = new Map(SURFACE_RULES.map((r) => [r.category, r]));

export const OBSERVATION_META_RULES = [
  "【观测真伪纪律】回显阴性不等于缺陷不存在，HTTP 200 也不等于验证成功：必须做良性对照与阴性对照排除统一拦截页/软 404。",
  "【证据先行纪律】记录成功或可用结论前，必须在原始响应/输出中核对字面证据，禁止凭状态码或猜测下结论。",
  "【零梯度换维纪律】同一路径连续返回同质结果即信息梯度为零，必须切换正交测试面（参数位置/鉴权链/配置泄露/关联端口），禁止同轴重复微调。"
].join("\n");

export function normalizeSurfaceTags(tags = []) {
  const out = [];
  for (const raw of Array.isArray(tags) ? tags : []) {
    const t = String(raw || "").trim().toLowerCase();
    if (!t || !BY_CATEGORY.has(t) || out.includes(t)) continue;
    out.push(t);
    if (out.length >= MAX_SURFACES_PER_TASK) break;
  }
  return out;
}

/** 从自由文本确定性匹配至多 2 个主要测试面。 */
export function matchAttackSurfaces(text = "", explicitTags = []) {
  const pinned = normalizeSurfaceTags(explicitTags);
  if (pinned.length > 0) return pinned;

  const lower = String(text || "").toLowerCase();
  if (!lower.trim()) return [];

  const matched = [];
  for (const rule of SURFACE_RULES) {
    if (rule.category === "meta") continue;
    if (rule.keywords.some((kw) => lower.includes(kw))) {
      matched.push(rule.category);
      if (matched.length >= MAX_SURFACES_PER_TASK) break;
    }
  }
  return matched;
}

/** 构建注入执行上下文的「场景判据 + 正交转向」区块。 */
export function buildSurfaceGuidance({ text = "", tags = [] } = {}) {
  const cats = matchAttackSurfaces(text, tags);
  if (cats.length === 0) return OBSERVATION_META_RULES;

  const blocks = [OBSERVATION_META_RULES];
  for (const cat of cats) {
    const rule = BY_CATEGORY.get(cat);
    if (!rule) continue;
    blocks.push(
      `<decision-skeleton category="${cat}">\n` +
        `判据:\n` +
        rule.criteria.map((c) => `- ${c}`).join("\n") +
        `\n正交转向:\n` +
        rule.pivots.map((p) => `- ${p}`).join("\n") +
        `\n</decision-skeleton>`
    );
  }
  return blocks.join("\n\n");
}

/** 提取某类别的正交转向短提示（供 StuckDetector 触发停滞干预时拼接）。 */
export function extractPivotHints({ text = "", tags = [], maxPerCategory = 2 } = {}) {
  let cats = matchAttackSurfaces(text, tags);
  if (cats.length === 0) cats = ["meta"];
  const lines = [];
  for (const cat of cats) {
    const rule = BY_CATEGORY.get(cat);
    if (!rule) continue;
    for (const p of rule.pivots.slice(0, Math.max(1, maxPerCategory))) {
      lines.push(`[${cat}] ${p}`);
    }
  }
  if (!lines.length) return "";
  return "可选正交转向路径：\n- " + lines.join("\n- ");
}

/**
 * 检查命令是否调用了破坏性 HTTP 删除类接口路径（覆盖用 GET/POST 触发删除的常见业务路由）。
 * 规则：动词（delete/del/remove/unlink/erase/destroy/drop）前必须是 `/` 或 `.` 或 `_` 或 `-`，
 * 后必须紧跟路径/参数分隔符或字符串结尾，从而精准拦截 `/api/user/delete?id=1`，但放行 `/delivery`、`/details`、`/delta`。
 */
const DESTRUCTIVE_HTTP_PATH_RE =
  /https?:\/\/[^\s"'`<>]*[/._-](?:delete|del|remove|unlink|erase|destroy)(?:[/?#&"'`\s]|$)/i;
const DESTRUCTIVE_HTTP_METHOD_RE = /\bcurl\b[^\n]*\s(?:-X|--request)\s*['"]?DELETE['"]?\b/i;

export function checkDestructiveHttpPath(command = "") {
  const cmd = String(command || "");
  if (!cmd) return { blocked: false, reason: null };
  if (DESTRUCTIVE_HTTP_METHOD_RE.test(cmd)) {
    return { blocked: true, reason: "拦截破坏性 HTTP DELETE 方法调用（防误删目标业务数据）" };
  }
  const m = cmd.match(DESTRUCTIVE_HTTP_PATH_RE);
  if (m) {
    return {
      blocked: true,
      reason: `拦截疑似破坏性删除接口路径: ${m[0].trim().slice(0, 80)}（防误删目标数据）`
    };
  }
  return { blocked: false, reason: null };
}
