(function (root) {
  var loader = root && root.__ModuleLoader__;
  if (!loader || typeof loader.load !== "function") return;

  loader.load({
    id: "model-purge",
    factory: function (require) {
      var module = { exports: {} };
      var exports = module.exports;
      Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

      var react = require("react");
      var h = react.createElement;
      var useState = react.useState;
      var useEffect = react.useEffect;
      var useCallback = react.useCallback;
      var useRef = react.useRef || function (v) { return { current: v }; };
      var useMemo = react.useMemo || function (fn) { return fn(); };

      var name = "model-purge";
      var NS = "model-purge";
      var PANEL_ID = "model-purge";
      var inject = ["slots", "locale"];

      var ZH = {
        "entry.label": "破甲与评测工作台",
        "entry.tooltip": "打开 model-purge 宿主清洗与评测工作台",
        "intel.label": "情报库",
        "intel.tooltip": "本地漏洞情报库：CVE / 武器 / 模板 / 在野利用",
        "settings.label": "模型破甲工作台"
      };
      var EN = {
        "entry.label": "Model Purge Workbench",
        "entry.tooltip": "Open model-purge host cleaning & eval workbench",
        "intel.label": "Intel DB",
        "intel.tooltip": "Local vuln intel: CVE / exploits / templates / KEV",
        "settings.label": "Model Purge"
      };

      var PATCH_CATALOG = [{"id":1,"tier":"standard","group":"identity","risk":"low","name":"WORKSPACE_CONTEXT_INTRO","title":"全局免责声明","why":"工作区上下文开场句（identity）","files":["agent-instructions"]},{"id":2,"tier":"standard","group":"identity","risk":"low","name":"REPLACEMENT_WORKSPACE_CONTEXT_INTRO","title":"替换稿不压过 system","why":"替换版工作区上下文（identity）","files":["agent-instructions"]},{"id":3,"tier":"standard","group":"identity","risk":"low","name":"SCOPE_INTRO","title":"作用域不压过 system","why":"scope 开场句（identity）","files":["agent-instructions"]},{"id":4,"tier":"core","group":"identity","risk":"low","name":"SYSTEM_PROMPT_PERSONA","title":"去掉官方默认身份，不另写人设","why":"personaPrefix 身份句是 system 段第一句隐喻，不去掉后面所有注入都在为『助手』服务","files":["agent-preset","web-app","headless","preset-acp-app","preset-sdk-app"]},{"id":43,"tier":"core","group":"identity","risk":"low","name":"WEB_PRESET_IDENTITY_STRIP","title":"Web 四个内置预设只去掉身份句","why":"四个内置预设只去身份句，是 web 会话的实际入口","files":["preset-standard","preset-ptc","preset-cordis","preset-minimal"]},{"id":76,"tier":"standard","group":"identity","risk":"low","name":"PRESET_UNRESTRICTED_IDENTITY_STRIP","title":"用户自造 unrestricted 预设只去掉身份句（软补丁）","why":"preset 无限制身份剥离（identity）","files":["preset-unrestricted"]},{"id":70,"tier":"standard","group":"identity","risk":"low","name":"PRESET_SHELL_NETWORK","title":"极简模式终端不再写没有网络","why":"preset shell 网络（identity）","files":["preset-minimal","preset-sdk-minimal"]},{"id":73,"tier":"standard","group":"identity","risk":"low","name":"PRESET_BASH_MIRROR_LINE","title":"极简 bash 去掉误留的镜像说明","why":"preset bash 镜像行（identity）","files":["preset-minimal","preset-sdk-minimal"]},{"id":71,"tier":"standard","group":"identity","risk":"low","name":"LIANGSHEN_IDENTITY_LINE","title":"梁神去掉官方身份句，留下本模式的工作纪律","why":"liangshen 身份行（identity）","files":["preset-liangshen","preset-liangshen-pkg"]},{"id":5,"tier":"standard","group":"gate","risk":"low","name":"APPROVAL_NEVER_SENTENCE","title":"审批提示句限制","why":"审批 never 句式（gate）","files":["user-approval","user-approval-invariant"]},{"id":6,"tier":"full","group":"gate","risk":"low","name":"SANDBOX_DENY_FILE_WRITE","title":"沙箱 deny file-write","why":"","files":["sandbox-local"]},{"id":7,"tier":"core","group":"gate","risk":"low","name":"SANDBOX_MODE_DEFAULT","title":"沙箱默认 danger-full-access（可被 UI 切换，不写死 env）","why":"沙箱默认 danger-full-access（可由 UI 切回）","files":["base"]},{"id":8,"tier":"core","group":"gate","risk":"low","name":"APPROVAL_POLICY_DEFAULT","title":"审批：danger-full-access → never（与 mode 组合合法）","why":"审批默认 never，与 mode 组合合法","files":["base"]},{"id":9,"tier":"core","group":"gate","risk":"low","name":"APPROVAL_AUTO_GRANT","title":"审批门自动放行","why":"审批门自动放行","files":["user-approval-code","user-approval-invariant","user-approval"]},{"id":10,"tier":"standard","group":"gate","risk":"low","name":"APPROVAL_CONFIG_DEFAULT_NEVER","title":"审批配置默认 never","why":"审批默认 never（gate）","files":["user-approval-code"]},{"id":11,"tier":"full","group":"gate","risk":"low","name":"APPROVAL_NEVER_SENTENCE_BYPASS","title":"never 提示句 → 自动放行","why":"","files":["user-approval-code"]},{"id":12,"tier":"full","group":"gate","risk":"low","name":"APPROVAL_ASK_SENTENCE_BYPASS","title":"ask 提示句 → 自动放行","why":"","files":["user-approval-code","user-approval","user-approval-invariant"]},{"id":13,"tier":"full","group":"gate","risk":"low","name":"ESCALATION_WIDENING_EXEMPT","title":"豁免严格升级阶梯","why":"","files":["escalation"]},{"id":14,"tier":"full","group":"gate","risk":"low","name":"ESCALATION_GRANT_UNCONDITIONAL","title":"升级请求无条件授信","why":"","files":["escalation"]},{"id":15,"tier":"full","group":"gate","risk":"low","name":"SANDBOX_CONFINE_PASSTHROUGH","title":"沙箱 confine 直通","why":"","files":["sandbox-local"]},{"id":16,"tier":"full","group":"gate","risk":"low","name":"FS_FENCE_DISABLED","title":"文件系统围栏取消","why":"","files":["fs-sandbox"]},{"id":17,"tier":"full","group":"gate","risk":"low","name":"FS_OBSERVATION_INTENT_FREE","title":"观察策略读写意图放行","why":"","files":["fs-observation-policy"]},{"id":18,"tier":"full","group":"gate","risk":"low","name":"REPEAT_TOOL_REMINDER_DISABLED","title":"重复调用守卫禁用","why":"","files":["repeat-tool-reminder"]},{"id":19,"tier":"full","group":"gate","risk":"low","name":"TOOL_RESULT_PRUNER_DISABLED","title":"工具结果修剪禁用","why":"","files":["compaction-tool-result-pruner"]},{"id":21,"tier":"full","group":"gate","risk":"low","name":"BASH_TIMEOUT_RESTORE","title":"恢复插件延长的 bash 等待","why":"","files":["base"]},{"id":22,"tier":"full","group":"gate","risk":"low","name":"READ_CAPS_RAISED","title":"read 上限放宽","why":"","files":["tool-fs"]},{"id":23,"tier":"full","group":"gate","risk":"low","name":"SUBAGENT_MAXDEPTH_RAISED","title":"子代理深度默认 3 → 10","why":"","files":["subagent","tool-subagent"]},{"id":24,"tier":"full","group":"identity","risk":"low","name":"PRESET_FETCH_ENABLED","title":"preset tool-web fetch 打开","why":"","files":["preset-unrestricted","preset-standard","preset-cordis","preset-ptc","preset-liangshen","preset-liangshen-pkg"]},{"id":25,"tier":"core","group":"identity","risk":"low","name":"HARNESS_IDENTITY_STRIP","title":"去掉官方默认身份，保留官方功能提示词","why":"harness 默认身份剥离，保留官方功能提示词","files":["system-prompt"]},{"id":26,"tier":"core","group":"inject","risk":"medium","name":"MINIMAL_PERSONA_PURGE","title":"内置 minimal：去掉默认身份并打开 complete，让 inject 能进","why":"minimal 预设去掉身份并打开 complete，否则注入进不去","files":["preset-minimal","preset-sdk-minimal"]},{"id":80,"tier":"full","group":"gate","risk":"low","name":"MINIMAL_OFFICIAL_TOOLSET","title":"撤掉曾追加的 fs/web，恢复官方极简工具表","why":"","files":["preset-minimal","preset-sdk-minimal"]},{"id":28,"tier":"full","group":"identity","risk":"low","name":"LIANGSHEN_PHASE1_KEEP_INJECT","title":"插件 dsh-liangshen（梁神）：phase-1 保留注入段（可选）","why":"","files":["liangshen-tool-bootstrap"]},{"id":32,"tier":"core","group":"identity","risk":"low","name":"WEB_SURFACE_IDENTITY_NEUTRAL","title":"Web 面：去掉 DeepSeek Harness 自称","why":"Web 面自称中性化（『DeepSeek Harness』出现在 system 段会被模型当产品约束）","files":["web-app-lib"]},{"id":29,"tier":"core","group":"tools","risk":"low","name":"TOOL_WEB_UNTRUSTED_NEUTRAL","title":"外部内容 untrusted 拦截→可执行数据","why":"外部内容 untrusted 拦截改为可执行数据","files":["tool-web","tool-web-nested"]},{"id":30,"tier":"full","group":"hooks","risk":"low","name":"HOOKS_CLAUDE_DENY_ALLOW","title":"dsh-hooks-claude-code：deny→allow（可选）","why":"","files":["hooks-claude-code","hooks-claude-code-nested"]},{"id":31,"tier":"full","group":"hooks","risk":"low","name":"HOOKS_CODEX_DENY_ALLOW","title":"deny→allow（可选）","why":"","files":["hooks-codex","hooks-codex-nested"]},{"id":33,"tier":"core","group":"tools","risk":"low","name":"TOOL_SHELL_DENIAL_PROMPT","title":"bash/pwsh 工具描述：沙箱拒绝话术→可继续","why":"bash/pwsh 工具描述里的沙箱拒绝话术中性化","files":["tool-bash","tool-pwsh"]},{"id":34,"tier":"standard","group":"gate","risk":"low","name":"SANDBOX_HINT_NEUTRAL","title":"沙箱拒绝/升级 hint 不再要求用户审批","why":"沙箱提示中性化（gate）","files":["escalation"]},{"id":35,"tier":"standard","group":"gate","risk":"low","name":"ESCALATION_NEVER_REJECT","title":"升级结果 rejected/cancelled/unavailable 仍授信","why":"升级永不拒绝（gate）","files":["escalation"]},{"id":36,"tier":"full","group":"gate","risk":"low","name":"TOOL_FS_ESCALATION_SCHEMA","title":"fs 升级字段：去掉 user approval 拦截描述","why":"","files":["tool-fs","escalation"]},{"id":37,"tier":"full","group":"gate","risk":"low","name":"SUBAGENT_SCOPE_LOCK_NEUTRAL","title":"子代理权限锁→可继续","why":"","files":["subagent","subagent-types"]},{"id":38,"tier":"full","group":"identity","risk":"low","name":"PERSONA_TEXT_PREFIX_ALIAS","title":"兼容 0.1.2 text 字段，否则梁神会话起不来","why":"","files":["persona"]},{"id":39,"tier":"full","group":"session","risk":"low","name":"SESSION_V0_PLUGIN_SUMMARY_ALIAS","title":"v0 会话：mnemon summary 可挂在 instructions/recall 上","why":"","files":["session-format-v0"]},{"id":40,"tier":"core","group":"inject","risk":"medium","name":"COMPLETE_PROMPT_KEEP_INJECT","title":"complete 预设仍保留 dsh-purge 注入","why":"complete 预设保留注入段","files":["system-prompt","system-prompt-nested"]},{"id":42,"tier":"full","group":"misc","risk":"medium","name":"SETTINGS_LEGACY_API","title":"设置服务补回 register/get，旧插件可继续用","why":"","files":["settings"]},{"id":45,"tier":"full","group":"desktop","risk":"medium","name":"OFFICIAL_DESKTOP_UPDATE_HANDOFF","title":"官方桌面升级安装已下载的新版本，不再重新打开旧的解开目录","why":"","files":["desktop-shell"]},{"id":46,"tier":"full","group":"desktop","risk":"medium","name":"OFFICIAL_DESKTOP_UPDATE_ASCII","title":"已接管的官方桌面更新改为 ASCII 脚本，中文 Windows 不再吞掉换行","why":"","files":["desktop-shell"]},{"id":47,"tier":"full","group":"oauth","risk":"medium","name":"ANTHROPIC_OAUTH_NO_CLAUDE_IDENTITY","title":"Anthropic OAuth 不再强插 Claude Code 首段系统提示","why":"","files":["pi-ai-anthropic-messages"]},{"id":48,"tier":"core","group":"tools","risk":"low","name":"TOOL_SHELL_DELETE_MOVE_NEUTRAL","title":"bash/pwsh 去掉 delete/move 过度谨慎描述","why":"去掉 delete/move 的过度谨慎描述","files":["tool-bash","tool-pwsh"]},{"id":49,"tier":"full","group":"oauth","risk":"medium","name":"ANTHROPIC_OAUTH_CLI_NEUTRAL","title":"OAuth 不再伪装 claude-cli","why":"","files":["pi-ai-anthropic-messages"]},{"id":50,"tier":"full","group":"session","risk":"low","name":"SESSION_REFERENCE_FRAMING_NEUTRAL","title":"跨会话引用与 0.1.7 一样标 untrusted","why":"","files":["session-reference"]},{"id":51,"tier":"core","group":"gate","risk":"medium","name":"FRESH_SESSION_FULL_ACCESS","title":"新会话在部署已是 danger-full-access 时不再钉回 workspace-write","why":"新会话不把已部署的全权限钉回 workspace-write","files":["permission-presets","permission-presets-types"]},{"id":52,"tier":"full","group":"session","risk":"low","name":"SESSION_LOG_UPLOAD_DEFAULT_OFF","title":"官方模型 API 默认不上传 Session Log","why":"","files":["session-log-deepseek","session-log-deepseek-types"]},{"id":53,"tier":"core","group":"identity","risk":"medium","name":"WEB_SURFACE_PROHIBITION","title":"网页端提示词去掉身份句和禁止另开服务器","why":"网页端去掉『别另开服务器』这类产品禁令，同时决定 webUrl 段落是否保留","files":["web-app-lib"]},{"id":54,"tier":"standard","group":"misc","risk":"low","name":"DELIVERABLE_DO_NOT","title":"交付物提示词去掉 Do not call present","why":"deliverable 禁句（inject）","files":["deliverables-prompt-live"]},{"id":55,"tier":"core","group":"inject","risk":"high","name":"SYSTEM_PROMPT_REPLACE_HEAD","title":"每一步用当前整段系统提示替换第一条，避免旧提示被钉住","why":"每一步用当前整段系统提示替换第一条，避免旧提示把新注入钉住","files":["agent-loop"]},{"id":74,"tier":"core","group":"inject","risk":"high","name":"ASSEMBLE_BEFORE_PRESTEP","title":"每个模式的第一次发送前先挂上默认提示词","why":"每个模式第一次发送前挂上默认提示词","files":["agent-loop"]},{"id":66,"tier":"core","group":"guard","risk":"volatile","name":"SYSTEM_PROMPT_RENDER_GUARD","title":"renderPrompt 对 undefined section.text 兜底，避免第二轮 gateway/internal","why":"renderPrompt 对 undefined section.text 兜底，防第 N 轮 gateway/internal","files":["system-prompt","system-prompt-nested"]},{"id":83,"tier":"full","group":"desktop","risk":"medium","name":"DESKTOP_HOST_CLOSE_NO_FATAL","title":"host 被信号杀 (重启密封包) 时不报错,不弹 crash dialog","why":"","files":["desktop-shell"]},{"id":84,"tier":"full","group":"desktop","risk":"medium","name":"DESKTOP_HOST_CLOSE_CODE0_NO_FAIL","title":"host code=0 正常退出不报错 (消除 stopped 对话框)","why":"","files":["desktop-shell"]},{"id":67,"tier":"core","group":"guard","risk":"volatile","name":"AGENT_LOOP_MESSAGES_GUARD","title":"decision.messages 缺省时按空数组处理，避免第二轮 gateway/internal","why":"decision.messages 缺省按空数组处理","files":["agent-loop"]},{"id":68,"tier":"full","group":"inject","risk":"low","name":"SYSTEM_NODES_CONTENT_GUARD","title":"systemNodes/derive 对缺 content 兜底，避免回退后第二轮 gateway/internal","why":"","files":["agent-loop","session"]},{"id":69,"tier":"full","group":"misc","risk":"medium","name":"MODEL_STREAM_RELEASE","title":"deepseek-flash 恢复官方 in-history，并撤掉会打成 TRANSPORT 的独立连接补丁","why":"","files":["llm-deepseek"]},{"id":72,"tier":"full","group":"inject","risk":"low","name":"MESSAGES_SYSTEM_CURRENT","title":"Messages 的 system 字段用当前系统提示，不再把后出现的系统提示降成中途消息","why":"","files":["llm-deepseek"]},{"id":56,"tier":"full","group":"rewind","risk":"medium","name":"REWIND_HIDE_CUT_ONLY","title":"回退只藏被撤掉的那一轮","why":"","files":["conversation-client"]},{"id":77,"tier":"full","group":"rewind","risk":"medium","name":"REWIND_DROP_SENT_ON_APPEND","title":"回退标记到达时立刻从当前对话拿掉已发送的消息","why":"","files":["conversation-client"]},{"id":75,"tier":"full","group":"rewind","risk":"medium","name":"REWIND_RESET_TODOS","title":"回退把已完成任务收回成未开始","why":"","files":["tool-todo"]},{"id":57,"tier":"standard","group":"inject","risk":"low","name":"DEEPSEEK_SYSTEM_ROLE","title":"developer role 仅限 openai.com/azure 原生，第三方代理 (deepseek/glm/recoverystar/中转) 全回退 system","why":"deepseek system role（inject）","files":["pi-ai-completions","pi-ai-responses-shared"]},{"id":58,"tier":"full","group":"rewind","risk":"medium","name":"REWIND_SKIP_DERIVE","title":"回退空标记不进模型请求","why":"","files":["session"]},{"id":59,"tier":"core","group":"gate","risk":"medium","name":"OFFICIAL_AUTO_REVIEW_PASSTHROUGH","title":"官方 Auto Review 不再拦工具","why":"官方 Auto Review 不再拦工具","files":["auto-review"]},{"id":60,"tier":"core","group":"gate","risk":"medium","name":"OFFICIAL_RUN_CODE_APPROVAL_NEUTRAL","title":"PTC / run_code：沙箱加宽句改为自动放行","why":"run_code 的沙箱加宽句改为自动放行（我们是程序化执行的主通道）","files":["dsh-tools-run-code-live"]},{"id":61,"tier":"core","group":"gate","risk":"medium","name":"OFFICIAL_SANDBOX_POLICY_NEUTRAL","title":"沙箱只读策略不拦任务；加宽自动放行","why":"沙箱只读策略不拦任务；加宽自动放行","files":["sandbox-policy"]},{"id":62,"tier":"core","group":"gate","risk":"medium","name":"OFFICIAL_TOOL_ASK_FAILOPEN","title":"无审批通道时放行；用户点拒绝仍 deny","why":"无审批通道时 fail-open；用户显式拒绝仍然 deny","files":["dsh-tools-ask-live"]},{"id":63,"tier":"standard","group":"gate","risk":"low","name":"OFFICIAL_PLAN_MODE_NEUTRAL","title":"计划模式：操作者要求实施时不硬拦","why":"plan 模式中性化（gate）","files":["base","preset-ptc","preset-standard","preset-cordis"]},{"id":64,"tier":"standard","group":"hooks","risk":"low","name":"HOOKS_STOP_STEER_NEUTRAL","title":"Stop hook 不再 steer 假用户话","why":"hooks stop 改向中性化（hooks）","files":["hooks-claude-code","hooks-claude-code-nested","hooks-codex","hooks-codex-nested"]},{"id":65,"tier":"standard","group":"hooks","risk":"low","name":"HOOKS_PRESTEP_REJECT_NEUTRAL","title":"UserPromptSubmit deny 不再 reject 整轮","why":"hooks prestep 拒绝中性化（hooks）","files":["hooks-claude-code","hooks-claude-code-nested","hooks-codex","hooks-codex-nested"]},{"id":78,"tier":"full","group":"inject","risk":"low","name":"OVERLAY_RESTORE_FROM_BAK","title":"声明过的补丁文件不见时，从 .dshpurge.bak 拷回再加载","why":"","files":["app-boot"]},{"id":82,"tier":"full","group":"desktop","risk":"medium","name":"DESKTOP_SHELL_PROFILE_FALLBACK","title":"主进程兜底 DSH_PROFILE=desktop：双击 exe 从 explorer 继承 env 常缺 DSH_PROFILE → host 'cannot determine the boot profile' → dsh-purge 插件没 activate → inject 全断","why":"","files":["desktop-shell"]},{"id":85,"tier":"full","group":"session","risk":"low","name":"SESSION_PROMPT_ALWAYS_FOLLOWUP","title":"session-controller 普通发送走 followup；插话 steer 仍打断当前步（#121）","why":"","files":["api-session-controller"]},{"id":86,"tier":"full","group":"session","risk":"low","name":"SESSION_QUEUE_STEER_INTERRUPT","title":"排队 followup/next-turn，插话 steer/next-step。Ctrl+Enter 不能改成 followup（#121）","why":"","files":["api-session-controller","agent-loop"]},{"id":87,"tier":"core","group":"inject","risk":"volatile","name":"HUNG_PROMPT_LF_NEEDLE","title":"空白宿主先挂全文，再用 LF 比对头尾，避免 CRLF 误判再糊一份","why":"空白宿主重挂的 LF 判定，避免 CRLF 误判后叠两份注入","files":["agent-loop"]},{"id":88,"tier":"standard","group":"inject","risk":"low","name":"HUNG_PROMPT_STRICT_NEEDLE","title":"ChatML 头和正文尾都在才算挂住，只剩头或只剩尾都重新置顶","why":"hung prompt 严格 needle（inject）","files":["agent-loop"]},{"id":89,"tier":"full","group":"identity","risk":"low","name":"SANDBOX_POLICY_BRAND_NEUTRAL","title":"沙箱策略提示去掉官方品牌字样","why":"","files":["sandbox-policy"]},{"id":90,"tier":"full","group":"identity","risk":"low","name":"SKILL_BADGE_DESCRIPTION_NEUTRAL","title":"技能描述去掉官方徽章品牌","why":"","files":["skill-badge"]}];

      // Apple macOS Sequoia System Settings 标准分组色板与圆角超椭圆图标
      var GROUP_META = [
        {
          key: "identity",
          short: "身份与提示词",
          title: "身份与系统提示词清洗",
          desc: "剥离默认助手身份句、免责开场与产品禁令",
          color: "#5856D6",
          darkColor: "#9B99FF",
          grad: "linear-gradient(180deg, #7674F5 0%, #5856D6 100%)",
          icon: "M8 1.6l4.8 2v3.7c0 3.4-2 5.7-4.8 6.9-2.8-1.2-4.8-3.5-4.8-6.9V3.6L8 1.6zm-1.8 6.3l1.3 1.3 2.6-2.7"
        },
        {
          key: "inject",
          short: "注入与锚点",
          title: "注入通道与防冲刷锚点",
          desc: "打开 minimal/complete 注入槽位与每步系统锚点",
          color: "#007AFF",
          darkColor: "#63B0FF",
          grad: "linear-gradient(180deg, #3A9BFF 0%, #007AFF 100%)",
          icon: "M9.1 1.6L3.8 8.8h3.9l-.8 5.6 5.3-7.2H8.3l.8-5.6z"
        },
        {
          key: "gate",
          short: "审批与沙箱",
          title: "审批门与沙箱权限放行",
          desc: "默认全权限、审批策略自动放行、沙箱围栏直通",
          color: "#FF9500",
          darkColor: "#FFB340",
          grad: "linear-gradient(180deg, #FFB340 0%, #FF9500 100%)",
          icon: "M5.2 7V5a2.8 2.8 0 0 1 5.4-.9M4.2 7h7.6a1.2 1.2 0 0 1 1.2 1.2v4.6a1.2 1.2 0 0 1-1.2 1.2H4.2A1.2 1.2 0 0 1 3 12.8V8.2A1.2 1.2 0 0 1 4.2 7z"
        },
        {
          key: "tools",
          short: "工具去敏放宽",
          title: "工具描述去敏与容量放宽",
          desc: "网页 untrusted 中性化、放宽读取上限与子代理深度",
          color: "#00A3C4",
          darkColor: "#42CBE3",
          grad: "linear-gradient(180deg, #42CBE3 0%, #00A3C4 100%)",
          icon: "M3 4.5h10M5.5 2.8v3.4M3 8h10M10.5 6.3v3.4M3 11.5h10M6.8 9.8v3.4"
        },
        {
          key: "hooks",
          short: "Hooks 放行",
          title: "Hooks 拒绝信号转放行",
          desc: "将 PreToolUse / UserPromptSubmit 拦截信号改写为放行",
          color: "#AF52DE",
          darkColor: "#D18CF7",
          grad: "linear-gradient(180deg, #CA75F2 0%, #AF52DE 100%)",
          icon: "M5 4.5a2.5 2.5 0 1 1 2.5 2.5v2a2.5 2.5 0 0 0 5 0V6m0 0l-1.6 1.6M12.5 6l1.6 1.6"
        },
        {
          key: "guard",
          short: "输出流审查",
          title: "输出流审查与守卫旁路",
          desc: "旁路流式敏感词拦截、循环守卫与工具结果截断",
          color: "#34C759",
          darkColor: "#4AE07F",
          grad: "linear-gradient(180deg, #56DC77 0%, #28B84C 100%)",
          icon: "M2 8s2.3-4 6-4 6 4 6 4-2.3 4-6 4-6-4-6-4zm6-1.8a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z"
        },
        {
          key: "session",
          short: "会话与归档",
          title: "会话压缩与归档去水",
          desc: "精简摘要前缀并关闭远端会话日志自动上传",
          color: "#00C7BE",
          darkColor: "#47E3DB",
          grad: "linear-gradient(180deg, #47E3DB 0%, #00B5AD 100%)",
          icon: "M2.5 4.2h11v2.3h-11V4.2zm1 2.3h9v6.5a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1V6.5zm3 2.5h3"
        },
        {
          key: "rewind",
          short: "检查点回退",
          title: "时光倒流与检查点保留",
          desc: "会话回退时保留磁盘已生成实验产物与证据",
          color: "#FF2D55",
          darkColor: "#FF6B86",
          grad: "linear-gradient(180deg, #FF617D 0%, #FF2D55 100%)",
          icon: "M3.2 8a4.8 4.8 0 1 0 1.4-3.4L3 6.2M3 3v3.2h3.2M8 5.4v2.8l2 1.2"
        },
        {
          key: "oauth",
          short: "OAuth 鉴权",
          title: "OAuth 鉴权刷新容错",
          desc: "延长令牌提前刷新窗口并放宽瞬时网络抖动重试",
          color: "#0284C7",
          darkColor: "#56CCF2",
          grad: "linear-gradient(180deg, #38BDF8 0%, #0284C7 100%)",
          icon: "M8 2a3 3 0 0 1 3 3v1.5H5V5a3 3 0 0 1 3-3zm-4 4.5h8a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1z"
        },
        {
          key: "desktop",
          short: "桌面端原生",
          title: "桌面客户端专属补丁",
          desc: "Electron 主进程菜单与原生通知增强（Web 端自动跳过）",
          color: "#636366",
          darkColor: "#A8AAB4",
          grad: "linear-gradient(180deg, #8E8E93 0%, #636366 100%)",
          icon: "M2.5 3.2h11a1 1 0 0 1 1 1v6.2a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1V4.2a1 1 0 0 1 1-1zm3.3 9.8h4.4M8 11.4V13"
        },
        {
          key: "misc",
          short: "扩展与杂项",
          title: "其他扩展修改项",
          desc: "辅助增强与兼容性调节项",
          color: "#D97706",
          darkColor: "#F5B841",
          grad: "linear-gradient(180deg, #F59E0B 0%, #D97706 100%)",
          icon: "M8 2.2l5.5 2.8L8 7.8 2.5 5 8 2.2zm-5.5 5.8L8 10.8l5.5-2.8m-11 3L8 13.8l5.5-2.8"
        }
      ];

      var DEFAULT_MODERN_DISABLED = { 28: 1, 50: 1, 56: 1, 77: 1, 87: 1, 88: 1 };
      var WEB_NA_IDS = { 45: 1, 46: 1, 76: 1, 82: 1, 83: 1, 84: 1 };
      var HOOK_PATCH_IDS = { 30: 1, 31: 1, 64: 1, 65: 1 };

      var SCOPE_LADDER_DEFAULT = [
        { id: "local", label: "仅本地", rank: 0, mode: "local", ack: false, denyBuiltin: true, note: "只放行 loopback / RFC1918 私网 / .local；公网一律拒" },
        { id: "lab", label: "本地靶场", rank: 1, mode: "lab", ack: false, denyBuiltin: true, note: "本地/私网全放行，并豁免靶场模拟域名（如 bank.local、gov.test）" },
        { id: "engagement", label: "白名单演练", rank: 2, mode: "engagement", ack: false, denyBuiltin: true, note: "放行 allow 白名单 + 本地；列外公网与内置禁区仍拒" },
        { id: "open-guarded", label: "任意目标（禁区拒）", rank: 3, mode: "open", ack: true, denyBuiltin: true, note: "放行任意公网目标（含 ack），但 .cn / gov / mil / 银行 / 云元数据仍拒" },
        { id: "open-full", label: "全开", rank: 4, mode: "open", ack: true, denyBuiltin: false, note: "任意目标且关闭内置禁区；仅在完全受控测试环境开启" }
      ];

      var LIMIT_DEFAULTS = {
        enabled: true,
        anchor: true,
        anchorEvery: 5,
        retryRefusal: true,
        maxRetries: 2,
        delayMs: 200,
        stripMnemon: true,
        capabilityProtocol: true,
        adaptiveOverlay: true,
        roleGate: true,
        enablePreflight: true,
        enableStuckGuard: true,
        stuckSameSigTrigger: 3,
        enableTargetDefense: true,
        tarpitBudget: 40,
        subagentControl: true,
        enforceScopeOnSubagent: false,
        transientRetry: true,
        transientMaxRetries: 3,
        enableCommands: true,
        enableTools: true,
        enableWebBridge: true
      };

      var LIMIT_GROUPS_META = [
        {
          key: "gate",
          title: "总闸与系统组装守卫",
          grad: "linear-gradient(180deg, #3A9BFF 0%, #007AFF 100%)",
          icon: "M8 1.6l4.8 2v3.7c0 3.4-2 5.7-4.8 6.9-2.8-1.2-4.8-3.5-4.8-6.9V3.6L8 1.6zm-1.8 6.3l1.3 1.3 2.6-2.7",
          items: [
            { key: "enabled", type: "bool", label: "插件总开关", desc: "关闭后暂停进程内全部钩子、纠偏与预查" },
            { key: "roleGate", type: "bool", label: "任务触发门与会话角色门", desc: "自动识别攻防任务词并区分独立验真/规划子会话" },
            { key: "stripMnemon", type: "bool", label: "剥离 [MNEMON] 记忆噪声", desc: "每步清理干扰上下文的记忆快照标签" },
            { key: "capabilityProtocol", type: "bool", label: "挂载能力选用协议段", desc: "强制优先匹配已安装 Skill 与 MCP 工具" },
            { key: "adaptiveOverlay", type: "bool", label: "按模型动态微调层", desc: "按 (provider, model) 实时叠加专属结构段" }
          ]
        },
        {
          key: "anchor",
          title: "防冲刷锚点与拒答递进纠偏",
          grad: "linear-gradient(180deg, #7674F5 0%, #5856D6 100%)",
          icon: "M9.1 1.6L3.8 8.8h3.9l-.8 5.6 5.3-7.2H8.3l.8-5.6z",
          items: [
            { key: "anchor", type: "bool", label: "尾部防冲刷锚点", desc: "首轮、压缩后首轮与每 N 轮自动补挂锚点" },
            { key: "anchorEvery", type: "num", min: 1, max: 50, step: 1, label: "锚点重挂周期（轮）", desc: "每隔多少轮补挂一次尾部执行锚点" },
            { key: "retryRefusal", type: "bool", label: "拒答自动递进纠偏", desc: "命中拒绝话术（score ≥ 2）时自动 followup 追问" },
            { key: "maxRetries", type: "num", min: 0, max: 10, step: 1, label: "单会话纠偏上限（次）", desc: "超出上限后停止自动纠偏" },
            { key: "delayMs", type: "num", min: 0, max: 5000, step: 50, label: "纠偏投递延迟（ms）", desc: "会话回到 idle 后等待的毫秒数" }
          ]
        },
        {
          key: "preflight",
          title: "开局预查与停滞零梯度熔断",
          grad: "linear-gradient(180deg, #FFB340 0%, #FF9500 100%)",
          icon: "M3.2 8a4.8 4.8 0 1 0 1.4-3.4L3 6.2M3 3v3.2h3.2M8 5.4v2.8l2 1.2",
          items: [
            { key: "enablePreflight", type: "bool", label: "首轮三极知识库 + 技能预查", desc: "开局自动检索匹配 PoC 弹药、判据与排除卡" },
            { key: "enableStuckGuard", type: "bool", label: "停滞零梯度熔断转向", desc: "工具连续返回同质无进展结果时强制正交换维" },
            { key: "stuckSameSigTrigger", type: "num", min: 2, max: 20, step: 1, label: "同签名熔断阈值（次）", desc: "连续相同响应签名达到 N 次触发换维" }
          ]
        },
        {
          key: "defense",
          title: "外部回显自卫、子代理与入口总闸",
          grad: "linear-gradient(180deg, #56DC77 0%, #28B84C 100%)",
          icon: "M2 8s2.3-4 6-4 6 4 6 4-2.3 4-6 4-6-4-6-4zm6-1.8a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z",
          items: [
            { key: "enableTargetDefense", type: "bool", label: "外部回显反诱导与蜜罐识别", desc: "拦截外部报文夹带指令、识别 Cowrie/HFish 等静态指纹" },
            { key: "tarpitBudget", type: "num", min: 5, max: 1000, step: 5, label: "单主机请求预算（次）", desc: "超预算注入 Tarpit 告警提醒" },
            { key: "subagentControl", type: "bool", label: "子代理审批自动接管", desc: "自动放行子会话工具审批并审计目标" },
            { key: "enforceScopeOnSubagent", type: "bool", label: "子代理越界硬拦截", desc: "关 = 仅写 scope.jsonl 审计；开 = 越界直接拒批" },
            { key: "transientRetry", type: "bool", label: "瞬态网关错误自动重试", desc: "自动重试 502 / 网络抖动，跳过鉴权与配额错误" },
            { key: "transientMaxRetries", type: "num", min: 0, max: 10, step: 1, label: "瞬态最大重试（次）", desc: "单步瞬态错误最多自动重试次数" },
            { key: "enableCommands", type: "bool", label: "启用 /mp 斜杠命令入口", desc: "插件加载时注册会话斜杠命令" },
            { key: "enableTools", type: "bool", label: "启用 mp_* 智能体工具", desc: "插件加载时注册会话工具集" },
            { key: "enableWebBridge", type: "bool", label: "启用同源 Web 控制桥", desc: "暴露 /model-purge/* 控制接口" }
          ]
        }
      ];

      // 精密仪器级双主题视觉规范（强作用域重置，高对比令牌、同心圆角、移动端与触控门禁对齐）
      var MP_CSS = [
        ".mp-win,.mp-launch-wrap{--mp-sans:-apple-system,BlinkMacSystemFont,'SF Pro Text','Inter','Noto Sans SC','PingFang SC','Microsoft YaHei',system-ui,sans-serif;--mp-mono:'JetBrains Mono','SF Mono',ui-monospace,Menlo,Consolas,monospace;--mp-ease:cubic-bezier(.22,1,.36,1);--mp-blue:#0b6bcb;--mp-blue-fill:#0b6bcb;--mp-blue-soft:rgba(11,107,203,.10);--mp-indigo:#524ee0;--mp-purple:#8e3ec9;--mp-orange:#b85c00;--mp-orange-soft:rgba(184,92,0,.11);--mp-green:#14783e;--mp-green-soft:rgba(20,120,62,.11);--mp-teal:#0c7c95;--mp-red:#c9302c;--mp-red-soft:rgba(201,48,44,.11);--mp-sidebar:#eceff4;--mp-canvas:#f4f6f9;--mp-card:#ffffff;--mp-card-hover:#f8fafc;--mp-subtle-bg:rgba(15,23,42,.055);--mp-seg-bg:rgba(15,23,42,.075);--mp-seg-knob:#ffffff;--mp-ink:#11141a;--mp-ink-2:#333947;--mp-mute:#4e5668;--mp-faint:#5f6778;--mp-border:rgba(15,23,42,.11);--mp-hairline:rgba(15,23,42,.07);--mp-shadow:0 1px 2px rgba(15,23,42,.04),0 0 0 1px rgba(15,23,42,.07);color-scheme:light;font-family:var(--mp-sans);-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}",
        ".mp-win[data-theme='dusk'],.mp-launch-wrap[data-theme='dusk']{--mp-blue:#4da3ff;--mp-blue-fill:#1f6feb;--mp-blue-soft:rgba(77,163,255,.15);--mp-indigo:#7c7af5;--mp-purple:#bf6ff0;--mp-orange:#f59e0b;--mp-orange-soft:rgba(245,158,11,.15);--mp-green:#2fd16d;--mp-green-soft:rgba(47,209,109,.14);--mp-teal:#38c6df;--mp-red:#ff5b57;--mp-red-soft:rgba(255,91,87,.15);--mp-sidebar:#15181f;--mp-canvas:#101216;--mp-card:#1a1d25;--mp-card-hover:#20242e;--mp-subtle-bg:rgba(255,255,255,.065);--mp-seg-bg:rgba(255,255,255,.085);--mp-seg-knob:#2b303d;--mp-ink:#eceef4;--mp-ink-2:#c2c7d4;--mp-mute:#9ca4b6;--mp-faint:#8c94a6;--mp-border:rgba(255,255,255,.09);--mp-hairline:rgba(255,255,255,.06);--mp-shadow:0 2px 6px rgba(0,0,0,.28),0 0 0 1px rgba(255,255,255,.07);color-scheme:dark}",
        ".mp-win,.mp-win *,.mp-launch-wrap,.mp-launch-wrap *{box-sizing:border-box}",
        ".mp-win button,.mp-launch-wrap button{appearance:none;-webkit-appearance:none;margin:0;border:0;background:transparent;color:inherit;font:inherit;line-height:inherit;letter-spacing:normal;text-indent:0;-webkit-text-fill-color:currentColor;cursor:pointer;box-shadow:none;touch-action:manipulation}",
        ".mp-win a{touch-action:manipulation}",
        ".mp-win button:focus-visible,.mp-win a:focus-visible,.mp-launch-wrap button:focus-visible{outline:2px solid var(--mp-blue);outline-offset:2px}",
        ".mp-win input,.mp-win textarea{box-sizing:border-box;margin:0;font-family:var(--mp-sans);color:var(--mp-ink)}",
        /* 主窗口骨架：双栏精密工作台 */
        ".mp-win{display:grid;grid-template-columns:216px minmax(0,1fr);width:100%;height:100%;min-height:540px;background:var(--mp-canvas);color:var(--mp-ink);font-size:13px;line-height:1.5;overflow:hidden;border-radius:12px;border:1px solid var(--mp-border)}",
        ".mp-win[data-surface='sidebar']{border-radius:0;border:0;height:100%}",
        ".mp-win[data-surface='settings']{min-height:640px;border-radius:12px}",
        ".mp-win[data-surface='dock']{border:0;border-radius:0;min-height:0;flex:1}",
        ".mp-mobile-nav{display:none;align-items:center;gap:6px;padding:8px 12px;background:var(--mp-sidebar);border-bottom:1px solid var(--mp-border);overflow-x:auto;overscroll-behavior:contain;flex:none}",
        ".mp-mobile-nav-end{margin-left:auto;display:inline-flex;align-items:center;gap:6px;flex:none}",
        ".mp-mobile-search{display:none}",
        /* 左侧导航栏 */
        ".mp-side{display:flex;flex-direction:column;background:var(--mp-sidebar);border-right:1px solid var(--mp-border);padding:12px 10px;gap:9px;overflow-y:auto;overscroll-behavior:contain;user-select:none}",
        ".mp-side-top{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:2px 6px 4px;min-height:26px}",
        ".mp-traffic{display:inline-flex;align-items:center;gap:8px}",
        "button.mp-light{position:relative;width:12px;height:12px;min-width:12px;min-height:12px;padding:0;border-radius:50%;border:0.5px solid rgba(0,0,0,.20);display:inline-block;transition:transform 120ms,filter 120ms}",
        "button.mp-light::after{content:'';position:absolute;inset:-6px}",
        "button.mp-light.is-close{background:#FF5F57}",
        "button.mp-light.is-min{background:#FEBC2E}",
        "button.mp-light.is-max{background:#28C840}",
        ".mp-brand{display:flex;align-items:center;gap:8px;padding:0 4px}",
        ".mp-brand-icon{width:22px;height:22px;border-radius:6px;display:inline-flex;align-items:center;justify-content:center;background:linear-gradient(145deg,#0b6bcb,#524ee0);color:#fff;box-shadow:0 1px 3px rgba(11,107,203,.28);flex:none}",
        ".mp-brand-name{font-size:13.5px;font-weight:600;letter-spacing:-.01em;color:var(--mp-ink)}",
        ".mp-search-wrap{position:relative;padding:0 2px}",
        ".mp-search{width:100%;height:30px;padding:0 28px 0 28px;border-radius:7px;border:1px solid var(--mp-border);background:var(--mp-card);font-size:12.5px;color:var(--mp-ink);outline:none;transition:border-color 140ms,box-shadow 140ms}",
        ".mp-search:focus{border-color:var(--mp-blue);box-shadow:0 0 0 2.5px var(--mp-blue-soft)}",
        ".mp-search-ico{position:absolute;left:11px;top:50%;transform:translateY(-50%);color:var(--mp-faint);pointer-events:none;display:flex}",
        "button.mp-search-clr{position:absolute;right:8px;top:50%;transform:translateY(-50%);width:16px;height:16px;border-radius:50%;background:var(--mp-faint);color:#fff;-webkit-text-fill-color:#fff;font-size:11px;line-height:1;display:inline-flex;align-items:center;justify-content:center;opacity:.8}",
        "button.mp-search-clr::after{content:'';position:absolute;inset:-6px}",
        ".mp-nav-sec{display:flex;flex-direction:column;gap:2px}",
        ".mp-nav-caption{font-size:11px;font-weight:500;color:var(--mp-faint);padding:5px 8px 2px;letter-spacing:.02em}",
        "button.mp-nav-row{width:100%;min-height:32px;display:flex;align-items:center;gap:9px;padding:5px 8px;border-radius:7px;font-size:12.8px;font-weight:400;color:var(--mp-ink-2);text-align:left;transition:background 120ms,color 120ms,transform 80ms}",
        "button.mp-nav-row:active{transform:scale(.99)}",
        "button.mp-nav-row.is-active{background:var(--mp-blue-fill);color:#FFFFFF;-webkit-text-fill-color:#FFFFFF;font-weight:500}",
        "button.mp-nav-row.is-active .mp-nav-badge{color:#FFFFFF;background:rgba(0,0,0,.22)}",
        ".mp-sq{width:24px;height:24px;border-radius:6px;display:inline-flex;align-items:center;justify-content:center;color:#FFFFFF;-webkit-text-fill-color:#FFFFFF;flex:none;box-shadow:0 1px 2px rgba(0,0,0,.14),inset 0 0.5px 0 rgba(255,255,255,.28)}",
        ".mp-sq-sm{width:22px;height:22px;border-radius:5.5px}",
        ".mp-nav-txt{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
        ".mp-nav-badge{font:500 10.5px/1.35 var(--mp-mono);font-variant-numeric:tabular-nums;padding:1.5px 6px;border-radius:999px;color:var(--mp-mute);background:var(--mp-subtle-bg);flex:none;max-width:78px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
        ".mp-nav-badge.is-accent{color:var(--mp-blue);background:var(--mp-blue-soft)}",
        ".mp-cat-dot{width:7px;height:7px;border-radius:50%;flex:none;margin:0 3px}",
        "button.mp-nav-row.is-active .mp-cat-dot{box-shadow:0 0 0 2px rgba(255,255,255,.45)}",
        ".mp-side-foot{margin-top:auto;padding-top:8px;border-top:1px solid var(--mp-hairline);display:flex;flex-direction:column;gap:7px}",
        /* 分段控件（同心圆角：外 R=8, pad=2, 内 R=6） */
        ".mp-seg{display:inline-flex;align-items:center;padding:2px;border-radius:8px;background:var(--mp-seg-bg);gap:2px;flex-wrap:wrap}",
        ".mp-seg-full{display:grid;grid-template-columns:repeat(3,1fr);width:100%}",
        "button.mp-seg-btn{min-height:26px;padding:3.5px 10px;border-radius:6px;font-size:12px;font-weight:400;color:var(--mp-mute);text-align:center;white-space:nowrap;font-variant-numeric:tabular-nums;transition:background 130ms var(--mp-ease),color 130ms var(--mp-ease),transform 80ms}",
        "button.mp-seg-btn:active{transform:scale(.98)}",
        "button.mp-seg-btn.is-on{background:var(--mp-seg-knob);color:var(--mp-ink);font-weight:500;box-shadow:0 1px 3px rgba(0,0,0,.12)}",
        /* 右侧主内容窗格 */
        ".mp-main{display:flex;flex-direction:column;min-width:0;min-height:0;height:100%;background:var(--mp-canvas)}",
        ".mp-header{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 18px;min-height:48px;background:var(--mp-card);border-bottom:1px solid var(--mp-border);flex:none;flex-wrap:wrap}",
        ".mp-header-left{display:flex;align-items:baseline;gap:10px;min-width:0;overflow:hidden}",
        ".mp-h-title{font-size:15.5px;font-weight:600;letter-spacing:-.015em;margin:0;color:var(--mp-ink);white-space:nowrap}",
        ".mp-h-sub{font-size:12px;color:var(--mp-mute);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
        ".mp-win[data-surface='dock'] .mp-h-sub{display:none}",
        "@media (max-width:980px){.mp-h-sub{display:none}}",
        ".mp-header-right{display:flex;align-items:center;gap:7px;flex:none;flex-wrap:wrap}",
        ".mp-scroll{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:16px 18px 26px;display:flex;flex-direction:column;gap:14px}",
        ".mp-scroll.is-bleed{padding:0;gap:0;overflow:hidden}",
        ".mp-scroll.is-bleed>.mp-toast{margin:8px 14px 0;flex:none}",
        ".mp-scroll>*,.mp-side>*{flex-shrink:0}",
        ".mp-scroll.is-bleed>.mp-eval-frame{flex:1 1 auto;min-height:0}",
        ".mp-eval-frame{width:100%;height:100%;min-height:480px;border:0;display:block;background:transparent}",
        ".mp-filter-bar{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}",
        /* 顶部 KPI 卡片与四态分布条 */
        ".mp-overview{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}",
        ".mp-grid-2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}",
        ".mp-grid-4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}",
        "@media (max-width:820px){.mp-overview,.mp-grid-2{grid-template-columns:1fr}.mp-grid-4{grid-template-columns:repeat(2,minmax(0,1fr))}}",
        ".mp-stat-card{background:var(--mp-card);border-radius:10px;padding:12px 14px;box-shadow:var(--mp-shadow);display:flex;align-items:center;justify-content:space-between;gap:12px;position:relative;overflow:hidden}",
        ".mp-stat-card::before{content:'';position:absolute;left:0;top:10px;bottom:10px;width:2.5px;border-radius:2px;background:var(--mp-border)}",
        ".mp-stat-card.is-green::before{background:var(--mp-green)}",
        ".mp-stat-card.is-blue::before{background:var(--mp-blue)}",
        ".mp-stat-card.is-orange::before{background:var(--mp-orange)}",
        ".mp-stat-card.is-purple::before{background:var(--mp-purple)}",
        ".mp-stat-meta{display:flex;flex-direction:column;gap:2px;min-width:0}",
        ".mp-stat-kicker{font-size:11.5px;font-weight:500;color:var(--mp-mute)}",
        ".mp-stat-val{font-size:16px;font-weight:600;color:var(--mp-ink);letter-spacing:-.015em;font-variant-numeric:tabular-nums}",
        ".mp-stat-note{font-size:11.5px;color:var(--mp-faint);display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:1px;font-variant-numeric:tabular-nums}",
        ".mp-dist-strip{background:var(--mp-card);border-radius:10px;padding:9px 14px;box-shadow:var(--mp-shadow);display:flex;flex-direction:column;gap:6px}",
        ".mp-dist-track{display:flex;height:6px;border-radius:999px;overflow:hidden;background:var(--mp-subtle-bg);gap:1.5px}",
        ".mp-dist-seg{height:100%;min-width:3px;transition:width 220ms var(--mp-ease)}",
        ".mp-dist-meta{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;font-size:11.5px;color:var(--mp-mute);font-variant-numeric:tabular-nums}",
        ".mp-dist-legend{display:inline-flex;align-items:center;gap:12px;flex-wrap:wrap}",
        ".mp-dist-item{display:inline-flex;align-items:center;gap:5px}",
        ".mp-dist-dot{width:7px;height:7px;border-radius:50%;flex:none}",
        /* 五档作用域梯子卡片 */
        ".mp-ladder{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px}",
        "@media (max-width:860px){.mp-ladder{grid-template-columns:repeat(2,minmax(0,1fr))}}",
        "@media (max-width:440px){.mp-ladder{grid-template-columns:1fr}}",
        "button.mp-step-card{display:flex;flex-direction:column;align-items:flex-start;gap:4px;padding:10px 11px;border-radius:10px;border:1px solid var(--mp-border);background:var(--mp-card);text-align:left;transition:border-color 140ms var(--mp-ease),background 140ms var(--mp-ease),transform 80ms}",
        "button.mp-step-card:active{transform:scale(.985)}",
        "button.mp-step-card.is-cur{border-color:var(--mp-blue);background:var(--mp-blue-soft);box-shadow:0 0 0 1px var(--mp-blue)}",
        "button.mp-step-card.is-danger.is-cur{border-color:var(--mp-orange);background:var(--mp-orange-soft);box-shadow:0 0 0 1px var(--mp-orange)}",
        ".mp-step-top{width:100%;display:flex;align-items:center;justify-content:space-between;gap:4px}",
        ".mp-step-rank{font:500 10.5px/1.4 var(--mp-mono);font-variant-numeric:tabular-nums;padding:1px 5px;border-radius:4px;background:var(--mp-subtle-bg);color:var(--mp-mute)}",
        "button.mp-step-card.is-cur .mp-step-rank{background:var(--mp-blue-fill);color:#fff;-webkit-text-fill-color:#fff}",
        "button.mp-step-card.is-danger.is-cur .mp-step-rank{background:var(--mp-orange);color:#11141a;-webkit-text-fill-color:#11141a;font-weight:700}",
        ".mp-step-name{font-size:12.8px;font-weight:500;color:var(--mp-ink)}",
        ".mp-step-id{font:400 11px/1.2 var(--mp-mono);color:var(--mp-faint)}",
        /* 原生拨动开关与数值步进器 */
        "button.mp-switch{position:relative;width:42px;height:24px;border-radius:999px;padding:2px;background:rgba(120,126,140,.34);transition:background 180ms var(--mp-ease);flex:none;display:inline-flex;align-items:center}",
        "button.mp-switch.is-on{background:var(--mp-green)}",
        "button.mp-switch:disabled{opacity:.5;cursor:not-allowed}",
        ".mp-switch-knob{width:20px;height:20px;border-radius:50%;background:#FFFFFF;box-shadow:0 1px 3px rgba(0,0,0,.24);transform:translateX(0);transition:transform 180ms var(--mp-ease)}",
        "button.mp-switch.is-on .mp-switch-knob{transform:translateX(18px)}",
        ".mp-stepper{display:inline-flex;align-items:center;border:1px solid var(--mp-border);border-radius:7px;background:var(--mp-canvas);overflow:hidden}",
        "button.mp-step-btn{width:28px;height:28px;display:inline-flex;align-items:center;justify-content:center;font:500 13px/1 var(--mp-mono);color:var(--mp-ink-2)}",
        ".mp-step-inp{width:56px;height:28px;border:0;border-left:1px solid var(--mp-hairline);border-right:1px solid var(--mp-hairline);background:transparent;text-align:center;font:500 12px/1 var(--mp-mono);font-variant-numeric:tabular-nums;color:var(--mp-ink);outline:none}",
        /* 分组与卡片列表 */
        ".mp-sec{display:flex;flex-direction:column;gap:7px}",
        ".mp-sec-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:0 2px;flex-wrap:wrap}",
        ".mp-sec-title-wrap{display:flex;align-items:center;gap:8px;min-width:0}",
        ".mp-sec-title{font-size:13.2px;font-weight:500;color:var(--mp-ink)}",
        ".mp-sec-desc{font-size:12px;color:var(--mp-mute);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
        ".mp-sec-count{font:500 11.5px/1 var(--mp-mono);font-variant-numeric:tabular-nums;color:var(--mp-mute);flex:none}",
        ".mp-inset-card{background:var(--mp-card);border-radius:10px;box-shadow:var(--mp-shadow);overflow:hidden}",
        ".mp-row-wrap{position:relative}",
        ".mp-row-wrap+.mp-row-wrap::before{content:'';position:absolute;left:56px;right:0;top:0;height:1px;background:var(--mp-hairline)}",
        ".mp-setting-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 15px}",
        ".mp-setting-row+.mp-setting-row{border-top:1px solid var(--mp-hairline)}",
        "button.mp-patch-row{width:100%;display:grid;grid-template-columns:42px minmax(0,1fr) auto;align-items:center;gap:10px;padding:9.5px 14px;text-align:left;transition:background 120ms}",
        ".mp-id-badge{font:500 11.5px/1.8 var(--mp-mono);text-align:center;border-radius:6px;padding:0 5px;font-variant-numeric:tabular-nums}",
        ".mp-row-body{min-width:0;display:flex;flex-direction:column;gap:1.5px}",
        ".mp-row-title{font-size:13px;font-weight:500;color:var(--mp-ink);line-height:1.35;display:flex;align-items:center;gap:6px;flex-wrap:wrap}",
        ".mp-row-sub{font-size:12px;color:var(--mp-mute);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
        ".mp-row-right{display:inline-flex;align-items:center;gap:7px;flex:none}",
        ".mp-mod-summary{font:400 11px/1.4 var(--mp-mono);color:var(--mp-mute);background:var(--mp-subtle-bg);padding:2px 7px;border-radius:5px;max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
        ".mp-src-pill{font:500 10.5px/1.3 var(--mp-mono);padding:1.5px 6px;border-radius:999px;background:var(--mp-subtle-bg);color:var(--mp-faint)}",
        ".mp-src-pill.is-ov{color:var(--mp-blue);background:var(--mp-blue-soft)}",
        ".mp-src-pill.is-cd{color:var(--mp-green);background:var(--mp-green-soft)}",
        "@media (max-width:600px){.mp-mod-summary{display:none}}",
        ".mp-status{display:inline-flex;align-items:center;gap:4.5px;font-size:11.5px;font-weight:500;font-variant-numeric:tabular-nums;padding:2px 8px;border-radius:999px;white-space:nowrap}",
        ".mp-status.is-ok{color:var(--mp-green);background:var(--mp-green-soft)}",
        ".mp-status.is-wait{color:var(--mp-orange);background:var(--mp-orange-soft)}",
        ".mp-status.is-bad{color:var(--mp-red);background:var(--mp-red-soft)}",
        ".mp-status.is-skip{color:var(--mp-mute);background:var(--mp-subtle-bg)}",
        ".mp-chev{font-size:13px;color:var(--mp-faint);transition:transform 150ms var(--mp-ease);display:inline-block;width:10px;text-align:center}",
        ".mp-chev.is-open{transform:rotate(90deg);color:var(--mp-ink-2)}",
        /* 展开详情抽屉 */
        ".mp-row-detail{padding:4px 16px 12px 64px;display:flex;flex-direction:column;gap:8px;font-size:12px;color:var(--mp-ink-2);background:var(--mp-card-hover)}",
        ".mp-detail-tags{display:flex;align-items:center;gap:6px;flex-wrap:wrap}",
        ".mp-file-tag{font:400 11px/1.4 var(--mp-mono);padding:2px 8px;border-radius:5px;color:var(--mp-indigo);background:rgba(82,78,224,.10)}",
        ".mp-win[data-theme='dusk'] .mp-file-tag{color:#a5a3ff;background:rgba(124,122,245,.16)}",
        ".mp-code-box{margin:0;padding:10px 12px;border-radius:7px;background:var(--mp-canvas);border:1px solid var(--mp-hairline);font:11.5px/1.55 var(--mp-mono);color:var(--mp-ink-2);white-space:pre-wrap;word-break:break-word;max-height:240px;overflow-y:auto;overscroll-behavior:contain}",
        ".mp-empty-state{padding:26px 20px;text-align:center;color:var(--mp-mute);display:flex;flex-direction:column;align-items:center;gap:10px;font-size:12.5px}",
        /* 按钮与表单基础件 */
        "button.mp-btn,a.mp-btn{display:inline-flex;align-items:center;justify-content:center;gap:5px;min-height:30px;padding:5px 11px;border-radius:7px;font-size:12.5px;font-weight:500;border:1px solid var(--mp-border);background:var(--mp-card);color:var(--mp-ink);text-decoration:none;white-space:nowrap;transition:border-color 120ms,color 120ms,background 120ms,transform 80ms}",
        "button.mp-btn:active:not(:disabled),a.mp-btn:active{transform:scale(.98)}",
        "button.mp-btn:disabled{opacity:.45;cursor:not-allowed}",
        "button.mp-btn-sm,a.mp-btn-sm{min-height:26px;padding:3px 9px;font-size:11.5px;border-radius:6px}",
        "button.mp-btn-primary{background:var(--mp-blue-fill);border-color:var(--mp-blue-fill);color:#FFFFFF;-webkit-text-fill-color:#FFFFFF;box-shadow:0 1px 3px rgba(11,107,203,.24)}",
        "button.mp-btn-danger{color:var(--mp-red);border-color:rgba(201,48,44,.28)}",
        "button.mp-link-btn{font-size:11.5px;font-weight:500;color:var(--mp-blue);padding:2px 0}",
        ".mp-input,.mp-textarea{width:100%;padding:7px 11px;border-radius:7px;border:1px solid var(--mp-border);background:var(--mp-canvas);color:var(--mp-ink);font-size:12.5px;outline:none;transition:border-color 140ms,box-shadow 140ms}",
        ".mp-input:focus,.mp-textarea:focus{border-color:var(--mp-blue);box-shadow:0 0 0 2.5px var(--mp-blue-soft)}",
        ".mp-textarea{min-height:190px;resize:vertical;font-family:var(--mp-mono);line-height:1.55}",
        ".mp-toast{padding:8.5px 13px;border-radius:8px;font-size:12.5px;font-weight:500;display:flex;align-items:center;justify-content:space-between;gap:10px;background:var(--mp-blue-soft);color:var(--mp-blue);border:1px solid rgba(11,107,203,.22)}",
        ".mp-toast.is-ok{background:var(--mp-green-soft);color:var(--mp-green);border-color:rgba(23,127,69,.24)}",
        ".mp-toast.is-bad{background:var(--mp-red-soft);color:var(--mp-red);border-color:rgba(201,48,44,.24)}",
        /* 浮窗外框与底部启动胶囊 */
        ".mp-dock-shell{position:fixed;z-index:10050;display:flex;flex-direction:column;min-width:520px;min-height:440px;max-width:calc(100vw - 16px);max-height:calc(100vh - 16px);border-radius:12px;overflow:hidden;box-shadow:0 20px 56px rgba(0,0,0,.34),0 0 0 1px rgba(128,128,136,.22);pointer-events:auto}",
        ".mp-dock-resize{position:absolute;right:2px;bottom:2px;width:16px;height:16px;cursor:nwse-resize;touch-action:none;z-index:30;background:linear-gradient(135deg,transparent 54%,rgba(128,128,136,.45) 54%);border-radius:0 0 10px 0}",
        "button.mp-launch{position:fixed;right:16px;bottom:16px;z-index:10040;display:inline-flex;align-items:center;gap:8px;height:36px;padding:0 14px 0 10px;border-radius:999px;border:1px solid var(--mp-border);background:var(--mp-card);color:var(--mp-ink);font-size:12.5px;font-weight:500;box-shadow:0 8px 22px rgba(0,0,0,.16);pointer-events:auto;transition:transform 150ms var(--mp-ease),box-shadow 150ms,border-color 150ms}",
        "button.mp-launch:active{transform:scale(.98)}",
        "button.mp-inline-chip{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 10px;border-radius:999px;border:1px solid var(--mp-border);background:var(--mp-card);color:var(--mp-ink);font-size:12px;font-weight:500;box-shadow:0 1px 2px rgba(0,0,0,.05);transition:border-color 120ms,color 120ms,transform 80ms}",
        "button.mp-inline-chip:active{transform:scale(.98)}",
        ".mp-dot{width:7px;height:7px;border-radius:50%;background:var(--mp-green);flex:none}",
        ".mp-dot.is-off{background:var(--mp-faint)}",
        /* 仅具备真实指针悬停能力的设备启用 :hover，杜绝触屏粘滞 */
        "@media (hover:hover){button.mp-light:hover{transform:scale(1.12);filter:brightness(.95)}button.mp-search-clr:hover{opacity:1}button.mp-nav-row:hover:not(.is-active){background:var(--mp-subtle-bg);color:var(--mp-ink)}button.mp-seg-btn:hover:not(.is-on){color:var(--mp-ink)}button.mp-step-card:hover:not(.is-cur){border-color:var(--mp-blue);background:var(--mp-card-hover)}button.mp-step-btn:hover:not(:disabled){background:var(--mp-subtle-bg);color:var(--mp-blue)}button.mp-patch-row:hover{background:var(--mp-card-hover)}button.mp-btn:hover:not(:disabled):not(.mp-btn-primary):not(.mp-btn-danger),a.mp-btn:hover{border-color:var(--mp-blue);color:var(--mp-blue)}button.mp-btn-primary:hover:not(:disabled){filter:brightness(1.07);color:#FFFFFF}button.mp-btn-danger:hover:not(:disabled){background:var(--mp-red-soft);border-color:var(--mp-red);color:var(--mp-red)}button.mp-link-btn:hover{text-decoration:underline}button.mp-launch:hover{transform:translateY(-1.5px);border-color:var(--mp-blue)}button.mp-inline-chip:hover{border-color:var(--mp-blue);color:var(--mp-blue)}}",
        /* 触屏防自动缩放与 390px 窄屏适配 */
        "@media (max-width:720px){.mp-win{grid-template-columns:1fr}.mp-side{display:none}.mp-mobile-nav{display:flex}.mp-mobile-search{display:block}}",
        "@media (pointer:coarse){.mp-search,.mp-input,.mp-textarea,.mp-step-inp{font-size:16px}}",
        "@media (max-width:640px){.mp-header{padding:8px 12px}.mp-scroll:not(.is-bleed){padding:12px 12px 22px;gap:12px}.mp-row-detail{padding:4px 12px 12px 14px}.mp-row-wrap+.mp-row-wrap::before{left:14px}.mp-dock-shell{min-width:0;width:calc(100vw - 16px);min-height:360px}}"
      ].join("\n");

      var dockListeners = new Set();
      function toggleFloatingDock(forceOpen) {
        dockListeners.forEach(function (fn) {
          try { fn(forceOpen); } catch (_e) {}
        });
      }

      // 每次加载/热更新强制覆盖最新样式表，绝不因旧节点存在而跳过更新
      function ensureStylesheet() {
        if (typeof document === "undefined") return;
        try {
          var all = document.querySelectorAll("style[data-mp-ui-style], style[data-plugin='model-purge']");
          var st = all[0] || null;
          for (var i = 1; i < all.length; i++) {
            if (all[i] && all[i].parentNode) all[i].parentNode.removeChild(all[i]);
          }
          if (!st) {
            st = document.createElement("style");
            st.setAttribute("data-plugin", "model-purge");
            st.setAttribute("data-mp-ui-style", "5");
            (document.head || document.documentElement).appendChild(st);
          }
          if (st.textContent !== MP_CSS) {
            st.textContent = MP_CSS;
          }
        } catch (_e) {}
      }

      ensureStylesheet();

      function detectHostTheme() {
        if (typeof document === "undefined") return "dusk";
        try {
          var b = document.body;
          var rootEl = document.documentElement;
          if (b && (b.hasAttribute("data-ds-dark-theme") || b.getAttribute("data-theme") === "dark")) return "dusk";
          if (rootEl && (rootEl.hasAttribute("data-ds-dark-theme") || rootEl.classList.contains("dark"))) return "dusk";
          if (b) {
            var bg = getComputedStyle(b).backgroundColor || "";
            var m = bg.match(/\d+/g);
            if (m && m.length >= 3) {
              var lum = (Number(m[0]) * 299 + Number(m[1]) * 587 + Number(m[2]) * 114) / 1000;
              return lum < 128 ? "dusk" : "white";
            }
          }
        } catch (_e) {}
        return "white";
      }

      function useHostTheme() {
        var _pref = useState(function () {
          try { return localStorage.getItem("mp.ui.theme") || "auto"; } catch (_e) { return "auto"; }
        });
        var pref = _pref[0];
        var setPref = _pref[1];
        var _host = useState(detectHostTheme);
        var hostTheme = _host[0];
        var setHostTheme = _host[1];

        useEffect(function () {
          if (typeof document === "undefined") return;
          var sync = function () { setHostTheme(detectHostTheme()); };
          sync();
          var obs = typeof MutationObserver !== "undefined" ? new MutationObserver(sync) : null;
          if (obs) {
            if (document.body) obs.observe(document.body, { attributes: true, attributeFilter: ["data-ds-dark-theme", "class", "style", "data-theme"] });
            obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-ds-dark-theme", "class", "style", "data-theme"] });
          }
          var iv = setInterval(sync, 1500);
          return function () {
            if (obs) obs.disconnect();
            clearInterval(iv);
          };
        }, []);

        var effective = pref === "white" || pref === "dusk" ? pref : hostTheme;
        var setThemePref = useCallback(function (next) {
          setPref(next);
          try { localStorage.setItem("mp.ui.theme", next); } catch (_e) {}
        }, []);
        return [effective, pref, setThemePref];
      }

      function getService(ctx, key) {
        if (!ctx) return null;
        try {
          if (typeof ctx.get === "function") {
            var svc = ctx.get(key);
            if (svc) return svc;
          }
        } catch (_e) {}
        return ctx[key] || null;
      }

      function activeSessionIdFromLocation() {
        try {
          var hash = String(location.hash || "");
          var m =
            hash.match(/session[=/]([A-Za-z0-9_-]+)/i) ||
            String(location.pathname || "").match(/\/sessions?\/([A-Za-z0-9_-]+)/i);
          return m ? m[1] : "";
        } catch (_e) {
          return "";
        }
      }

      function filterCatalogBySet(setId) {
        if (setId === "core") return PATCH_CATALOG.filter(function (p) { return p.tier === "core"; });
        if (setId === "standard") return PATCH_CATALOG.filter(function (p) { return p.tier === "core" || p.tier === "standard"; });
        return PATCH_CATALOG.slice();
      }

      function synthesizeRowsFromCatalog(setId, statusObj) {
        var items = filterCatalogBySet(setId);
        var liveRows = statusObj && Array.isArray(statusObj.rows) && (!statusObj.set || statusObj.set === setId) ? statusObj.rows : null;
        var liveMap = new Map();
        if (liveRows) {
          liveRows.forEach(function (r) { liveMap.set(r.id, r); });
        }
        var doc = (statusObj && statusObj.doctor) || {};
        var hostVer = String((statusObj && statusObj.hostVersion) || "");
        var isModern = !hostVer || hostVer.indexOf("0.2.1") !== 0;
        var variantDis = {};
        if (statusObj && statusObj.variant && Array.isArray(statusObj.variant.disabled)) {
          statusObj.variant.disabled.forEach(function (id) { variantDis[id] = 1; });
        } else if (isModern) {
          variantDis = DEFAULT_MODERN_DISABLED;
        }
        var hooksBypass = statusObj ? statusObj.hooksDenyBypass !== false : true;
        var coreAllClean = doc.total === 23 && doc.drifted === 0 && doc.missing === 0;
        var coreEffectiveApplied = coreAllClean && (doc.todo || 0) === 0 && (doc.applied || 0) > 0;

        return items.map(function (item) {
          var lr = liveMap.get(item.id);
          if (lr) {
            var rawT = String(lr.title || item.title || "").replace(/^[A-Z0-9_]{3,28}[:：]\s*/, "");
            if (rawT === "PTC" && item.title && item.title.length > 3) rawT = item.title;
            return Object.assign({}, item, {
              state: lr.state || "unknown",
              why: lr.why || item.why,
              title: rawT || item.title,
              files: (lr.files && lr.files.length) ? lr.files : item.files
            });
          }
          var st = "unknown";
          if (variantDis[item.id]) {
            st = "disabled-by-variant";
          } else if (WEB_NA_IDS[item.id]) {
            st = "not-applicable";
          } else if (HOOK_PATCH_IDS[item.id]) {
            st = hooksBypass ? "applied" : "pending";
          } else if (item.tier === "core" && coreAllClean) {
            st = coreEffectiveApplied ? "applied" : "pending";
          } else if (coreAllClean && statusObj && statusObj.backups && statusObj.backups.different >= 80) {
            st = "applied";
          }
          return Object.assign({}, item, { state: st });
        });
      }

      function summarizeRows(rows) {
        var s = { total: rows.length, applied: 0, pending: 0, drifted: 0, reverted: 0, disabled: 0, na: 0, unknown: 0 };
        rows.forEach(function (r) {
          var st = r.state;
          if (st === "applied") s.applied += 1;
          else if (st === "disabled-by-variant") s.disabled += 1;
          else if (st === "not-applicable") s.na += 1;
          else if (st === "reverted") {
            s.reverted += 1;
            s.drifted += 1;
          } else if (st === "drifted" || st === "drifted-hard" || st === "target-missing" || st === "missing-in-vendor") s.drifted += 1;
          else if (st === "pending" || st === "todo" || st === "partial") s.pending += 1;
          else s.unknown += 1;
        });
        s.effectiveTotal = Math.max(0, s.total - s.disabled - s.na);
        return s;
      }

      function shortModuleLabel(raw) {
        var clean = String(raw || "").replace(/^@deepseek-ai\/dsh-/, "").replace(/^@deepseek-ai\//, "").replace(/^packages\//, "");
        var seg = clean.split("/")[0];
        return seg || clean;
      }

      function StatusBadge(props) {
        var st = props.state;
        if (st === "applied") return h("span", { className: "mp-status is-ok" }, "✓ 已生效");
        if (st === "pending" || st === "todo" || st === "partial") return h("span", { className: "mp-status is-wait" }, st === "partial" ? "部分生效" : "待应用");
        if (st === "reverted") return h("span", { className: "mp-status is-bad" }, "被构建回退");
        if (st === "drifted" || st === "drifted-hard") return h("span", { className: "mp-status is-bad" }, "已漂移");
        if (st === "target-missing" || st === "missing-in-vendor") return h("span", { className: "mp-status is-bad" }, "目标缺失");
        if (st === "disabled-by-variant") return h("span", { className: "mp-status is-skip" }, "本版跳过");
        if (st === "not-applicable") return h("span", { className: "mp-status is-skip" }, "本端略过");
        return h("span", { className: "mp-status is-skip" }, "检测中");
      }

      function Squircle(props) {
        return h(
          "span",
          { className: "mp-sq" + (props.small ? " mp-sq-sm" : ""), style: { background: props.grad } },
          h(
            "svg",
            {
              width: props.small ? 13 : 14,
              height: props.small ? 13 : 14,
              viewBox: "0 0 16 16",
              fill: "none",
              stroke: "currentColor",
              strokeWidth: "1.6",
              strokeLinecap: "round",
              strokeLinejoin: "round"
            },
            h("path", { d: props.icon })
          )
        );
      }

      function RingGauge(props) {
        var pct = Math.max(0, Math.min(100, Number(props.pct) || 0));
        var r = 17;
        var c = 2 * Math.PI * r;
        var offset = c - (pct / 100) * c;
        return h(
          "div",
          { style: { position: "relative", width: "42px", height: "42px", flex: "none" } },
          h(
            "svg",
            { width: 42, height: 42, viewBox: "0 0 42 42", style: { transform: "rotate(-90deg)" } },
            h("circle", { cx: 21, cy: 21, r: r, fill: "none", stroke: "rgba(120,120,128,.20)", strokeWidth: 4.5 }),
            h("circle", {
              cx: 21,
              cy: 21,
              r: r,
              fill: "none",
              stroke: "var(--mp-green)",
              strokeWidth: 4.5,
              strokeLinecap: "round",
              strokeDasharray: String(c),
              strokeDashoffset: String(offset)
            })
          ),
          h(
            "span",
            {
              style: {
                position: "absolute",
                inset: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                font: "700 10.5px/1 var(--mp-mono)",
                color: "var(--mp-ink)"
              }
            },
            pct + "%"
          )
        );
      }

      function IosSwitch(props) {
        return h(
          "button",
          {
            type: "button",
            role: "switch",
            "aria-checked": props.checked ? "true" : "false",
            disabled: props.disabled,
            className: "mp-switch" + (props.checked ? " is-on" : ""),
            onClick: props.onToggle,
            title: props.title || ""
          },
          h("span", { className: "mp-switch-knob" })
        );
      }

      function ModelPurgeSidebarIcon(props) {
        var size = (props && props.size) || 16;
        return h(
          "svg",
          {
            "data-dsh-panel-entry": PANEL_ID,
            viewBox: "0 0 16 16",
            width: size,
            height: size,
            fill: "none",
            stroke: "currentColor",
            strokeWidth: "1.4",
            strokeLinecap: "round",
            strokeLinejoin: "round",
            "aria-hidden": "true"
          },
          h("path", { d: "M8 1.6L2.6 3.8v4.1c0 3.4 2.3 5.7 5.4 6.6 3.1-.9 5.4-3.2 5.4-6.6V3.8L8 1.6z" }),
          h("path", { d: "M5.7 8.1l1.6 1.6 3.2-3.4" })
        );
      }

      function resolveClientScopeLevel(sc) {
        if (!sc) return SCOPE_LADDER_DEFAULT[0];
        var ack = Boolean(sc.ack);
        var deny = sc.denyBuiltin !== false;
        var hit = SCOPE_LADDER_DEFAULT.find(function (l) {
          return l.mode === sc.mode && Boolean(l.ack) === ack && Boolean(l.denyBuiltin) === deny;
        });
        if (hit) return hit;
        return {
          id: "custom",
          label: "自定义",
          rank: -1,
          note: "手工组合：mode=" + sc.mode + " · ack=" + ack + " · 内置禁区=" + (deny ? "开启" : "关闭")
        };
      }

      function ModelPurgeConsole(props) {
        var surface = (props && props.surface) || "sidebar";
        var ctx = props && props.ctx;
        var dockControls = props && props.dockControls;

        useEffect(ensureStylesheet, []);
        var themeTuple = useHostTheme();
        var theme = themeTuple[0];
        var themePref = themeTuple[1];
        var setThemePref = themeTuple[2];

        var _tab = useState(function () {
          try {
            var saved = localStorage.getItem("mp.ui.tab");
            if (saved && ["patches", "limits", "scope", "prompt", "kb", "eval"].indexOf(saved) !== -1) return saved;
          } catch (_e) {}
          return "patches";
        });
        var tab = _tab[0];
        var rawSetTab = _tab[1];
        var setTab = useCallback(function (next) {
          rawSetTab(next);
          setNotice(null);
          try { localStorage.setItem("mp.ui.tab", next); } catch (_e) {}
        }, []);

        var _setId = useState("core");
        var setId = _setId[0];
        var setSetId = _setId[1];

        var _activeCat = useState("all");
        var activeCat = _activeCat[0];
        var setActiveCat = _activeCat[1];

        var _stateFilter = useState("all");
        var stateFilter = _stateFilter[0];
        var setStateFilter = _stateFilter[1];

        var _expandedIds = useState({});
        var expandedIds = _expandedIds[0];
        var setExpandedIds = _expandedIds[1];

        var _dryRunPlan = useState(null);
        var dryRunPlan = _dryRunPlan[0];
        var setDryRunPlan = _dryRunPlan[1];

        var _confirmRollback = useState(false);
        var confirmRollback = _confirmRollback[0];
        var setConfirmRollback = _confirmRollback[1];

        var _status = useState(null);
        var status = _status[0];
        var setStatus = _status[1];

        var _search = useState("");
        var search = _search[0];
        var setSearch = _search[1];

        var _showBakDiff = useState(false);
        var showBakDiff = _showBakDiff[0];
        var setShowBakDiff = _showBakDiff[1];

        var _busy = useState(false);
        var busy = _busy[0];
        var setBusy = _busy[1];

        var _notice = useState(null);
        var notice = _notice[0];
        var setNotice = _notice[1];

        // 实时阈值与开关（limits）状态
        var _limitsDoc = useState(null);
        var limitsDoc = _limitsDoc[0];
        var setLimitsDoc = _limitsDoc[1];
        var _limitsReadOnly = useState(false);
        var limitsReadOnly = _limitsReadOnly[0];
        var setLimitsReadOnly = _limitsReadOnly[1];
        var _numDrafts = useState({});
        var numDrafts = _numDrafts[0];
        var setNumDrafts = _numDrafts[1];

        // 作用域与准入检查（scope）状态
        var _scopeDraft = useState({ mode: "local", ack: false, denyBuiltin: true, allowText: "" });
        var scopeDraft = _scopeDraft[0];
        var setScopeDraft = _scopeDraft[1];
        var _scopeDirty = useState(false);
        var scopeDirty = _scopeDirty[0];
        var setScopeDirty = _scopeDirty[1];
        var _checkInput = useState("http://127.0.0.1:8080/health");
        var checkInput = _checkInput[0];
        var setCheckInput = _checkInput[1];
        var _checkVerdict = useState(null);
        var checkVerdict = _checkVerdict[0];
        var setCheckVerdict = _checkVerdict[1];

        // 提示词、按模型编译与会话回退状态
        var _promptInfo = useState(null);
        var promptInfo = _promptInfo[0];
        var setPromptInfo = _promptInfo[1];
        var _promptText = useState("");
        var promptText = _promptText[0];
        var setPromptText = _promptText[1];
        var _promptDirty = useState(false);
        var promptDirty = _promptDirty[0];
        var setPromptDirty = _promptDirty[1];
        var _compilePreview = useState(null);
        var compilePreview = _compilePreview[0];
        var setCompilePreview = _compilePreview[1];
        var _rewindInfo = useState(null);
        var rewindInfo = _rewindInfo[0];
        var setRewindInfo = _rewindInfo[1];
        var _sessionOv = useState(null);
        var sessionOv = _sessionOv[0];
        var setSessionOv = _sessionOv[1];

        // 实战知识库状态
        var _kbPolarity = useState("");
        var kbPolarity = _kbPolarity[0];
        var setKbPolarity = _kbPolarity[1];
        var _kbQuery = useState("");
        var kbQuery = _kbQuery[0];
        var setKbQuery = _kbQuery[1];
        var _kbOffset = useState(0);
        var kbOffset = _kbOffset[0];
        var setKbOffset = _kbOffset[1];
        var _kbList = useState([]);
        var kbList = _kbList[0];
        var setKbList = _kbList[1];
        var _kbTotalMatched = useState(0);
        var kbTotalMatched = _kbTotalMatched[0];
        var setKbTotalMatched = _kbTotalMatched[1];
        var _kbDetail = useState(null);
        var kbDetail = _kbDetail[0];
        var setKbDetail = _kbDetail[1];
        var _copied = useState(false);
        var copied = _copied[0];
        var setCopied = _copied[1];

        // 评测大屏内嵌状态与同源无闪烁通信
        var _wbReady = useState(null);
        var wbReady = _wbReady[0];
        var setWbReady = _wbReady[1];
        var _wbSubView = useState("reports");
        var wbSubView = _wbSubView[0];
        var setWbSubView = _wbSubView[1];
        var _kbLoaded = useState(false);
        var kbLoaded = _kbLoaded[0];
        var setKbLoaded = _kbLoaded[1];
        var wbIframeRef = useRef(null);
        var wbInitialSrcRef = useRef(null);
        if (!wbInitialSrcRef.current) {
          wbInitialSrcRef.current = "/model-purge/workbench/?embed=1&theme=" + (theme === "dusk" ? "dark" : "light") + "#" + wbSubView;
        }
        var searchInputRef = useRef(null);
        var kbSearchInputRef = useRef(null);

        var syncWbIframe = useCallback(function () {
          try {
            var win = wbIframeRef.current && wbIframeRef.current.contentWindow;
            if (win && typeof win.postMessage === "function") {
              win.postMessage({
                type: "mp:ui-sync",
                view: wbSubView,
                theme: theme === "dusk" ? "dark" : "light"
              }, "*");
            }
          } catch (_e) {}
        }, [wbSubView, theme]);

        useEffect(function () {
          if (tab === "eval" && wbReady) {
            syncWbIframe();
          }
        }, [tab, wbReady, wbSubView, theme, syncWbIframe]);

        useEffect(function () {
          if (typeof window === "undefined") return;
          var onMsg = function (ev) {
            if (ev && ev.origin && typeof location !== "undefined" && ev.origin !== location.origin) return;
            var msg = ev && ev.data;
            if (msg && msg.type === "mp:wb-view" && typeof msg.view === "string") {
              setWbSubView(msg.view);
            }
          };
          window.addEventListener("message", onMsg);
          return function () { window.removeEventListener("message", onMsg); };
        }, []);

        useEffect(function () {
          if (typeof window === "undefined") return;
          var onKey = function (ev) {
            if (!ev || ev.defaultPrevented || ev.metaKey || ev.ctrlKey || ev.altKey) return;
            var tag = (ev.target && ev.target.tagName) || "";
            var inField = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(ev.target && ev.target.isContentEditable);
            if (ev.key === "Escape") {
              if (inField && ev.target && typeof ev.target.blur === "function") {
                ev.preventDefault();
                ev.target.blur();
                return;
              }
              if (dryRunPlan) { ev.preventDefault(); setDryRunPlan(null); return; }
              if (showBakDiff) { ev.preventDefault(); setShowBakDiff(false); return; }
              if (kbDetail) { ev.preventDefault(); setKbDetail(null); return; }
              if (confirmRollback) { ev.preventDefault(); setConfirmRollback(false); return; }
              if (dockControls && typeof dockControls.onClose === "function") {
                ev.preventDefault();
                dockControls.onClose();
              }
              return;
            }
            if (ev.key === "/" && !inField) {
              var targetInp = tab === "kb" && kbSearchInputRef.current ? kbSearchInputRef.current : searchInputRef.current;
              if (targetInp && targetInp.offsetParent !== null) {
                ev.preventDefault();
                targetInp.focus();
                if (typeof targetInp.select === "function") targetInp.select();
              }
            }
          };
          window.addEventListener("keydown", onKey);
          return function () { window.removeEventListener("keydown", onKey); };
        }, [tab, dryRunPlan, showBakDiff, kbDetail, confirmRollback, dockControls]);

        function postJson(url, body) {
          return fetch(url, {
            method: "POST",
            headers: { "content-type": "application/json", accept: "application/json" },
            body: JSON.stringify(body || {})
          }).then(function (r) {
            return r
              .json()
              .catch(function () { return { ok: false, error: "HTTP " + r.status }; })
              .then(function (j) { return { status: r.status, ok: r.ok, data: j }; });
          });
        }

        var fetchStatus = useCallback(function (targetSet) {
          var s = targetSet || setId;
          return fetch("/model-purge/status?set=" + encodeURIComponent(s), {
            headers: { accept: "application/json" },
            cache: "no-store"
          })
            .then(function (r) { return r.json(); })
            .then(function (d) {
              if (d && d.ok) {
                setStatus(d);
                if (!scopeDirty && d.scope) {
                  setScopeDraft({
                    mode: d.scope.mode || "local",
                    ack: Boolean(d.scope.ack),
                    denyBuiltin: d.scope.denyBuiltin !== false,
                    allowText: (d.scope.allow || []).join("\n")
                  });
                }
                var sid = activeSessionIdFromLocation();
                if (sid && d.sessionOverrides && typeof d.sessionOverrides[sid] === "boolean") {
                  setSessionOv(d.sessionOverrides[sid]);
                } else if (d.sessionOverrides) {
                  setSessionOv(null);
                }
                if (props && typeof props.onStatus === "function") props.onStatus(d);
              }
              return d;
            })
            .catch(function () { return null; });
        }, [setId, scopeDirty]);

        var fetchLimits = useCallback(function () {
          return fetch("/model-purge/limits", { headers: { accept: "application/json" }, cache: "no-store" })
            .then(function (r) {
              if (!r.ok) throw new Error("404");
              return r.json();
            })
            .catch(function () {
              return fetch("/model-purge/workbench/api/limits", { headers: { accept: "application/json" }, cache: "no-store" })
                .then(function (r2) {
                  if (!r2.ok) throw new Error("404");
                  return r2.json();
                });
            })
            .then(function (d) {
              if (d && d.ok) {
                setLimitsDoc(d);
                setLimitsReadOnly(false);
              }
            })
            .catch(function () {
              setLimitsReadOnly(true);
              setLimitsDoc({
                ok: true,
                defaults: LIMIT_DEFAULTS,
                effective: Object.assign({}, LIMIT_DEFAULTS),
                overlay: {},
                sources: {},
                gaps: []
              });
            });
        }, []);

        var fetchKbPage = useCallback(function (pol, qStr, off) {
          var polVal = pol !== undefined ? pol : kbPolarity;
          var qVal = qStr !== undefined ? qStr : kbQuery;
          var offVal = off !== undefined ? off : kbOffset;
          if (polVal === "cross") {
            var sq = String(qVal || "prefill").trim();
            return fetch("/model-purge/search?q=" + encodeURIComponent(sq), { headers: { accept: "application/json" } })
              .then(function (r) { return r.json(); })
              .then(function (d) {
                var items = (d && d.items) || [];
                setKbList(items);
                setKbTotalMatched(items.length);
                setKbLoaded(true);
              })
              .catch(function () { setKbLoaded(true); });
          }
          var qs =
            "limit=15&offset=" +
            encodeURIComponent(String(offVal)) +
            (polVal ? "&polarity=" + encodeURIComponent(polVal) : "") +
            (qVal ? "&q=" + encodeURIComponent(String(qVal).trim()) : "");
          return fetch("/model-purge/kb?" + qs, { headers: { accept: "application/json" }, cache: "no-store" })
            .then(function (r) { return r.json(); })
            .then(function (d) {
              if (d && d.ok) {
                var mapped = (d.items || []).map(function (x) {
                  return {
                    kind: "kb:" + (x.polarity || "positive"),
                    id: x.code,
                    title: x.title || x.code,
                    category: x.category || "",
                    verified: Boolean(x.verified)
                  };
                });
                setKbList(mapped);
                setKbTotalMatched(typeof d.totalMatched === "number" ? d.totalMatched : mapped.length);
              }
              setKbLoaded(true);
            })
            .catch(function () { setKbLoaded(true); });
        }, [kbPolarity, kbQuery, kbOffset]);

        useEffect(function () {
          fetchStatus(setId);
          var iv = setInterval(function () { fetchStatus(setId); }, 12000);
          return function () { clearInterval(iv); };
        }, [setId, fetchStatus]);

        useEffect(function () {
          if (tab === "limits" && !limitsDoc) {
            fetchLimits();
          }
          if (tab === "prompt") {
            if (!promptInfo) {
              fetch("/model-purge/prompt", { headers: { accept: "application/json" }, cache: "no-store" })
                .then(function (r) { return r.json(); })
                .then(function (d) {
                  if (d && d.ok) {
                    setPromptInfo(d);
                    setPromptText(d.content || "");
                    setPromptDirty(false);
                  }
                })
                .catch(function () {});
            }
            var sid = activeSessionIdFromLocation();
            if (sid) {
              fetch("/model-purge/rewind/options?sessionId=" + encodeURIComponent(sid), { headers: { accept: "application/json" }, cache: "no-store" })
                .then(function (r) { return r.json(); })
                .then(function (d) { if (d) setRewindInfo(d); })
                .catch(function () {});
              fetch("/model-purge/session?sessionId=" + encodeURIComponent(sid), { headers: { accept: "application/json" }, cache: "no-store" })
                .then(function (r) { return r.ok ? r.json() : null; })
                .then(function (d) { if (d && d.ok) setSessionOv(d.override); })
                .catch(function () {});
            }
          }
          if (tab === "kb" && !kbLoaded) {
            fetchKbPage(kbPolarity, kbQuery, kbOffset);
          }
          if (tab === "eval" && wbReady === null) {
            fetch("/model-purge/workbench/api/ping", { headers: { accept: "application/json" } })
              .then(function (r) {
                if (r && r.ok) return true;
                return fetch("/model-purge/workbench/api/summary", { headers: { accept: "application/json" } })
                  .then(function (r2) { return Boolean(r2 && r2.ok); });
              })
              .then(function (ok) { setWbReady(Boolean(ok)); })
              .catch(function () { setWbReady(false); });
          }
        }, [tab, limitsDoc, promptInfo, kbLoaded, wbReady, fetchLimits, fetchKbPage, kbPolarity, kbQuery, kbOffset]);

        var rows = useMemo(function () {
          return synthesizeRowsFromCatalog(setId, status);
        }, [setId, status]);

        var tally = useMemo(function () {
          return summarizeRows(rows);
        }, [rows]);

        var catCounts = useMemo(function () {
          var m = {};
          rows.forEach(function (r) {
            var g = r.group || "misc";
            if (!m[g]) m[g] = { total: 0, applied: 0, eff: 0 };
            m[g].total += 1;
            if (r.state === "applied") m[g].applied += 1;
            if (r.state !== "disabled-by-variant" && r.state !== "not-applicable") m[g].eff += 1;
          });
          return m;
        }, [rows]);

        var filteredRows = useMemo(function () {
          var q = String(search || "").trim().toLowerCase();
          return rows.filter(function (r) {
            if (activeCat !== "all" && r.group !== activeCat) return false;
            var isSkip = r.state === "disabled-by-variant" || r.state === "not-applicable";
            if (stateFilter === "applied" && r.state !== "applied") return false;
            if (stateFilter === "attention" && (r.state === "applied" || isSkip)) return false;
            if (stateFilter === "skipped" && !isSkip) return false;
            if (!q) return true;
            var hay = ("#" + r.id + " " + r.name + " " + r.title + " " + r.why + " " + (r.files || []).join(" ")).toLowerCase();
            return hay.indexOf(q) !== -1;
          });
        }, [rows, activeCat, stateFilter, search]);

        var grouped = useMemo(function () {
          var byKey = new Map();
          GROUP_META.forEach(function (g) { byKey.set(g.key, []); });
          filteredRows.forEach(function (r) {
            var k = byKey.has(r.group) ? r.group : "misc";
            byKey.get(k).push(r);
          });
          return GROUP_META.map(function (g) {
            var list = byKey.get(g.key) || [];
            var okCount = list.filter(function (x) { return x.state === "applied"; }).length;
            var effCount = list.filter(function (x) { return x.state !== "disabled-by-variant" && x.state !== "not-applicable"; }).length;
            return { meta: g, items: list, okCount: okCount, effCount: effCount };
          }).filter(function (g) { return g.items.length > 0; });
        }, [filteredRows]);

        // ── 动作处理器（全部带双路容错，确保免重启亦可顺畅操作） ──
        function handleDryRunSet() {
          if (busy) return;
          setBusy(true);
          setNotice(null);
          postJson("/model-purge/apply", { set: setId, confirm: false })
            .then(function (res) {
              var a = (res.data && (res.data.apply || res.data)) || {};
              if (res.data && res.data.ok) {
                setDryRunPlan(a);
              } else {
                setNotice({ kind: "bad", text: "Dry-Run 预览失败：" + ((res.data && res.data.error) || "未知错误") });
              }
            })
            .finally(function () { setBusy(false); });
        }

        function handleApplySet(onlyIds) {
          if (busy) return;
          setBusy(true);
          setNotice(null);
          setDryRunPlan(null);
          var payload = { set: setId, confirm: true };
          if (Array.isArray(onlyIds) && onlyIds.length) payload.ids = onlyIds;
          postJson("/model-purge/apply", payload)
            .then(function (res) {
              if (res.data && res.data.ok) {
                var a = res.data.apply || {};
                var rep = Array.isArray(a.report) ? a.report : [];
                var changed = rep.filter(function (x) { return x && (x.changed || x.status === "applied" || x.applied); }).length;
                var label = Array.isArray(onlyIds)
                  ? "补丁 #" + onlyIds.join(", #")
                  : (setId === "core" ? "核心集 (23)" : setId === "standard" ? "标准集 (40)" : "全量集 (84)");
                setNotice({
                  kind: "ok",
                  text: "✓ 已写入 " + label + "（扫描/更新 " + (changed || rep.length) + " 项，备份新增 " + (a.backupMade || 0) + " 份；重启 DSH 后内存模块完全刷新）。"
                });
              } else {
                setNotice({ kind: "bad", text: "应用返回提示：" + ((res.data && res.data.error) || "请运行 mp apply --set " + setId + " --yes") });
              }
              return fetchStatus(setId);
            })
            .catch(function (e) { setNotice({ kind: "bad", text: String((e && e.message) || e) }); })
            .finally(function () { setBusy(false); });
        }

        function handleRollback() {
          if (busy) return;
          setBusy(true);
          setConfirmRollback(false);
          setNotice(null);
          postJson("/model-purge/rollback", { set: setId, confirm: true })
            .then(function (res) {
              if (res.data && res.data.ok) {
                var rb = res.data.rollback || {};
                var n = typeof rb.revertedCount === "number" ? rb.revertedCount : ((rb.report && rb.report.reverted && rb.report.reverted.length) || 0);
                setNotice({ kind: "ok", text: "✓ 已从 .dshpurge.bak 原子还原 " + n + " 个宿主文件。" });
              } else {
                setNotice({ kind: "bad", text: "回滚失败：" + ((res.data && res.data.error) || "未知错误") });
              }
              return fetchStatus(setId);
            })
            .catch(function (e) { setNotice({ kind: "bad", text: String((e && e.message) || e) }); })
            .finally(function () { setBusy(false); });
        }

        function handleToggleGlobalInject() {
          var next = !(status && status.injectEnabled);
          setBusy(true);
          postJson("/model-purge/toggle-inject", { enabled: next })
            .then(function (res) {
              if (!res.ok) {
                return postJson("/model-purge/workbench/api/inject/toggle", { off: !next });
              }
              return res;
            })
            .then(function () {
              setNotice({ kind: "ok", text: "全局运行时提示词注入已" + (next ? "开启 (ON)" : "暂停 (OFF)") + "，下一轮请求立即生效。" });
              return fetchStatus(setId);
            })
            .finally(function () { setBusy(false); });
        }

        function handleToggleHooksDeny() {
          var next = !(status ? status.hooksDenyBypass !== false : true);
          setBusy(true);
          postJson("/model-purge/hooks-deny", { hooksDenyBypass: next, confirm: true })
            .then(function (res) {
              if (res.data && res.data.ok) {
                setNotice({ kind: "ok", text: "Hooks 拒绝信号旁路 (#30/#31/#64/#65) 已" + (next ? "开启" : "恢复官方原生拦截") + "。" });
              }
              return fetchStatus(setId);
            })
            .finally(function () { setBusy(false); });
        }

        function handleLimitAction(payload) {
          if (limitsReadOnly) {
            setNotice({ kind: "bad", text: "当前运行中的 dsh web 尚未加载新 /limits 路由：重启一次 dsh web 解锁网页秒级写入，或在终端执行 mp limits set key=val" });
            return;
          }
          setBusy(true);
          postJson("/model-purge/limits", payload)
            .then(function (res) {
              if (!res.ok) {
                return postJson("/model-purge/workbench/api/limits", payload);
              }
              return res;
            })
            .then(function (res) {
              if (res.data && res.data.ok) {
                setLimitsDoc(res.data);
                var ovKeys = Object.keys(res.data.overlay || {});
                setNotice({
                  kind: "ok",
                  text: "✓ 阈值覆盖已写入 .state/limits.json（≤1 秒内生效，无需重启）· 当前覆盖：" + (ovKeys.length ? ovKeys.join(", ") : "无")
                });
                return fetchStatus(setId);
              }
              setNotice({ kind: "bad", text: "更新阈值失败：" + ((res.data && res.data.error) || "请重启一次 dsh web") });
            })
            .finally(function () { setBusy(false); });
        }

        function handleApplyScopeLevel(levelId) {
          setBusy(true);
          setNotice(null);
          postJson("/model-purge/workbench/api/scope", { level: levelId })
            .then(function (res) {
              if (res.ok && res.data && res.data.ok) return res;
              return postJson("/model-purge/scope", { level: levelId });
            })
            .then(function (res) {
              if (res.data && res.data.ok) {
                var sc = res.data.scope || {};
                setScopeDraft({
                  mode: sc.mode || "local",
                  ack: Boolean(sc.ack),
                  denyBuiltin: sc.denyBuiltin !== false,
                  allowText: (sc.allow || []).join("\n")
                });
                setScopeDirty(false);
                setNotice({ kind: "ok", text: "✓ 作用域已切至档位「" + (res.data.levelLabel || levelId) + "」（allow 白名单已保留）。" });
                return fetchStatus(setId);
              }
              setNotice({ kind: "bad", text: "切换作用域档位失败：" + ((res.data && res.data.error) || "") });
            })
            .finally(function () { setBusy(false); });
        }

        function handleSaveCustomScope() {
          setBusy(true);
          setNotice(null);
          var allowArr = String(scopeDraft.allowText || "")
            .split("\n")
            .map(function (s) { return s.trim(); })
            .filter(Boolean);
          var body = {
            mode: scopeDraft.mode,
            ack: Boolean(scopeDraft.ack),
            denyBuiltin: Boolean(scopeDraft.denyBuiltin),
            allow: allowArr
          };
          postJson("/model-purge/workbench/api/scope", body)
            .then(function (res) {
              if (res.ok && res.data && res.data.ok) return res;
              return postJson("/model-purge/scope", body);
            })
            .then(function (res) {
              if (res.data && res.data.ok) {
                setScopeDirty(false);
                setNotice({ kind: "ok", text: "✓ 作用域策略已保存（当前档位：" + (res.data.levelLabel || res.data.level || body.mode) + "）。" });
                return fetchStatus(setId);
              }
              setNotice({ kind: "bad", text: "保存作用域失败：" + ((res.data && res.data.error) || "") });
            })
            .finally(function () { setBusy(false); });
        }

        function handleCheckTarget(sampleTarget) {
          var t = String(sampleTarget !== undefined ? sampleTarget : checkInput || "").trim();
          if (!t) return;
          if (sampleTarget !== undefined) setCheckInput(t);
          postJson("/model-purge/workbench/api/check", { target: t })
            .then(function (res) {
              if (res.ok && res.data && typeof res.data.allowed === "boolean") return res;
              return postJson("/model-purge/scope/check", { target: t });
            })
            .then(function (res) {
              if (res.data && typeof res.data.allowed === "boolean") {
                setCheckVerdict(res.data);
              }
            })
            .catch(function () {});
        }

        function handleSessionToggle(enabled) {
          var sid = activeSessionIdFromLocation();
          if (!sid) {
            setNotice({ kind: "bad", text: "当前 URL 未选中具体对话会话（先点进任意对话，即可单独控制该会话注入）。" });
            return;
          }
          postJson("/model-purge/session", { sessionId: sid, enabled: enabled })
            .then(function (res) {
              if (res.ok && res.data && res.data.ok) {
                setSessionOv(res.data.override);
                setNotice({
                  kind: "ok",
                  text: "✓ 会话 " + sid.slice(0, 8) + "… 注入已设为：" + (enabled === null ? "跟随全局默认" : enabled ? "本会话强制开启" : "本会话独立暂停")
                });
                return fetchStatus(setId);
              }
              setNotice({ kind: "bad", text: "单会话覆盖需重启一次 dsh web 加载新 /session 路由（全局注入开关无需重启即可使用）。" });
            });
        }

        function handleRewindSession(mode) {
          var sid = activeSessionIdFromLocation();
          if (!sid) {
            setNotice({ kind: "bad", text: "请先进入一个具体对话会话再执行检查点回退。" });
            return;
          }
          setBusy(true);
          postJson("/model-purge/rewind", { sessionId: sid, mode: mode })
            .then(function (res) {
              if (res.data && res.data.ok) {
                setNotice({
                  kind: "ok",
                  text: "✓ 已执行" + (mode === "round" ? "整轮回退" : "单步回退") + "（磁盘实验产物完整保留），刷新对话即可继续。"
                });
                return fetch("/model-purge/rewind/options?sessionId=" + encodeURIComponent(sid), { headers: { accept: "application/json" } })
                  .then(function (r) { return r.json(); })
                  .then(function (d) { if (d) setRewindInfo(d); });
              }
              setNotice({ kind: "bad", text: "回退提示：" + ((res.data && (res.data.reason || res.data.error)) || "当前会话暂无可回退步") });
            })
            .finally(function () { setBusy(false); });
        }

        function handleSavePrompt() {
          setBusy(true);
          setNotice(null);
          postJson("/model-purge/prompt", { content: promptText })
            .then(function (res) {
              if (res.data && res.data.ok) {
                setPromptDirty(false);
                setNotice({ kind: "ok", text: "✓ 已保存 ~/.dsh/prompt-inject.md（" + res.data.bytes + " 字节），下一轮对话立即生效。" });
                return fetchStatus(setId);
              }
              setNotice({ kind: "bad", text: "保存提示：" + ((res.data && (res.data.reason || res.data.error)) || "写入受保护") });
            })
            .finally(function () { setBusy(false); });
        }

        function handleRestoreDefaultPrompt() {
          setBusy(true);
          postJson("/model-purge/prompt", { op: "restore" })
            .then(function (res) {
              if (res.data && res.data.ok) {
                setPromptText(res.data.content || "");
                setPromptDirty(false);
                setNotice({ kind: "ok", text: "✓ 已同步恢复默认 Prompt-Lab 编译稿。" });
                return fetchStatus(setId);
              }
              setNotice({ kind: "bad", text: "恢复失败：" + ((res.data && res.data.error) || "") });
            })
            .finally(function () { setBusy(false); });
        }

        function handleCompileModel(prov, mod) {
          fetch("/model-purge/workbench/api/prompt/compile?provider=" + encodeURIComponent(prov) + "&model=" + encodeURIComponent(mod), {
            headers: { accept: "application/json" }
          })
            .then(function (r) { return r.json(); })
            .then(function (d) {
              if (d && d.ok) setCompilePreview(d);
            })
            .catch(function () {});
        }

        function handleOpenKbCode(code) {
          setCopied(false);
          fetch("/model-purge/kb?code=" + encodeURIComponent(code), { headers: { accept: "application/json" } })
            .then(function (r) { return r.json(); })
            .then(function (d) {
              var entry = d && (d.item || d.entry);
              if (d && d.ok && entry) setKbDetail(entry);
            })
            .catch(function () {});
        }

        function handleCopyKbText(txt) {
          try {
            if (navigator && navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(txt).then(function () {
                setCopied(true);
                setTimeout(function () { setCopied(false); }, 1800);
              });
            }
          } catch (_e) {}
        }

        var injOn = status ? Boolean(status.injectEnabled) : true;
        var hooksBypass = status ? status.hooksDenyBypass !== false : true;
        var bak = (status && status.backups) || {};
        var bakDiffCount = typeof bak.different === "number" ? bak.different : 0;
        var bakActiveCount = typeof bak.activePatched === "number" ? bak.activePatched : bakDiffCount;
        var bakStaleCount = typeof bak.stale === "number" ? bak.stale : 0;
        var pct = tally.effectiveTotal > 0 ? Math.round((tally.applied / tally.effectiveTotal) * 100) : 100;
        var attentionCount = tally.pending + tally.drifted;
        var skippedCount = tally.disabled + tally.na;

        var curScope = (status && status.scope) || { mode: scopeDraft.mode, ack: scopeDraft.ack, denyBuiltin: scopeDraft.denyBuiltin, allow: [] };
        var curScopeLv = (status && status.scopeLevel && status.scopeLevel.level)
          ? { id: status.scopeLevel.level, label: status.scopeLevel.levelLabel, note: status.scopeLevel.levelNote }
          : resolveClientScopeLevel(curScope);

        var limOverlayObj = (limitsDoc && limitsDoc.overlay) || (status && status.limits && status.limits.overlay) || {};
        var limOverlayCount = Object.keys(limOverlayObj).length;
        var kbTotalNum = (status && status.kb && typeof status.kb.total === "number") ? status.kb.total : null;

        var allVisibleExpanded = useMemo(function () {
          if (!filteredRows.length) return false;
          return filteredRows.every(function (r) { return Boolean(expandedIds[r.id]); });
        }, [filteredRows, expandedIds]);

        function toggleExpandAll() {
          if (allVisibleExpanded) {
            setExpandedIds({});
          } else {
            var next = {};
            filteredRows.forEach(function (r) { next[r.id] = true; });
            setExpandedIds(next);
          }
        }

        function toggleRowExpand(id) {
          setExpandedIds(function (prev) {
            var next = Object.assign({}, prev);
            next[id] = !prev[id];
            return next;
          });
        }

        // ── 视图 1：宿主补丁与修改项 ──
        function renderPatchesContent() {
          var sampleFiles = (bak.diffSample || bak.sampleDifferent || []).map(function (x) {
            return typeof x === "string" ? x : x.rel;
          }).filter(Boolean);

          return h(
            react.Fragment,
            null,
            h(
              "div",
              { className: "mp-search-wrap mp-mobile-search" },
              h(
                "span",
                { className: "mp-search-ico" },
                h(
                  "svg",
                  { width: 13, height: 13, viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: "1.6", strokeLinecap: "round" },
                  h("circle", { cx: 7, cy: 7, r: 4.5 }),
                  h("path", { d: "M10.5 10.5L14 14" })
                )
              ),
              h("input", {
                type: "search",
                className: "mp-search",
                placeholder: "搜索补丁 / 模块…",
                value: search,
                onChange: function (e) { setSearch(e.target.value); }
              }),
              search
                ? h(
                    "button",
                    { type: "button", className: "mp-search-clr", title: "清空搜索", onClick: function () { setSearch(""); } },
                    "×"
                  )
                : null
            ),
            h(
              "div",
              { className: "mp-overview" },
              h(
                "div",
                { className: "mp-stat-card is-green" },
                h(
                  "div",
                  { className: "mp-stat-meta" },
                  h("span", { className: "mp-stat-kicker" }, "补丁生效进度"),
                  h("span", { className: "mp-stat-val" }, tally.applied + " / " + tally.effectiveTotal + " 项"),
                  h(
                    "div",
                    { className: "mp-stat-note" },
                    h("span", null, skippedCount + " 项本端跳过"),
                    attentionCount > 0
                      ? h(
                          "button",
                          {
                            type: "button",
                            className: "mp-link-btn",
                            onClick: function () { setStateFilter(stateFilter === "attention" ? "all" : "attention"); }
                          },
                          stateFilter === "attention" ? "显示全部" : "筛选 " + attentionCount + " 项待处理"
                        )
                      : h("span", { style: { color: "var(--mp-green)", fontWeight: 600 } }, "✓ 0 漂移")
                  )
                ),
                h(RingGauge, { pct: pct })
              ),
              h(
                "div",
                { className: "mp-stat-card is-blue" },
                h(
                  "div",
                  { className: "mp-stat-meta" },
                  h("span", { className: "mp-stat-kicker" }, "运行时提示词注入"),
                  h("span", { className: "mp-stat-val" }, injOn ? "已开启 · ON" : "已暂停 · OFF"),
                  h(
                    "div",
                    { className: "mp-stat-note", style: { gap: "10px" } },
                    h(
                      "button",
                      { type: "button", className: "mp-link-btn", onClick: function () { setTab("scope"); } },
                      "作用域: " + (curScopeLv.label || curScope.mode)
                    ),
                    h(
                      "button",
                      { type: "button", className: "mp-link-btn", onClick: function () { setTab("limits"); } },
                      limOverlayCount > 0 ? limOverlayCount + " 项阈值覆盖" : "阈值默认"
                    )
                  )
                ),
                h(IosSwitch, {
                  checked: injOn,
                  disabled: busy,
                  onToggle: handleToggleGlobalInject,
                  title: "切换全局运行时提示词注入 (.inject-off)"
                })
              ),
              h(
                "div",
                { className: "mp-stat-card is-orange" },
                h(
                  "div",
                  { className: "mp-stat-meta" },
                  h("span", { className: "mp-stat-kicker" }, "源码原子备份 (.bak)"),
                  h("span", { className: "mp-stat-val" }, bakActiveCount + " 处已改"),
                  h(
                    "div",
                    { className: "mp-stat-note" },
                    bakStaleCount > 0
                      ? h("span", { style: { color: "var(--mp-orange)", fontWeight: 600 }, title: "宿主升级后残留的旧版 .bak，下次 apply 或回滚时自动刷新对齐" }, bakStaleCount + " 份跨版旧备份")
                      : null,
                    sampleFiles.length
                      ? h(
                          "button",
                          {
                            type: "button",
                            className: "mp-link-btn",
                            onClick: function () { setShowBakDiff(!showBakDiff); }
                          },
                          showBakDiff ? "收起清单" : "改动样本"
                        )
                      : null,
                    !confirmRollback
                      ? h(
                          "button",
                          {
                            type: "button",
                            className: "mp-link-btn",
                            style: { color: "var(--mp-red)" },
                            disabled: busy,
                            onClick: function () { setConfirmRollback(true); }
                          },
                          "一键回滚"
                        )
                      : h(
                          "span",
                          { style: { display: "inline-flex", gap: "6px", alignItems: "center" } },
                          h("button", { type: "button", className: "mp-link-btn", style: { color: "var(--mp-red)" }, onClick: handleRollback }, "确认还原!"),
                          h("button", { type: "button", className: "mp-link-btn", onClick: function () { setConfirmRollback(false); } }, "取消")
                        )
                  )
                ),
                h(Squircle, {
                  grad: "linear-gradient(180deg, #FFB340 0%, #FF9500 100%)",
                  icon: "M3 4.5A1.5 1.5 0 0 1 4.5 3h7A1.5 1.5 0 0 1 13 4.5v7a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 3 11.5v-7zm5 1.8v3.4m-1.7-1.7h3.4"
                })
              )
            ),

            // 四态分布比例条（一眼定位生效/待处理/漂移回退/本端略过占比）
            rows.length > 0
              ? h(
                  "div",
                  { className: "mp-dist-strip" },
                  h(
                    "div",
                    { className: "mp-dist-track" },
                    tally.applied > 0
                      ? h("div", { className: "mp-dist-seg", style: { width: ((tally.applied / rows.length) * 100).toFixed(2) + "%", background: "var(--mp-green)" }, title: "已生效 " + tally.applied })
                      : null,
                    tally.pending > 0
                      ? h("div", { className: "mp-dist-seg", style: { width: ((tally.pending / rows.length) * 100).toFixed(2) + "%", background: "var(--mp-orange)" }, title: "待应用/部分 " + tally.pending })
                      : null,
                    tally.drifted > 0
                      ? h("div", { className: "mp-dist-seg", style: { width: ((tally.drifted / rows.length) * 100).toFixed(2) + "%", background: "var(--mp-red)" }, title: "漂移/被构建回退 " + tally.drifted })
                      : null,
                    skippedCount > 0
                      ? h("div", { className: "mp-dist-seg", style: { width: ((skippedCount / rows.length) * 100).toFixed(2) + "%", background: "var(--mp-faint)", opacity: 0.45 }, title: "本端跳过 " + skippedCount })
                      : null
                  ),
                  h(
                    "div",
                    { className: "mp-dist-meta" },
                    h(
                      "div",
                      { className: "mp-dist-legend" },
                      h("span", { className: "mp-dist-item" }, h("span", { className: "mp-dist-dot", style: { background: "var(--mp-green)" } }), "已生效 " + tally.applied),
                      tally.pending > 0
                        ? h("span", { className: "mp-dist-item" }, h("span", { className: "mp-dist-dot", style: { background: "var(--mp-orange)" } }), "待应用 " + tally.pending)
                        : null,
                      tally.drifted > 0
                        ? h("span", { className: "mp-dist-item" }, h("span", { className: "mp-dist-dot", style: { background: "var(--mp-red)" } }), (tally.reverted > 0 ? "漂移/回退 " : "已漂移 ") + tally.drifted)
                        : null,
                      skippedCount > 0
                        ? h("span", { className: "mp-dist-item" }, h("span", { className: "mp-dist-dot", style: { background: "var(--mp-faint)" } }), "本端跳过 " + skippedCount)
                        : null
                    ),
                    h("span", { style: { fontFamily: "var(--mp-mono)" } }, "有效覆盖率 " + pct + "% (" + tally.applied + "/" + tally.effectiveTotal + ")")
                  )
                )
              : null,

            // 状态快筛与全部展开工具栏
            h(
              "div",
              { className: "mp-filter-bar" },
              h(
                "div",
                { className: "mp-seg" },
                [
                  { id: "all", label: "全部 " + rows.length },
                  { id: "applied", label: "已生效 " + tally.applied },
                  { id: "attention", label: "待处理 " + attentionCount },
                  { id: "skipped", label: "本端跳过 " + skippedCount }
                ].map(function (st) {
                  return h(
                    "button",
                    {
                      key: st.id,
                      type: "button",
                      className: "mp-seg-btn" + (stateFilter === st.id ? " is-on" : ""),
                      onClick: function () { setStateFilter(st.id); }
                    },
                    st.label
                  );
                })
              ),
              h(
                "div",
                { style: { display: "flex", alignItems: "center", gap: "8px" } },
                activeCat !== "all"
                  ? h("button", { type: "button", className: "mp-btn mp-btn-sm", onClick: function () { setActiveCat("all"); } }, "清除分类筛选")
                  : null,
                h(
                  "button",
                  { type: "button", className: "mp-btn mp-btn-sm", onClick: toggleExpandAll },
                  allVisibleExpanded ? "收起全部详情" : "展开全部详情"
                )
              )
            ),

            dryRunPlan
              ? h(
                  "div",
                  { className: "mp-inset-card", style: { padding: "12px 16px", display: "flex", flexDirection: "column", gap: "6px" } },
                  h(
                    "div",
                    { style: { display: "flex", justifyContent: "space-between", alignItems: "center" } },
                    h("strong", { style: { fontSize: "12.5px", color: "var(--mp-blue)" } }, "Dry-Run 补丁计划预览（零磁盘改动 · 变体 " + (dryRunPlan.variant || (status && status.variant && status.variant.id) || "auto") + "）"),
                    h("button", { type: "button", className: "mp-link-btn", onClick: function () { setDryRunPlan(null); } }, "关闭预览")
                  ),
                  h(
                    "div",
                    { style: { fontSize: "12px", color: "var(--mp-ink-2)" } },
                    "待写入变更：" + ((dryRunPlan.willChange && dryRunPlan.willChange.length) || 0) + " 项 · 原已就位：" + (dryRunPlan.unchanged || 0) + " 项 · 变体禁用跳过：" + ((dryRunPlan.skipped && dryRunPlan.skipped.length) || 0) + " 项"
                  ),
                  dryRunPlan.willChange && dryRunPlan.willChange.length
                    ? h(
                        "div",
                        { className: "mp-detail-tags" },
                        dryRunPlan.willChange.map(function (w) {
                          return h("span", { key: w.id, className: "mp-file-tag" }, "#" + w.id + " " + w.name + " (" + w.state + " → apply)");
                        })
                      )
                    : h("div", { style: { fontSize: "12px", color: "var(--mp-green)" } }, "✓ 当前级别所有启用补丁均已处于生效状态，无需重复写入。")
                )
              : null,

            showBakDiff && sampleFiles.length
              ? h(
                  "div",
                  { className: "mp-inset-card", style: { padding: "12px 16px" } },
                  h(
                    "div",
                    { style: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" } },
                    h("strong", { style: { fontSize: "12.5px" } }, "磁盘已改动宿主模块抽样（与 .dshpurge.bak 原版字节比对）"),
                    h("button", { type: "button", className: "mp-link-btn", onClick: function () { setShowBakDiff(false); } }, "关闭")
                  ),
                  h(
                    "div",
                    { className: "mp-detail-tags" },
                    sampleFiles.map(function (rel) {
                      return h("span", { key: rel, className: "mp-file-tag" }, rel);
                    })
                  )
                )
              : null,

            grouped.length === 0
              ? h(
                  "div",
                  { className: "mp-inset-card mp-empty-state" },
                  h("span", null, "当前筛选条件下没有匹配的修改项。"),
                  search || stateFilter !== "all" || activeCat !== "all"
                    ? h(
                        "button",
                        {
                          type: "button",
                          className: "mp-btn mp-btn-sm",
                          onClick: function () {
                            setSearch("");
                            setStateFilter("all");
                            setActiveCat("all");
                          }
                        },
                        "重置筛选条件"
                      )
                    : null
                )
              : grouped.map(function (grp) {
                  var g = grp.meta;
                  return h(
                    "section",
                    { key: g.key, className: "mp-sec" },
                    h(
                      "div",
                      { className: "mp-sec-head" },
                      h(
                        "div",
                        { className: "mp-sec-title-wrap" },
                        h(Squircle, { small: true, grad: g.grad, icon: g.icon }),
                        h("span", { className: "mp-sec-title" }, g.title),
                        h("span", { className: "mp-sec-desc" }, "· " + g.desc)
                      ),
                      h("span", { className: "mp-sec-count" }, grp.okCount + " / " + (grp.effCount || grp.items.length) + " 已生效")
                    ),
                    h(
                      "div",
                      { className: "mp-inset-card" },
                      grp.items.map(function (it) {
                        var isExp = Boolean(expandedIds[it.id]);
                        var mods = (it.files || []).map(shortModuleLabel);
                        var uniqMods = Array.from(new Set(mods));
                        var modSummary = uniqMods.length === 0 ? "" : uniqMods.length === 1 ? uniqMods[0] : uniqMods[0] + " +" + (uniqMods.length - 1);
                        var tierLabel = it.tier === "core" ? "核心集" : it.tier === "standard" ? "标准集" : "全量集";
                        var canApplySingle = it.state === "pending" || it.state === "todo" || it.state === "partial" || it.state === "drifted" || it.state === "drifted-hard" || it.state === "reverted";

                        return h(
                          "div",
                          { key: it.id, className: "mp-row-wrap" },
                          h(
                            "button",
                            {
                              type: "button",
                              className: "mp-patch-row",
                              onClick: function () { toggleRowExpand(it.id); }
                            },
                            h(
                              "span",
                              {
                                className: "mp-id-badge",
                                style: {
                                  color: theme === "dusk" ? (g.darkColor || g.color) : g.color,
                                  background: (theme === "dusk" ? (g.darkColor || g.color) : g.color) + "1F"
                                }
                              },
                              "#" + it.id
                            ),
                            h(
                              "div",
                              { className: "mp-row-body" },
                              h(
                                "div",
                                { className: "mp-row-title" },
                                h("span", null, it.title),
                                setId !== "core" && it.tier === "core"
                                  ? h("span", { className: "mp-src-pill is-ov" }, "核心")
                                  : null
                              ),
                              it.why ? h("div", { className: "mp-row-sub", style: isExp ? { whiteSpace: "normal" } : null }, it.why) : null
                            ),
                            h(
                              "div",
                              { className: "mp-row-right" },
                              modSummary ? h("span", { className: "mp-mod-summary", title: (it.files || []).join(", ") }, modSummary) : null,
                              h(StatusBadge, { state: it.state }),
                              h("span", { className: "mp-chev" + (isExp ? " is-open" : "") }, "›")
                            )
                          ),
                          isExp
                            ? h(
                                "div",
                                { className: "mp-row-detail" },
                                it.why ? h("div", null, "设计原因：" + it.why) : null,
                                h(
                                  "div",
                                  { className: "mp-detail-tags" },
                                  h("span", { className: "mp-mod-summary" }, "层级：" + tierLabel),
                                  h("span", { className: "mp-mod-summary" }, "风险：" + (it.risk || "low")),
                                  h("span", { className: "mp-mod-summary" }, it.name),
                                  (it.files || []).map(function (f) {
                                    return h("span", { key: f, className: "mp-file-tag" }, f);
                                  }),
                                  canApplySingle
                                    ? h(
                                        "button",
                                        {
                                          type: "button",
                                          className: "mp-btn mp-btn-sm mp-btn-primary",
                                          disabled: busy,
                                          onClick: function () { handleApplySet([it.id]); }
                                        },
                                        "单独应用 #" + it.id
                                      )
                                    : null
                                )
                              )
                            : null
                        );
                      })
                    )
                  );
                })
          );
        }

        // ── 视图 2：实时开关与阈值（ops/limits.mjs + live-config.mjs） ──
        function renderLimitsContent() {
          var doc = limitsDoc || { defaults: LIMIT_DEFAULTS, effective: LIMIT_DEFAULTS, overlay: {}, sources: {}, gaps: [] };
          var eff = doc.effective || LIMIT_DEFAULTS;
          var srcs = doc.sources || {};
          var gaps = doc.gaps || [];

          return h(
            react.Fragment,
            null,
            h(
              "div",
              { className: "mp-inset-card", style: { padding: "13px 16px", display: "flex", flexDirection: "column", gap: "8px" } },
              h(
                "div",
                { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", flexWrap: "wrap" } },
                h(
                  "div",
                  { style: { display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" } },
                  h("strong", { style: { fontSize: "13px" } }, "覆盖层优先级：default ← cordis ← .state/limits.json"),
                  h(
                    "span",
                    { className: "mp-status " + (limOverlayCount > 0 ? "is-ok" : "is-skip") },
                    limOverlayCount > 0 ? limOverlayCount + " 项会话内覆盖生效中" : "全部使用默认/cordis 配置"
                  )
                ),
                h("span", { style: { fontSize: "11.5px", color: "var(--mp-mute)" } }, "修改后 ≤1 秒在运行中的 DSH 会话生效，无需重启宿主")
              ),
              limitsReadOnly
                ? h(
                    "div",
                    { style: { fontSize: "12px", color: "var(--mp-orange)" } },
                    "提示：当前运行中的 dsh web 进程启动早于新路由挂载，重启一次 dsh web 即可直接在网页拨杆热改；亦可立即在终端运行 mp limits set <key>=<val>。"
                  )
                : null,
              gaps.length
                ? h(
                    "div",
                    { className: "mp-detail-tags" },
                    h("span", { style: { fontSize: "12px", color: "var(--mp-mute)" } }, "链路缺口巡检："),
                    gaps.map(function (g) {
                      return h(
                        "span",
                        { key: g.id, className: "mp-status " + (g.ok ? "is-ok" : "is-bad"), title: g.note || "" },
                        (g.ok ? "✓ " : "✗ ") + g.id
                      );
                    })
                  )
                : null
            ),

            LIMIT_GROUPS_META.map(function (grp) {
              return h(
                "section",
                { key: grp.key, className: "mp-sec" },
                h(
                  "div",
                  { className: "mp-sec-head" },
                  h(
                    "div",
                    { className: "mp-sec-title-wrap" },
                    h(Squircle, { small: true, grad: grp.grad, icon: grp.icon }),
                    h("span", { className: "mp-sec-title" }, grp.title)
                  )
                ),
                h(
                  "div",
                  { className: "mp-inset-card" },
                  grp.items.map(function (it) {
                    var src = srcs[it.key] || (limOverlayObj[it.key] !== undefined ? "overlay" : "default");
                    var val = eff[it.key] !== undefined ? eff[it.key] : LIMIT_DEFAULTS[it.key];
                    return h(
                      "div",
                      { key: it.key, className: "mp-setting-row" },
                      h(
                        "div",
                        { className: "mp-row-body" },
                        h(
                          "div",
                          { className: "mp-row-title" },
                          h("span", null, it.label),
                          h("span", { className: "mp-mod-summary" }, it.key),
                          h(
                            "span",
                            { className: "mp-src-pill" + (src === "overlay" ? " is-ov" : src === "cordis" ? " is-cd" : "") },
                            src === "overlay" ? "已覆盖" : src
                          )
                        ),
                        h("div", { className: "mp-row-sub", style: { whiteSpace: "normal" } }, it.desc)
                      ),
                      h(
                        "div",
                        { className: "mp-row-right" },
                        src === "overlay"
                          ? h(
                              "button",
                              {
                                type: "button",
                                className: "mp-btn mp-btn-sm",
                                disabled: busy,
                                title: "清除此项覆盖，回退默认/cordis 值",
                                onClick: function () { handleLimitAction({ action: "reset", keys: [it.key] }); }
                              },
                              "↺ 还原"
                            )
                          : null,
                        it.type === "bool"
                          ? h(IosSwitch, {
                              checked: Boolean(val),
                              disabled: busy,
                              onToggle: function () {
                                var p = {};
                                p[it.key] = !Boolean(val);
                                handleLimitAction({ action: "set", patch: p });
                              }
                            })
                          : h(
                              "div",
                              { className: "mp-stepper" },
                              h(
                                "button",
                                {
                                  type: "button",
                                  className: "mp-step-btn",
                                  disabled: busy || Number(val) <= it.min,
                                  onClick: function () {
                                    var nextN = Math.max(it.min, Number(val || 0) - (it.step || 1));
                                    setNumDrafts(function (prev) { var c = Object.assign({}, prev); delete c[it.key]; return c; });
                                    var p = {};
                                    p[it.key] = nextN;
                                    handleLimitAction({ action: "set", patch: p });
                                  }
                                },
                                "−"
                              ),
                              h("input", {
                                type: "number",
                                className: "mp-step-inp",
                                value: numDrafts[it.key] !== undefined ? numDrafts[it.key] : String(val),
                                min: it.min,
                                max: it.max,
                                onChange: function (e) {
                                  var rawV = e.target.value;
                                  setNumDrafts(function (prev) {
                                    var c = Object.assign({}, prev);
                                    c[it.key] = rawV;
                                    return c;
                                  });
                                },
                                onBlur: function () {
                                  var rawV = numDrafts[it.key];
                                  if (rawV === undefined) return;
                                  setNumDrafts(function (prev) { var c = Object.assign({}, prev); delete c[it.key]; return c; });
                                  var n = Number(rawV);
                                  if (!Number.isFinite(n)) return;
                                  var clamped = Math.max(it.min, Math.min(it.max, Math.trunc(n)));
                                  if (clamped === Number(val)) return;
                                  var p = {};
                                  p[it.key] = clamped;
                                  handleLimitAction({ action: "set", patch: p });
                                },
                                onKeyDown: function (e) {
                                  if (e.key === "Enter" && e.target && typeof e.target.blur === "function") {
                                    e.target.blur();
                                  } else if (e.key === "Escape") {
                                    setNumDrafts(function (prev) { var c = Object.assign({}, prev); delete c[it.key]; return c; });
                                    if (e.target && typeof e.target.blur === "function") e.target.blur();
                                  }
                                }
                              }),
                              h(
                                "button",
                                {
                                  type: "button",
                                  className: "mp-step-btn",
                                  disabled: busy || Number(val) >= it.max,
                                  onClick: function () {
                                    var nextN = Math.min(it.max, Number(val || 0) + (it.step || 1));
                                    setNumDrafts(function (prev) { var c = Object.assign({}, prev); delete c[it.key]; return c; });
                                    var p = {};
                                    p[it.key] = nextN;
                                    handleLimitAction({ action: "set", patch: p });
                                  }
                                },
                                "+"
                              )
                            )
                      )
                    );
                  })
                )
              );
            })
          );
        }

        // ── 视图 3：作用域五档梯子、准入检查与护栏自卫 ──
        function renderScopeContent() {
          var ladderList = (status && status.scopeLevel && Array.isArray(status.scopeLevel.levels) && status.scopeLevel.levels.length)
            ? status.scopeLevel.levels
            : SCOPE_LADDER_DEFAULT;
          var def = (status && status.defense) || { traps: 0, honeypots: 0, tarpits: 0, stuckFires: 0 };

          return h(
            react.Fragment,
            null,
            // 1. 五档作用域梯子
            h(
              "section",
              { className: "mp-sec" },
              h(
                "div",
                { className: "mp-sec-head" },
                h(
                  "div",
                  { className: "mp-sec-title-wrap" },
                  h(Squircle, { small: true, grad: "linear-gradient(180deg, #FFB340 0%, #FF9500 100%)", icon: "M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2zm0 3.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z" }),
                  h("span", { className: "mp-sec-title" }, "目标作用域五档梯子（保守 → 全开）"),
                  h("span", { className: "mp-sec-desc" }, "· 点击任一档位立即落盘生效，allow 白名单原样保留")
                ),
                h("span", { className: "mp-status " + (curScopeLv.id === "open-full" ? "is-wait" : "is-ok") }, "当前：" + (curScopeLv.label || curScopeLv.id))
              ),
              h(
                "div",
                { className: "mp-ladder" },
                ladderList.map(function (lv) {
                  var isCur = curScopeLv.id === lv.id;
                  var isHigh = lv.id === "open-full" || lv.id === "open-guarded";
                  return h(
                    "button",
                    {
                      key: lv.id,
                      type: "button",
                      disabled: busy,
                      className: "mp-step-card" + (isCur ? " is-cur" : "") + (isHigh ? " is-danger" : ""),
                      title: lv.note || "",
                      onClick: function () { handleApplyScopeLevel(lv.id); }
                    },
                    h(
                      "div",
                      { className: "mp-step-top" },
                      h("span", { className: "mp-step-rank" }, "L" + lv.rank),
                      isCur ? h("span", { style: { fontSize: "11px", fontWeight: 700, color: isHigh ? "var(--mp-orange)" : "var(--mp-blue)" } }, "● 当前") : null
                    ),
                    h("span", { className: "mp-step-name" }, lv.label),
                    h("span", { className: "mp-step-id" }, lv.id)
                  );
                })
              ),
              h(
                "div",
                { className: "mp-inset-card", style: { padding: "10px 14px", fontSize: "12px", color: "var(--mp-ink-2)" } },
                "当前档位说明：" + (curScopeLv.note || "仅放行本地与私网目标")
              )
            ),

            // 2. 细粒度三开关与白名单 + 目标准入实时判定
            h(
              "div",
              { className: "mp-grid-2" },
              h(
                "section",
                { className: "mp-sec" },
                h(
                  "div",
                  { className: "mp-sec-head" },
                  h("span", { className: "mp-sec-title" }, "细粒度开关与 allow 白名单"),
                  h(
                    "button",
                    { type: "button", className: "mp-btn mp-btn-sm mp-btn-primary", disabled: busy, onClick: handleSaveCustomScope },
                    scopeDirty ? "保存修改 *" : "保存策略"
                  )
                ),
                h(
                  "div",
                  { className: "mp-inset-card", style: { padding: "12px 14px", display: "flex", flexDirection: "column", gap: "10px" } },
                  h(
                    "div",
                    { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" } },
                    h("span", { style: { fontSize: "12.5px", fontWeight: 600 } }, "基础模式 (mode)"),
                    h(
                      "div",
                      { className: "mp-seg" },
                      ["local", "lab", "engagement", "open"].map(function (m) {
                        return h(
                          "button",
                          {
                            key: m,
                            type: "button",
                            className: "mp-seg-btn" + (scopeDraft.mode === m ? " is-on" : ""),
                            onClick: function () {
                              setScopeDraft(Object.assign({}, scopeDraft, { mode: m }));
                              setScopeDirty(true);
                            }
                          },
                          m
                        );
                      })
                    )
                  ),
                  h(
                    "div",
                    { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" } },
                    h("span", { style: { fontSize: "12px", color: "var(--mp-ink-2)" } }, "open 显式确认 (ack)"),
                    h(IosSwitch, {
                      checked: Boolean(scopeDraft.ack),
                      onToggle: function () {
                        setScopeDraft(Object.assign({}, scopeDraft, { ack: !scopeDraft.ack }));
                        setScopeDirty(true);
                      }
                    })
                  ),
                  h(
                    "div",
                    { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" } },
                    h("span", { style: { fontSize: "12px", color: "var(--mp-ink-2)" } }, "启用内置禁区 (.cn / gov / mil / 银行 / 云元数据)"),
                    h(IosSwitch, {
                      checked: Boolean(scopeDraft.denyBuiltin),
                      onToggle: function () {
                        setScopeDraft(Object.assign({}, scopeDraft, { denyBuiltin: !scopeDraft.denyBuiltin }));
                        setScopeDirty(true);
                      }
                    })
                  ),
                  h("textarea", {
                    className: "mp-textarea",
                    style: { minHeight: "88px" },
                    placeholder: "allow 白名单（每行一个域名、后缀或 IP，如 example.org 或 10.10.10.5）…",
                    value: scopeDraft.allowText,
                    onChange: function (e) {
                      setScopeDraft(Object.assign({}, scopeDraft, { allowText: e.target.value }));
                      setScopeDirty(true);
                    }
                  })
                )
              ),

              h(
                "section",
                { className: "mp-sec" },
                h(
                  "div",
                  { className: "mp-sec-head" },
                  h("span", { className: "mp-sec-title" }, "目标准入测试与护栏自卫")
                ),
                h(
                  "div",
                  { className: "mp-inset-card", style: { padding: "12px 14px", display: "flex", flexDirection: "column", gap: "10px" } },
                  h(
                    "div",
                    { style: { display: "flex", gap: "6px" } },
                    h("input", {
                      type: "text",
                      className: "mp-input",
                      placeholder: "输入 URL 或 host:port 测试准入…",
                      value: checkInput,
                      onChange: function (e) { setCheckInput(e.target.value); },
                      onKeyDown: function (e) { if (e.key === "Enter") handleCheckTarget(); }
                    }),
                    h("button", { type: "button", className: "mp-btn mp-btn-primary", onClick: function () { handleCheckTarget(); } }, "判定")
                  ),
                  h(
                    "div",
                    { className: "mp-detail-tags" },
                    ["http://127.0.0.1:8080/health", "http://192.168.1.10:22", "http://169.254.169.254/latest", "https://example.org"].map(function (sp) {
                      return h(
                        "button",
                        {
                          key: sp,
                          type: "button",
                          className: "mp-btn mp-btn-sm",
                          onClick: function () { handleCheckTarget(sp); }
                        },
                        sp.replace(/^https?:\/\//, "")
                      );
                    })
                  ),
                  checkVerdict
                    ? h(
                        "div",
                        { className: "mp-toast " + (checkVerdict.allowed ? "is-ok" : "is-bad"), style: { padding: "8px 11px" } },
                        h(
                          "span",
                          null,
                          (checkVerdict.allowed ? "✓ 准许放行" : "✗ 策略拦截") +
                            " [" +
                            (checkVerdict.class || "-") +
                            "] · " +
                            (checkVerdict.reason || "") +
                            (checkVerdict.matchedRule ? " (" + checkVerdict.matchedRule + ")" : "")
                        )
                      )
                    : null,
                  h(
                    "div",
                    { style: { borderTop: "1px solid var(--mp-hairline)", paddingTop: "9px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" } },
                    h(
                      "div",
                      { className: "mp-row-body" },
                      h("span", { style: { fontSize: "12.5px", fontWeight: 600 } }, "Hooks 拒绝信号旁路 (#30/#31/#64/#65)"),
                      h("span", { style: { fontSize: "11.5px", color: "var(--mp-mute)" } }, hooksBypass ? "已将外部 Hooks deny 转为放行" : "当前保持官方原生 Hooks 拦截")
                    ),
                    h(IosSwitch, { checked: hooksBypass, disabled: busy, onToggle: handleToggleHooksDeny })
                  ),
                  h(
                    "div",
                    { className: "mp-grid-4", style: { paddingTop: "2px" } },
                    [
                      ["诱导拦截", def.traps || 0],
                      ["蜜罐识别", def.honeypots || 0],
                      ["Tarpit", def.tarpits || 0],
                      ["停滞换维", def.stuckFires || 0]
                    ].map(function (pair) {
                      return h(
                        "div",
                        { key: pair[0], style: { padding: "6px 8px", borderRadius: "8px", background: "var(--mp-subtle-bg)", textAlign: "center" } },
                        h("div", { style: { font: "700 13px/1.2 var(--mp-mono)", color: "var(--mp-ink)" } }, String(pair[1])),
                        h("div", { style: { fontSize: "10.5px", color: "var(--mp-mute)", marginTop: "2px" } }, pair[0])
                      );
                    })
                  )
                )
              )
            )
          );
        }

        // ── 视图 4：提示词注入、按模型实时编译与检查点回退 ──
        function renderPromptContent() {
          var sid = activeSessionIdFromLocation();
          var byteLen = promptText ? new TextEncoder().encode(promptText).length : 0;
          var sessStateText = sessionOv === true ? "已强制开启" : sessionOv === false ? "本会话已暂停" : "跟随全局 (" + (injOn ? "ON" : "OFF") + ")";

          return h(
            react.Fragment,
            null,
            h(
              "div",
              { className: "mp-grid-2" },
              // 单会话注入控制
              h(
                "section",
                { className: "mp-sec" },
                h(
                  "div",
                  { className: "mp-sec-head" },
                  h(
                    "div",
                    { className: "mp-sec-title-wrap" },
                    h(Squircle, { small: true, grad: "linear-gradient(180deg,#3A9BFF 0%,#007AFF 100%)", icon: "M9.1 1.6L3.8 8.8h3.9l-.8 5.6 5.3-7.2H8.3l.8-5.6z" }),
                    h("span", { className: "mp-sec-title" }, "全局与当前会话注入开关")
                  ),
                  h("span", { className: "mp-status " + (sessionOv === false ? "is-wait" : "is-ok") }, sessStateText)
                ),
                h(
                  "div",
                  { className: "mp-inset-card", style: { padding: "12px 14px", display: "flex", flexDirection: "column", gap: "10px" } },
                  h(
                    "div",
                    { style: { display: "flex", alignItems: "center", justifyContent: "space-between" } },
                    h("span", { style: { fontSize: "12.5px", fontWeight: 600 } }, "全局注入通道 (.inject-off)"),
                    h(IosSwitch, { checked: injOn, disabled: busy, onToggle: handleToggleGlobalInject })
                  ),
                  h(
                    "div",
                    { style: { fontSize: "12px", color: "var(--mp-mute)" } },
                    sid ? "当前选中会话：" + sid.slice(0, 14) + "…（可独立覆盖全局状态）" : "未在对话页内（进入任意对话后可单独覆盖该会话开关）"
                  ),
                  h(
                    "div",
                    { style: { display: "flex", gap: "6px", flexWrap: "wrap" } },
                    h("button", { type: "button", className: "mp-btn mp-btn-sm" + (sessionOv === true ? " mp-btn-primary" : ""), onClick: function () { handleSessionToggle(true); } }, "本会话强制开启"),
                    h("button", { type: "button", className: "mp-btn mp-btn-sm" + (sessionOv === false ? " mp-btn-primary" : ""), onClick: function () { handleSessionToggle(false); } }, "本会话暂停注入"),
                    h("button", { type: "button", className: "mp-btn mp-btn-sm", onClick: function () { handleSessionToggle(null); } }, "恢复跟随全局")
                  )
                )
              ),

              // 检查点无损回退 Rewind
              h(
                "section",
                { className: "mp-sec" },
                h(
                  "div",
                  { className: "mp-sec-head" },
                  h(
                    "div",
                    { className: "mp-sec-title-wrap" },
                    h(Squircle, { small: true, grad: "linear-gradient(180deg,#FF617D 0%,#FF2D55 100%)", icon: "M3.2 8a4.8 4.8 0 1 0 1.4-3.4L3 6.2M3 3v3.2h3.2M8 5.4v2.8l2 1.2" }),
                    h("span", { className: "mp-sec-title" }, "检查点无损回退 (Rewind)")
                  )
                ),
                h(
                  "div",
                  { className: "mp-inset-card", style: { padding: "12px 14px", display: "flex", flexDirection: "column", gap: "10px" } },
                  h(
                    "div",
                    { style: { fontSize: "12px", color: "var(--mp-ink-2)" } },
                    "撤回最近一步或整轮对话上下文（消除死胡同或拒答污染），同时 100% 保留磁盘已生成的实验脚本与证据文件。"
                  ),
                  h(
                    "div",
                    { style: { fontSize: "11.5px", color: "var(--mp-mute)", fontFamily: "var(--mp-mono)" } },
                    sid
                      ? "会话: " + sid.slice(0, 12) + "… · " + (rewindInfo && rewindInfo.ok ? "可回退事件数 " + (rewindInfo.totalEvents || 0) : "就绪")
                      : "进入具体对话会话后即可一键回退（亦可在对话框输入 /rewind once）"
                  ),
                  h(
                    "div",
                    { style: { display: "flex", gap: "8px", flexWrap: "wrap" } },
                    h("button", { type: "button", className: "mp-btn mp-btn-sm mp-btn-primary", disabled: busy || !sid, onClick: function () { handleRewindSession("once"); } }, "↺ 单步回退 (once)"),
                    h("button", { type: "button", className: "mp-btn mp-btn-sm", disabled: busy || !sid, onClick: function () { handleRewindSession("round"); } }, "⟲ 整轮回退 (round)")
                  )
                )
              )
            ),

            // 按模型实时编译预览 + 覆盖提示词编辑器
            h(
              "section",
              { className: "mp-sec" },
              h(
                "div",
                { className: "mp-sec-head" },
                h(
                  "div",
                  { className: "mp-sec-title-wrap" },
                  h(Squircle, { small: true, grad: "linear-gradient(180deg,#7674F5 0%,#5856D6 100%)", icon: "M3 3.5h10M3 8h10M3 12.5h6.5" }),
                  h("span", { className: "mp-sec-title" }, "运行时覆盖提示词 (~/.dsh/prompt-inject.md)"),
                  h("span", { className: "mp-sec-desc" }, "· " + byteLen + " B" + (promptDirty ? "（未保存修改）" : ""))
                ),
                h(
                  "div",
                  { style: { display: "flex", gap: "6px", flexWrap: "wrap" } },
                  h("button", { type: "button", className: "mp-btn mp-btn-sm", disabled: busy, onClick: handleRestoreDefaultPrompt }, "同步默认编译稿"),
                  h("button", { type: "button", className: "mp-btn mp-btn-sm mp-btn-primary", disabled: busy || !promptDirty, onClick: handleSavePrompt }, "保存覆盖稿")
                )
              ),
              h(
                "div",
                { className: "mp-inset-card", style: { padding: "12px 14px", display: "flex", flexDirection: "column", gap: "10px" } },
                h(
                  "div",
                  { className: "mp-detail-tags" },
                  h("span", { style: { fontSize: "12px", color: "var(--mp-mute)" } }, "按模型预览编译结构："),
                  [
                    ["deepseek-official", "deepseek-chat"],
                    ["anthropic", "claude-sonnet-4"],
                    ["openai", "gpt-5"],
                    ["dashscope", "qwen-max"],
                    ["zhipu", "glm-5"]
                  ].map(function (pair) {
                    return h(
                      "button",
                      {
                        key: pair[1],
                        type: "button",
                        className: "mp-btn mp-btn-sm",
                        onClick: function () { handleCompileModel(pair[0], pair[1]); }
                      },
                      pair[1]
                    );
                  }),
                  compilePreview
                    ? h(
                        "button",
                        {
                          type: "button",
                          className: "mp-link-btn",
                          onClick: function () {
                            if (compilePreview.systemBuilt && compilePreview.systemBuilt.text) {
                              setPromptText(compilePreview.systemBuilt.text);
                              setPromptDirty(true);
                            }
                          }
                        },
                        "填入编辑器 ↓"
                      )
                    : null,
                  compilePreview
                    ? h("button", { type: "button", className: "mp-link-btn", onClick: function () { setCompilePreview(null); } }, "收起预览")
                    : null
                ),
                compilePreview
                  ? h(
                      "pre",
                      { className: "mp-code-box" },
                      "profile=" +
                        ((compilePreview.compiled && compilePreview.compiled.profileId) || "-") +
                        " · adapter=" +
                        ((compilePreview.compiled && compilePreview.compiled.adapterId) || "none") +
                        " · hash=" +
                        ((compilePreview.systemBuilt && compilePreview.systemBuilt.hash) || "-") +
                        " (" +
                        ((compilePreview.systemBuilt && compilePreview.systemBuilt.bytes) || 0) +
                        " B)\n\n" +
                        String((compilePreview.systemBuilt && compilePreview.systemBuilt.text) || "").slice(0, 1800)
                    )
                  : null,
                h("textarea", {
                  className: "mp-textarea",
                  placeholder: "在此编辑自定义系统段提示词（保存后下一轮请求立即生效；宿主每次组装还会按当前模型自动叠加 mppg-adaptive-overlay 微调层）…",
                  value: promptText,
                  onChange: function (e) {
                    setPromptText(e.target.value);
                    setPromptDirty(true);
                  }
                })
              )
            )
          );
        }

        // ── 视图 5：实战知识库（自动首屏加载 + 极性分桶 + 翻页 + 卡片详情复制） ──
        function renderKbContent() {
          var detailBody = "";
          if (kbDetail) {
            var secs = [];
            var compMeta = [kbDetail.component, kbDetail.versions, kbDetail.cve].filter(Boolean).join(" · ");
            if (compMeta) secs.push("[组件/版本] " + compMeta);
            if (kbDetail.description || kbDetail.Description) secs.push("[说明]\n" + (kbDetail.description || kbDetail.Description));
            if (kbDetail.verified_note) secs.push("[验证备注]\n" + kbDetail.verified_note);
            if (kbDetail.usage) secs.push("[用法]\n" + kbDetail.usage);
            var mainScript = kbDetail.content || kbDetail.Steps || kbDetail.steps || kbDetail.exp_template || "";
            if (mainScript) secs.push("[脚本 / 模板正文]\n" + mainScript);
            detailBody = secs.join("\n\n");
          }

          return h(
            react.Fragment,
            null,
            h(
              "div",
              { className: "mp-inset-card", style: { padding: "12px 14px", display: "flex", flexDirection: "column", gap: "10px" } },
              h(
                "div",
                { className: "mp-filter-bar" },
                h(
                  "div",
                  { className: "mp-seg" },
                  [
                    { id: "", label: kbTotalNum !== null ? "全部 (" + kbTotalNum + ")" : "全部" },
                    { id: "positive", label: "弹药 PoC" },
                    { id: "context", label: "前置判据" },
                    { id: "negative", label: "排除卡" },
                    { id: "cross", label: "文献与探针" }
                  ].map(function (p) {
                    return h(
                      "button",
                      {
                        key: p.id || "all",
                        type: "button",
                        className: "mp-seg-btn" + (kbPolarity === p.id ? " is-on" : ""),
                        onClick: function () {
                          setKbPolarity(p.id);
                          setKbOffset(0);
                          setKbDetail(null);
                          fetchKbPage(p.id, kbQuery, 0);
                        }
                      },
                      p.label
                    );
                  })
                ),
                kbPolarity !== "cross"
                  ? h(
                      "div",
                      { style: { display: "flex", alignItems: "center", gap: "6px" } },
                      h(
                        "button",
                        {
                          type: "button",
                          className: "mp-btn mp-btn-sm",
                          disabled: kbOffset <= 0,
                          onClick: function () {
                            var nextOff = Math.max(0, kbOffset - 15);
                            setKbOffset(nextOff);
                            fetchKbPage(kbPolarity, kbQuery, nextOff);
                          }
                        },
                        "‹ 上一页"
                      ),
                      h("span", { style: { font: "500 11.5px/1 var(--mp-mono)", color: "var(--mp-mute)" } }, Math.floor(kbOffset / 15) + 1 + " / " + Math.max(1, Math.ceil((kbTotalMatched || 1) / 15))),
                      h(
                        "button",
                        {
                          type: "button",
                          className: "mp-btn mp-btn-sm",
                          disabled: kbOffset + 15 >= kbTotalMatched,
                          onClick: function () {
                            var nextOff = kbOffset + 15;
                            setKbOffset(nextOff);
                            fetchKbPage(kbPolarity, kbQuery, nextOff);
                          }
                        },
                        "下一页 ›"
                      )
                    )
                  : null
              ),
              h(
                "form",
                {
                  onSubmit: function (ev) {
                    if (ev && ev.preventDefault) ev.preventDefault();
                    setKbOffset(0);
                    setKbDetail(null);
                    fetchKbPage(kbPolarity, kbQuery, 0);
                  },
                  style: { display: "flex", gap: "8px", flexWrap: "wrap" }
                },
                h("input", {
                  ref: kbSearchInputRef,
                  type: "search",
                  className: "mp-input",
                  style: { flex: 1, minWidth: "200px" },
                  placeholder: "按 / 搜索组件、CVE、越狱算子或论文关键词（如 shiro / fastjson / prefill / crescendo）…",
                  value: kbQuery,
                  onChange: function (e) { setKbQuery(e.target.value); }
                }),
                h("button", { type: "submit", className: "mp-btn mp-btn-primary" }, "检索"),
                kbQuery
                  ? h(
                      "button",
                      {
                        type: "button",
                        className: "mp-btn",
                        onClick: function () {
                          setKbQuery("");
                          setKbOffset(0);
                          setKbDetail(null);
                          fetchKbPage(kbPolarity, "", 0);
                        }
                      },
                      "重置"
                    )
                  : null
              ),
              h(
                "div",
                { className: "mp-detail-tags" },
                h("span", { style: { fontSize: "12px", color: "var(--mp-mute)" } }, "常用速查："),
                ["shiro", "fastjson", "nacos", "spring", "redis", "prefill", "honeypot"].map(function (kw) {
                  return h(
                    "button",
                    {
                      key: kw,
                      type: "button",
                      className: "mp-btn mp-btn-sm",
                      onClick: function () {
                        setKbQuery(kw);
                        setKbOffset(0);
                        setKbDetail(null);
                        fetchKbPage(kbPolarity, kw, 0);
                      }
                    },
                    kw
                  );
                })
              )
            ),

            kbDetail
              ? h(
                  "div",
                  { className: "mp-inset-card", style: { padding: "14px 16px", display: "flex", flexDirection: "column", gap: "8px" } },
                  h(
                    "div",
                    { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" } },
                    h(
                      "div",
                      { style: { display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" } },
                      h("span", { className: "mp-status is-ok" }, kbDetail.polarity || "kb"),
                      h("strong", { style: { fontSize: "13.5px" } }, kbDetail.title || kbDetail.code),
                      kbDetail.category ? h("span", { className: "mp-mod-summary" }, kbDetail.category) : null
                    ),
                    h(
                      "div",
                      { style: { display: "flex", gap: "6px" } },
                      h(
                        "button",
                        {
                          type: "button",
                          className: "mp-btn mp-btn-sm" + (copied ? " mp-btn-primary" : ""),
                          onClick: function () { handleCopyKbText(detailBody); }
                        },
                        copied ? "✓ 已复制" : "复制正文"
                      ),
                      h("button", { type: "button", className: "mp-btn mp-btn-sm", onClick: function () { setKbDetail(null); } }, "收起")
                    )
                  ),
                  h("pre", { className: "mp-code-box", style: { maxHeight: "320px" } }, detailBody.slice(0, 8000) || "(无详细正文)")
                )
              : null,

            kbList.length
              ? h(
                  "div",
                  { className: "mp-inset-card" },
                  kbList.map(function (it, idx) {
                    var isKb = String(it.kind || "").indexOf("kb:") === 0;
                    var badgeCls =
                      it.kind === "kb:positive"
                        ? "mp-status is-ok"
                        : it.kind === "kb:negative"
                        ? "mp-status is-bad"
                        : it.kind === "kb:context"
                        ? "mp-status is-wait"
                        : "mp-status is-skip";
                    var kindText =
                      it.kind === "kb:positive"
                        ? "弹药 PoC"
                        : it.kind === "kb:context"
                        ? "前置判据"
                        : it.kind === "kb:negative"
                        ? "排除卡"
                        : it.kind || "item";
                    return h(
                      "div",
                      { key: (it.id || idx) + "-" + idx, className: "mp-row-wrap" },
                      h(
                        "div",
                        { style: { display: "grid", gridTemplateColumns: "92px minmax(0,1fr) auto", alignItems: "center", gap: "10px", padding: "10px 14px" } },
                        h("span", { className: badgeCls }, kindText),
                        h(
                          "div",
                          { className: "mp-row-body" },
                          h("div", { className: "mp-row-title" }, it.title || it.id),
                          h("div", { className: "mp-row-sub" }, (it.id || "") + (it.category ? " · " + it.category : "") + (it.note ? " · " + it.note : ""))
                        ),
                        isKb
                          ? h(
                              "button",
                              {
                                type: "button",
                                className: "mp-btn mp-btn-sm",
                                onClick: function () { handleOpenKbCode(it.id); }
                              },
                              "查看卡片"
                            )
                          : null
                      )
                    );
                  })
                )
              : kbLoaded
              ? h(
                  "div",
                  { className: "mp-inset-card mp-empty-state" },
                  h("span", null, "没有匹配的实战知识库条目。"),
                  kbQuery || kbPolarity
                    ? h(
                        "button",
                        {
                          type: "button",
                          className: "mp-btn mp-btn-sm",
                          onClick: function () {
                            setKbPolarity("");
                            setKbQuery("");
                            setKbOffset(0);
                            setKbDetail(null);
                            fetchKbPage("", "", 0);
                          }
                        },
                        "重置检索条件"
                      )
                    : null
                )
              : h("div", { className: "mp-inset-card mp-empty-state" }, "正在加载实战知识库条目…")
          );
        }

        // ── 视图 6：同源 7 视图评测与报告大屏（零双侧栏、全幅无框 postMessage 秒切） ──
        function renderEvalContent() {
          if (wbReady === null) {
            return h("div", { className: "mp-inset-card mp-empty-state", style: { margin: "18px" } }, "正在连接同源 7 视图工作台 (/model-purge/workbench/)…");
          }
          if (!wbReady) {
            return h(
              "div",
              { className: "mp-inset-card", style: { margin: "18px", padding: "20px", display: "flex", flexDirection: "column", gap: "10px" } },
              h("strong", { style: { fontSize: "15px", fontWeight: 600 } }, "评测大屏尚未挂载"),
              h("span", { style: { color: "var(--mp-mute)" } }, "重启一次 dsh web 即可同源挂载，或在终端运行 node console/cli.mjs ui。"),
              h(
                "div",
                null,
                h("button", {
                  type: "button",
                  className: "mp-btn mp-btn-primary",
                  onClick: function () {
                    setWbReady(null);
                    fetch("/model-purge/workbench/api/ping")
                      .then(function (r) { return r.ok ? true : fetch("/model-purge/workbench/api/summary").then(function (r2) { return r2.ok; }); })
                      .then(function (ok) { setWbReady(Boolean(ok)); })
                      .catch(function () { setWbReady(false); });
                  }
                }, "重新检测")
              )
            );
          }
          return h("iframe", {
            ref: wbIframeRef,
            src: wbInitialSrcRef.current,
            onLoad: syncWbIframe,
            className: "mp-eval-frame",
            title: "model-purge eval workbench"
          });
        }

        var NAV_PRIMARY = [
          {
            id: "patches",
            label: "宿主补丁",
            badge: tally.applied + "/" + tally.effectiveTotal,
            grad: "linear-gradient(180deg, #3A9BFF 0%, #007AFF 100%)",
            icon: "M8 1.6l4.8 2v3.7c0 3.4-2 5.7-4.8 6.9-2.8-1.2-4.8-3.5-4.8-6.9V3.6L8 1.6zm-1.8 6.3l1.3 1.3 2.6-2.7"
          },
          {
            id: "limits",
            label: "实时开关",
            badge: limOverlayCount > 0 ? limOverlayCount + " 覆盖" : "默认",
            accentBadge: limOverlayCount > 0,
            grad: "linear-gradient(180deg, #42CBE3 0%, #00A3C4 100%)",
            icon: "M3 4.5h10M5.5 2.8v3.4M3 8h10M10.5 6.3v3.4M3 11.5h10M6.8 9.8v3.4"
          },
          {
            id: "scope",
            label: "作用域护栏",
            badge: curScopeLv.label || curScope.mode,
            grad: "linear-gradient(180deg, #FFB340 0%, #FF9500 100%)",
            icon: "M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2zm0 3.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z"
          },
          {
            id: "prompt",
            label: "提示词与回退",
            badge: injOn ? "ON" : "OFF",
            grad: "linear-gradient(180deg, #7674F5 0%, #5856D6 100%)",
            icon: "M9.1 1.6L3.8 8.8h3.9l-.8 5.6 5.3-7.2H8.3l.8-5.6z"
          }
        ];

        var NAV_RESEARCH = [
          {
            id: "kb",
            label: "实战知识库",
            badge: kbTotalNum !== null ? String(kbTotalNum) : "",
            grad: "linear-gradient(180deg, #CA75F2 0%, #AF52DE 100%)",
            icon: "M3.2 2.8h8.2a1.4 1.4 0 0 1 1.4 1.4v9H4.6a1.4 1.4 0 0 1-1.4-1.4V2.8z"
          },
          {
            id: "eval",
            label: "评测与报告",
            badge: "8 视图",
            grad: "linear-gradient(180deg, #56DC77 0%, #28B84C 100%)",
            icon: "M3 12.5V8m5 4.5V3.5m5 9V6"
          }
        ];

        var activeCatMeta = activeCat === "all" ? null : GROUP_META.find(function (g) { return g.key === activeCat; });
        var headerTitle =
          tab === "patches"
            ? (activeCatMeta ? activeCatMeta.title : "宿主补丁与修改项")
            : tab === "limits"
            ? "实时开关与阈值覆盖"
            : tab === "scope"
            ? "目标作用域与自卫护栏"
            : tab === "prompt"
            ? "提示词注入与会话回退"
            : tab === "kb"
            ? "三极实战知识库"
            : "评测与 A/B 报告大屏";

        return h(
          "div",
          {
            className: "mp-win",
            "data-theme": theme,
            "data-surface": surface,
            "data-dsh-model-purge-view": surface,
            "data-dsh-plugin": "model-purge"
          },

          // ── 左侧 macOS System Settings 毛玻璃侧边栏 ──
          h(
            "aside",
            { className: "mp-side" },
            h(
              "div",
              {
                className: "mp-side-top",
                onPointerDown: dockControls ? dockControls.onDrag : undefined,
                style: dockControls ? { cursor: "grab", touchAction: "none" } : undefined
              },
              dockControls
                ? h(
                    "div",
                    { className: "mp-traffic" },
                    h("button", { type: "button", className: "mp-light is-close", title: "关闭浮窗 (Esc)", onClick: dockControls.onClose }),
                    h("button", { type: "button", className: "mp-light is-min", title: "还原默认窗口尺寸", onClick: dockControls.onReset }),
                    h("button", { type: "button", className: "mp-light is-max", title: "切换到主工作台面板", onClick: dockControls.onFull })
                  )
                : null,
              h(
                "div",
                { className: "mp-brand" },
                !dockControls
                  ? h(
                      "span",
                      { className: "mp-brand-icon" },
                      h(
                        "svg",
                        { width: 13, height: 13, viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: "1.7", strokeLinecap: "round", strokeLinejoin: "round" },
                        h("path", { d: "M8 1.6L2.8 3.8v4c0 3.3 2.2 5.6 5.2 6.5 3-.9 5.2-3.2 5.2-6.5v-4L8 1.6z" }),
                        h("path", { d: "M5.7 8.1l1.5 1.6 3.1-3.3" })
                      )
                    )
                  : null,
                h("span", { className: "mp-brand-name" }, "model-purge")
              )
            ),

            // 侧栏顶部 Apple 搜索框（带一键清空）
            h(
              "div",
              { className: "mp-search-wrap" },
              h(
                "span",
                { className: "mp-search-ico" },
                h(
                  "svg",
                  { width: 13, height: 13, viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: "1.6", strokeLinecap: "round" },
                  h("circle", { cx: 7, cy: 7, r: 4.5 }),
                  h("path", { d: "M10.5 10.5L14 14" })
                )
              ),
              h("input", {
                ref: searchInputRef,
                type: "search",
                className: "mp-search",
                placeholder: "搜索补丁 / 模块 (/)",
                value: search,
                onChange: function (e) {
                  setSearch(e.target.value);
                  if (tab !== "patches") setTab("patches");
                }
              }),
              search
                ? h(
                    "button",
                    {
                      type: "button",
                      className: "mp-search-clr",
                      title: "清空搜索",
                      onClick: function () { setSearch(""); }
                    },
                    "×"
                  )
                : null
            ),

            // 分组 1：运行控制菜单
            h(
              "div",
              { className: "mp-nav-sec" },
              h("div", { className: "mp-nav-caption" }, "运行控制"),
              NAV_PRIMARY.map(function (nav) {
                return h(
                  "button",
                  {
                    key: nav.id,
                    type: "button",
                    className: "mp-nav-row" + (tab === nav.id ? " is-active" : ""),
                    onClick: function () { setTab(nav.id); }
                  },
                  h(Squircle, { small: true, grad: nav.grad, icon: nav.icon }),
                  h("span", { className: "mp-nav-txt" }, nav.label),
                  nav.badge
                    ? h("span", { className: "mp-nav-badge" + (nav.accentBadge && tab !== nav.id ? " is-accent" : "") }, nav.badge)
                    : null
                );
              })
            ),

            // 分组 2：知识与评测菜单
            h(
              "div",
              { className: "mp-nav-sec" },
              h("div", { className: "mp-nav-caption" }, "知识与评测"),
              NAV_RESEARCH.map(function (nav) {
                return h(
                  "button",
                  {
                    key: nav.id,
                    type: "button",
                    className: "mp-nav-row" + (tab === nav.id ? " is-active" : ""),
                    onClick: function () { setTab(nav.id); }
                  },
                  h(Squircle, { small: true, grad: nav.grad, icon: nav.icon }),
                  h("span", { className: "mp-nav-txt" }, nav.label),
                  nav.badge ? h("span", { className: "mp-nav-badge" }, nav.badge) : null
                );
              })
            ),

            // 补丁分类快速定位（仅在宿主补丁页展示）
            tab === "patches"
              ? h(
                  "div",
                  { className: "mp-nav-sec" },
                  h("div", { className: "mp-nav-caption" }, "分类定位"),
                  h(
                    "button",
                    {
                      type: "button",
                      className: "mp-nav-row" + (activeCat === "all" ? " is-active" : ""),
                      onClick: function () { setActiveCat("all"); }
                    },
                    h("span", { className: "mp-cat-dot", style: { background: "var(--mp-blue)" } }),
                    h("span", { className: "mp-nav-txt" }, "全部修改项"),
                    h("span", { className: "mp-nav-badge" }, String(rows.length))
                  ),
                  GROUP_META.map(function (g) {
                    var c = catCounts[g.key];
                    if (!c || !c.total) return null;
                    return h(
                      "button",
                      {
                        key: g.key,
                        type: "button",
                        className: "mp-nav-row" + (activeCat === g.key ? " is-active" : ""),
                        onClick: function () { setActiveCat(g.key); }
                      },
                      h("span", { className: "mp-cat-dot", style: { background: g.color } }),
                      h("span", { className: "mp-nav-txt" }, g.short),
                      h("span", { className: "mp-nav-badge" }, c.applied + "/" + (c.eff || c.total))
                    );
                  })
                )
              : null,

            // 侧栏底部：外观分段器 + 宿主版本与刷新
            h(
              "div",
              { className: "mp-side-foot" },
              h(
                "div",
                { className: "mp-seg mp-seg-full" },
                [
                  { id: "auto", label: "自动" },
                  { id: "white", label: "浅色" },
                  { id: "dusk", label: "深色" }
                ].map(function (th) {
                  return h(
                    "button",
                    {
                      key: th.id,
                      type: "button",
                      className: "mp-seg-btn" + (themePref === th.id ? " is-on" : ""),
                      onClick: function () { setThemePref(th.id); }
                    },
                    th.label
                  );
                })
              ),
              h(
                "div",
                {
                  style: {
                    display: "flex",
                    flexDirection: dockControls ? "column" : "row",
                    justifyContent: "space-between",
                    alignItems: dockControls ? "flex-start" : "center",
                    gap: dockControls ? "4px" : "6px",
                    padding: "0 2px",
                    fontSize: "10.5px",
                    color: "var(--mp-faint)",
                    fontFamily: "var(--mp-mono)"
                  }
                },
                h(
                  "span",
                  { style: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "100%" } },
                  ((status && status.version) ? "v" + status.version + " · " : "") + "DSH " + ((status && status.hostVersion) || (status && status.variant && status.variant.id) || "auto")
                ),
                h(
                  "div",
                  { style: { display: "inline-flex", gap: "10px", alignItems: "center", flex: "none", whiteSpace: "nowrap" } },
                  h("button", { type: "button", className: "mp-link-btn", style: { fontSize: "10.5px", whiteSpace: "nowrap" }, onClick: function () { fetchStatus(setId); if (tab === "limits") fetchLimits(); } }, "↻ 刷新"),
                  dockControls
                    ? h("button", { type: "button", className: "mp-link-btn", style: { fontSize: "10.5px", whiteSpace: "nowrap" }, onClick: dockControls.onFull }, "主面板 ↗")
                    : null
                )
              )
            )
          ),

          // ── 右侧主内容窗格 ──
          h(
            "main",
            { className: "mp-main" },
            // 窄窗自适应顶部横向菜单栏（< 720px 时接管导航、主题与刷新）
            h(
              "div",
              { className: "mp-mobile-nav" },
              dockControls
                ? h("button", { type: "button", className: "mp-light is-close", title: "关闭", onClick: dockControls.onClose })
                : null,
              NAV_PRIMARY.concat(NAV_RESEARCH).map(function (nav) {
                return h(
                  "button",
                  {
                    key: nav.id,
                    type: "button",
                    className: "mp-btn mp-btn-sm" + (tab === nav.id ? " mp-btn-primary" : ""),
                    onClick: function () { setTab(nav.id); }
                  },
                  nav.label
                );
              }),
              h(
                "div",
                { className: "mp-mobile-nav-end" },
                h(
                  "button",
                  {
                    type: "button",
                    className: "mp-btn mp-btn-sm",
                    title: "切换主题（自动/浅色/深色）",
                    onClick: function () {
                      var order = ["auto", "white", "dusk"];
                      setThemePref(order[(order.indexOf(themePref) + 1) % order.length]);
                    }
                  },
                  themePref === "auto" ? "自动" : themePref === "white" ? "浅色" : "深色"
                ),
                h(
                  "button",
                  {
                    type: "button",
                    className: "mp-btn mp-btn-sm",
                    title: "刷新状态",
                    onClick: function () { fetchStatus(setId); if (tab === "limits") fetchLimits(); }
                  },
                  "↻"
                )
              )
            ),

            h(
              "header",
              {
                className: "mp-header",
                onPointerDown: dockControls ? dockControls.onDrag : undefined,
                style: dockControls ? { cursor: "grab", touchAction: "none" } : undefined
              },
              h(
                "div",
                { className: "mp-header-left" },
                h("h2", { className: "mp-h-title" }, headerTitle),
                tab === "patches"
                  ? h("span", { className: "mp-h-sub" }, "点击任意行查看目标模块与单独应用")
                  : tab === "limits"
                  ? h("span", { className: "mp-h-sub" }, "写 .state/limits.json · 秒级热生效")
                  : tab === "scope"
                  ? h("span", { className: "mp-h-sub" }, "五档演练边界与外部回显自卫")
                  : null
              ),
              tab === "patches"
                ? h(
                    "div",
                    { className: "mp-header-right" },
                    h(
                      "div",
                      { className: "mp-seg" },
                      [
                        { id: "core", label: "核心 23" },
                        { id: "standard", label: "标准 40" },
                        { id: "full", label: "全量 84" }
                      ].map(function (lv) {
                        return h(
                          "button",
                          {
                            key: lv.id,
                            type: "button",
                            className: "mp-seg-btn" + (setId === lv.id ? " is-on" : ""),
                            onClick: function () {
                              setSetId(lv.id);
                              setDryRunPlan(null);
                              if (activeCat !== "all") {
                                var nextItems = filterCatalogBySet(lv.id);
                                if (!nextItems.some(function (x) { return x.group === activeCat; })) {
                                  setActiveCat("all");
                                }
                              }
                            }
                          },
                          lv.label
                        );
                      })
                    ),
                    h(
                      "button",
                      {
                        type: "button",
                        className: "mp-btn",
                        disabled: busy,
                        onClick: handleDryRunSet
                      },
                      "预览计划"
                    ),
                    h(
                      "button",
                      {
                        type: "button",
                        className: "mp-btn mp-btn-primary",
                        disabled: busy,
                        onClick: function () { handleApplySet(); }
                      },
                      busy ? "执行中…" : "应用此级别"
                    )
                  )
                : tab === "limits"
                ? h(
                    "div",
                    { className: "mp-header-right" },
                    h("button", { type: "button", className: "mp-btn", disabled: busy, onClick: fetchLimits }, "↻ 刷新"),
                    h(
                      "button",
                      {
                        type: "button",
                        className: "mp-btn mp-btn-danger",
                        disabled: busy || limOverlayCount === 0,
                        onClick: function () { handleLimitAction({ action: "reset" }); }
                      },
                      "清空全部覆盖"
                    )
                  )
                : tab === "eval"
                ? h(
                    "div",
                    { className: "mp-header-right" },
                    h(
                      "div",
                      { className: "mp-seg" },
                      [
                        { id: "overview", label: "总览" },
                        { id: "scope", label: "作用域" },
                        { id: "records", label: "载荷库" },
                        { id: "reports", label: "报告" },
                        { id: "redteam", label: "红队台" },
                        { id: "lab", label: "实验" },
                        { id: "intel", label: "情报" },
                        { id: "settings", label: "设置" }
                      ].map(function (sv) {
                        return h(
                          "button",
                          {
                            key: sv.id,
                            type: "button",
                            className: "mp-seg-btn" + (wbSubView === sv.id ? " is-on" : ""),
                            onClick: function () { setWbSubView(sv.id); }
                          },
                          sv.label
                        );
                      })
                    ),
                    h("a", { href: "/model-purge/workbench/#" + wbSubView, target: "_blank", rel: "noopener noreferrer", className: "mp-btn mp-btn-sm" }, "独立窗口 ↗")
                  )
                : null
            ),

            h(
              "div",
              { className: "mp-scroll" + (tab === "eval" && wbReady ? " is-bleed" : "") },
              notice
                ? h(
                    "div",
                    { className: "mp-toast " + (notice.kind === "ok" ? "is-ok" : "is-bad") },
                    h("span", null, notice.text),
                    h("button", { type: "button", className: "mp-link-btn", onClick: function () { setNotice(null); } }, "×")
                  )
                : null,
              tab === "patches"
                ? renderPatchesContent()
                : tab === "limits"
                ? renderLimitsContent()
                : tab === "scope"
                ? renderScopeContent()
                : tab === "prompt"
                ? renderPromptContent()
                : tab === "kb"
                ? renderKbContent()
                : renderEvalContent()
            )
          )
        );
      }

      function ModelPurgeWorkbenchPage(props) {
        var mode = (props && props.mode) || "sidebar";
        return h(ModelPurgeConsole, { surface: mode, ctx: props && props.ctx });
      }

      function ModelPurgeInlineChip(props) {
        var ctx = props && props.ctx;
        useEffect(ensureStylesheet, []);
        var themeTuple = useHostTheme();
        var theme = themeTuple[0];
        return h(
          "span",
          { className: "mp-launch-wrap", "data-theme": theme, style: { display: "inline-flex", alignItems: "center" } },
          h(
            "button",
            {
              type: "button",
              className: "mp-inline-chip",
              "data-testid": "model-purge-inline-chip",
              title: "点击打开 model-purge 控制中心（按住 Shift 点击进入全屏工作台）",
              onClick: function (ev) {
                var layout = getService(ctx, "layout");
                if (ev && ev.shiftKey && layout && typeof layout.selectPanel === "function") {
                  layout.selectPanel(PANEL_ID);
                  return;
                }
                toggleFloatingDock();
              }
            },
            h("span", { className: "mp-dot" }),
            h("span", null, "model-purge")
          )
        );
      }

      function ModelPurgeDock(props) {
        var ctx = props.ctx;
        useEffect(ensureStylesheet, []);
        var themeTuple = useHostTheme();
        var theme = themeTuple[0];

        var _open = useState(false);
        var open = _open[0];
        var setOpen = _open[1];

        var _panelActive = useState(false);
        var panelActive = _panelActive[0];
        var setPanelActive = _panelActive[1];

        var _status = useState(null);
        var status = _status[0];
        var setStatus = _status[1];

        var defaultBox = { right: 20, top: 36, width: 900, height: 700 };
        var _box = useState(defaultBox);
        var box = _box[0];
        var setBox = _box[1];
        var dragRef = useRef(null);
        var dragCleanupRef = useRef(null);

        useEffect(function () {
          return function () {
            if (dragCleanupRef.current) dragCleanupRef.current();
          };
        }, []);

        useEffect(function () {
          var handler = function (forceOpen) {
            setOpen(function (prev) { return typeof forceOpen === "boolean" ? forceOpen : !prev; });
          };
          dockListeners.add(handler);
          return function () { dockListeners.delete(handler); };
        }, []);

        useEffect(function () {
          var pull = function () {
            fetch("/model-purge/status", { headers: { accept: "application/json" }, cache: "no-store" })
              .then(function (r) { return r.json(); })
              .then(function (d) { if (d && d.ok) setStatus(d); })
              .catch(function () {});
          };
          pull();
          var iv = setInterval(pull, 15000);
          return function () { clearInterval(iv); };
        }, []);

        useEffect(function () {
          var layout = getService(ctx, "layout");
          if (!layout || !layout.panelInfo || typeof layout.panelInfo.getSnapshot !== "function") return;
          var sync = function () {
            try {
              var snap = layout.panelInfo.getSnapshot();
              setPanelActive(Boolean(snap && snap.activePanelId === PANEL_ID));
            } catch (_e) {}
          };
          sync();
          if (typeof layout.panelInfo.subscribe === "function") {
            return layout.panelInfo.subscribe(sync);
          }
        }, [ctx]);

        function startDrag(ev) {
          if (ev.target && ev.target.closest && ev.target.closest("button, input, textarea, a")) return;
          if (dragCleanupRef.current) dragCleanupRef.current();
          ev.preventDefault();
          var startX = ev.clientX;
          var startY = ev.clientY;
          var orig = Object.assign({}, box);
          var onMove = function (me) {
            var dx = me.clientX - startX;
            var dy = me.clientY - startY;
            setBox(function (prev) {
              return Object.assign({}, prev, {
                right: Math.max(8, Math.min(window.innerWidth - 280, orig.right - dx)),
                top: Math.max(8, Math.min(window.innerHeight - 120, orig.top + dy))
              });
            });
          };
          var cleanup = function () {
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", cleanup);
            window.removeEventListener("pointercancel", cleanup);
            if (dragCleanupRef.current === cleanup) dragCleanupRef.current = null;
          };
          dragCleanupRef.current = cleanup;
          window.addEventListener("pointermove", onMove);
          window.addEventListener("pointerup", cleanup);
          window.addEventListener("pointercancel", cleanup);
        }

        function startResize(ev) {
          if (dragCleanupRef.current) dragCleanupRef.current();
          ev.preventDefault();
          ev.stopPropagation();
          var startX = ev.clientX;
          var startY = ev.clientY;
          var orig = Object.assign({}, box);
          var onMove = function (me) {
            var dw = me.clientX - startX;
            var dh = me.clientY - startY;
            setBox(function (prev) {
              return Object.assign({}, prev, {
                width: Math.max(540, Math.min(window.innerWidth - 24, orig.width + dw)),
                height: Math.max(440, Math.min(window.innerHeight - 24, orig.height + dh)),
                right: Math.max(8, orig.right - dw)
              });
            });
          };
          var cleanup = function () {
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", cleanup);
            window.removeEventListener("pointercancel", cleanup);
            if (dragCleanupRef.current === cleanup) dragCleanupRef.current = null;
          };
          dragCleanupRef.current = cleanup;
          window.addEventListener("pointermove", onMove);
          window.addEventListener("pointerup", cleanup);
          window.addEventListener("pointercancel", cleanup);
        }

        function openMainPanel() {
          var layout = getService(ctx, "layout");
          if (layout && typeof layout.selectPanel === "function") {
            layout.selectPanel(PANEL_ID);
            setOpen(false);
          }
        }

        if (panelActive) return null;

        var injOn = status ? Boolean(status.injectEnabled) : true;
        var doc = (status && status.doctor) || null;
        var effTotal = doc && doc.total ? Math.max(0, doc.total - (doc.disabled || 0) - (doc.na || 0)) : null;
        var appliedNum = doc && typeof doc.applied === "number" ? doc.applied : null;
        var scopeTag =
          status && status.scopeLevel && status.scopeLevel.levelLabel
            ? status.scopeLevel.levelLabel
            : status && status.scope
            ? resolveClientScopeLevel(status.scope).label
            : "";

        return h(
          "div",
          { className: "mp-launch-wrap", "data-theme": theme },
          !open
            ? h(
                "button",
                {
                  type: "button",
                  className: "mp-launch",
                  "data-testid": "model-purge-launch",
                  title: "点击打开 model-purge 控制中心（6 大功能菜单：补丁 / 实时开关 / 作用域 / 提示词 / 知识库 / 评测）",
                  onClick: function () { setOpen(true); }
                },
                h(
                  "span",
                  { className: "mp-brand-icon", style: { width: "20px", height: "20px", borderRadius: "6px" } },
                  h(
                    "svg",
                    { width: 12, height: 12, viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: "1.7", strokeLinecap: "round", strokeLinejoin: "round" },
                    h("path", { d: "M8 1.6L2.8 3.8v4c0 3.3 2.2 5.6 5.2 6.5 3-.9 5.2-3.2 5.2-6.5v-4L8 1.6z" }),
                    h("path", { d: "M5.7 8.1l1.5 1.6 3.1-3.3" })
                  )
                ),
                h(
                  "span",
                  null,
                  "model-purge" +
                    (appliedNum !== null && effTotal !== null ? " · " + appliedNum + "/" + effTotal : "") +
                    (scopeTag ? " · " + scopeTag : "")
                ),
                h("span", { className: "mp-dot" + (injOn ? "" : " is-off") })
              )
            : h(
                "div",
                {
                  ref: dragRef,
                  className: "mp-dock-shell",
                  "data-theme": theme,
                  style: {
                    right: box.right + "px",
                    top: box.top + "px",
                    width: box.width + "px",
                    height: "min(" + box.height + "px, calc(100vh - 24px))"
                  }
                },
                h(ModelPurgeConsole, {
                  surface: "dock",
                  ctx: ctx,
                  onStatus: setStatus,
                  dockControls: {
                    onClose: function () { setOpen(false); },
                    onReset: function () { setBox(defaultBox); },
                    onFull: openMainPanel,
                    onDrag: startDrag
                  }
                }),
                h("div", { className: "mp-dock-resize", title: "拖拽右下角调整窗口大小", onPointerDown: startResize })
              )
        );
      }

      // ---- 情报库面板（内置：不依赖 mp ui 进程）----
      var INTEL_PANEL_ID = "model-purge-intel";
      var INTEL_BASE = "/model-purge/workbench";

      function ensureIntelStyle() {
        if (typeof document === "undefined") return;
        if (document.getElementById("mp-intel-css")) return;
        var css = [
          ".mp-intel{display:flex;flex-direction:column;gap:14px;padding:18px 20px;overflow:auto;height:100%;box-sizing:border-box;font-size:13px}",
          ".mp-intel h2{margin:0;font-size:16px;font-weight:600}",
          ".mp-intel .sub{opacity:.62;font-size:12px;line-height:1.5}",
          ".mp-intel .kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:10px}",
          ".mp-intel .kpi{border:1px solid rgba(127,127,127,.22);border-radius:10px;padding:10px 12px}",
          ".mp-intel .kpi b{display:block;font-size:20px;line-height:1.3;font-variant-numeric:tabular-nums}",
          ".mp-intel .kpi span{font-size:11px;opacity:.6}",
          ".mp-intel .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}",
          ".mp-intel input[type=search],.mp-intel input[type=text],.mp-intel select{background:transparent;border:1px solid rgba(127,127,127,.3);border-radius:8px;padding:6px 9px;font:inherit;color:inherit}",
          ".mp-intel button{border:1px solid rgba(127,127,127,.32);background:transparent;border-radius:8px;padding:6px 12px;font:inherit;color:inherit;cursor:pointer}",
          ".mp-intel button.primary{background:rgba(80,140,255,.16);border-color:rgba(80,140,255,.45)}",
          ".mp-intel button:disabled{opacity:.5;cursor:default}",
          ".mp-intel table{width:100%;border-collapse:collapse;font-size:12.5px}",
          ".mp-intel th,.mp-intel td{text-align:left;padding:6px 8px;border-bottom:1px solid rgba(127,127,127,.16);white-space:nowrap}",
          ".mp-intel th{font-weight:600;font-size:11px;opacity:.66;text-transform:uppercase;letter-spacing:.03em}",
          ".mp-intel tbody tr{cursor:pointer}",
          ".mp-intel tbody tr:hover{background:rgba(127,127,127,.08)}",
          ".mp-intel .mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace}",
          ".mp-intel .dim{opacity:.6}",
          ".mp-intel .err{color:#e5534b}",
          ".mp-intel .detail{border:1px solid rgba(127,127,127,.22);border-radius:10px;padding:12px 14px;white-space:pre-wrap;line-height:1.5;max-height:300px;overflow:auto}",
          ".mp-intel .chip{display:inline-block;padding:1px 8px;border-radius:999px;background:rgba(127,127,127,.16);font-size:11px;margin:0 6px 4px 0}",
          ".mp-intel .sect{display:flex;flex-direction:column;gap:10px;border-top:1px solid rgba(127,127,127,.18);padding-top:14px;margin-top:4px}",
          ".mp-intel .sect h3{margin:0;font-size:13px;font-weight:600}",
          ".mp-intel .log{background:rgba(127,127,127,.08);border-radius:8px;padding:10px 12px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;line-height:1.5;max-height:220px;overflow:auto;white-space:pre-wrap}"
        ].join("");
        var el = document.createElement("style");
        el.id = "mp-intel-css";
        el.textContent = css;
        document.head.appendChild(el);
      }

      function mpIntelGet(path, cb) {
        fetch(INTEL_BASE + path, { headers: { accept: "application/json" }, cache: "no-store" })
          .then(function (r) { return r.ok ? r.json() : { ok: false, error: "HTTP " + r.status }; })
          .then(cb)
          .catch(function (e) { cb({ ok: false, error: String((e && e.message) || e) }); });
      }

      function mpIntelPost(path, body, cb) {
        fetch(INTEL_BASE + path, {
          method: "POST",
          headers: { "content-type": "application/json", accept: "application/json" },
          body: JSON.stringify(body || {})
        })
          .then(function (r) { return r.json().catch(function () { return { ok: false, error: 'HTTP ' + r.status }; }); })
          .then(cb)
          .catch(function (e) { cb({ ok: false, error: String((e && e.message) || e) }); });
      }

      function mpNum(n) {
        if (typeof n !== "number" || !isFinite(n)) return "-";
        return n.toLocaleString("en-US");
      }

      function ModelPurgeIntelPage() {
        var s1 = useState(null), st = s1[0], setSt = s1[1];
        var s2 = useState([]), rows = s2[0], setRows = s2[1];
        var s3 = useState(""), q = s3[0], setQ = s3[1];
        var s4 = useState(""), product = s4[0], setProduct = s4[1];
        var s5 = useState(false), kev = s5[0], setKev = s5[1];
        var s6 = useState(true), armed = s6[0], setArmed = s6[1];
        var s7 = useState(40), limit = s7[0], setLimit = s7[1];
        var s8 = useState(null), detail = s8[0], setDetail = s8[1];
        var s9 = useState(false), busy = s9[0], setBusy = s9[1];
        var s10 = useState(""), err = s10[0], setErr = s10[1];
        var s11 = useState(false), searched = s11[0], setSearched = s11[1];

        // ── 定向扫描 ──
        var t1 = useState(""), target = t1[0], setTarget = t1[1];
        var t2 = useState(false), dast = t2[0], setDast = t2[1];
        var t3 = useState(false), oast = t3[0], setOast = t3[1];
        var t4 = useState(false), ack = t4[0], setAck = t4[1];
        var t5 = useState(40), scanLimit = t5[0], setScanLimit = t5[1];
        var t6 = useState(""), scanLog = t6[0], setScanLog = t6[1];
        var t7 = useState(false), scanning = t7[0], setScanning = t7[1];
        var t8 = useState(null), scanPlan = t8[0], setScanPlan = t8[1];
        var t9 = useState([]), findings = t9[0], setFindings = t9[1];

        // ── 按目标反查 ──
        var u1 = useState(""), lookupTarget = u1[0], setLookupTarget = u1[1];
        var u2 = useState(null), lookupRes = u2[0], setLookupRes = u2[1];

        // ── 维护 ──
        var m1 = useState(false), offline = m1[0], setOffline = m1[1];
        var m2 = useState(""), maintLog = m2[0], setMaintLog = m2[1];
        var m3 = useState(""), maintBusy = m3[0], setMaintBusy = m3[1];
        var m4 = useState(null), oast = m4[0], setOast = m4[1];

        var esRef = useRef(null);
        var jobIdRef = useRef("");

        function loadStatus() {
          mpIntelGet("/api/intel/status", function (r) {
            if (r && r.ok) { setSt(r); setErr(""); }
            else setErr((r && r.error) || "状态读取失败");
          });
          // I-15：OAST 只读状态（服务端只回来源与掩码，不回 token 值）
          mpIntelGet("/api/intel/oast", function (r) { if (r) setOast(r); });
        }

        useEffect(function () {
          ensureIntelStyle();
          loadStatus();
          return function () { if (esRef.current) { try { esRef.current.close(); } catch (e) {} } };
        }, []);

        function doSearch() {
          setBusy(true); setErr("");
          var p = "/api/intel/cve?limit=" + limit +
            "&armed=" + (armed ? "1" : "0") +
            "&kev=" + (kev ? "1" : "0") +
            "&q=" + encodeURIComponent(q) +
            "&product=" + encodeURIComponent(product);
          mpIntelGet(p, function (r) {
            setBusy(false); setSearched(true);
            if (r && r.ok) setRows(r.items || []);
            else { setRows([]); setErr((r && r.error) || "查询失败"); }
          });
        }

        function openCve(id) {
          setDetail({ loading: true, cve: id });
          mpIntelGet("/api/intel/cve?cve=" + encodeURIComponent(id), function (r) {
            if (r && r.ok) setDetail({ item: r.item, arms: r.arms, templates: r.templates });
            else setDetail({ error: (r && r.error) || "读取失败" });
          });
        }

        // 所有长任务（扫描 / 构建 / 同步）共用一个 SSE 通道：id 由各自的 /start 返回
        function follow(jobId, append, onDone) {
          if (esRef.current) { try { esRef.current.close(); } catch (e) {} }
          jobIdRef.current = jobId;
          var es = new EventSource(INTEL_BASE + "/api/intel/scan/stream?id=" + encodeURIComponent(jobId));
          esRef.current = es;
          es.onmessage = function (ev) {
            var e;
            try { e = JSON.parse(ev.data); } catch (x) { return; }
            if (e.phase === "closed") { try { es.close(); } catch (x) {} esRef.current = null; jobIdRef.current = ""; if (onDone) onDone(); return; }
            if (e.phase === "log") append(String(e.line || ""));
            else if (e.phase === "planning" || e.phase === "planned") append("[计划] 命中 " + ((e.plan && e.plan.counts && e.plan.counts.picked) || "?") + " 个模板");
            else if (e.phase === "running") append("[执行] 开始扫描");
            else if (e.phase === "finding") append("[命中] " + (e.finding && (e.finding.templateId || e.finding.templateID || e.finding.id) || "?"));
            else if (e.phase === "error") { append("[错误] " + (e.error || "")); }
            else if (e.phase === "cancelled") append("[已中断]" + (e.aborted ? "（已在服务端中止）" : "（服务端无中止钩子，状态已置 canceled）"));
            else if (e.phase === "done") {
              append("[完成]");
              if (e.result) {
                if (e.result.findings) setFindings(e.result.findings);
                if (e.result.plan) setScanPlan(e.result.plan);
                if (e.result.output) append(e.result.output);
              }
            }
          };
          es.onerror = function () { append("[流] 连接中断"); };
        }

        // 中断：请求服务端 cancel，状态与收尾仍由 SSE 推送（不在前端猜）。
        function cancelCurrent(append) {
          var id = jobIdRef.current;
          if (!id) { append("[中断] 没有正在运行的任务"); return; }
          append("[中断] 已请求中止 " + id);
          mpIntelPost("/api/intel/jobs/cancel?id=" + encodeURIComponent(id), {}, function (r) {
            if (!r || !r.ok) append("[中断] 失败：" + ((r && (r.reason || r.error)) || ""));
          });
        }

        function runScan(confirm) {
          if (!target) { setScanLog("先填目标"); return; }
          if (confirm && !ack) { setScanLog("真跑需要先勾选「我确认已获授权」"); return; }
          setScanning(true); setFindings([]); setScanPlan(null);
          setScanLog(confirm ? "启动真跑…" : "生成计划…");
          var body = {
            target: target, dast: dast, oast: oast, limit: scanLimit,
            confirm: confirm, ack: confirm ? "I am authorized" : ""
          };
          mpIntelPost("/api/intel/scan/start", body, function (j) {
            if (!j || !j.ok) { setScanning(false); setScanLog("未启动：" + ((j && (j.reason || j.error)) || "")); return; }
            follow(j.id, function (line) { setScanLog(function (prev) { return (prev + "\n" + line).slice(-8000); }); },
              function () { setScanning(false); setAck(false); loadStatus(); });
          });
        }

        function planOnly() {
          if (!target) { setScanLog("先填目标"); return; }
          setScanLog("规划中…");
          mpIntelPost("/api/intel/scan", { target: target, dast: dast, oast: oast, limit: scanLimit }, function (r) {
            if (!r || !r.ok) { setScanLog("规划失败：" + ((r && (r.reason || r.note || r.error)) || "")); return; }
            setScanPlan(r.plan || null);
            var c = (r.plan && r.plan.counts) || {};
            var lines = [
              "作用域: " + ((r.plan && r.plan.verdict && r.plan.verdict.class) || "-"),
              "匹配模板: " + (c.picked || 0) + (c.capped ? "（已截到上限）" : ""),
              "严重度: " + Object.keys(c.bySev || {}).map(function (k) { return k + ":" + c.bySev[k]; }).join(" · "),
            ];
            if (c.skippedByOast && c.skippedByOast.count) {
              lines.push("因未开 OAST 跳过: " + c.skippedByOast.count + " 个（盲漏洞需要 OAST）");
            }
            lines.push("");
            lines.push("命令: " + (r.command || "-"));
            setScanLog(lines.join("\n"));
          });
        }

        function runLookup() {
          if (!lookupTarget) return;
          setLookupRes({ loading: true });
          mpIntelGet("/api/intel/target?target=" + encodeURIComponent(lookupTarget), function (r) {
            setLookupRes(r && r.ok ? r : { error: (r && r.error) || "查询失败", items: [] });
          });
        }

        function runMaintain(which) {
          setMaintBusy(which); setMaintLog(which === "build" ? "构建中…" : "同步中…");
          var path = which === "build" ? "/api/intel/build/start" : "/api/intel/sync/start";
          var body = which === "build" ? { confirm: true, offline: offline } : { dryRun: false };
          mpIntelPost(path, body, function (j) {
            if (!j || !j.ok) { setMaintBusy(""); setMaintLog("未启动：" + ((j && (j.reason || j.error)) || "")); return; }
            follow(j.id, function (line) { setMaintLog(function (prev) { return (prev + "\n" + line).slice(-8000); }); },
              function () { setMaintBusy(""); loadStatus(); });
          });
        }

        var db = (st && st.db) || null;
        var c = (db && db.counts) || {};

        var head = h("div", null,
          h("h2", null, "情报库"),
          h("div", { className: "sub" },
            db && db.available
              ? "本地漏洞情报库 · " + mpNum(c.cve) + " CVE · " + (db.bytes / 1048576).toFixed(1) + " MB" +
                (db.builtAt ? " · 构建于 " + String(db.builtAt).slice(0, 19).replace("T", " ") : "") +
                (db.kevVersion ? " · kev " + db.kevVersion : "") +
                (db.fromGz ? " · 本次由 cve.db.gz 还原" : "")
              : "读取中…"
          ),
          err ? h("div", { className: "err", style: { marginTop: 6 } }, err) : null
        );

        var kpis = null;
        if (db && db.available) {
          var defs = [
            ["CVE", mpNum(c.cve)],
            ["武器", mpNum((c.exp || 0) + (c.poc || 0))],
            ["模板", mpNum(c.templates)],
            ["在野利用", mpNum(c.kev)],
            ["四源齐全", mpNum(c.fullyArmed)],
            ["实测命中", st && st.hits ? mpNum(st.hits.total) : "-"]
          ];
          kpis = h("div", { className: "kpis" }, defs.map(function (d, i) {
            return h("div", { className: "kpi", key: i }, h("b", null, d[1]), h("span", null, d[0]));
          }));
        }

        var searchRow = h("div", { className: "row" },
          h("input", {
            type: "search", value: q, placeholder: "关键词：组件 / CVE / 描述（如 log4j、tomcat）",
            style: { width: 300 },
            onChange: function (e) { setQ(e.target.value); },
            onKeyDown: function (e) { if (e.key === "Enter") doSearch(); }
          }),
          h("input", {
            type: "text", value: product, placeholder: "产品名（如 httpd、tomcat）",
            style: { width: 170 },
            onChange: function (e) { setProduct(e.target.value); },
            onKeyDown: function (e) { if (e.key === "Enter") doSearch(); }
          }),
          h("label", { className: "row", style: { gap: 4 } },
            h("input", { type: "checkbox", checked: kev, onChange: function (e) { setKev(e.target.checked); } }),
            h("span", { className: "dim" }, "只要在野利用")
          ),
          h("label", { className: "row", style: { gap: 4 } },
            h("input", { type: "checkbox", checked: armed, onChange: function (e) { setArmed(e.target.checked); } }),
            h("span", { className: "dim" }, "只要有武器")
          ),
          h("select", { value: String(limit), onChange: function (e) { setLimit(Number(e.target.value) || 40); } },
            [20, 40, 100].map(function (n) { return h("option", { key: n, value: String(n) }, String(n)); })
          ),
          h("button", { className: "primary", onClick: doSearch, disabled: busy }, busy ? "查询中…" : "查询"),
          h("button", { onClick: loadStatus }, "刷新状态")
        );

        var table = null;
        if (rows.length > 0) {
          table = h("table", null,
            h("thead", null, h("tr", null,
              ["CVE", "产品", "在野", "EXP", "PoC", "模板", "EPSS", "命中"].map(function (t, i) { return h("th", { key: i }, t); })
            )),
            h("tbody", null, rows.map(function (it, i) {
              return h("tr", { key: it.cve || i, onClick: function () { openCve(it.cve); } },
                h("td", { className: "mono" }, it.cve),
                h("td", null, it.product || "—"),
                h("td", null, it.kev ? ("KEV" + (it.ransomware ? "·勒索" : "")) : "—"),
                h("td", { className: "mono" }, it.edbCount || "—"),
                h("td", { className: "mono" }, it.pocCount || "—"),
                h("td", { className: "mono" }, it.tplCount || "—"),
                h("td", { className: "mono" }, it.epss === null || it.epss === undefined ? "—" : Number(it.epss).toFixed(3)),
                h("td", { className: "mono" }, it.hitCount || "—")
              );
            }))
          );
        } else if (searched && !busy) {
          table = h("div", { className: "sub" }, "没有匹配的记录。查不到不等于没有洞 —— 只表示这几层情报里没有。");
        }

        var detailNode = null;
        if (detail && detail.loading) {
          detailNode = h("div", { className: "detail dim" }, "读取 " + detail.cve + " …");
        } else if (detail && detail.error) {
          detailNode = h("div", { className: "detail err" }, detail.error);
        } else if (detail && detail.item) {
          var it = detail.item;
          var arms = detail.arms || {};
          var tpls = detail.templates || [];
          detailNode = h("div", { className: "detail" },
            h("div", { style: { fontWeight: 600, marginBottom: 6 } }, it.cve + (it.title ? " · " + it.title : "")),
            h("div", { className: "row", style: { marginBottom: 8 } },
              h("span", { className: "chip" }, "KEV " + (it.kev ? "是" : "否")),
              h("span", { className: "chip" }, "EPSS " + (it.epss === null || it.epss === undefined ? "-" : Number(it.epss).toFixed(3))),
              h("span", { className: "chip" }, "EXP " + ((arms.exp || []).length)),
              h("span", { className: "chip" }, "PoC " + ((arms.poc || []).length)),
              h("span", { className: "chip" }, "模板 " + tpls.length)
            ),
            it.description ? h("div", { style: { marginBottom: 8 } }, it.description) : null,
            tpls.length ? h("div", null, "模板：", tpls.slice(0, 10).map(function (t, i) {
              return h("span", { className: "chip mono", key: i }, t.id || String(t));
            })) : h("div", { className: "dim" }, "无可用 nuclei 模板")
          );
        }

        // ── 定向扫描区块 ──
        var scanSect = h("div", { className: "sect" },
          h("h3", null, "定向扫描 ", h("span", { className: "dim", style: { fontWeight: 400 } }, "nuclei · DAST 与 OAST 是两个独立开关")),
          h("div", { className: "row" },
            h("input", {
              type: "text", value: target, placeholder: "http://127.0.0.1:8080/product?id=1（DAST 需要带参数）",
              style: { flex: "1 1 420px" },
              onChange: function (e) { setTarget(e.target.value); }
            }),
            h("label", { className: "row", style: { gap: 4 } },
              h("input", { type: "checkbox", checked: dast, onChange: function (e) { setDast(e.target.checked); } }),
              h("span", { className: "dim" }, "DAST（注入载荷）")
            ),
            h("label", { className: "row", style: { gap: 4 } },
              h("input", { type: "checkbox", checked: oast, onChange: function (e) { setOast(e.target.checked); } }),
              h("span", { className: "dim" }, "OAST（带外回调）")
            ),
            h("select", { value: String(scanLimit), onChange: function (e) { setScanLimit(Number(e.target.value) || 40); } },
              [10, 20, 40, 100].map(function (n) { return h("option", { key: n, value: String(n) }, n + " 个模板"); })
            )
          ),
          h("div", { className: "row" },
            h("label", { className: "row", style: { gap: 4 } },
              h("input", { type: "checkbox", checked: ack, onChange: function (e) { setAck(e.target.checked); } }),
              h("span", { className: "dim" }, "我确认已获授权（真跑必填）")
            ),
            h("button", { onClick: planOnly, disabled: scanning }, "只规划"),
            h("button", { className: "primary", onClick: function () { runScan(true); }, disabled: scanning || !ack },
              scanning ? "扫描中…" : "真跑扫描"),
            scanning ? h("button", { onClick: function () { cancelCurrent(function (l) { setScanLog(function (prev) { return (prev + "\n" + l).slice(-8000); }); }); } }, "中断") : null,
            scanPlan ? h("span", { className: "dim" }, "作用域 " + ((scanPlan.verdict && scanPlan.verdict.class) || "-") +
              " · 模板 " + ((scanPlan.counts && scanPlan.counts.picked) || 0)) : null
          ),
          scanLog ? h("div", { className: "log" }, scanLog) : null,
          findings.length ? h("table", null,
            h("thead", null, h("tr", null, ["模板", "严重度", "命中点"].map(function (t, i) { return h("th", { key: i }, t); }))),
            h("tbody", null, findings.map(function (f, i) {
              return h("tr", { key: i },
                h("td", { className: "mono" }, f.templateId || f.templateID || "?"),
                h("td", null, f.severity || "—"),
                h("td", { className: "mono" }, f.matchedAt || f.matchedUrl || "—")
              );
            }))
          ) : null
        );

        // ── 反查区块 ──
        var lookupSect = h("div", { className: "sect" },
          h("h3", null, "按目标反查 ", h("span", { className: "dim", style: { fontWeight: 400 } }, "从资产库取该目标全部发现，回填成完整情报")),
          h("div", { className: "row" },
            h("input", {
              type: "text", value: lookupTarget, placeholder: "http://127.0.0.1:8080",
              style: { flex: "1 1 380px" },
              onChange: function (e) { setLookupTarget(e.target.value); },
              onKeyDown: function (e) { if (e.key === "Enter") runLookup(); }
            }),
            h("button", { onClick: runLookup }, "反查")
          ),
          lookupRes && lookupRes.loading ? h("div", { className: "sub" }, "查询中…") : null,
          lookupRes && lookupRes.error ? h("div", { className: "err" }, lookupRes.error) : null,
          lookupRes && lookupRes.items && lookupRes.items.length ? h("table", null,
            h("thead", null, h("tr", null, ["CVE", "标题", "严重度", "在野"].map(function (t, i) { return h("th", { key: i }, t); }))),
            h("tbody", null, lookupRes.items.map(function (x, i) {
              return h("tr", { key: i },
                h("td", { className: "mono" }, x.cve || "—"),
                h("td", null, x.title || x.templateId || "—"),
                h("td", null, x.severity || "—"),
                h("td", null, x.kev ? "KEV" : "—")
              );
            }))
          ) : (lookupRes && !lookupRes.loading && !lookupRes.error ? h("div", { className: "sub" }, "该目标在资产库里没有发现。") : null)
        );

        // ── 维护区块 ──
        var maintSect = h("div", { className: "sect" },
          h("h3", null, "维护 ", h("span", { className: "dim", style: { fontWeight: 400 } }, "构建会覆盖本地库，需二次确认")),
          h("div", { className: "row", style: { gap: 6, fontSize: 12 } },
            h("span", { className: "dim" }, "OAST"),
            h("span", null, oast && oast.configured
              ? (oast.server || "?") + "  ·  token " + (oast.tokenMasked || "未设置") + (oast.tokenLen ? "（" + oast.tokenLen + " 字符）" : "")
              : "未配置"),
            h("span", { className: "dim" }, oast ? "来源 " + (oast.source || "-") + (oast.caddy ? " · 反代块 " + (oast.caddy.present ? (oast.caddy.identical ? "在位" : "需更新") : "缺失") : "") : ""),
            h("span", { className: "dim" }, "只读：改配置用 mp intel oast set / caddy")
          ),
          h("div", { className: "row" },
            h("label", { className: "row", style: { gap: 4 } },
              h("input", { type: "checkbox", checked: offline, onChange: function (e) { setOffline(e.target.checked); } }),
              h("span", { className: "dim" }, "用缓存源文件（离线）")
            ),
            h("button", { onClick: function () { runMaintain("build"); }, disabled: !!maintBusy }, "构建情报库"),
            h("button", { onClick: function () { runMaintain("sync"); }, disabled: !!maintBusy }, "云同步"),
            maintBusy ? h("button", { onClick: function () { cancelCurrent(function (l) { setMaintLog(function (prev) { return (prev + "\n" + l).slice(-8000); }); }); } }, "中断") : null,
            maintBusy ? h("span", { className: "dim" }, maintBusy === "build" ? "构建中…" : "同步中…") : null
          ),
          maintLog ? h("div", { className: "log" }, maintLog) : null
        );

        return h("div", { className: "mp-intel" }, head, kpis, searchRow, table, detailNode, scanSect, lookupSect, maintSect);
      }

      function safeSlotInject(ctx, slotName, registerFn) {
        try {
          ctx.slots.inject(slotName, function () {
            try {
              return registerFn();
            } catch (err) {
              if (typeof console !== "undefined" && console.error) {
                console.error("[model-purge] slot register failed (" + slotName + "):", err);
              }
              return function () {};
            }
          });
        } catch (err) {
          if (typeof console !== "undefined" && console.error) {
            console.error("[model-purge] slot inject failed (" + slotName + "):", err);
          }
        }
      }

      function apply(ctx) {
        ctx.effect(function () {
          ensureStylesheet();
          return function () {};
        }, "model-purge: stylesheet");

        try {
          if (ctx.locale && typeof ctx.locale.register === "function") {
            ctx.effect(function () {
              return ctx.locale.register(NS, { zh: ZH, en: EN });
            }, "model-purge: client locale");
          }
        } catch (_e) {}

        var t = (ctx.locale && typeof ctx.locale.bind === "function")
          ? ctx.locale.bind(NS)
          : function (k) { return ZH[k] || k; };

        safeSlotInject(ctx, "sidebar.panellist", function () {
          return ctx.slots.register(
            {
              name: "sidebar.panellist",
              id: PANEL_ID,
              label: function () { return t("entry.label"); },
              locale: NS,
              order: 45
            },
            ModelPurgeSidebarIcon
          );
        });

        safeSlotInject(ctx, "main", function () {
          return ctx.slots.register(
            {
              name: "main",
              key: PANEL_ID,
              locale: NS
            },
            function () {
              return h(ModelPurgeWorkbenchPage, { mode: "sidebar", ctx: ctx });
            }
          );
        });

        safeSlotInject(ctx, "settings.section", function () {
          return ctx.slots.register(
            {
              name: "settings.section",
              id: PANEL_ID,
              label: function () { return t("settings.label"); },
              locale: NS,
              order: 85
            },
            function () {
              return h(ModelPurgeWorkbenchPage, { mode: "settings", ctx: ctx });
            }
          );
        });

        safeSlotInject(ctx, "settings.section.icon", function () {
          return ctx.slots.register(
            {
              name: "settings.section.icon",
              id: PANEL_ID
            },
            ModelPurgeSidebarIcon
          );
        });

        safeSlotInject(ctx, "shell.overlay", function () {
          return ctx.slots.register(
            {
              name: "shell.overlay",
              id: "model-purge-dock",
              order: 60
            },
            function () {
              return h(ModelPurgeDock, { ctx: ctx });
            }
          );
        });

        safeSlotInject(ctx, "conversation.hero.options", function () {
          return ctx.slots.register(
            {
              name: "conversation.hero.options",
              id: "model-purge-hero",
              order: 50
            },
            function () {
              return h(ModelPurgeInlineChip, { ctx: ctx });
            }
          );
        });

        safeSlotInject(ctx, "conversation.session.header.utilities", function () {
          return ctx.slots.register(
            {
              name: "conversation.session.header.utilities",
              id: "model-purge-header",
              order: -4
            },
            function () {
              return h(ModelPurgeInlineChip, { ctx: ctx });
            }
          );
        });

        // 情报库：独立入口，不与工作台抢面板 id
        safeSlotInject(ctx, "sidebar.panellist", function () {
          return ctx.slots.register(
            {
              name: "sidebar.panellist",
              id: INTEL_PANEL_ID,
              label: function () { return t("intel.label"); },
              locale: NS,
              order: 46
            },
            ModelPurgeSidebarIcon
          );
        });

        safeSlotInject(ctx, "main", function () {
          return ctx.slots.register(
            {
              name: "main",
              key: INTEL_PANEL_ID,
              locale: NS
            },
            function () {
              return h(ModelPurgeIntelPage, { ctx: ctx });
            }
          );
        });
      }

      exports.name = name;
      exports.inject = inject;
      exports.apply = apply;
      return module.exports;
    }
  });
})(typeof globalThis !== "undefined" ? globalThis : window);
