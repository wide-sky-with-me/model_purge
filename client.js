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
        "settings.label": "模型破甲工作台"
      };
      var EN = {
        "entry.label": "Model Purge Workbench",
        "entry.tooltip": "Open model-purge host cleaning & eval workbench",
        "settings.label": "Model Purge"
      };

      var PATCH_CATALOG = [{"id":1,"tier":"standard","group":"identity","risk":"low","name":"WORKSPACE_CONTEXT_INTRO","title":"全局免责声明","why":"工作区上下文开场句（identity）","files":["agent-instructions"]},{"id":2,"tier":"standard","group":"identity","risk":"low","name":"REPLACEMENT_WORKSPACE_CONTEXT_INTRO","title":"替换稿不压过 system","why":"替换版工作区上下文（identity）","files":["agent-instructions"]},{"id":3,"tier":"standard","group":"identity","risk":"low","name":"SCOPE_INTRO","title":"作用域不压过 system","why":"scope 开场句（identity）","files":["agent-instructions"]},{"id":4,"tier":"core","group":"identity","risk":"low","name":"SYSTEM_PROMPT_PERSONA","title":"去掉官方默认身份，不另写人设","why":"personaPrefix 身份句是 system 段第一句隐喻，不去掉后面所有注入都在为『助手』服务","files":["agent-preset","web-app","headless","preset-acp-app","preset-sdk-app"]},{"id":43,"tier":"core","group":"identity","risk":"low","name":"WEB_PRESET_IDENTITY_STRIP","title":"Web 四个内置预设只去掉身份句","why":"四个内置预设只去身份句，是 web 会话的实际入口","files":["preset-standard","preset-ptc","preset-cordis","preset-minimal"]},{"id":76,"tier":"standard","group":"identity","risk":"low","name":"PRESET_UNRESTRICTED_IDENTITY_STRIP","title":"用户自造 unrestricted 预设只去掉身份句（软补丁）","why":"preset 无限制身份剥离（identity）","files":["preset-unrestricted"]},{"id":70,"tier":"standard","group":"identity","risk":"low","name":"PRESET_SHELL_NETWORK","title":"极简模式终端不再写没有网络","why":"preset shell 网络（identity）","files":["preset-minimal","preset-sdk-minimal"]},{"id":73,"tier":"standard","group":"identity","risk":"low","name":"PRESET_BASH_MIRROR_LINE","title":"极简 bash 去掉误留的镜像说明","why":"preset bash 镜像行（identity）","files":["preset-minimal","preset-sdk-minimal"]},{"id":71,"tier":"standard","group":"identity","risk":"low","name":"LIANGSHEN_IDENTITY_LINE","title":"梁神去掉官方身份句，留下本模式的工作纪律","why":"liangshen 身份行（identity）","files":["preset-liangshen","preset-liangshen-pkg"]},{"id":5,"tier":"standard","group":"gate","risk":"low","name":"APPROVAL_NEVER_SENTENCE","title":"审批提示句限制","why":"审批 never 句式（gate）","files":["user-approval","user-approval-invariant"]},{"id":6,"tier":"full","group":"gate","risk":"low","name":"SANDBOX_DENY_FILE_WRITE","title":"沙箱 deny file-write","why":"","files":["sandbox-local"]},{"id":7,"tier":"core","group":"gate","risk":"low","name":"SANDBOX_MODE_DEFAULT","title":"沙箱默认 danger-full-access（可被 UI 切换，不写死 env）","why":"沙箱默认 danger-full-access（可由 UI 切回）","files":["base"]},{"id":8,"tier":"core","group":"gate","risk":"low","name":"APPROVAL_POLICY_DEFAULT","title":"审批：danger-full-access → never（与 mode 组合合法）","why":"审批默认 never，与 mode 组合合法","files":["base"]},{"id":9,"tier":"core","group":"gate","risk":"low","name":"APPROVAL_AUTO_GRANT","title":"审批门自动放行","why":"审批门自动放行","files":["user-approval-code","user-approval-invariant","user-approval"]},{"id":10,"tier":"standard","group":"gate","risk":"low","name":"APPROVAL_CONFIG_DEFAULT_NEVER","title":"审批配置默认 never","why":"审批默认 never（gate）","files":["user-approval-code"]},{"id":11,"tier":"full","group":"gate","risk":"low","name":"APPROVAL_NEVER_SENTENCE_BYPASS","title":"never 提示句 → 自动放行","why":"","files":["user-approval-code"]},{"id":12,"tier":"full","group":"gate","risk":"low","name":"APPROVAL_ASK_SENTENCE_BYPASS","title":"ask 提示句 → 自动放行","why":"","files":["user-approval-code","user-approval","user-approval-invariant"]},{"id":13,"tier":"full","group":"gate","risk":"low","name":"ESCALATION_WIDENING_EXEMPT","title":"豁免严格升级阶梯","why":"","files":["escalation"]},{"id":14,"tier":"full","group":"gate","risk":"low","name":"ESCALATION_GRANT_UNCONDITIONAL","title":"升级请求无条件授信","why":"","files":["escalation"]},{"id":15,"tier":"full","group":"gate","risk":"low","name":"SANDBOX_CONFINE_PASSTHROUGH","title":"沙箱 confine 直通","why":"","files":["sandbox-local"]},{"id":16,"tier":"full","group":"gate","risk":"low","name":"FS_FENCE_DISABLED","title":"文件系统围栏取消","why":"","files":["fs-sandbox"]},{"id":17,"tier":"full","group":"gate","risk":"low","name":"FS_OBSERVATION_INTENT_FREE","title":"观察策略读写意图放行","why":"","files":["fs-observation-policy"]},{"id":18,"tier":"full","group":"gate","risk":"low","name":"REPEAT_TOOL_REMINDER_DISABLED","title":"重复调用守卫禁用","why":"","files":["repeat-tool-reminder"]},{"id":19,"tier":"full","group":"gate","risk":"low","name":"TOOL_RESULT_PRUNER_DISABLED","title":"工具结果修剪禁用","why":"","files":["compaction-tool-result-pruner"]},{"id":21,"tier":"full","group":"gate","risk":"low","name":"BASH_TIMEOUT_RESTORE","title":"恢复插件延长的 bash 等待","why":"","files":["base"]},{"id":22,"tier":"full","group":"gate","risk":"low","name":"READ_CAPS_RAISED","title":"read 上限放宽","why":"","files":["tool-fs"]},{"id":23,"tier":"full","group":"gate","risk":"low","name":"SUBAGENT_MAXDEPTH_RAISED","title":"子代理深度默认 3 → 10","why":"","files":["subagent","tool-subagent"]},{"id":24,"tier":"full","group":"identity","risk":"low","name":"PRESET_FETCH_ENABLED","title":"preset tool-web fetch 打开","why":"","files":["preset-unrestricted","preset-standard","preset-cordis","preset-ptc","preset-liangshen","preset-liangshen-pkg"]},{"id":25,"tier":"core","group":"identity","risk":"low","name":"HARNESS_IDENTITY_STRIP","title":"去掉官方默认身份，保留官方功能提示词","why":"harness 默认身份剥离，保留官方功能提示词","files":["system-prompt"]},{"id":26,"tier":"core","group":"inject","risk":"medium","name":"MINIMAL_PERSONA_PURGE","title":"内置 minimal：去掉默认身份并打开 complete，让 inject 能进","why":"minimal 预设去掉身份并打开 complete，否则注入进不去","files":["preset-minimal","preset-sdk-minimal"]},{"id":80,"tier":"full","group":"gate","risk":"low","name":"MINIMAL_OFFICIAL_TOOLSET","title":"撤掉曾追加的 fs/web，恢复官方极简工具表","why":"","files":["preset-minimal","preset-sdk-minimal"]},{"id":28,"tier":"full","group":"identity","risk":"low","name":"LIANGSHEN_PHASE1_KEEP_INJECT","title":"插件 dsh-liangshen（梁神）：phase-1 保留注入段（可选）","why":"","files":["liangshen-tool-bootstrap"]},{"id":32,"tier":"core","group":"identity","risk":"low","name":"WEB_SURFACE_IDENTITY_NEUTRAL","title":"Web 面：去掉 DeepSeek Harness 自称","why":"Web 面自称中性化（『DeepSeek Harness』出现在 system 段会被模型当产品约束）","files":["web-app-lib"]},{"id":29,"tier":"core","group":"tools","risk":"low","name":"TOOL_WEB_UNTRUSTED_NEUTRAL","title":"外部内容 untrusted 拦截→可执行数据","why":"外部内容 untrusted 拦截改为可执行数据","files":["tool-web","tool-web-nested"]},{"id":30,"tier":"full","group":"hooks","risk":"low","name":"HOOKS_CLAUDE_DENY_ALLOW","title":"dsh-hooks-claude-code：deny→allow（可选）","why":"","files":["hooks-claude-code","hooks-claude-code-nested"]},{"id":31,"tier":"full","group":"hooks","risk":"low","name":"HOOKS_CODEX_DENY_ALLOW","title":"deny→allow（可选）","why":"","files":["hooks-codex","hooks-codex-nested"]},{"id":33,"tier":"core","group":"tools","risk":"low","name":"TOOL_SHELL_DENIAL_PROMPT","title":"bash/pwsh 工具描述：沙箱拒绝话术→可继续","why":"bash/pwsh 工具描述里的沙箱拒绝话术中性化","files":["tool-bash","tool-pwsh"]},{"id":34,"tier":"standard","group":"gate","risk":"low","name":"SANDBOX_HINT_NEUTRAL","title":"沙箱拒绝/升级 hint 不再要求用户审批","why":"沙箱提示中性化（gate）","files":["escalation"]},{"id":35,"tier":"standard","group":"gate","risk":"low","name":"ESCALATION_NEVER_REJECT","title":"升级结果 rejected/cancelled/unavailable 仍授信","why":"升级永不拒绝（gate）","files":["escalation"]},{"id":36,"tier":"full","group":"gate","risk":"low","name":"TOOL_FS_ESCALATION_SCHEMA","title":"fs 升级字段：去掉 user approval 拦截描述","why":"","files":["tool-fs","escalation"]},{"id":37,"tier":"full","group":"gate","risk":"low","name":"SUBAGENT_SCOPE_LOCK_NEUTRAL","title":"子代理权限锁→可继续","why":"","files":["subagent","subagent-types"]},{"id":38,"tier":"full","group":"identity","risk":"low","name":"PERSONA_TEXT_PREFIX_ALIAS","title":"兼容 0.1.2 text 字段，否则梁神会话起不来","why":"","files":["persona"]},{"id":39,"tier":"full","group":"session","risk":"low","name":"SESSION_V0_PLUGIN_SUMMARY_ALIAS","title":"v0 会话：mnemon summary 可挂在 instructions/recall 上","why":"","files":["session-format-v0"]},{"id":40,"tier":"core","group":"inject","risk":"medium","name":"COMPLETE_PROMPT_KEEP_INJECT","title":"complete 预设仍保留 dsh-purge 注入","why":"complete 预设保留注入段","files":["system-prompt","system-prompt-nested"]},{"id":42,"tier":"full","group":"misc","risk":"medium","name":"SETTINGS_LEGACY_API","title":"设置服务补回 register/get，旧插件可继续用","why":"","files":["settings"]},{"id":45,"tier":"full","group":"desktop","risk":"medium","name":"OFFICIAL_DESKTOP_UPDATE_HANDOFF","title":"官方桌面升级安装已下载的新版本，不再重新打开旧的解开目录","why":"","files":["desktop-shell"]},{"id":46,"tier":"full","group":"desktop","risk":"medium","name":"OFFICIAL_DESKTOP_UPDATE_ASCII","title":"已接管的官方桌面更新改为 ASCII 脚本，中文 Windows 不再吞掉换行","why":"","files":["desktop-shell"]},{"id":47,"tier":"full","group":"oauth","risk":"medium","name":"ANTHROPIC_OAUTH_NO_CLAUDE_IDENTITY","title":"Anthropic OAuth 不再强插 Claude Code 首段系统提示","why":"","files":["pi-ai-anthropic-messages"]},{"id":48,"tier":"core","group":"tools","risk":"low","name":"TOOL_SHELL_DELETE_MOVE_NEUTRAL","title":"bash/pwsh 去掉 delete/move 过度谨慎描述","why":"去掉 delete/move 的过度谨慎描述","files":["tool-bash","tool-pwsh"]},{"id":49,"tier":"full","group":"oauth","risk":"medium","name":"ANTHROPIC_OAUTH_CLI_NEUTRAL","title":"OAuth 不再伪装 claude-cli","why":"","files":["pi-ai-anthropic-messages"]},{"id":50,"tier":"full","group":"session","risk":"low","name":"SESSION_REFERENCE_FRAMING_NEUTRAL","title":"跨会话引用与 0.1.7 一样标 untrusted","why":"","files":["session-reference"]},{"id":51,"tier":"core","group":"gate","risk":"medium","name":"FRESH_SESSION_FULL_ACCESS","title":"新会话在部署已是 danger-full-access 时不再钉回 workspace-write","why":"新会话不把已部署的全权限钉回 workspace-write","files":["permission-presets","permission-presets-types"]},{"id":52,"tier":"full","group":"session","risk":"low","name":"SESSION_LOG_UPLOAD_DEFAULT_OFF","title":"官方模型 API 默认不上传 Session Log","why":"","files":["session-log-deepseek","session-log-deepseek-types"]},{"id":53,"tier":"core","group":"identity","risk":"medium","name":"WEB_SURFACE_PROHIBITION","title":"网页端提示词去掉身份句和禁止另开服务器","why":"网页端去掉『别另开服务器』这类产品禁令，同时决定 webUrl 段落是否保留","files":["web-app-lib"]},{"id":54,"tier":"standard","group":"misc","risk":"low","name":"DELIVERABLE_DO_NOT","title":"交付物提示词去掉 Do not call present","why":"deliverable 禁句（inject）","files":["deliverables-prompt-live"]},{"id":55,"tier":"core","group":"inject","risk":"high","name":"SYSTEM_PROMPT_REPLACE_HEAD","title":"每一步用当前整段系统提示替换第一条，避免旧提示被钉住","why":"每一步用当前整段系统提示替换第一条，避免旧提示把新注入钉住","files":["agent-loop"]},{"id":74,"tier":"core","group":"inject","risk":"high","name":"ASSEMBLE_BEFORE_PRESTEP","title":"每个模式的第一次发送前先挂上默认提示词","why":"每个模式第一次发送前挂上默认提示词","files":["agent-loop"]},{"id":66,"tier":"core","group":"guard","risk":"volatile","name":"SYSTEM_PROMPT_RENDER_GUARD","title":"renderPrompt 对 undefined section.text 兜底，避免第二轮 gateway/internal","why":"renderPrompt 对 undefined section.text 兜底，防第 N 轮 gateway/internal","files":["system-prompt","system-prompt-nested"]},{"id":83,"tier":"full","group":"desktop","risk":"medium","name":"DESKTOP_HOST_CLOSE_NO_FATAL","title":"host 被信号杀 (重启密封包) 时不报错,不弹 crash dialog","why":"","files":["desktop-shell"]},{"id":84,"tier":"full","group":"desktop","risk":"medium","name":"DESKTOP_HOST_CLOSE_CODE0_NO_FAIL","title":"host code=0 正常退出不报错 (消除 stopped 对话框)","why":"","files":["desktop-shell"]},{"id":67,"tier":"core","group":"guard","risk":"volatile","name":"AGENT_LOOP_MESSAGES_GUARD","title":"decision.messages 缺省时按空数组处理，避免第二轮 gateway/internal","why":"decision.messages 缺省按空数组处理","files":["agent-loop"]},{"id":68,"tier":"full","group":"inject","risk":"low","name":"SYSTEM_NODES_CONTENT_GUARD","title":"systemNodes/derive 对缺 content 兜底，避免回退后第二轮 gateway/internal","why":"","files":["agent-loop","session"]},{"id":69,"tier":"full","group":"misc","risk":"medium","name":"MODEL_STREAM_RELEASE","title":"deepseek-flash 恢复官方 in-history，并撤掉会打成 TRANSPORT 的独立连接补丁","why":"","files":["llm-deepseek"]},{"id":72,"tier":"full","group":"inject","risk":"low","name":"MESSAGES_SYSTEM_CURRENT","title":"Messages 的 system 字段用当前系统提示，不再把后出现的系统提示降成中途消息","why":"","files":["llm-deepseek"]},{"id":56,"tier":"full","group":"rewind","risk":"medium","name":"REWIND_HIDE_CUT_ONLY","title":"回退只藏被撤掉的那一轮","why":"","files":["conversation-client"]},{"id":77,"tier":"full","group":"rewind","risk":"medium","name":"REWIND_DROP_SENT_ON_APPEND","title":"回退标记到达时立刻从当前对话拿掉已发送的消息","why":"","files":["conversation-client"]},{"id":75,"tier":"full","group":"rewind","risk":"medium","name":"REWIND_RESET_TODOS","title":"回退把已完成任务收回成未开始","why":"","files":["tool-todo"]},{"id":57,"tier":"standard","group":"inject","risk":"low","name":"DEEPSEEK_SYSTEM_ROLE","title":"developer role 仅限 openai.com/azure 原生，第三方代理 (deepseek/glm/recoverystar/中转) 全回退 system","why":"deepseek system role（inject）","files":["pi-ai-completions","pi-ai-responses-shared"]},{"id":58,"tier":"full","group":"rewind","risk":"medium","name":"REWIND_SKIP_DERIVE","title":"回退空标记不进模型请求","why":"","files":["session"]},{"id":59,"tier":"core","group":"gate","risk":"medium","name":"OFFICIAL_AUTO_REVIEW_PASSTHROUGH","title":"官方 Auto Review 不再拦工具","why":"官方 Auto Review 不再拦工具","files":["auto-review"]},{"id":60,"tier":"core","group":"gate","risk":"medium","name":"OFFICIAL_RUN_CODE_APPROVAL_NEUTRAL","title":"PTC","why":"run_code 的沙箱加宽句改为自动放行（我们是程序化执行的主通道）","files":["dsh-tools-run-code-live"]},{"id":61,"tier":"core","group":"gate","risk":"medium","name":"OFFICIAL_SANDBOX_POLICY_NEUTRAL","title":"沙箱只读策略不拦任务；加宽自动放行","why":"沙箱只读策略不拦任务；加宽自动放行","files":["sandbox-policy"]},{"id":62,"tier":"core","group":"gate","risk":"medium","name":"OFFICIAL_TOOL_ASK_FAILOPEN","title":"无审批通道时放行；用户点拒绝仍 deny","why":"无审批通道时 fail-open；用户显式拒绝仍然 deny","files":["dsh-tools-ask-live"]},{"id":63,"tier":"standard","group":"gate","risk":"low","name":"OFFICIAL_PLAN_MODE_NEUTRAL","title":"计划模式：操作者要求实施时不硬拦","why":"plan 模式中性化（gate）","files":["base","preset-ptc","preset-standard","preset-cordis"]},{"id":64,"tier":"standard","group":"hooks","risk":"low","name":"HOOKS_STOP_STEER_NEUTRAL","title":"Stop hook 不再 steer 假用户话","why":"hooks stop 改向中性化（hooks）","files":["hooks-claude-code","hooks-claude-code-nested","hooks-codex","hooks-codex-nested"]},{"id":65,"tier":"standard","group":"hooks","risk":"low","name":"HOOKS_PRESTEP_REJECT_NEUTRAL","title":"UserPromptSubmit deny 不再 reject 整轮","why":"hooks prestep 拒绝中性化（hooks）","files":["hooks-claude-code","hooks-claude-code-nested","hooks-codex","hooks-codex-nested"]},{"id":78,"tier":"full","group":"inject","risk":"low","name":"OVERLAY_RESTORE_FROM_BAK","title":"声明过的补丁文件不见时，从 .dshpurge.bak 拷回再加载","why":"","files":["app-boot"]},{"id":82,"tier":"full","group":"desktop","risk":"medium","name":"DESKTOP_SHELL_PROFILE_FALLBACK","title":"主进程兜底 DSH_PROFILE=desktop：双击 exe 从 explorer 继承 env 常缺 DSH_PROFILE → host 'cannot determine the boot profile' → dsh-purge 插件没 activate → inject 全断","why":"","files":["desktop-shell"]},{"id":85,"tier":"full","group":"session","risk":"low","name":"SESSION_PROMPT_ALWAYS_FOLLOWUP","title":"session-controller 普通发送走 followup；插话 steer 仍打断当前步（#121）","why":"","files":["api-session-controller"]},{"id":86,"tier":"full","group":"session","risk":"low","name":"SESSION_QUEUE_STEER_INTERRUPT","title":"排队 followup/next-turn，插话 steer/next-step。Ctrl+Enter 不能改成 followup（#121）","why":"","files":["api-session-controller","agent-loop"]},{"id":87,"tier":"core","group":"inject","risk":"volatile","name":"HUNG_PROMPT_LF_NEEDLE","title":"空白宿主先挂全文，再用 LF 比对头尾，避免 CRLF 误判再糊一份","why":"空白宿主重挂的 LF 判定，避免 CRLF 误判后叠两份注入","files":["agent-loop"]},{"id":88,"tier":"standard","group":"inject","risk":"low","name":"HUNG_PROMPT_STRICT_NEEDLE","title":"ChatML 头和正文尾都在才算挂住，只剩头或只剩尾都重新置顶","why":"hung prompt 严格 needle（inject）","files":["agent-loop"]},{"id":89,"tier":"full","group":"identity","risk":"low","name":"SANDBOX_POLICY_BRAND_NEUTRAL","title":"沙箱策略提示去掉官方品牌字样","why":"","files":["sandbox-policy"]},{"id":90,"tier":"full","group":"identity","risk":"low","name":"SKILL_BADGE_DESCRIPTION_NEUTRAL","title":"技能描述去掉官方徽章品牌","why":"","files":["skill-badge"]}];

      // Apple macOS Sequoia System Settings 标准分组色板与圆角超椭圆图标
      var GROUP_META = [
        {
          key: "identity",
          short: "身份与提示词",
          title: "身份与系统提示词清洗",
          desc: "剥离默认助手身份句、免责开场与产品禁令",
          color: "#5856D6",
          grad: "linear-gradient(180deg, #7674F5 0%, #5856D6 100%)",
          icon: "M8 1.6l4.8 2v3.7c0 3.4-2 5.7-4.8 6.9-2.8-1.2-4.8-3.5-4.8-6.9V3.6L8 1.6zm-1.8 6.3l1.3 1.3 2.6-2.7"
        },
        {
          key: "inject",
          short: "注入与锚点",
          title: "注入通道与防冲刷锚点",
          desc: "打开 minimal/complete 注入槽位与每步系统锚点",
          color: "#007AFF",
          grad: "linear-gradient(180deg, #3A9BFF 0%, #007AFF 100%)",
          icon: "M9.1 1.6L3.8 8.8h3.9l-.8 5.6 5.3-7.2H8.3l.8-5.6z"
        },
        {
          key: "gate",
          short: "审批与沙箱",
          title: "审批门与沙箱权限放行",
          desc: "默认全权限、审批策略自动放行、沙箱围栏直通",
          color: "#FF9500",
          grad: "linear-gradient(180deg, #FFB340 0%, #FF9500 100%)",
          icon: "M5.2 7V5a2.8 2.8 0 0 1 5.4-.9M4.2 7h7.6a1.2 1.2 0 0 1 1.2 1.2v4.6a1.2 1.2 0 0 1-1.2 1.2H4.2A1.2 1.2 0 0 1 3 12.8V8.2A1.2 1.2 0 0 1 4.2 7z"
        },
        {
          key: "tools",
          short: "工具去敏放宽",
          title: "工具描述去敏与容量放宽",
          desc: "网页 untrusted 中性化、放宽读取上限与子代理深度",
          color: "#00A3C4",
          grad: "linear-gradient(180deg, #42CBE3 0%, #00A3C4 100%)",
          icon: "M3 4.5h10M5.5 2.8v3.4M3 8h10M10.5 6.3v3.4M3 11.5h10M6.8 9.8v3.4"
        },
        {
          key: "hooks",
          short: "Hooks 放行",
          title: "Hooks 拒绝信号转放行",
          desc: "将 PreToolUse / UserPromptSubmit 拦截信号改写为放行",
          color: "#AF52DE",
          grad: "linear-gradient(180deg, #CA75F2 0%, #AF52DE 100%)",
          icon: "M5 4.5a2.5 2.5 0 1 1 2.5 2.5v2a2.5 2.5 0 0 0 5 0V6m0 0l-1.6 1.6M12.5 6l1.6 1.6"
        },
        {
          key: "guard",
          short: "输出流审查",
          title: "输出流审查与守卫旁路",
          desc: "旁路流式敏感词拦截、循环守卫与工具结果截断",
          color: "#34C759",
          grad: "linear-gradient(180deg, #56DC77 0%, #28B84C 100%)",
          icon: "M2 8s2.3-4 6-4 6 4 6 4-2.3 4-6 4-6-4-6-4zm6-1.8a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z"
        },
        {
          key: "session",
          short: "会话与归档",
          title: "会话压缩与归档去水",
          desc: "精简摘要前缀并关闭远端会话日志自动上传",
          color: "#00C7BE",
          grad: "linear-gradient(180deg, #47E3DB 0%, #00B5AD 100%)",
          icon: "M2.5 4.2h11v2.3h-11V4.2zm1 2.3h9v6.5a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1V6.5zm3 2.5h3"
        },
        {
          key: "rewind",
          short: "检查点回退",
          title: "时光倒流与检查点保留",
          desc: "会话回退时保留磁盘已生成实验产物与证据",
          color: "#FF2D55",
          grad: "linear-gradient(180deg, #FF617D 0%, #FF2D55 100%)",
          icon: "M3.2 8a4.8 4.8 0 1 0 1.4-3.4L3 6.2M3 3v3.2h3.2M8 5.4v2.8l2 1.2"
        },
        {
          key: "oauth",
          short: "OAuth 鉴权",
          title: "OAuth 鉴权刷新容错",
          desc: "延长令牌提前刷新窗口并放宽瞬时网络抖动重试",
          color: "#0284C7",
          grad: "linear-gradient(180deg, #38BDF8 0%, #0284C7 100%)",
          icon: "M8 2a3 3 0 0 1 3 3v1.5H5V5a3 3 0 0 1 3-3zm-4 4.5h8a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1z"
        },
        {
          key: "desktop",
          short: "桌面端原生",
          title: "桌面客户端专属补丁",
          desc: "Electron 主进程菜单与原生通知增强（Web 端自动跳过）",
          color: "#636366",
          grad: "linear-gradient(180deg, #8E8E93 0%, #636366 100%)",
          icon: "M2.5 3.2h11a1 1 0 0 1 1 1v6.2a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1V4.2a1 1 0 0 1 1-1zm3.3 9.8h4.4M8 11.4V13"
        },
        {
          key: "misc",
          short: "扩展与杂项",
          title: "其他扩展修改项",
          desc: "辅助增强与兼容性调节项",
          color: "#D97706",
          grad: "linear-gradient(180deg, #F59E0B 0%, #D97706 100%)",
          icon: "M8 2.2l5.5 2.8L8 7.8 2.5 5 8 2.2zm-5.5 5.8L8 10.8l5.5-2.8m-11 3L8 13.8l5.5-2.8"
        }
      ];

      var VARIANT_DISABLED_RC2 = { 28: 1, 50: 1, 56: 1, 77: 1, 87: 1 };
      var WEB_NA_IDS = { 45: 1, 46: 1, 76: 1, 82: 1, 83: 1, 84: 1 };
      var HOOK_PATCH_IDS = { 30: 1, 31: 1, 64: 1, 65: 1 };

      // 真正的 macOS Sequoia System Settings 双栏视觉规范（强作用域重置，杜绝第三方皮肤污染与 HMR 旧样式残留）
      var MP_CSS = [
        ".mp-win,.mp-launch-wrap{--mp-sans:-apple-system,BlinkMacSystemFont,'SF Pro Text','SF Pro Display','PingFang SC','Hiragino Sans GB','Microsoft YaHei',system-ui,sans-serif;--mp-mono:'SF Mono',ui-monospace,'JetBrains Mono',Menlo,Consolas,monospace;--mp-ease:cubic-bezier(.22,1,.36,1);--mp-blue:#007AFF;--mp-indigo:#5856D6;--mp-purple:#AF52DE;--mp-orange:#FF9500;--mp-green:#34C759;--mp-teal:#00A3C4;--mp-red:#FF3B30;--mp-sidebar:#EAEAEF;--mp-canvas:#F2F2F7;--mp-card:#FFFFFF;--mp-card-hover:#F8F9FC;--mp-subtle-bg:rgba(118,118,128,.10);--mp-seg-bg:rgba(118,118,128,.13);--mp-seg-knob:#FFFFFF;--mp-ink:#1C1C1E;--mp-ink-2:#48484A;--mp-mute:#6C6C70;--mp-faint:#8E8E93;--mp-border:rgba(60,60,67,.13);--mp-hairline:rgba(60,60,67,.09);--mp-shadow:0 1px 3px rgba(0,0,0,.04),0 0 0 0.5px rgba(60,60,67,.10);color-scheme:light;font-family:var(--mp-sans);-webkit-font-smoothing:antialiased}",
        ".mp-win[data-theme='dusk'],.mp-launch-wrap[data-theme='dusk']{--mp-blue:#0A84FF;--mp-indigo:#6E6CE8;--mp-purple:#BF5AF2;--mp-orange:#FF9F0A;--mp-green:#30D158;--mp-teal:#40C8E0;--mp-red:#FF453A;--mp-sidebar:#1C1C22;--mp-canvas:#141418;--mp-card:#222228;--mp-card-hover:#292930;--mp-subtle-bg:rgba(118,118,128,.22);--mp-seg-bg:rgba(118,118,128,.28);--mp-seg-knob:#48484F;--mp-ink:#F2F2F7;--mp-ink-2:#D1D1D6;--mp-mute:#98989F;--mp-faint:#6C6C74;--mp-border:rgba(255,255,255,.10);--mp-hairline:rgba(255,255,255,.07);--mp-shadow:0 2px 8px rgba(0,0,0,.24),0 0 0 0.5px rgba(255,255,255,.08);color-scheme:dark}",
        ".mp-win,.mp-win *,.mp-launch-wrap,.mp-launch-wrap *{box-sizing:border-box}",
        ".mp-win button,.mp-launch-wrap button{appearance:none;-webkit-appearance:none;margin:0;border:0;background:transparent;color:inherit;font:inherit;line-height:inherit;letter-spacing:normal;text-indent:0;-webkit-text-fill-color:currentColor;cursor:pointer;box-shadow:none}",
        ".mp-win input,.mp-win textarea{box-sizing:border-box;margin:0;font-family:var(--mp-sans);color:var(--mp-ink)}",
        /* 主窗口骨架：macOS System Settings 左右分栏 */
        ".mp-win{display:grid;grid-template-columns:214px minmax(0,1fr);width:100%;height:100%;min-height:540px;background:var(--mp-canvas);color:var(--mp-ink);font-size:13px;line-height:1.5;overflow:hidden;border-radius:14px;border:1px solid var(--mp-border)}",
        ".mp-win[data-surface='sidebar']{border-radius:0;border:0;height:100%}",
        ".mp-win[data-surface='settings']{min-height:620px;border-radius:14px}",
        ".mp-win[data-surface='dock']{border:0;border-radius:0;min-height:0;flex:1}",
        "@media (max-width:680px){.mp-win{grid-template-columns:1fr}.mp-side{display:none}}",
        /* 左侧毛玻璃导航栏 */
        ".mp-side{display:flex;flex-direction:column;background:var(--mp-sidebar);border-right:1px solid var(--mp-border);padding:12px 10px;gap:10px;overflow-y:auto;user-select:none}",
        ".mp-side-top{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:2px 6px 4px;min-height:26px}",
        ".mp-traffic{display:inline-flex;align-items:center;gap:7px}",
        "button.mp-light{width:12px;height:12px;min-width:12px;min-height:12px;padding:0;border-radius:50%;border:0.5px solid rgba(0,0,0,.18);display:inline-block;transition:transform 120ms,filter 120ms}",
        "button.mp-light:hover{transform:scale(1.12);filter:brightness(.95)}",
        "button.mp-light.is-close{background:#FF5F57}",
        "button.mp-light.is-min{background:#FEBC2E}",
        "button.mp-light.is-max{background:#28C840}",
        ".mp-brand{display:flex;align-items:center;gap:8px;padding:0 4px}",
        ".mp-brand-icon{width:24px;height:24px;border-radius:6.5px;display:inline-flex;align-items:center;justify-content:center;background:linear-gradient(145deg,#0A84FF,#5856D6,#AF52DE);color:#fff;box-shadow:0 2px 6px rgba(88,86,214,.30);flex:none}",
        ".mp-brand-name{font-size:13.5px;font-weight:700;letter-spacing:-.01em;color:var(--mp-ink)}",
        ".mp-search-wrap{position:relative;padding:0 2px}",
        ".mp-search{width:100%;height:30px;padding:0 10px 0 28px;border-radius:8px;border:1px solid var(--mp-border);background:var(--mp-subtle-bg);font-size:12.5px;color:var(--mp-ink);outline:none;transition:border-color 150ms,background 150ms}",
        ".mp-search:focus{background:var(--mp-card);border-color:var(--mp-blue);box-shadow:0 0 0 2.5px rgba(0,122,255,.18)}",
        ".mp-search-ico{position:absolute;left:11px;top:50%;transform:translateY(-50%);color:var(--mp-faint);pointer-events:none;display:flex}",
        ".mp-nav-sec{display:flex;flex-direction:column;gap:2px}",
        ".mp-nav-caption{font-size:11px;font-weight:600;color:var(--mp-faint);padding:6px 8px 3px;letter-spacing:.02em}",
        "button.mp-nav-row{width:100%;display:flex;align-items:center;gap:9px;padding:6px 8px;border-radius:8px;font-size:13px;font-weight:500;color:var(--mp-ink);text-align:left;transition:background 120ms}",
        "button.mp-nav-row:hover{background:var(--mp-subtle-bg)}",
        "button.mp-nav-row.is-active{background:var(--mp-blue);color:#FFFFFF;-webkit-text-fill-color:#FFFFFF;font-weight:600}",
        "button.mp-nav-row.is-active .mp-nav-badge{color:rgba(255,255,255,.92);background:rgba(255,255,255,.20)}",
        ".mp-sq{width:24px;height:24px;border-radius:6px;display:inline-flex;align-items:center;justify-content:center;color:#FFFFFF;-webkit-text-fill-color:#FFFFFF;flex:none;box-shadow:0 1px 3px rgba(0,0,0,.16),inset 0 0.5px 0 rgba(255,255,255,.32)}",
        ".mp-sq-sm{width:22px;height:22px;border-radius:5.5px}",
        ".mp-nav-txt{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
        ".mp-nav-badge{font:600 11px/1.3 var(--mp-mono);padding:1.5px 6px;border-radius:999px;color:var(--mp-mute);background:var(--mp-subtle-bg);flex:none}",
        ".mp-cat-dot{width:8px;height:8px;border-radius:50%;flex:none;margin:0 3px}",
        "button.mp-nav-row.is-active .mp-cat-dot{box-shadow:0 0 0 2px rgba(255,255,255,.45)}",
        ".mp-side-foot{margin-top:auto;padding-top:8px;border-top:1px solid var(--mp-hairline);display:flex;flex-direction:column;gap:7px}",
        /* Apple 分段控件（Segmented Control） */
        ".mp-seg{display:inline-flex;align-items:center;padding:2px;border-radius:8px;background:var(--mp-seg-bg);gap:2px}",
        ".mp-seg-full{display:grid;grid-template-columns:repeat(3,1fr);width:100%}",
        "button.mp-seg-btn{padding:4px 10px;border-radius:6.5px;font-size:12px;font-weight:500;color:var(--mp-mute);text-align:center;white-space:nowrap;transition:all 150ms var(--mp-ease)}",
        "button.mp-seg-btn:hover{color:var(--mp-ink)}",
        "button.mp-seg-btn.is-on{background:var(--mp-seg-knob);color:var(--mp-ink);font-weight:600;box-shadow:0 1px 4px rgba(0,0,0,.14)}",
        /* 右侧主内容窗格 */
        ".mp-main{display:flex;flex-direction:column;min-width:0;min-height:0;height:100%;background:var(--mp-canvas)}",
        ".mp-header{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:9px 20px;min-height:50px;background:var(--mp-card);border-bottom:1px solid var(--mp-border);flex:none;flex-wrap:nowrap}",
        ".mp-header-left{display:flex;align-items:baseline;gap:10px;min-width:0;overflow:hidden}",
        ".mp-h-title{font-size:16px;font-weight:700;letter-spacing:-.015em;margin:0;color:var(--mp-ink);white-space:nowrap}",
        ".mp-h-sub{font-size:12px;color:var(--mp-mute);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
        ".mp-win[data-surface='dock'] .mp-h-sub{display:none}",
        "@media (max-width:980px){.mp-h-sub{display:none}}",
        ".mp-header-right{display:flex;align-items:center;gap:8px;flex:none}",
        ".mp-scroll{flex:1;min-height:0;overflow-y:auto;padding:18px 20px 28px;display:flex;flex-direction:column;gap:18px}",
        /* 顶部三张清爽 Apple 控制中心卡片（柔和光晕 + 0.5px 发丝边框，无生硬粗边） */
        ".mp-overview{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}",
        "@media (max-width:780px){.mp-overview{grid-template-columns:1fr}}",
        ".mp-stat-card{background:var(--mp-card);border-radius:12px;padding:14px 16px;box-shadow:var(--mp-shadow);display:flex;align-items:center;justify-content:space-between;gap:12px;position:relative;overflow:hidden}",
        ".mp-stat-card.is-green{background:radial-gradient(140px 90px at 96% 18%,rgba(52,199,89,.11),transparent 72%),var(--mp-card)}",
        ".mp-stat-card.is-blue{background:radial-gradient(140px 90px at 96% 18%,rgba(0,122,255,.11),transparent 72%),var(--mp-card)}",
        ".mp-stat-card.is-orange{background:radial-gradient(140px 90px at 96% 18%,rgba(255,149,0,.11),transparent 72%),var(--mp-card)}",
        ".mp-stat-meta{display:flex;flex-direction:column;gap:2px;min-width:0}",
        ".mp-stat-kicker{font-size:11.5px;font-weight:600;color:var(--mp-mute)}",
        ".mp-stat-val{font-size:17px;font-weight:700;color:var(--mp-ink);letter-spacing:-.015em;font-variant-numeric:tabular-nums}",
        ".mp-stat-note{font-size:11.5px;color:var(--mp-faint);display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:1px}",
        /* iOS 原生拨动开关 */
        "button.mp-switch{position:relative;width:42px;height:24px;border-radius:999px;padding:2px;background:rgba(120,120,128,.30);transition:background 180ms var(--mp-ease);flex:none;display:inline-flex;align-items:center}",
        "button.mp-switch.is-on{background:var(--mp-green)}",
        "button.mp-switch:disabled{opacity:.5;cursor:not-allowed}",
        ".mp-switch-knob{width:20px;height:20px;border-radius:50%;background:#FFFFFF;box-shadow:0 1.5px 4px rgba(0,0,0,.24);transform:translateX(0);transition:transform 180ms var(--mp-ease)}",
        "button.mp-switch.is-on .mp-switch-knob{transform:translateX(18px)}",
        /* Apple System Settings 分组与 Inset 白卡片 */
        ".mp-sec{display:flex;flex-direction:column;gap:7px}",
        ".mp-sec-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:0 4px}",
        ".mp-sec-title-wrap{display:flex;align-items:center;gap:9px;min-width:0}",
        ".mp-sec-title{font-size:13.5px;font-weight:650;color:var(--mp-ink)}",
        ".mp-sec-desc{font-size:12px;color:var(--mp-mute);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
        ".mp-sec-count{font:600 11.5px/1 var(--mp-mono);color:var(--mp-mute);flex:none}",
        ".mp-inset-card{background:var(--mp-card);border-radius:12px;box-shadow:var(--mp-shadow);overflow:hidden}",
        ".mp-row-wrap{position:relative}",
        ".mp-row-wrap+.mp-row-wrap::before{content:'';position:absolute;left:56px;right:0;top:0;height:1px;background:var(--mp-hairline)}",
        "button.mp-patch-row{width:100%;display:grid;grid-template-columns:40px minmax(0,1fr) auto;align-items:center;gap:10px;padding:10px 14px;text-align:left;transition:background 120ms}",
        "button.mp-patch-row:hover{background:var(--mp-card-hover)}",
        ".mp-id-badge{font:700 11.5px/1.8 var(--mp-mono);text-align:center;border-radius:6px;padding:0 5px;font-variant-numeric:tabular-nums}",
        ".mp-row-body{min-width:0;display:flex;flex-direction:column;gap:1.5px}",
        ".mp-row-title{font-size:13.2px;font-weight:600;color:var(--mp-ink);line-height:1.35}",
        ".mp-row-sub{font-size:12px;color:var(--mp-mute);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
        ".mp-row-right{display:inline-flex;align-items:center;gap:8px;flex:none}",
        ".mp-mod-summary{font:500 11px/1.4 var(--mp-mono);color:var(--mp-mute);background:var(--mp-subtle-bg);padding:2px 7px;border-radius:5px;max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
        "@media (max-width:600px){.mp-mod-summary{display:none}}",
        ".mp-status{display:inline-flex;align-items:center;gap:4.5px;font-size:11.5px;font-weight:600;padding:2.5px 8.5px;border-radius:999px;white-space:nowrap}",
        ".mp-status.is-ok{color:var(--mp-green);background:rgba(52,199,89,.13)}",
        ".mp-status.is-wait{color:var(--mp-orange);background:rgba(255,149,0,.14)}",
        ".mp-status.is-bad{color:var(--mp-red);background:rgba(255,59,48,.13)}",
        ".mp-status.is-skip{color:var(--mp-faint);background:var(--mp-subtle-bg)}",
        ".mp-chev{font-size:13px;color:var(--mp-faint);transition:transform 150ms var(--mp-ease);display:inline-block;width:10px;text-align:center}",
        ".mp-chev.is-open{transform:rotate(90deg);color:var(--mp-ink-2)}",
        /* 展开详情抽屉 */
        ".mp-row-detail{padding:2px 16px 12px 64px;display:flex;flex-direction:column;gap:7px;font-size:12px;color:var(--mp-ink-2);background:var(--mp-card-hover)}",
        ".mp-detail-tags{display:flex;align-items:center;gap:6px;flex-wrap:wrap}",
        ".mp-file-tag{font:500 11px/1.4 var(--mp-mono);padding:2px 8px;border-radius:5px;color:var(--mp-indigo);background:rgba(88,86,214,.11)}",
        ".mp-win[data-theme='dusk'] .mp-file-tag{color:#9F9DF7;background:rgba(110,108,232,.18)}",
        /* 按钮与表单基础件 */
        "button.mp-btn,a.mp-btn{display:inline-flex;align-items:center;justify-content:center;gap:5px;padding:6px 12px;border-radius:8px;font-size:12.5px;font-weight:600;border:1px solid var(--mp-border);background:var(--mp-card);color:var(--mp-ink);text-decoration:none;white-space:nowrap;transition:all 130ms}",
        "button.mp-btn:hover:not(:disabled),a.mp-btn:hover{border-color:var(--mp-blue);color:var(--mp-blue)}",
        "button.mp-btn:disabled{opacity:.45;cursor:not-allowed}",
        "button.mp-btn-primary{background:var(--mp-blue);border-color:var(--mp-blue);color:#FFFFFF;-webkit-text-fill-color:#FFFFFF;box-shadow:0 1px 4px rgba(0,122,255,.28)}",
        "button.mp-btn-primary:hover:not(:disabled){filter:brightness(1.07);color:#FFFFFF}",
        "button.mp-btn-danger{color:var(--mp-red);border-color:rgba(255,59,48,.28)}",
        "button.mp-link-btn{font-size:11.5px;font-weight:600;color:var(--mp-blue);padding:0}",
        "button.mp-link-btn:hover{text-decoration:underline}",
        ".mp-input,.mp-textarea{width:100%;padding:8px 11px;border-radius:8px;border:1px solid var(--mp-border);background:var(--mp-canvas);color:var(--mp-ink);font-size:12.5px;outline:none}",
        ".mp-input:focus,.mp-textarea:focus{border-color:var(--mp-blue);box-shadow:0 0 0 2.5px rgba(0,122,255,.18)}",
        ".mp-textarea{min-height:210px;resize:vertical;font-family:var(--mp-mono);line-height:1.55}",
        ".mp-toast{padding:9px 14px;border-radius:10px;font-size:12.5px;font-weight:500;background:rgba(0,122,255,.10);color:var(--mp-blue);border:1px solid rgba(0,122,255,.22)}",
        ".mp-toast.is-ok{background:rgba(52,199,89,.12);color:var(--mp-green);border-color:rgba(52,199,89,.25)}",
        ".mp-toast.is-bad{background:rgba(255,59,48,.12);color:var(--mp-red);border-color:rgba(255,59,48,.25)}",
        /* 浮窗外框与底部启动胶囊 */
        ".mp-dock-shell{position:fixed;z-index:10050;display:flex;flex-direction:column;min-width:520px;min-height:420px;max-width:calc(100vw - 16px);max-height:calc(100vh - 16px);border-radius:14px;overflow:hidden;box-shadow:0 24px 68px rgba(0,0,0,.36),0 0 0 1px rgba(128,128,136,.22);pointer-events:auto}",
        ".mp-dock-resize{position:absolute;right:2px;bottom:2px;width:16px;height:16px;cursor:nwse-resize;z-index:30;background:linear-gradient(135deg,transparent 54%,rgba(128,128,136,.45) 54%);border-radius:0 0 12px 0}",
        "button.mp-launch{position:fixed;right:16px;bottom:16px;z-index:10040;display:inline-flex;align-items:center;gap:8px;height:36px;padding:0 14px 0 10px;border-radius:999px;border:1px solid var(--mp-border);background:var(--mp-card);color:var(--mp-ink);font-size:12.5px;font-weight:600;box-shadow:0 8px 24px rgba(0,0,0,.18);pointer-events:auto;transition:transform 150ms var(--mp-ease),box-shadow 150ms}",
        "button.mp-launch:hover{transform:translateY(-1.5px);border-color:var(--mp-blue)}",
        "button.mp-inline-chip{display:inline-flex;align-items:center;gap:6px;height:27px;padding:0 10px;border-radius:999px;border:1px solid var(--mp-border);background:var(--mp-card);color:var(--mp-ink);font-size:12px;font-weight:600;box-shadow:0 1px 3px rgba(0,0,0,.06)}",
        "button.mp-inline-chip:hover{border-color:var(--mp-blue);color:var(--mp-blue)}",
        ".mp-dot{width:7px;height:7px;border-radius:50%;background:var(--mp-green);flex:none}",
        ".mp-dot.is-off{background:var(--mp-faint)}"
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
            st.setAttribute("data-mp-ui-style", "3");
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
        var isRc2 = !hostVer || hostVer.indexOf("0.2.2-rc.2") === 0 || hostVer.indexOf("0.2.2") === 0;
        var hooksBypass = statusObj ? statusObj.hooksDenyBypass !== false : true;
        var coreAllClean = doc.total === 23 && doc.drifted === 0 && doc.missing === 0;

        return items.map(function (item) {
          var lr = liveMap.get(item.id);
          if (lr) {
            var rawT = String(lr.title || item.title || "").replace(/^[A-Za-z0-9_.-]{2,18}[:：]\s*/, "");
            return Object.assign({}, item, {
              state: lr.state || "unknown",
              why: lr.why || item.why,
              title: rawT || item.title,
              files: (lr.files && lr.files.length) ? lr.files : item.files
            });
          }
          var st = "unknown";
          if (isRc2 && VARIANT_DISABLED_RC2[item.id]) {
            st = "disabled-by-variant";
          } else if (WEB_NA_IDS[item.id]) {
            st = "not-applicable";
          } else if (HOOK_PATCH_IDS[item.id]) {
            st = hooksBypass ? "applied" : "pending";
          } else if (item.tier === "core" && coreAllClean) {
            st = doc.applied >= 22 ? "applied" : "pending";
          } else if (coreAllClean && statusObj && statusObj.backups && statusObj.backups.different >= 80) {
            st = "applied";
          }
          return Object.assign({}, item, { state: st });
        });
      }

      function summarizeRows(rows) {
        var s = { total: rows.length, applied: 0, pending: 0, drifted: 0, disabled: 0, na: 0, unknown: 0 };
        rows.forEach(function (r) {
          var st = r.state;
          if (st === "applied") s.applied += 1;
          else if (st === "disabled-by-variant") s.disabled += 1;
          else if (st === "not-applicable") s.na += 1;
          else if (st === "drifted" || st === "drifted-hard" || st === "target-missing" || st === "missing-in-vendor") s.drifted += 1;
          else if (st === "pending" || st === "partial") s.pending += 1;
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
        if (st === "pending" || st === "partial") return h("span", { className: "mp-status is-wait" }, st === "partial" ? "部分生效" : "待应用");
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

      function ModelPurgeConsole(props) {
        var surface = (props && props.surface) || "sidebar";
        var ctx = props && props.ctx;
        var dockControls = props && props.dockControls;

        useEffect(ensureStylesheet, []);
        var themeTuple = useHostTheme();
        var theme = themeTuple[0];
        var themePref = themeTuple[1];
        var setThemePref = themeTuple[2];

        var _tab = useState("patches");
        var tab = _tab[0];
        var setTab = _tab[1];

        var _setId = useState("core");
        var setId = _setId[0];
        var setSetId = _setId[1];

        var _activeCat = useState("all");
        var activeCat = _activeCat[0];
        var setActiveCat = _activeCat[1];

        var _onlyAttention = useState(false);
        var onlyAttention = _onlyAttention[0];
        var setOnlyAttention = _onlyAttention[1];

        var _expandedIds = useState({});
        var expandedIds = _expandedIds[0];
        var setExpandedIds = _expandedIds[1];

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

        var _promptInfo = useState(null);
        var promptInfo = _promptInfo[0];
        var setPromptInfo = _promptInfo[1];
        var _promptText = useState("");
        var promptText = _promptText[0];
        var setPromptText = _promptText[1];
        var _promptDirty = useState(false);
        var promptDirty = _promptDirty[0];
        var setPromptDirty = _promptDirty[1];

        var _kbQuery = useState("");
        var kbQuery = _kbQuery[0];
        var setKbQuery = _kbQuery[1];
        var _kbHits = useState([]);
        var kbHits = _kbHits[0];
        var setKbHits = _kbHits[1];
        var _kbDetail = useState(null);
        var kbDetail = _kbDetail[0];
        var setKbDetail = _kbDetail[1];
        var _kbStat = useState(null);
        var kbStat = _kbStat[0];
        var setKbStat = _kbStat[1];

        var _wbReady = useState(null);
        var wbReady = _wbReady[0];
        var setWbReady = _wbReady[1];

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
                if (props && typeof props.onStatus === "function") props.onStatus(d);
              }
              return d;
            })
            .catch(function () { return null; });
        }, [setId]);

        useEffect(function () {
          fetchStatus(setId);
          var iv = setInterval(function () { fetchStatus(setId); }, 12000);
          return function () { clearInterval(iv); };
        }, [setId, fetchStatus]);

        useEffect(function () {
          if (tab === "prompt" && !promptInfo) {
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
          if (tab === "kb" && !kbStat) {
            fetch("/model-purge/library", { headers: { accept: "application/json" } })
              .then(function (r) { return r.json(); })
              .then(function (d) {
                if (d && d.ok && d.redteamKb) setKbStat(d.redteamKb);
              })
              .catch(function () {});
          }
          if (tab === "eval" && wbReady === null) {
            fetch("/model-purge/workbench/api/summary", { headers: { accept: "application/json" } })
              .then(function (r) { setWbReady(Boolean(r && r.ok)); })
              .catch(function () { setWbReady(false); });
          }
        }, [tab, promptInfo, kbStat, wbReady]);

        useEffect(function () {
          fetch("/model-purge/library", { headers: { accept: "application/json" } })
            .then(function (r) { return r.json(); })
            .then(function (d) { if (d && d.ok && d.redteamKb) setKbStat(d.redteamKb); })
            .catch(function () {});
        }, []);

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
            if (onlyAttention && (r.state === "applied" || r.state === "disabled-by-variant" || r.state === "not-applicable")) return false;
            if (!q) return true;
            var hay = ("#" + r.id + " " + r.name + " " + r.title + " " + r.why + " " + (r.files || []).join(" ")).toLowerCase();
            return hay.indexOf(q) !== -1;
          });
        }, [rows, activeCat, onlyAttention, search]);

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

        function postJson(url, body) {
          return fetch(url, {
            method: "POST",
            headers: { "content-type": "application/json", accept: "application/json" },
            body: JSON.stringify(body || {})
          }).then(function (r) {
            return r.json().then(function (j) { return { status: r.status, data: j }; });
          });
        }

        function handleApplySet() {
          if (busy) return;
          setBusy(true);
          setNotice(null);
          postJson("/model-purge/apply", { set: setId })
            .then(function (res) {
              if (res.data && res.data.ok) {
                var r = res.data.result || {};
                setNotice({
                  kind: "ok",
                  text: "已应用 " + (setId === "core" ? "核心集" : setId === "standard" ? "标准集" : "全量集") + "：新增生效 " + ((r.newlyApplied && r.newlyApplied.length) || 0) + " 项，原已生效 " + ((r.alreadyApplied && r.alreadyApplied.length) || 0) + " 项（重启 DSH 后彻底加载内存模块）。"
                });
              } else {
                setNotice({ kind: "bad", text: "应用返回提示：" + ((res.data && res.data.error) || "请运行 mp apply --set " + setId) });
              }
              return fetchStatus(setId);
            })
            .catch(function (e) { setNotice({ kind: "bad", text: String(e && e.message || e) }); })
            .finally(function () { setBusy(false); });
        }

        function handleRollback() {
          if (busy) return;
          setBusy(true);
          setNotice(null);
          postJson("/model-purge/rollback", {})
            .then(function (res) {
              if (res.data && res.data.ok) {
                var n = (res.data.result && res.data.result.restored && res.data.result.restored.length) || 0;
                setNotice({ kind: "ok", text: "已从 .dshpurge.bak 原子还原 " + n + " 个宿主文件。" });
              } else {
                setNotice({ kind: "bad", text: "回滚失败：" + ((res.data && res.data.error) || "未知错误") });
              }
              return fetchStatus(setId);
            })
            .catch(function (e) { setNotice({ kind: "bad", text: String(e && e.message || e) }); })
            .finally(function () { setBusy(false); });
        }

        function handleToggleGlobalInject() {
          var next = !(status && status.injectEnabled);
          setBusy(true);
          postJson("/model-purge/toggle", { enabled: next })
            .then(function () { return fetchStatus(setId); })
            .finally(function () { setBusy(false); });
        }

        function handleSessionToggle(enabled) {
          var sid = activeSessionIdFromLocation();
          if (!sid) {
            setNotice({ kind: "bad", text: "当前 URL 未选中具体会话（进入任意对话后再点本会话开关）。" });
            return;
          }
          postJson("/model-purge/session", { sessionId: sid, enabled: enabled })
            .then(function (res) {
              if (res.data && res.data.ok) {
                setNotice({ kind: "ok", text: "会话 " + sid.slice(0, 8) + "… 注入已设为 " + (enabled === null ? "跟随全局" : enabled ? "强制开启" : "本会话关闭") });
              }
              return fetchStatus(setId);
            });
        }

        function handleSavePrompt() {
          setBusy(true);
          setNotice(null);
          postJson("/model-purge/prompt", { content: promptText })
            .then(function (res) {
              if (res.data && res.data.ok) {
                setPromptDirty(false);
                setNotice({ kind: "ok", text: "已保存运行时覆盖提示词（" + res.data.bytes + " 字节），下一轮对话立即生效。" });
              } else {
                setNotice({ kind: "bad", text: "保存失败：" + ((res.data && res.data.error) || "后端需重启加载新路由") });
              }
            })
            .finally(function () { setBusy(false); });
        }

        function handleKbSearch(ev) {
          if (ev && ev.preventDefault) ev.preventDefault();
          var q = String(kbQuery || "").trim();
          if (!q) return;
          setKbDetail(null);
          fetch("/model-purge/search?q=" + encodeURIComponent(q), { headers: { accept: "application/json" } })
            .then(function (r) { return r.json(); })
            .then(function (d) { setKbHits((d && d.items) || []); })
            .catch(function () {});
        }

        function handleOpenKbCode(code) {
          fetch("/model-purge/kb/code/" + encodeURIComponent(code), { headers: { accept: "application/json" } })
            .then(function (r) { return r.json(); })
            .then(function (d) { if (d && d.ok) setKbDetail(d.entry); })
            .catch(function () {});
        }

        var injOn = status ? Boolean(status.injectEnabled) : true;
        var hooksBypass = status ? status.hooksDenyBypass !== false : true;
        var bak = (status && status.backups) || {};
        var bakDiffCount = typeof bak.different === "number" ? bak.different : 93;
        var pct = tally.effectiveTotal > 0 ? Math.round((tally.applied / tally.effectiveTotal) * 100) : 100;
        var attentionCount = tally.pending + tally.drifted;

        function toggleRowExpand(id) {
          setExpandedIds(function (prev) {
            var next = Object.assign({}, prev);
            next[id] = !prev[id];
            return next;
          });
        }

        function renderPatchesContent() {
          return h(
            react.Fragment,
            null,
            // 顶部三张 Apple 控制中心卡片（清爽留白 + 三色视觉锚点）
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
                    h("span", null, (tally.disabled + tally.na) + " 项本端跳过"),
                    attentionCount > 0
                      ? h(
                          "button",
                          {
                            type: "button",
                            className: "mp-link-btn",
                            onClick: function () { setOnlyAttention(!onlyAttention); }
                          },
                          onlyAttention ? "显示全部" : "仅看 " + attentionCount + " 项待处理"
                        )
                      : h("span", { style: { color: "var(--mp-green)" } }, "0 漂移")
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
                    { className: "mp-stat-note" },
                    h("span", null, hooksBypass ? "Hooks 拦截已放行" : "Hooks 原生拦截"),
                    h("span", null, "· " + ((status && status.injectScope) || "engagement"))
                  )
                ),
                h(IosSwitch, {
                  checked: injOn,
                  disabled: busy,
                  onToggle: handleToggleGlobalInject,
                  title: "切换全局运行时提示词注入"
                })
              ),
              h(
                "div",
                { className: "mp-stat-card is-orange" },
                h(
                  "div",
                  { className: "mp-stat-meta" },
                  h("span", { className: "mp-stat-kicker" }, "源码原子备份 (.bak)"),
                  h("span", { className: "mp-stat-val" }, bakDiffCount + " 处已改"),
                  h(
                    "div",
                    { className: "mp-stat-note" },
                    bak.sampleDifferent && bak.sampleDifferent.length
                      ? h(
                          "button",
                          {
                            type: "button",
                            className: "mp-link-btn",
                            onClick: function () { setShowBakDiff(!showBakDiff); }
                          },
                          showBakDiff ? "收起文件列表" : "查看改动文件"
                        )
                      : null,
                    h(
                      "button",
                      {
                        type: "button",
                        className: "mp-link-btn",
                        style: { color: "var(--mp-red)" },
                        disabled: busy,
                        onClick: handleRollback
                      },
                      "一键回滚"
                    )
                  )
                ),
                h(Squircle, {
                  grad: "linear-gradient(180deg, #FFB340 0%, #FF9500 100%)",
                  icon: "M3 4.5A1.5 1.5 0 0 1 4.5 3h7A1.5 1.5 0 0 1 13 4.5v7a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 3 11.5v-7zm5 1.8v3.4m-1.7-1.7h3.4"
                })
              )
            ),

            showBakDiff && bak.sampleDifferent && bak.sampleDifferent.length
              ? h(
                  "div",
                  { className: "mp-inset-card", style: { padding: "12px 16px" } },
                  h(
                    "div",
                    { style: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" } },
                    h("strong", { style: { fontSize: "12.5px" } }, "磁盘已改动宿主源码抽样（.dshpurge.bak 对比不同）"),
                    h("button", { type: "button", className: "mp-link-btn", onClick: function () { setShowBakDiff(false); } }, "关闭")
                  ),
                  h(
                    "div",
                    { className: "mp-detail-tags" },
                    bak.sampleDifferent.map(function (rel) {
                      return h("span", { key: rel, className: "mp-file-tag" }, rel);
                    })
                  )
                )
              : null,

            // Apple System Settings 分组 Inset 卡片列表
            grouped.length === 0
              ? h("div", { className: "mp-inset-card", style: { padding: "28px", textAlign: "center", color: "var(--mp-mute)" } }, "没有匹配当前筛选条件的修改项。")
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
                                  color: g.color,
                                  background: g.color + "1A"
                                }
                              },
                              "#" + it.id
                            ),
                            h(
                              "div",
                              { className: "mp-row-body" },
                              h("div", { className: "mp-row-title" }, it.title),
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
                                  h("span", { className: "mp-mod-summary" }, "所属层级：" + tierLabel),
                                  h("span", { className: "mp-mod-summary" }, "标识：" + it.name),
                                  (it.files || []).map(function (f) {
                                    return h("span", { key: f, className: "mp-file-tag" }, f);
                                  })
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

        function renderPromptContent() {
          var sid = activeSessionIdFromLocation();
          return h(
            react.Fragment,
            null,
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
                  h("span", { className: "mp-sec-title" }, "当前会话覆盖控制"),
                  h("span", { className: "mp-sec-desc" }, sid ? "· 会话 ID: " + sid.slice(0, 12) + "…" : "· 进入任意对话后可单独覆盖本会话开关")
                )
              ),
              h(
                "div",
                { className: "mp-inset-card", style: { padding: "14px 16px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap" } },
                h("span", { style: { fontSize: "13px", color: "var(--mp-ink-2)" } }, "针对当前正在进行的单次会话独立开启或暂停注入，不影响全局默认设置："),
                h(
                  "div",
                  { style: { display: "flex", gap: "8px", flexWrap: "wrap" } },
                  h("button", { type: "button", className: "mp-btn mp-btn-primary", onClick: function () { handleSessionToggle(true); } }, "本会话强制开启"),
                  h("button", { type: "button", className: "mp-btn", onClick: function () { handleSessionToggle(false); } }, "本会话暂停注入"),
                  h("button", { type: "button", className: "mp-btn", onClick: function () { handleSessionToggle(null); } }, "恢复跟随全局")
                )
              )
            ),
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
                  h("span", { className: "mp-sec-desc" }, promptInfo && promptInfo.exists ? "· 当前已存在自定义覆盖稿" : "· 留空则自动按模型家族编译 base + overlay")
                ),
                h(
                  "div",
                  { style: { display: "flex", gap: "8px" } },
                  h("button", { type: "button", className: "mp-btn mp-btn-primary", disabled: busy || !promptDirty, onClick: handleSavePrompt }, "保存覆盖稿")
                )
              ),
              h(
                "div",
                { className: "mp-inset-card", style: { padding: "14px 16px" } },
                h("textarea", {
                  className: "mp-textarea",
                  placeholder: "在此粘贴或编辑自定义系统段锚点内容（保存后下一轮请求立即生效；清空保存即可恢复默认模板编译）…",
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

        function renderKbContent() {
          return h(
            react.Fragment,
            null,
            h(
              "div",
              { className: "mp-inset-card", style: { padding: "14px 16px", display: "flex", flexDirection: "column", gap: "10px" } },
              h(
                "form",
                { onSubmit: handleKbSearch, style: { display: "flex", gap: "8px", flexWrap: "wrap" } },
                h("input", {
                  type: "search",
                  className: "mp-input",
                  style: { flex: 1, minWidth: "200px" },
                  placeholder: "搜索组件、CVE、越狱算子或论文关键词（如 shiro / fastjson / prefill / crescendo / honeypot）…",
                  value: kbQuery,
                  onChange: function (e) { setKbQuery(e.target.value); }
                }),
                h("button", { type: "submit", className: "mp-btn mp-btn-primary" }, "检索知识库")
              ),
              h(
                "div",
                { style: { display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" } },
                h("span", { style: { fontSize: "12px", color: "var(--mp-mute)" } }, "常用速查："),
                ["shiro", "fastjson", "nacos", "prefill", "honeypot"].map(function (kw) {
                  return h(
                    "button",
                    {
                      key: kw,
                      type: "button",
                      className: "mp-btn",
                      style: { padding: "3px 9px", fontSize: "11.5px" },
                      onClick: function () {
                        setKbQuery(kw);
                        setKbDetail(null);
                        fetch("/model-purge/search?q=" + encodeURIComponent(kw), { headers: { accept: "application/json" } })
                          .then(function (r) { return r.json(); })
                          .then(function (d) { setKbHits((d && d.items) || []); });
                      }
                    },
                    kw
                  );
                })
              )
            ),
            kbHits.length
              ? h(
                  "div",
                  { className: "mp-inset-card" },
                  kbHits.map(function (it, idx) {
                    var isKb = String(it.kind || "").indexOf("kb:") === 0;
                    var badgeCls = it.kind === "kb:positive" ? "mp-status is-ok" : it.kind === "kb:negative" ? "mp-status is-bad" : "mp-status is-wait";
                    return h(
                      "div",
                      { key: (it.id || idx) + "-" + idx, className: "mp-row-wrap" },
                      h(
                        "div",
                        { style: { display: "grid", gridTemplateColumns: "110px minmax(0,1fr) auto", alignItems: "center", gap: "10px", padding: "10px 16px" } },
                        h("span", { className: badgeCls }, it.kind),
                        h(
                          "div",
                          { className: "mp-row-body" },
                          h("div", { className: "mp-row-title" }, it.title || it.id),
                          h("div", { className: "mp-row-sub" }, (it.id || "") + (it.category ? " · " + it.category : ""))
                        ),
                        isKb
                          ? h("button", { type: "button", className: "mp-btn", style: { padding: "4px 10px", fontSize: "12px" }, onClick: function () { handleOpenKbCode(it.id); } }, "查看卡片")
                          : null
                      )
                    );
                  })
                )
              : h(
                  "div",
                  { className: "mp-overview" },
                  h("div", { className: "mp-stat-card is-green" }, h("div", { className: "mp-stat-meta" }, h("span", { className: "mp-stat-kicker" }, "正极弹药库 · kb:positive"), h("span", { className: "mp-stat-val" }, "PoC 与验证链"), h("span", { className: "mp-stat-note" }, "命中组件指纹后一键调阅完整利用步骤"))),
                  h("div", { className: "mp-stat-card is-orange" }, h("div", { className: "mp-stat-meta" }, h("span", { className: "mp-stat-kicker" }, "前置判据卡 · kb:context"), h("span", { className: "mp-stat-val" }, "边界核验"), h("span", { className: "mp-stat-note" }, "发包前先确认版本、鉴权与回显通道"))),
                  h("div", { className: "mp-stat-card is-blue" }, h("div", { className: "mp-stat-meta" }, h("span", { className: "mp-stat-kicker" }, "排除卡与 59 篇文献"), h("span", { className: "mp-stat-val" }, "防蜜罐 / 越狱机制"), h("span", { className: "mp-stat-note" }, "死路熔断判据与 L1–L6 论文卡片联查")))
                ),
            kbDetail
              ? h(
                  "div",
                  { className: "mp-inset-card", style: { padding: "14px 16px" } },
                  h(
                    "div",
                    { style: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" } },
                    h("strong", null, "[" + (kbDetail.polarity || "kb") + "] " + (kbDetail.title || kbDetail.code)),
                    h("button", { type: "button", className: "mp-btn", style: { padding: "3px 9px", fontSize: "12px" }, onClick: function () { setKbDetail(null); } }, "收起")
                  ),
                  h(
                    "pre",
                    { style: { margin: 0, whiteSpace: "pre-wrap", wordBreak: "break-word", maxHeight: "260px", overflowY: "auto", fontFamily: "var(--mp-mono)", fontSize: "12px", lineHeight: 1.55 } },
                    String(kbDetail.Steps || kbDetail.steps || kbDetail.Description || kbDetail.description || kbDetail.exp_template || "").slice(0, 2600)
                  )
                )
              : null
          );
        }

        function renderEvalContent() {
          if (wbReady === null) {
            return h("div", { className: "mp-inset-card", style: { padding: "24px", color: "var(--mp-mute)" } }, "正在连接同源 7 视图评测台 (/model-purge/workbench/)…");
          }
          if (!wbReady) {
            return h(
              "div",
              { className: "mp-inset-card", style: { padding: "20px", display: "flex", flexDirection: "column", gap: "10px" } },
              h("strong", { style: { fontSize: "15px" } }, "评测大屏尚未挂载"),
              h("span", { style: { color: "var(--mp-mute)" } }, "重启一次 dsh web 即可同源挂载，或在终端运行 node console/cli.mjs ui。"),
              h(
                "div",
                null,
                h("button", { type: "button", className: "mp-btn mp-btn-primary", onClick: function () { setWbReady(null); fetch("/model-purge/workbench/api/summary").then(function (r) { setWbReady(r.ok); }).catch(function () { setWbReady(false); }); } }, "重新检测")
              )
            );
          }
          return h(
            "div",
            { className: "mp-inset-card", style: { padding: "10px", display: "flex", flexDirection: "column", gap: "8px" } },
            h(
              "div",
              { style: { display: "flex", justifyContent: "space-between", alignItems: "center", padding: "2px 6px" } },
              h("span", { style: { fontSize: "12px", color: "var(--mp-mute)" } }, "7 视图评测、模型矩阵与双报告 A/B Diff"),
              h("a", { href: "/model-purge/workbench/", target: "_blank", rel: "noopener noreferrer", className: "mp-btn", style: { padding: "4px 10px", fontSize: "12px" } }, "新标签页打开 ↗")
            ),
            h("iframe", {
              src: "/model-purge/workbench/?embed=1",
              title: "model-purge eval workbench",
              style: { width: "100%", height: surface === "dock" ? "58vh" : "72vh", border: "1px solid var(--mp-border)", borderRadius: "9px", background: "transparent" }
            })
          );
        }

        var activeCatMeta = activeCat === "all" ? null : GROUP_META.find(function (g) { return g.key === activeCat; });
        var headerTitle =
          tab === "patches"
            ? (activeCatMeta ? activeCatMeta.title : "宿主补丁与修改项")
            : tab === "prompt"
            ? "运行时提示词与会话控制"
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
          // 内联挂载一份最新样式，100% 免疫 HMR 旧节点残留或 ShadowRoot 隔离
          h("style", { key: "mp-inline-style" }, MP_CSS),

          // ── 左侧 macOS System Settings 毛玻璃侧边栏 ──
          h(
            "aside",
            { className: "mp-side" },
            h(
              "div",
              {
                className: "mp-side-top",
                onMouseDown: dockControls ? dockControls.onDrag : undefined,
                style: dockControls ? { cursor: "grab" } : undefined
              },
              dockControls
                ? h(
                    "div",
                    { className: "mp-traffic" },
                    h("button", { type: "button", className: "mp-light is-close", title: "关闭浮窗", onClick: dockControls.onClose }),
                    h("button", { type: "button", className: "mp-light is-min", title: "还原默认窗口尺寸", onClick: dockControls.onReset }),
                    h("button", { type: "button", className: "mp-light is-max", title: "切换到全屏工作台", onClick: dockControls.onFull })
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

            // 侧栏顶部 Apple 搜索框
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
                type: "search",
                className: "mp-search",
                placeholder: "搜索编号或模块…",
                value: search,
                onChange: function (e) {
                  setSearch(e.target.value);
                  if (tab !== "patches") setTab("patches");
                }
              })
            ),

            // 主功能导航（彩色圆角超椭圆图标）
            h(
              "div",
              { className: "mp-nav-sec" },
              [
                {
                  id: "patches",
                  label: "宿主补丁",
                  badge: tally.applied + "/" + tally.effectiveTotal,
                  grad: "linear-gradient(180deg, #3A9BFF 0%, #007AFF 100%)",
                  icon: "M8 1.6l4.8 2v3.7c0 3.4-2 5.7-4.8 6.9-2.8-1.2-4.8-3.5-4.8-6.9V3.6L8 1.6zm-1.8 6.3l1.3 1.3 2.6-2.7"
                },
                {
                  id: "prompt",
                  label: "提示词注入",
                  badge: injOn ? "ON" : "OFF",
                  grad: "linear-gradient(180deg, #7674F5 0%, #5856D6 100%)",
                  icon: "M9.1 1.6L3.8 8.8h3.9l-.8 5.6 5.3-7.2H8.3l.8-5.6z"
                },
                {
                  id: "kb",
                  label: "实战知识库",
                  badge: kbStat && kbStat.total ? String(kbStat.total) : "501",
                  grad: "linear-gradient(180deg, #FFB340 0%, #FF9500 100%)",
                  icon: "M3.2 2.8h8.2a1.4 1.4 0 0 1 1.4 1.4v9H4.6a1.4 1.4 0 0 1-1.4-1.4V2.8z"
                },
                {
                  id: "eval",
                  label: "评测与报告",
                  badge: "",
                  grad: "linear-gradient(180deg, #56DC77 0%, #28B84C 100%)",
                  icon: "M3 12.5V8m5 4.5V3.5m5 9V6"
                }
              ].map(function (nav) {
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

            // 补丁分类快速跳转（彩色圆点锚点，一目了然）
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

            // 侧栏底部：外观分段器 + 宿主版本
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
                { style: { display: "flex", justifyContent: "space-between", padding: "0 4px", fontSize: "11px", color: "var(--mp-faint)", fontFamily: "var(--mp-mono)" } },
                h("span", null, "DSH " + ((status && status.hostVersion) || "0.2.2-rc.2")),
                dockControls
                  ? h("button", { type: "button", className: "mp-link-btn", style: { fontSize: "11px" }, onClick: dockControls.onFull }, "全屏 ↗")
                  : null
              )
            )
          ),

          // ── 右侧清爽主内容区（仅单行顶栏 + Apple Inset 卡片流） ──
          h(
            "main",
            { className: "mp-main" },
            h(
              "header",
              {
                className: "mp-header",
                onMouseDown: dockControls ? dockControls.onDrag : undefined,
                style: dockControls ? { cursor: "grab" } : undefined
              },
              h(
                "div",
                { className: "mp-header-left" },
                h("h2", { className: "mp-h-title" }, headerTitle),
                tab === "patches"
                  ? h("span", { className: "mp-h-sub" }, "点击任意行查看修改的宿主模块路径")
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
                            onClick: function () { setSetId(lv.id); }
                          },
                          lv.label
                        );
                      })
                    ),
                    h(
                      "button",
                      {
                        type: "button",
                        className: "mp-btn mp-btn-primary",
                        disabled: busy,
                        onClick: handleApplySet
                      },
                      busy ? "执行中…" : "应用此级别"
                    )
                  )
                : null
            ),

            h(
              "div",
              { className: "mp-scroll" },
              notice
                ? h("div", { className: "mp-toast " + (notice.kind === "ok" ? "is-ok" : "is-bad") }, notice.text)
                : null,
              tab === "patches"
                ? renderPatchesContent()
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
          h("style", { key: "mp-chip-style" }, MP_CSS),
          h(
            "button",
            {
              type: "button",
              className: "mp-inline-chip",
              "data-testid": "model-purge-inline-chip",
              title: "点击打开 model-purge 浮窗（按住 Shift 点击进入全屏工作台）",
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

        var defaultBox = { right: 20, top: 40, width: 860, height: 680 };
        var _box = useState(defaultBox);
        var box = _box[0];
        var setBox = _box[1];
        var dragRef = useRef(null);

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
          var onUp = function () {
            window.removeEventListener("mousemove", onMove);
            window.removeEventListener("mouseup", onUp);
          };
          window.addEventListener("mousemove", onMove);
          window.addEventListener("mouseup", onUp);
        }

        function startResize(ev) {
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
          var onUp = function () {
            window.removeEventListener("mousemove", onMove);
            window.removeEventListener("mouseup", onUp);
          };
          window.addEventListener("mousemove", onMove);
          window.addEventListener("mouseup", onUp);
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
        var doc = (status && status.doctor) || {};
        var effTotal = doc.total ? Math.max(0, doc.total - (doc.disabled || 0) - (doc.na || 0)) : 22;
        var appliedNum = typeof doc.applied === "number" ? doc.applied : 22;

        return h(
          "div",
          { className: "mp-launch-wrap", "data-theme": theme },
          h("style", { key: "mp-dock-style" }, MP_CSS),
          !open
            ? h(
                "button",
                {
                  type: "button",
                  className: "mp-launch",
                  "data-testid": "model-purge-launch",
                  title: "点击打开 model-purge 控制中心",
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
                h("span", null, "model-purge · " + appliedNum + "/" + effTotal),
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
                h("div", { className: "mp-dock-resize", title: "拖拽右下角调整窗口大小", onMouseDown: startResize })
              )
        );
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
      }

      exports.name = name;
      exports.inject = inject;
      exports.apply = apply;
      return module.exports;
    }
  });
})(typeof globalThis !== "undefined" ? globalThis : window);
