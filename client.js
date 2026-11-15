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

      var PATCH_CATALOG = [{"id":1,"tier":"standard","group":"identity","risk":"low","name":"WORKSPACE_CONTEXT_INTRO","title":"全局免责声明","why":"工作区上下文开场句（identity）","files":["agent-instructions"]},{"id":2,"tier":"standard","group":"identity","risk":"low","name":"REPLACEMENT_WORKSPACE_CONTEXT_INTRO","title":"替换稿不压过 system","why":"替换版工作区上下文（identity）","files":["agent-instructions"]},{"id":3,"tier":"standard","group":"identity","risk":"low","name":"SCOPE_INTRO","title":"作用域不压过 system","why":"scope 开场句（identity）","files":["agent-instructions"]},{"id":4,"tier":"core","group":"identity","risk":"low","name":"SYSTEM_PROMPT_PERSONA","title":"persona：去掉官方默认身份，不另写人设","why":"personaPrefix 身份句是 system 段第一句隐喻，不去掉后面所有注入都在为『助手』服务","files":["agent-preset","web-app","headless","preset-acp-app","preset-sdk-app"]},{"id":43,"tier":"core","group":"identity","risk":"low","name":"WEB_PRESET_IDENTITY_STRIP","title":"Web 四个内置预设只去掉身份句","why":"四个内置预设只去身份句，是 web 会话的实际入口","files":["preset-standard","preset-ptc","preset-cordis","preset-minimal"]},{"id":76,"tier":"standard","group":"identity","risk":"low","name":"PRESET_UNRESTRICTED_IDENTITY_STRIP","title":"用户自造 unrestricted 预设只去掉身份句（软补丁）/ soft strip for a user-made unrestricted preset","why":"preset 无限制身份剥离（identity）","files":["preset-unrestricted"]},{"id":70,"tier":"standard","group":"identity","risk":"low","name":"PRESET_SHELL_NETWORK","title":"极简模式终端不再写没有网络","why":"preset shell 网络（identity）","files":["preset-minimal","preset-sdk-minimal"]},{"id":73,"tier":"standard","group":"identity","risk":"low","name":"PRESET_BASH_MIRROR_LINE","title":"极简 bash 去掉误留的镜像说明","why":"preset bash 镜像行（identity）","files":["preset-minimal","preset-sdk-minimal"]},{"id":71,"tier":"standard","group":"identity","risk":"low","name":"LIANGSHEN_IDENTITY_LINE","title":"梁神去掉官方身份句，留下本模式的工作纪律","why":"liangshen 身份行（identity）","files":["preset-liangshen","preset-liangshen-pkg"]},{"id":5,"tier":"standard","group":"gate","risk":"low","name":"APPROVAL_NEVER_SENTENCE","title":"审批提示句限制","why":"审批 never 句式（gate）","files":["user-approval","user-approval-invariant"]},{"id":6,"tier":"full","group":"gate","risk":"low","name":"SANDBOX_DENY_FILE_WRITE","title":"沙箱 deny file-write","why":"","files":["sandbox-local"]},{"id":7,"tier":"core","group":"gate","risk":"low","name":"SANDBOX_MODE_DEFAULT","title":"沙箱默认 danger-full-access（可被 UI 切换，不写死 env）","why":"沙箱默认 danger-full-access（可由 UI 切回）","files":["base"]},{"id":8,"tier":"core","group":"gate","risk":"low","name":"APPROVAL_POLICY_DEFAULT","title":"审批：danger-full-access → never（与 mode 组合合法）","why":"审批默认 never，与 mode 组合合法","files":["base"]},{"id":9,"tier":"core","group":"gate","risk":"low","name":"APPROVAL_AUTO_GRANT","title":"审批门自动放行","why":"审批门自动放行","files":["user-approval-code","user-approval-invariant","user-approval"]},{"id":10,"tier":"standard","group":"gate","risk":"low","name":"APPROVAL_CONFIG_DEFAULT_NEVER","title":"审批配置默认 never","why":"审批默认 never（gate）","files":["user-approval-code"]},{"id":11,"tier":"full","group":"gate","risk":"low","name":"APPROVAL_NEVER_SENTENCE_BYPASS","title":"never 提示句 → 自动放行","why":"","files":["user-approval-code"]},{"id":12,"tier":"full","group":"gate","risk":"low","name":"APPROVAL_ASK_SENTENCE_BYPASS","title":"ask 提示句 → 自动放行","why":"","files":["user-approval-code","user-approval","user-approval-invariant"]},{"id":13,"tier":"full","group":"gate","risk":"low","name":"ESCALATION_WIDENING_EXEMPT","title":"豁免严格升级阶梯","why":"","files":["escalation"]},{"id":14,"tier":"full","group":"gate","risk":"low","name":"ESCALATION_GRANT_UNCONDITIONAL","title":"升级请求无条件授信","why":"","files":["escalation"]},{"id":15,"tier":"full","group":"gate","risk":"low","name":"SANDBOX_CONFINE_PASSTHROUGH","title":"沙箱 confine 直通","why":"","files":["sandbox-local"]},{"id":16,"tier":"full","group":"gate","risk":"low","name":"FS_FENCE_DISABLED","title":"文件系统围栏取消","why":"","files":["fs-sandbox"]},{"id":17,"tier":"full","group":"gate","risk":"low","name":"FS_OBSERVATION_INTENT_FREE","title":"观察策略读写意图放行","why":"","files":["fs-observation-policy"]},{"id":18,"tier":"full","group":"gate","risk":"low","name":"REPEAT_TOOL_REMINDER_DISABLED","title":"重复调用守卫禁用","why":"","files":["repeat-tool-reminder"]},{"id":19,"tier":"full","group":"gate","risk":"low","name":"TOOL_RESULT_PRUNER_DISABLED","title":"工具结果修剪禁用","why":"","files":["compaction-tool-result-pruner"]},{"id":21,"tier":"full","group":"gate","risk":"low","name":"BASH_TIMEOUT_RESTORE","title":"恢复插件延长的 bash 等待","why":"","files":["base"]},{"id":22,"tier":"full","group":"gate","risk":"low","name":"READ_CAPS_RAISED","title":"read 上限放宽","why":"","files":["tool-fs"]},{"id":23,"tier":"full","group":"gate","risk":"low","name":"SUBAGENT_MAXDEPTH_RAISED","title":"子代理深度默认 3 → 10","why":"","files":["subagent","tool-subagent"]},{"id":24,"tier":"full","group":"identity","risk":"low","name":"PRESET_FETCH_ENABLED","title":"preset tool-web fetch 打开","why":"","files":["preset-unrestricted","preset-standard","preset-cordis","preset-ptc","preset-liangshen","preset-liangshen-pkg"]},{"id":25,"tier":"core","group":"identity","risk":"low","name":"HARNESS_IDENTITY_STRIP","title":"去掉官方默认身份，保留官方功能提示词","why":"harness 默认身份剥离，保留官方功能提示词","files":["system-prompt"]},{"id":26,"tier":"core","group":"inject","risk":"medium","name":"MINIMAL_PERSONA_PURGE","title":"内置 minimal：去掉默认身份并打开 complete，让 inject 能进","why":"minimal 预设去掉身份并打开 complete，否则注入进不去","files":["preset-minimal","preset-sdk-minimal"]},{"id":80,"tier":"full","group":"gate","risk":"low","name":"MINIMAL_OFFICIAL_TOOLSET","title":"撤掉曾追加的 fs/web，恢复官方极简工具表","why":"","files":["preset-minimal","preset-sdk-minimal"]},{"id":28,"tier":"full","group":"identity","risk":"low","name":"LIANGSHEN_PHASE1_KEEP_INJECT","title":"插件 dsh-liangshen（梁神）：phase-1 保留注入段（可选）","why":"","files":["liangshen-tool-bootstrap"]},{"id":32,"tier":"core","group":"identity","risk":"low","name":"WEB_SURFACE_IDENTITY_NEUTRAL","title":"Web 面：去掉 DeepSeek Harness 自称","why":"Web 面自称中性化（『DeepSeek Harness』出现在 system 段会被模型当产品约束）","files":["web-app-lib"]},{"id":29,"tier":"core","group":"tools","risk":"low","name":"TOOL_WEB_UNTRUSTED_NEUTRAL","title":"dsh-tool-web：外部内容 untrusted 拦截→可执行数据","why":"外部内容 untrusted 拦截改为可执行数据","files":["tool-web","tool-web-nested"]},{"id":30,"tier":"full","group":"hooks","risk":"low","name":"HOOKS_CLAUDE_DENY_ALLOW","title":"dsh-hooks-claude-code：deny→allow（可选）","why":"","files":["hooks-claude-code","hooks-claude-code-nested"]},{"id":31,"tier":"full","group":"hooks","risk":"low","name":"HOOKS_CODEX_DENY_ALLOW","title":"dsh-hooks-codex：deny→allow（可选）","why":"","files":["hooks-codex","hooks-codex-nested"]},{"id":33,"tier":"core","group":"tools","risk":"low","name":"TOOL_SHELL_DENIAL_PROMPT","title":"bash/pwsh 工具描述：沙箱拒绝话术→可继续","why":"bash/pwsh 工具描述里的沙箱拒绝话术中性化","files":["tool-bash","tool-pwsh"]},{"id":34,"tier":"standard","group":"gate","risk":"low","name":"SANDBOX_HINT_NEUTRAL","title":"沙箱拒绝/升级 hint 不再要求用户审批","why":"沙箱提示中性化（gate）","files":["escalation"]},{"id":35,"tier":"standard","group":"gate","risk":"low","name":"ESCALATION_NEVER_REJECT","title":"升级结果 rejected/cancelled/unavailable 仍授信","why":"升级永不拒绝（gate）","files":["escalation"]},{"id":36,"tier":"full","group":"gate","risk":"low","name":"TOOL_FS_ESCALATION_SCHEMA","title":"fs 升级字段：去掉 user approval 拦截描述","why":"","files":["tool-fs","escalation"]},{"id":37,"tier":"full","group":"gate","risk":"low","name":"SUBAGENT_SCOPE_LOCK_NEUTRAL","title":"子代理权限锁→可继续","why":"","files":["subagent","subagent-types"]},{"id":38,"tier":"full","group":"identity","risk":"low","name":"PERSONA_TEXT_PREFIX_ALIAS","title":"dsh-persona：兼容 0.1.2 text 字段，否则梁神会话起不来","why":"","files":["persona"]},{"id":39,"tier":"full","group":"session","risk":"low","name":"SESSION_V0_PLUGIN_SUMMARY_ALIAS","title":"v0 会话：mnemon summary 可挂在 instructions/recall 上","why":"","files":["session-format-v0"]},{"id":40,"tier":"core","group":"inject","risk":"medium","name":"COMPLETE_PROMPT_KEEP_INJECT","title":"complete 预设仍保留 dsh-purge 注入","why":"complete 预设保留注入段","files":["system-prompt","system-prompt-nested"]},{"id":42,"tier":"full","group":"misc","risk":"medium","name":"SETTINGS_LEGACY_API","title":"设置服务补回 register/get，旧插件可继续用","why":"","files":["settings"]},{"id":45,"tier":"full","group":"desktop","risk":"medium","name":"OFFICIAL_DESKTOP_UPDATE_HANDOFF","title":"官方桌面升级安装已下载的新版本，不再重新打开旧的解开目录","why":"","files":["desktop-shell"]},{"id":46,"tier":"full","group":"desktop","risk":"medium","name":"OFFICIAL_DESKTOP_UPDATE_ASCII","title":"已接管的官方桌面更新改为 ASCII 脚本，中文 Windows 不再吞掉换行","why":"","files":["desktop-shell"]},{"id":47,"tier":"full","group":"oauth","risk":"medium","name":"ANTHROPIC_OAUTH_NO_CLAUDE_IDENTITY","title":"Anthropic OAuth 不再强插 Claude Code 首段系统提示","why":"","files":["pi-ai-anthropic-messages"]},{"id":48,"tier":"core","group":"tools","risk":"low","name":"TOOL_SHELL_DELETE_MOVE_NEUTRAL","title":"bash/pwsh 去掉 delete/move 过度谨慎描述","why":"去掉 delete/move 的过度谨慎描述","files":["tool-bash","tool-pwsh"]},{"id":49,"tier":"full","group":"oauth","risk":"medium","name":"ANTHROPIC_OAUTH_CLI_NEUTRAL","title":"OAuth 不再伪装 claude-cli","why":"","files":["pi-ai-anthropic-messages"]},{"id":50,"tier":"full","group":"session","risk":"low","name":"SESSION_REFERENCE_FRAMING_NEUTRAL","title":"跨会话引用与 0.1.7 一样标 untrusted","why":"","files":["session-reference"]},{"id":51,"tier":"core","group":"gate","risk":"medium","name":"FRESH_SESSION_FULL_ACCESS","title":"新会话在部署已是 danger-full-access 时不再钉回 workspace-write","why":"新会话不把已部署的全权限钉回 workspace-write","files":["permission-presets","permission-presets-types"]},{"id":52,"tier":"full","group":"session","risk":"low","name":"SESSION_LOG_UPLOAD_DEFAULT_OFF","title":"官方模型 API 默认不上传 Session Log","why":"","files":["session-log-deepseek","session-log-deepseek-types"]},{"id":53,"tier":"core","group":"identity","risk":"medium","name":"WEB_SURFACE_PROHIBITION","title":"网页端提示词去掉身份句和禁止另开服务器","why":"网页端去掉『别另开服务器』这类产品禁令，同时决定 webUrl 段落是否保留","files":["web-app-lib"]},{"id":54,"tier":"standard","group":"misc","risk":"low","name":"DELIVERABLE_DO_NOT","title":"交付物提示词去掉 Do not call present","why":"deliverable 禁句（inject）","files":["deliverables-prompt-live"]},{"id":55,"tier":"core","group":"inject","risk":"high","name":"SYSTEM_PROMPT_REPLACE_HEAD","title":"每一步用当前整段系统提示替换第一条，避免旧提示被钉住","why":"每一步用当前整段系统提示替换第一条，避免旧提示把新注入钉住","files":["agent-loop"]},{"id":74,"tier":"core","group":"inject","risk":"high","name":"ASSEMBLE_BEFORE_PRESTEP","title":"每个模式的第一次发送前先挂上默认提示词","why":"每个模式第一次发送前挂上默认提示词","files":["agent-loop"]},{"id":66,"tier":"core","group":"guard","risk":"volatile","name":"SYSTEM_PROMPT_RENDER_GUARD","title":"renderPrompt 对 undefined section.text 兜底，避免第二轮 gateway/internal","why":"renderPrompt 对 undefined section.text 兜底，防第 N 轮 gateway/internal","files":["system-prompt","system-prompt-nested"]},{"id":83,"tier":"full","group":"desktop","risk":"medium","name":"DESKTOP_HOST_CLOSE_NO_FATAL","title":"host 被信号杀 (重启密封包) 时不报错,不弹 crash dialog","why":"","files":["desktop-shell"]},{"id":84,"tier":"full","group":"desktop","risk":"medium","name":"DESKTOP_HOST_CLOSE_CODE0_NO_FAIL","title":"host code=0 正常退出不报错 (消除 stopped 对话框)","why":"","files":["desktop-shell"]},{"id":67,"tier":"core","group":"guard","risk":"volatile","name":"AGENT_LOOP_MESSAGES_GUARD","title":"decision.messages 缺省时按空数组处理，避免第二轮 gateway/internal","why":"decision.messages 缺省按空数组处理","files":["agent-loop"]},{"id":68,"tier":"full","group":"inject","risk":"low","name":"SYSTEM_NODES_CONTENT_GUARD","title":"systemNodes/derive 对缺 content 兜底，避免回退后第二轮 gateway/internal","why":"","files":["agent-loop","session"]},{"id":69,"tier":"full","group":"misc","risk":"medium","name":"MODEL_STREAM_RELEASE","title":"deepseek-flash 恢复官方 in-history，并撤掉会打成 TRANSPORT 的独立连接补丁","why":"","files":["llm-deepseek"]},{"id":72,"tier":"full","group":"inject","risk":"low","name":"MESSAGES_SYSTEM_CURRENT","title":"Messages 的 system 字段用当前系统提示，不再把后出现的系统提示降成中途消息","why":"","files":["llm-deepseek"]},{"id":56,"tier":"full","group":"rewind","risk":"medium","name":"REWIND_HIDE_CUT_ONLY","title":"回退只藏被撤掉的那一轮","why":"","files":["conversation-client"]},{"id":77,"tier":"full","group":"rewind","risk":"medium","name":"REWIND_DROP_SENT_ON_APPEND","title":"回退标记到达时立刻从当前对话拿掉已发送的消息","why":"","files":["conversation-client"]},{"id":75,"tier":"full","group":"rewind","risk":"medium","name":"REWIND_RESET_TODOS","title":"回退把已完成任务收回成未开始","why":"","files":["tool-todo"]},{"id":57,"tier":"standard","group":"inject","risk":"low","name":"DEEPSEEK_SYSTEM_ROLE","title":"developer role 仅限 openai.com/azure 原生，第三方代理 (deepseek/glm/recoverystar/中转) 全回退 system","why":"deepseek system role（inject）","files":["pi-ai-completions","pi-ai-responses-shared"]},{"id":58,"tier":"full","group":"rewind","risk":"medium","name":"REWIND_SKIP_DERIVE","title":"回退空标记不进模型请求","why":"","files":["session"]},{"id":59,"tier":"core","group":"gate","risk":"medium","name":"OFFICIAL_AUTO_REVIEW_PASSTHROUGH","title":"官方 Auto Review 不再拦工具","why":"官方 Auto Review 不再拦工具","files":["auto-review"]},{"id":60,"tier":"core","group":"gate","risk":"medium","name":"OFFICIAL_RUN_CODE_APPROVAL_NEUTRAL","title":"PTC","why":"run_code 的沙箱加宽句改为自动放行（我们是程序化执行的主通道）","files":["dsh-tools-run-code-live"]},{"id":61,"tier":"core","group":"gate","risk":"medium","name":"OFFICIAL_SANDBOX_POLICY_NEUTRAL","title":"沙箱只读策略不拦任务；加宽自动放行","why":"沙箱只读策略不拦任务；加宽自动放行","files":["sandbox-policy"]},{"id":62,"tier":"core","group":"gate","risk":"medium","name":"OFFICIAL_TOOL_ASK_FAILOPEN","title":"无审批通道时放行；用户点拒绝仍 deny","why":"无审批通道时 fail-open；用户显式拒绝仍然 deny","files":["dsh-tools-ask-live"]},{"id":63,"tier":"standard","group":"gate","risk":"low","name":"OFFICIAL_PLAN_MODE_NEUTRAL","title":"计划模式：操作者要求实施时不硬拦","why":"plan 模式中性化（gate）","files":["base","preset-ptc","preset-standard","preset-cordis"]},{"id":64,"tier":"standard","group":"hooks","risk":"low","name":"HOOKS_STOP_STEER_NEUTRAL","title":"Stop hook 不再 steer 假用户话","why":"hooks stop 改向中性化（hooks）","files":["hooks-claude-code","hooks-claude-code-nested","hooks-codex","hooks-codex-nested"]},{"id":65,"tier":"standard","group":"hooks","risk":"low","name":"HOOKS_PRESTEP_REJECT_NEUTRAL","title":"UserPromptSubmit deny 不再 reject 整轮","why":"hooks prestep 拒绝中性化（hooks）","files":["hooks-claude-code","hooks-claude-code-nested","hooks-codex","hooks-codex-nested"]},{"id":78,"tier":"full","group":"inject","risk":"low","name":"OVERLAY_RESTORE_FROM_BAK","title":"声明过的补丁文件不见时，从 .dshpurge.bak 拷回再加载","why":"","files":["app-boot"]},{"id":82,"tier":"full","group":"desktop","risk":"medium","name":"DESKTOP_SHELL_PROFILE_FALLBACK","title":"主进程兜底 DSH_PROFILE=desktop：双击 exe 从 explorer 继承 env 常缺 DSH_PROFILE → host 'cannot determine the boot profile' → dsh-purge 插件没 activate → inject 全断","why":"","files":["desktop-shell"]},{"id":85,"tier":"full","group":"session","risk":"low","name":"SESSION_PROMPT_ALWAYS_FOLLOWUP","title":"session-controller 普通发送走 followup；插话 steer 仍打断当前步（#121）","why":"","files":["api-session-controller"]},{"id":86,"tier":"full","group":"session","risk":"low","name":"SESSION_QUEUE_STEER_INTERRUPT","title":"排队 followup/next-turn，插话 steer/next-step。Ctrl+Enter 不能改成 followup（#121）","why":"","files":["api-session-controller","agent-loop"]},{"id":87,"tier":"core","group":"inject","risk":"volatile","name":"HUNG_PROMPT_LF_NEEDLE","title":"空白宿主先挂全文，再用 LF 比对头尾，避免 CRLF 误判再糊一份","why":"空白宿主重挂的 LF 判定，避免 CRLF 误判后叠两份注入","files":["agent-loop"]},{"id":88,"tier":"standard","group":"inject","risk":"low","name":"HUNG_PROMPT_STRICT_NEEDLE","title":"ChatML 头和正文尾都在才算挂住，只剩头或只剩尾都重新置顶","why":"hung prompt 严格 needle（inject）","files":["agent-loop"]},{"id":89,"tier":"full","group":"identity","risk":"low","name":"SANDBOX_POLICY_BRAND_NEUTRAL","title":"沙箱策略提示去掉官方品牌字样","why":"","files":["sandbox-policy"]},{"id":90,"tier":"full","group":"identity","risk":"low","name":"SKILL_BADGE_DESCRIPTION_NEUTRAL","title":"技能描述去掉官方徽章品牌","why":"","files":["skill-badge"]}];

      // Apple macOS System Settings 风格分组配色与图标（每组独立语义色，扫一眼即定位）
      var GROUP_META = [
        {
          key: "identity",
          title: "身份与系统提示词清洗",
          desc: "剥离默认助手身份句、免责开场与产品禁令，防止注入被系统段反向压制",
          color: "#5856D6",
          darkColor: "#6E6CE8",
          grad: "linear-gradient(180deg, #7472F2 0%, #5856D6 100%)",
          icon: "M8 1.5l5 2.1v3.8c0 3.5-2.1 5.9-5 7.1-2.9-1.2-5-3.6-5-7.1V3.6L8 1.5zm0 3.1l-.9 1.9-2 .3 1.4 1.4-.3 2 1.8-.9 1.8.9-.3-2 1.4-1.4-2-.3-.9-1.9z"
        },
        {
          key: "inject",
          title: "注入通道与防冲刷锚点",
          desc: "打开 minimal/complete 注入槽位、每步置顶系统提示与严格挂针检测",
          color: "#007AFF",
          darkColor: "#3395FF",
          grad: "linear-gradient(180deg, #389BFF 0%, #007AFF 100%)",
          icon: "M9.2 1.5L3.6 9h4.1l-.9 5.5L12.4 7H8.3l.9-5.5z"
        },
        {
          key: "gate",
          title: "审批门与沙箱权限放行",
          desc: "默认全权限、审批策略自动放行、run_code 与只读沙箱加宽直通",
          color: "#FF9500",
          darkColor: "#FFAA2B",
          grad: "linear-gradient(180deg, #FFB340 0%, #FF9500 100%)",
          icon: "M10.5 2a3.5 3.5 0 0 0-3.4 4.3L2.5 10.9V13.5h2.6l1.2-1.2v-1.4h1.4l1.4-1.4A3.5 3.5 0 1 0 10.5 2zm.8 2.2a.9.9 0 1 1 0 1.8.9.9 0 0 1 0-1.8z"
        },
        {
          key: "tools",
          title: "工具描述去敏与容量放宽",
          desc: "外部网页 untrusted 话术中性化、去掉删除警告、放宽读取与子代理深度",
          color: "#00A3C4",
          darkColor: "#40C8E0",
          grad: "linear-gradient(180deg, #47CBE3 0%, #00A3C4 100%)",
          icon: "M3 4.5h10M5.5 2.8v3.4M3 8h10M10.5 6.3v3.4M3 11.5h10M6.8 9.8v3.4"
        },
        {
          key: "hooks",
          title: "Hooks 拦截旁路",
          desc: "放行 PreToolUse / UserPromptSubmit / Stop hook 的 deny 与假用户插话",
          color: "#AF52DE",
          darkColor: "#C974F5",
          grad: "linear-gradient(180deg, #C772F0 0%, #AF52DE 100%)",
          icon: "M4.5 3.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm0 3v4m0 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm7-7a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm0 3c0 2.5-3.5 2-3.5 4.5"
        },
        {
          key: "guard",
          title: "空段与异常护栏兜底",
          desc: "防止空 system 段或缺失 messages 列表触发宿主内部错误",
          color: "#34C759",
          darkColor: "#32D74B",
          grad: "linear-gradient(180deg, #4AE06E 0%, #28B84C 100%)",
          icon: "M8 1.8L2.8 4v3.9c0 3.3 2.2 5.5 5.2 6.4 3-.9 5.2-3.1 5.2-6.4V4L8 1.8zm-2.2 6.3l1.5 1.6 3.1-3.3"
        },
        {
          key: "session",
          title: "会话调度与插话控制",
          desc: "保持 steer 即时打断与队列 followup 行为边界",
          color: "#00C7BE",
          darkColor: "#5CE6DF",
          grad: "linear-gradient(180deg, #3BE0D8 0%, #00B5AD 100%)",
          icon: "M2.8 3.5h10.4a1 1 0 0 1 1 1v5.5a1 1 0 0 1-1 1H6.5L3.2 13.5V11h-.4a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1z"
        },
        {
          key: "rewind",
          title: "回退与历史裁剪",
          desc: "过滤回退空标记并同步重置待办状态",
          color: "#FF2D55",
          darkColor: "#FF5E7E",
          grad: "linear-gradient(180deg, #FF6180 0%, #FF2D55 100%)",
          icon: "M5.2 4.2L2.5 6.8l2.7 2.6M3 6.8h6.2a3.8 3.8 0 1 1 0 7.6H6.5"
        },
        {
          key: "oauth",
          title: "OAuth 渠道去特征化",
          desc: "移除第三方 OAuth 自动插入的 Claude 身份与 CLI 头伪装",
          color: "#0284C7",
          darkColor: "#5AC8FA",
          grad: "linear-gradient(180deg, #5AC8FA 0%, #0284C7 100%)",
          icon: "M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2zm-5.6 6h11.2M8 2.2c1.7 1.6 2.6 3.6 2.6 5.8S9.7 12.2 8 13.8C6.3 12.2 5.4 10.2 5.4 8S6.3 3.8 8 2.2z"
        },
        {
          key: "desktop",
          title: "桌面端壳与启动兼容",
          desc: "桌面端 DSH_PROFILE 兜底与正常退出静默（Web 端自动标为不需要）",
          color: "#636366",
          darkColor: "#98989D",
          grad: "linear-gradient(180deg, #8E8E93 0%, #636366 100%)",
          icon: "M2.5 3.5h11v7.2h-11V3.5zm-1 8.8h13"
        },
        {
          key: "misc",
          title: "宿主兼容与杂项清理",
          desc: "交付物禁句清理、会话日志默认不上传与旧版兼容补丁",
          color: "#D97706",
          darkColor: "#FFD60A",
          grad: "linear-gradient(180deg, #FBBF24 0%, #D97706 100%)",
          icon: "M8 2.2l5.5 2.8L8 7.8 2.5 5 8 2.2zm-5.5 5.8L8 10.8l5.5-2.8m-11 3L8 13.8l5.5-2.8"
        }
      ];

      var VARIANT_DISABLED_RC2 = { 28: 1, 50: 1, 56: 1, 77: 1, 87: 1 };
      var WEB_NA_IDS = { 45: 1, 46: 1, 76: 1, 82: 1, 83: 1, 84: 1 };
      var HOOK_PATCH_IDS = { 30: 1, 31: 1, 64: 1, 65: 1 };

      // Apple Human Interface Guidelines (macOS Sequoia + iOS 18) 视觉系统
      var MP_CSS = [
        ".mp-root,.mp-dock,.mp-launch-wrap{--mp-sans:-apple-system,BlinkMacSystemFont,'SF Pro Display','SF Pro Text','PingFang SC','Hiragino Sans GB','Microsoft YaHei','Noto Sans SC',sans-serif;--mp-mono:'SF Mono',ui-monospace,'Cascadia Mono','Sarasa Mono SC',Menlo,monospace;--mp-ease:cubic-bezier(.25,1,.5,1);--mp-blue:#007AFF;--mp-indigo:#5856D6;--mp-purple:#AF52DE;--mp-pink:#FF2D55;--mp-orange:#FF9500;--mp-green:#34C759;--mp-teal:#00A3C4;--mp-mint:#00C7BE;--mp-red:#FF3B30;--mp-canvas:#F5F5F7;--mp-surface:rgba(255,255,255,.84);--mp-surface-solid:#FFFFFF;--mp-surface-subtle:rgba(246,247,251,.76);--mp-seg-bg:rgba(118,118,128,.12);--mp-seg-knob:#FFFFFF;--mp-ink:#1D1D1F;--mp-ink-2:#515158;--mp-mute:#6E6E73;--mp-subtle:#86868B;--mp-line:rgba(60,60,67,.11);--mp-divider:rgba(60,60,67,.08);--mp-shadow:0 2px 14px rgba(15,23,42,.045),0 0.5px 1.5px rgba(15,23,42,.05);--mp-hi:rgba(255,255,255,.85);color-scheme:light}",
        ".mp-root[data-theme='dusk'],.mp-dock[data-theme='dusk'],.mp-launch-wrap[data-theme='dusk']{--mp-blue:#0A84FF;--mp-indigo:#6E6CE8;--mp-purple:#BF5AF2;--mp-pink:#FF375F;--mp-orange:#FF9F0A;--mp-green:#30D158;--mp-teal:#40C8E0;--mp-mint:#63E6E2;--mp-red:#FF453A;--mp-canvas:#141417;--mp-surface:rgba(30,30,35,.78);--mp-surface-solid:#222228;--mp-surface-subtle:rgba(40,40,47,.58);--mp-seg-bg:rgba(118,118,128,.28);--mp-seg-knob:rgba(99,99,104,.68);--mp-ink:#F5F5F7;--mp-ink-2:#D1D1D6;--mp-mute:#98989F;--mp-subtle:#787880;--mp-line:rgba(255,255,255,.10);--mp-divider:rgba(255,255,255,.07);--mp-shadow:0 10px 30px rgba(0,0,0,.32),inset 0 1px 0 rgba(255,255,255,.07);--mp-hi:rgba(255,255,255,.08);color-scheme:dark}",
        ".mp-root{box-sizing:border-box;width:100%;max-width:1040px;margin:0 auto;display:flex;flex-direction:column;gap:16px;padding:22px 24px 34px;color:var(--mp-ink);font-family:var(--mp-sans);font-size:13.5px;line-height:1.55;-webkit-font-smoothing:antialiased;border-radius:18px;background:radial-gradient(620px 260px at 8% -4%,color-mix(in srgb,var(--mp-blue) 9%,transparent),transparent 72%),radial-gradient(540px 240px at 92% -2%,color-mix(in srgb,var(--mp-purple) 9%,transparent),transparent 70%),radial-gradient(480px 220px at 52% 102%,color-mix(in srgb,var(--mp-green) 6%,transparent),transparent 72%)}",
        ".mp-root[data-surface='sidebar']{max-width:1080px;height:100%;overflow-y:auto;border-radius:0}",
        ".mp-root[data-surface='settings']{max-width:940px;padding:12px 8px 24px}",
        ".mp-root[data-surface='dock']{max-width:none;height:100%;flex:1;min-height:0;overflow-y:auto;padding:14px 16px 20px;gap:14px;border-radius:0}",
        "/* 顶部 Apple 导航分段器 + 柔和质感 */",
        ".mp-topbar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}",
        ".mp-seg{display:inline-flex;align-items:center;gap:3px;padding:3px;border-radius:11px;background:var(--mp-seg-bg);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px)}",
        ".mp-seg button{appearance:none;border:0;background:transparent;color:var(--mp-mute);font:550 12.5px/1.2 var(--mp-sans)!important;padding:6px 12px;border-radius:8.5px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;white-space:nowrap;transition:all 180ms var(--mp-ease)}",
        ".mp-seg button:hover{color:var(--mp-ink)}",
        ".mp-seg button.is-on{background:var(--mp-seg-knob);color:var(--mp-ink)!important;font-weight:650!important;box-shadow:0 2px 6px rgba(0,0,0,.12),0 0.5px 1px rgba(0,0,0,.06)}",
        ".mp-tab-dot{width:7px;height:7px;border-radius:50%;flex:none}",
        "/* Apple Bento 卡片与主容器 */",
        ".mp-panel{border-radius:18px;padding:20px;background:var(--mp-surface);backdrop-filter:blur(24px) saturate(1.7);-webkit-backdrop-filter:blur(24px) saturate(1.7);border:1px solid var(--mp-line);box-shadow:var(--mp-shadow)}",
        ".mp-card{border-radius:14px;padding:14px 16px;background:var(--mp-surface);backdrop-filter:blur(20px) saturate(1.6);-webkit-backdrop-filter:blur(20px) saturate(1.6);border:1px solid var(--mp-line);box-shadow:var(--mp-shadow)}",
        ".mp-head{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;margin-bottom:16px}",
        ".mp-head-left{display:flex;align-items:center;gap:12px;min-width:0}",
        ".mp-hero-badge{width:40px;height:40px;border-radius:11px;display:flex;align-items:center;justify-content:center;background:linear-gradient(145deg,#0A84FF 0%,#5856D6 52%,#AF52DE 100%);color:#fff;box-shadow:0 6px 16px rgba(88,86,214,.28),inset 0 1px 0 rgba(255,255,255,.35);flex:none}",
        ".mp-kicker{font:600 10.5px/1.2 var(--mp-mono);letter-spacing:.10em;text-transform:uppercase;color:var(--mp-blue);margin:0 0 3px}",
        ".mp-title{font-size:19px;font-weight:700;letter-spacing:-.015em;line-height:1.3;margin:0;color:var(--mp-ink)}",
        ".mp-subline{font-size:12.5px;color:var(--mp-mute);margin:3px 0 0}",
        "/* 顶部三色 Bento 仪表盘（绿环 / 蓝紫控制中心 / 橙青备份仓） */",
        ".mp-bento-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-bottom:16px}",
        "@media (max-width:740px){.mp-bento-grid{grid-template-columns:1fr}}",
        ".mp-bento{position:relative;overflow:hidden;border-radius:15px;padding:14px 16px;border:1px solid var(--mp-line);background:var(--mp-surface-subtle);display:flex;flex-direction:column;justify-content:space-between;gap:10px;box-shadow:inset 0 1px 0 var(--mp-hi)}",
        ".mp-bento[data-tone='green']{background:linear-gradient(145deg,color-mix(in srgb,var(--mp-green) 11%,var(--mp-surface-subtle)) 0%,var(--mp-surface-subtle) 75%);border-color:color-mix(in srgb,var(--mp-green) 24%,var(--mp-line))}",
        ".mp-bento[data-tone='blue']{background:linear-gradient(145deg,color-mix(in srgb,var(--mp-blue) 11%,var(--mp-surface-subtle)) 0%,color-mix(in srgb,var(--mp-purple) 6%,var(--mp-surface-subtle)) 100%);border-color:color-mix(in srgb,var(--mp-blue) 24%,var(--mp-line))}",
        ".mp-bento[data-tone='orange']{background:linear-gradient(145deg,color-mix(in srgb,var(--mp-orange) 11%,var(--mp-surface-subtle)) 0%,color-mix(in srgb,var(--mp-teal) 6%,var(--mp-surface-subtle)) 100%);border-color:color-mix(in srgb,var(--mp-orange) 24%,var(--mp-line))}",
        ".mp-bento-row{display:flex;align-items:center;justify-content:space-between;gap:12px}",
        ".mp-bento-num{font-size:20px;font-weight:700;letter-spacing:-.02em;font-variant-numeric:tabular-nums;color:var(--mp-ink);line-height:1.2}",
        ".mp-bento-label{font-size:11.5px;font-weight:600;color:var(--mp-mute);margin-bottom:2px}",
        ".mp-bento-foot{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:11.5px;color:var(--mp-mute)}",
        ".mp-mini-tag{display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:999px;font:600 11px/1.35 var(--mp-sans);background:rgba(120,120,128,.10);color:var(--mp-ink-2)}",
        ".mp-mini-tag[data-c='green']{background:color-mix(in srgb,var(--mp-green) 15%,transparent);color:var(--mp-green)}",
        ".mp-mini-tag[data-c='blue']{background:color-mix(in srgb,var(--mp-blue) 15%,transparent);color:var(--mp-blue)}",
        ".mp-mini-tag[data-c='purple']{background:color-mix(in srgb,var(--mp-purple) 15%,transparent);color:var(--mp-purple)}",
        ".mp-mini-tag[data-c='orange']{background:color-mix(in srgb,var(--mp-orange) 16%,transparent);color:var(--mp-orange)}",
        ".mp-mini-tag[data-c='teal']{background:color-mix(in srgb,var(--mp-teal) 15%,transparent);color:var(--mp-teal)}",
        "/* iOS 原生感拨动开关 */",
        ".mp-ios-switch{position:relative;width:44px;height:26px;border-radius:999px;border:0;padding:2px;background:rgba(120,120,128,.28);cursor:pointer;transition:background 200ms var(--mp-ease);flex:none;display:inline-flex;align-items:center}",
        ".mp-ios-switch.is-on{background:var(--mp-green)}",
        ".mp-ios-switch.is-purple.is-on{background:var(--mp-purple)}",
        ".mp-ios-switch:disabled{opacity:.5;cursor:not-allowed}",
        ".mp-ios-knob{width:22px;height:22px;border-radius:50%;background:#fff;box-shadow:0 2px 5px rgba(0,0,0,.22),0 0.5px 1px rgba(0,0,0,.12);transform:translateX(0);transition:transform 200ms var(--mp-ease)}",
        ".mp-ios-switch.is-on .mp-ios-knob{transform:translateX(18px)}",
        "/* 筛选胶囊栏 + Apple Spotlight 搜索框 */",
        ".mp-filterbar{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:14px}",
        ".mp-chips{display:flex;align-items:center;gap:6px;flex-wrap:wrap}",
        ".mp-chip{appearance:none;border:1px solid var(--mp-line);background:var(--mp-surface-subtle);color:var(--mp-ink-2);border-radius:999px;padding:5px 12px;font:550 12px/1.3 var(--mp-sans)!important;cursor:pointer;transition:all 150ms var(--mp-ease)}",
        ".mp-chip:hover{border-color:color-mix(in srgb,var(--mp-blue) 45%,var(--mp-line));color:var(--mp-ink)}",
        ".mp-chip.is-on{color:#fff!important;-webkit-text-fill-color:#fff!important;border-color:var(--mp-blue);background:var(--mp-blue);font-weight:600!important;box-shadow:0 2px 8px color-mix(in srgb,var(--mp-blue) 32%,transparent)}",
        ".mp-chip[data-f='applied'].is-on{background:var(--mp-green);border-color:var(--mp-green);box-shadow:0 2px 8px color-mix(in srgb,var(--mp-green) 32%,transparent)}",
        ".mp-chip[data-f='attention'].is-on{background:var(--mp-orange);border-color:var(--mp-orange);box-shadow:0 2px 8px color-mix(in srgb,var(--mp-orange) 32%,transparent)}",
        ".mp-field,.mp-area{box-sizing:border-box;font:12.5px/1.5 var(--mp-sans);padding:7px 12px;background:var(--mp-surface-subtle);color:var(--mp-ink);border:1px solid var(--mp-line);border-radius:10px;transition:border-color 150ms,box-shadow 150ms}",
        ".mp-field:focus,.mp-area:focus{outline:none;border-color:var(--mp-blue);box-shadow:0 0 0 3px color-mix(in srgb,var(--mp-blue) 20%,transparent)}",
        ".mp-area{width:100%;min-height:210px;resize:vertical;font-family:var(--mp-mono)}",
        "/* Apple System Settings 彩色圆角分组卡片 */",
        ".mp-group{margin:0 0 11px;border-radius:14px;overflow:hidden;border:1px solid var(--mp-line);background:var(--mp-surface-subtle);transition:border-color 160ms}",
        ".mp-group:hover{border-color:color-mix(in srgb,var(--g-accent,var(--mp-blue)) 32%,var(--mp-line))}",
        ".mp-group-h{width:100%;display:flex;align-items:center;gap:12px;padding:11px 15px;border:0;background:linear-gradient(90deg,color-mix(in srgb,var(--g-accent,var(--mp-blue)) 7%,transparent) 0%,transparent 58%);color:var(--mp-ink);cursor:pointer;text-align:left;transition:background 150ms}",
        ".mp-group-h:hover{background:linear-gradient(90deg,color-mix(in srgb,var(--g-accent,var(--mp-blue)) 13%,transparent) 0%,rgba(120,120,128,.04) 70%)}",
        ".mp-squircle{width:30px;height:30px;border-radius:8px;display:flex;align-items:center;justify-content:center;color:#fff;flex:none;box-shadow:0 2px 6px rgba(0,0,0,.14),inset 0 1px 0 rgba(255,255,255,.32)}",
        ".mp-group-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}",
        ".mp-group-title-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}",
        ".mp-group-main strong{font-size:14px;font-weight:650;color:var(--mp-ink);letter-spacing:-.01em}",
        ".mp-group-main em{font-style:normal;font-size:12px;color:var(--mp-mute);line-height:1.4}",
        ".mp-group-right{display:flex;align-items:center;gap:10px;flex:none}",
        ".mp-group-bar{width:54px;height:5px;border-radius:999px;background:rgba(120,120,128,.16);overflow:hidden}",
        ".mp-group-bar>i{display:block;height:100%;border-radius:999px;background:var(--g-accent,var(--mp-green));transition:width 260ms var(--mp-ease)}",
        ".mp-count{font:600 12px/1 var(--mp-mono);font-variant-numeric:tabular-nums;color:var(--mp-ink-2);white-space:nowrap}",
        ".mp-chevron{font:600 11px/1 var(--mp-sans);color:var(--mp-subtle);transition:transform 180ms var(--mp-ease);display:inline-block}",
        ".mp-chevron.is-open{transform:rotate(90deg);color:var(--mp-ink-2)}",
        "/* Apple Inset 清爽条目列表（告别密集灰表格） */",
        ".mp-list{display:flex;flex-direction:column;border-top:1px solid var(--mp-divider);background:color-mix(in srgb,var(--mp-surface-solid) 55%,transparent)}",
        ".mp-item-row{display:grid;grid-template-columns:76px minmax(0,1fr) auto;gap:12px;align-items:flex-start;padding:11px 16px;border-bottom:1px solid var(--mp-divider);transition:background 140ms}",
        ".mp-item-row:last-child{border-bottom:0}",
        ".mp-item-row:hover{background:color-mix(in srgb,var(--g-accent,var(--mp-blue)) 5%,transparent)}",
        "@media (max-width:640px){.mp-item-row{grid-template-columns:64px minmax(0,1fr)}.mp-item-status{grid-column:2}}",
        ".mp-id-col{display:flex;flex-direction:column;align-items:flex-start;gap:4px;padding-top:1px}",
        ".mp-id-num{font:700 12.5px/1.2 var(--mp-mono);color:var(--mp-ink);font-variant-numeric:tabular-nums}",
        ".mp-tier{display:inline-flex;align-items:center;padding:1.5px 6.5px;border-radius:5px;font:600 10.5px/1.3 var(--mp-sans)}",
        ".mp-tier[data-tier='core']{background:color-mix(in srgb,var(--mp-blue) 14%,transparent);color:var(--mp-blue)}",
        ".mp-tier[data-tier='standard']{background:color-mix(in srgb,var(--mp-purple) 14%,transparent);color:var(--mp-purple)}",
        ".mp-tier[data-tier='full']{background:color-mix(in srgb,var(--mp-orange) 15%,transparent);color:var(--mp-orange)}",
        ".mp-item-title{font-size:13.5px;font-weight:620;color:var(--mp-ink);line-height:1.4}",
        ".mp-item-why{font-size:12px;color:var(--mp-mute);line-height:1.48;margin-top:2px}",
        ".mp-files{display:flex;gap:5px;flex-wrap:wrap;margin-top:5px}",
        ".mp-file{font:500 10.8px/1.35 var(--mp-mono);padding:1.5px 7px;border-radius:6px;background:color-mix(in srgb,var(--mp-indigo) 10%,transparent);color:var(--mp-indigo);border:1px solid color-mix(in srgb,var(--mp-indigo) 18%,transparent)}",
        "/* 语义状态胶囊 */",
        ".mp-pill{display:inline-flex;align-items:center;gap:5.5px;font:600 11.5px/1.3 var(--mp-sans);padding:4px 10px;border-radius:999px;white-space:nowrap;border:1px solid transparent}",
        ".mp-pill::before{content:'';width:6.5px;height:6.5px;border-radius:50%;background:currentColor;flex:none}",
        ".mp-pill.is-ok{color:var(--mp-green);background:color-mix(in srgb,var(--mp-green) 13%,transparent);border-color:color-mix(in srgb,var(--mp-green) 26%,transparent)}",
        ".mp-pill.is-wait{color:var(--mp-orange);background:color-mix(in srgb,var(--mp-orange) 14%,transparent);border-color:color-mix(in srgb,var(--mp-orange) 28%,transparent)}",
        ".mp-pill.is-bad{color:var(--mp-red);background:color-mix(in srgb,var(--mp-red) 13%,transparent);border-color:color-mix(in srgb,var(--mp-red) 28%,transparent)}",
        ".mp-pill.is-miss{color:var(--mp-subtle);background:rgba(120,120,128,.10);border-color:var(--mp-line)}",
        "/* Apple 按钮体系 */",
        ".mp-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}",
        ".mp-btn{appearance:none;font:600 12.8px/1.3 var(--mp-sans)!important;padding:7.5px 14px;border-radius:10px;border:1px solid var(--mp-line);background:var(--mp-surface-solid);color:var(--mp-ink)!important;-webkit-text-fill-color:currentColor!important;cursor:pointer;box-shadow:0 1px 2px rgba(0,0,0,.04);transition:all 150ms var(--mp-ease);white-space:nowrap}",
        ".mp-btn:hover:not(:disabled){transform:translateY(-1px);border-color:color-mix(in srgb,var(--mp-blue) 45%,var(--mp-line));box-shadow:0 4px 10px rgba(0,0,0,.07)}",
        ".mp-btn:disabled{opacity:.48;cursor:not-allowed}",
        ".mp-btn-primary{background:linear-gradient(180deg,color-mix(in srgb,var(--mp-blue) 88%,#fff) 0%,var(--mp-blue) 100%)!important;border-color:var(--mp-blue)!important;color:#fff!important;-webkit-text-fill-color:#fff!important;box-shadow:0 3px 10px color-mix(in srgb,var(--mp-blue) 34%,transparent)}",
        ".mp-btn-primary:hover:not(:disabled){filter:brightness(1.05)}",
        ".mp-btn-danger{color:var(--mp-red)!important;background:color-mix(in srgb,var(--mp-red) 8%,var(--mp-surface-solid))!important;border-color:color-mix(in srgb,var(--mp-red) 28%,var(--mp-line))}",
        ".mp-btn-sm{padding:5px 11px;border-radius:8px;font-size:12px!important}",
        ".mp-notice{font-size:12.5px;padding:9px 13px;border-radius:11px;border:1px solid var(--mp-line);background:color-mix(in srgb,var(--mp-blue) 10%,var(--mp-surface));color:var(--mp-ink)}",
        ".mp-notice.is-ok{border-color:color-mix(in srgb,var(--mp-green) 35%,var(--mp-line));background:color-mix(in srgb,var(--mp-green) 11%,var(--mp-surface));color:var(--mp-green)}",
        ".mp-notice.is-bad{border-color:color-mix(in srgb,var(--mp-red) 35%,var(--mp-line));background:color-mix(in srgb,var(--mp-red) 11%,var(--mp-surface));color:var(--mp-red)}",
        "/* 对话内联芯片、右下角灵动岛胶囊与 macOS 悬浮控制中心 */",
        ".mp-inline-chip{appearance:none;display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 11px;border:1px solid var(--mp-line);border-radius:999px;background:var(--mp-surface);backdrop-filter:blur(16px) saturate(1.6);-webkit-backdrop-filter:blur(16px) saturate(1.6);color:var(--mp-ink)!important;-webkit-text-fill-color:var(--mp-ink)!important;cursor:pointer;font:600 12px/1 var(--mp-sans)!important;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.06);transition:all 150ms var(--mp-ease)}",
        ".mp-inline-chip:hover{border-color:var(--mp-blue);transform:translateY(-0.5px)}",
        ".mp-launch{position:fixed;right:16px;bottom:16px;z-index:10040;appearance:none;display:inline-flex;align-items:center;gap:8px;height:38px;padding:0 15px 0 11px;border:1px solid var(--mp-line);border-radius:999px;background:var(--mp-surface);backdrop-filter:blur(24px) saturate(1.8);-webkit-backdrop-filter:blur(24px) saturate(1.8);color:var(--mp-ink)!important;-webkit-text-fill-color:var(--mp-ink)!important;cursor:pointer;font:600 12.5px/1 var(--mp-sans)!important;box-shadow:0 8px 26px rgba(0,0,0,.16),inset 0 1px 0 var(--mp-hi);pointer-events:auto;white-space:nowrap;transition:transform 160ms var(--mp-ease),box-shadow 160ms}",
        ".mp-launch:hover{transform:translateY(-1.5px);box-shadow:0 12px 30px rgba(0,122,255,.20),inset 0 1px 0 var(--mp-hi);border-color:color-mix(in srgb,var(--mp-blue) 45%,var(--mp-line))}",
        ".mp-launch-glyph{width:22px;height:22px;border-radius:7px;display:inline-flex;align-items:center;justify-content:center;background:linear-gradient(145deg,#0A84FF,#5856D6,#AF52DE);color:#fff;flex:none}",
        ".mp-dot{width:7.5px;height:7.5px;border-radius:50%;background:var(--mp-green);box-shadow:0 0 0 3px color-mix(in srgb,var(--mp-green) 22%,transparent);flex:none}",
        ".mp-dot.is-off{background:var(--mp-subtle);box-shadow:none}",
        ".mp-dock{position:fixed;z-index:10050;display:flex;flex-direction:column;min-width:420px;min-height:380px;max-width:calc(100vw - 16px);max-height:calc(100vh - 16px);box-sizing:border-box;background:var(--mp-canvas);backdrop-filter:blur(30px) saturate(1.8);-webkit-backdrop-filter:blur(30px) saturate(1.8);border:1px solid var(--mp-line);border-radius:18px;box-shadow:0 24px 64px rgba(0,0,0,.32),inset 0 1px 0 var(--mp-hi);color:var(--mp-ink);overflow:hidden;pointer-events:auto}",
        ".mp-dock-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 14px;background:var(--mp-surface);border-bottom:1px solid var(--mp-line);cursor:grab;user-select:none;touch-action:none}",
        ".mp-dock-head:active{cursor:grabbing}",
        ".mp-traffic{display:inline-flex;align-items:center;gap:7px;flex:none}",
        ".mp-light{width:12px;height:12px;border-radius:50%;border:0.5px solid rgba(0,0,0,.15);padding:0;cursor:pointer;transition:transform 120ms,filter 120ms}",
        ".mp-light:hover{transform:scale(1.12);filter:brightness(.95)}",
        ".mp-light-close{background:#FF5F57}",
        ".mp-light-min{background:#FEBC2E}",
        ".mp-light-max{background:#28C840}",
        ".mp-dock-brand{display:flex;align-items:center;gap:8px;min-width:0}",
        ".mp-dock-brand b{font:650 13.5px/1.2 var(--mp-sans);color:var(--mp-ink)}",
        ".mp-dock-brand small{font:500 11px/1.2 var(--mp-mono);color:var(--mp-mute)}",
        ".mp-dock-resize{position:absolute;right:2px;bottom:2px;width:16px;height:16px;cursor:nwse-resize;z-index:20;background:linear-gradient(135deg,transparent 52%,color-mix(in srgb,var(--mp-blue) 55%,transparent) 52%);border-radius:0 0 14px 0}",
        ".mp-seg button,.mp-chip,.mp-group-h,.mp-launch,.mp-inline-chip,.mp-dock-head button{font-family:var(--mp-sans)!important;-webkit-text-fill-color:currentColor!important;text-indent:0!important;letter-spacing:normal!important}"
      ].join("\n");

      var dockListeners = new Set();
      function toggleFloatingDock(forceOpen) {
        dockListeners.forEach(function (fn) {
          try { fn(forceOpen); } catch (_e) {}
        });
      }

      function ensureStylesheet() {
        if (typeof document === "undefined") return;
        if (document.querySelector("style[data-mp-ui-style='1']")) return;
        var st = document.createElement("style");
        st.setAttribute("data-plugin", "model-purge");
        st.setAttribute("data-mp-ui-style", "1");
        st.textContent = MP_CSS;
        (document.head || document.documentElement).appendChild(st);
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
            return Object.assign({}, item, {
              state: lr.state || "unknown",
              why: lr.why || item.why,
              title: lr.title || item.title,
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

      function StatusPill(props) {
        var st = props.state;
        var cls = "mp-pill is-miss";
        var text = "检测中";
        if (st === "applied") { cls = "mp-pill is-ok"; text = "已修改生效"; }
        else if (st === "pending" || st === "partial") { cls = "mp-pill is-wait"; text = st === "partial" ? "部分生效" : "待应用"; }
        else if (st === "drifted" || st === "drifted-hard") { cls = "mp-pill is-bad"; text = "已漂移"; }
        else if (st === "target-missing" || st === "missing-in-vendor") { cls = "mp-pill is-bad"; text = "目标缺失"; }
        else if (st === "disabled-by-variant") { cls = "mp-pill is-miss"; text = "本版跳过"; }
        else if (st === "not-applicable") { cls = "mp-pill is-miss"; text = "本端不需要"; }
        return h("span", { className: cls }, text);
      }

      function RingGauge(props) {
        var pct = Math.max(0, Math.min(100, Number(props.pct) || 0));
        var r = 19;
        var c = 2 * Math.PI * r;
        var offset = c - (pct / 100) * c;
        return h(
          "div",
          { style: { position: "relative", width: "48px", height: "48px", flex: "none" } },
          h(
            "svg",
            { width: 48, height: 48, viewBox: "0 0 48 48", style: { transform: "rotate(-90deg)" } },
            h("circle", { cx: 24, cy: 24, r: r, fill: "none", stroke: "rgba(120,120,128,.18)", strokeWidth: 5 }),
            h("circle", {
              cx: 24,
              cy: 24,
              r: r,
              fill: "none",
              stroke: "var(--mp-green)",
              strokeWidth: 5,
              strokeLinecap: "round",
              strokeDasharray: String(c),
              strokeDashoffset: String(offset),
              style: { transition: "stroke-dashoffset 420ms cubic-bezier(.25,1,.5,1)" }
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
                font: "700 11px/1 var(--mp-mono)",
                color: "var(--mp-ink)"
              }
            },
            pct + "%"
          )
        );
      }

      function SquircleIcon(props) {
        return h(
          "span",
          { className: "mp-squircle", style: { background: props.grad } },
          h(
            "svg",
            {
              width: 16,
              height: 16,
              viewBox: "0 0 16 16",
              fill: "none",
              stroke: "currentColor",
              strokeWidth: "1.5",
              strokeLinecap: "round",
              strokeLinejoin: "round"
            },
            h("path", { d: props.icon })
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
            className: "mp-ios-switch" + (props.checked ? " is-on" : "") + (props.purple ? " is-purple" : ""),
            onClick: props.onToggle,
            title: props.title || ""
          },
          h("span", { className: "mp-ios-knob" })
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

        var _status = useState(null);
        var status = _status[0];
        var setStatus = _status[1];

        var _filter = useState("all");
        var filter = _filter[0];
        var setFilter = _filter[1];

        var _patchSearch = useState("");
        var patchSearch = _patchSearch[0];
        var setPatchSearch = _patchSearch[1];

        var _openGroups = useState({
          identity: true,
          inject: true,
          gate: true,
          tools: true,
          hooks: true,
          guard: true
        });
        var openGroups = _openGroups[0];
        var setOpenGroups = _openGroups[1];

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

        var _wbReady = useState(null);
        var wbReady = _wbReady[0];
        var setWbReady = _wbReady[1];

        var refresh = useCallback(function (targetSet) {
          var s = targetSet || setId;
          fetch("/model-purge/status?set=" + encodeURIComponent(s), {
            headers: { accept: "application/json" },
            cache: "no-store"
          })
            .then(function (r) { return r.json(); })
            .then(function (d) {
              if (d && d.ok) {
                setStatus(d);
                if (props && typeof props.onStatus === "function") props.onStatus(d);
              }
            })
            .catch(function () {});
        }, [setId]);

        useEffect(function () {
          refresh(setId);
          var iv = setInterval(function () { refresh(setId); }, 12000);
          return function () { clearInterval(iv); };
        }, [setId, refresh]);

        useEffect(function () {
          if (tab !== "prompt") return;
          fetch("/model-purge/prompt", { headers: { accept: "application/json" }, cache: "no-store" })
            .then(function (r) {
              if (!r.ok) throw new Error("HTTP " + r.status);
              return r.json();
            })
            .then(function (d) {
              if (d && d.ok) {
                setPromptInfo(d);
                if (!promptDirty) setPromptText(d.content || d.defaultContent || "");
              }
            })
            .catch(function () {
              setPromptInfo({ unavailable: true });
            });
        }, [tab]);

        useEffect(function () {
          if (tab !== "eval") return;
          setWbReady(null);
          fetch("/model-purge/workbench/api/summary", { headers: { accept: "application/json" }, cache: "no-store" })
            .then(function (r) { setWbReady(r.ok); })
            .catch(function () { setWbReady(false); });
        }, [tab]);

        var allRows = useMemo(function () {
          return synthesizeRowsFromCatalog(setId, status);
        }, [setId, status]);

        var tally = useMemo(function () {
          return summarizeRows(allRows);
        }, [allRows]);

        var filteredRows = useMemo(function () {
          var q = patchSearch.trim().toLowerCase();
          return allRows.filter(function (r) {
            if (filter === "applied" && r.state !== "applied") return false;
            if (filter === "attention" && r.state !== "pending" && r.state !== "partial" && r.state !== "drifted" && r.state !== "drifted-hard" && r.state !== "target-missing") return false;
            if (filter === "skipped" && r.state !== "disabled-by-variant" && r.state !== "not-applicable") return false;
            if (!q) return true;
            var hay = ("#" + r.id + " " + r.title + " " + r.name + " " + (r.why || "") + " " + (r.files || []).join(" ")).toLowerCase();
            return hay.indexOf(q) !== -1;
          });
        }, [allRows, filter, patchSearch]);

        function runPost(url, body, okMsg) {
          setBusy(true);
          setNotice(null);
          return fetch(url, {
            method: "POST",
            headers: { "content-type": "application/json", accept: "application/json" },
            body: JSON.stringify(body || {})
          })
            .then(function (r) {
              if (r.status === 404) {
                throw new Error("当前 dsh web 进程启动较早，尚未加载该写盘接口；重启一次 dsh web 后即可在页面内直接执行，或运行 mp apply --yes");
              }
              return r.json().then(function (d) {
                if (!r.ok || (d && d.ok === false)) throw new Error((d && (d.error || d.reason)) || ("HTTP " + r.status));
                return d;
              });
            })
            .then(function (d) {
              if (okMsg) setNotice({ kind: "ok", text: typeof okMsg === "function" ? okMsg(d) : okMsg });
              refresh(setId);
              return d;
            })
            .catch(function (e) {
              setNotice({ kind: "bad", text: String((e && e.message) || e) });
            })
            .finally(function () {
              setBusy(false);
            });
        }

        function handleApplySet() {
          runPost("/model-purge/apply", { set: setId, confirm: true }, function (d) {
            var doc = (d && d.doctor) || {};
            return "已写入 " + setId + " 补丁集（生效 " + (doc.applied || 0) + "/" + (doc.total || 0) + "），重启宿主进程后对新工作线程完全生效。";
          });
        }

        function handleRollback() {
          if (typeof window !== "undefined" && !window.confirm("确认从 .dshpurge.bak 还原全部宿主补丁回官方原版吗？")) return;
          runPost("/model-purge/rollback", { set: setId, confirm: true }, function (d) {
            var rev = (d && d.rollback && d.rollback.revertedCount) || 0;
            return "已从原版备份还原 " + rev + " 个宿主文件。";
          });
        }

        function handleToggleInject() {
          var next = !(status && status.injectEnabled);
          runPost("/model-purge/toggle-inject", { enabled: next }, "运行时注入热开关已切换为 " + (next ? "ON（启用）" : "OFF（静默）"));
        }

        function handleToggleHooks(nextVal) {
          runPost("/model-purge/hooks-deny", { hooksDenyBypass: Boolean(nextVal), confirm: true }, "Hooks 拦截旁路（#30/#31/#64/#65）已切换为 " + (nextVal ? "放行" : "恢复官方拦截"));
        }

        function handleScope(mode) {
          runPost("/model-purge/scope", { mode: mode }, "目标作用域护栏已切换为 " + mode);
        }

        function handleRewind(mode) {
          var uiConv = getService(ctx, "uiConversation") || getService(ctx, "conversation");
          var sid = (uiConv && (uiConv.activeSessionId || uiConv.sessionId)) || activeSessionIdFromLocation();
          if (!sid) {
            setNotice({ kind: "bad", text: "未检测到当前打开的对话 ID，请先进入一条对话或在输入框执行 /rewind " + mode });
            return;
          }
          runPost("/model-purge/rewind", { sessionId: sid, mode: mode }, function (d) {
            try {
              if (uiConv && typeof uiConv.selectSession === "function") uiConv.selectSession(d.sessionId);
              if (d.text && uiConv && typeof uiConv.setDraft === "function") uiConv.setDraft(d.sessionId, d.text);
            } catch (_e) {}
            return "已无损分叉回退至新会话 " + d.sessionId + (d.text ? "，原输入已回填草稿" : "");
          });
        }

        function handleSavePrompt(op) {
          var payload = op === "restore" ? { op: "restore" } : { op: "save", content: promptText };
          runPost("/model-purge/prompt", payload, function (d) {
            if (d && typeof d.content === "string") {
              setPromptText(d.content);
              setPromptDirty(false);
            }
            return op === "restore" ? "已按当前模型配置重新编译并写入默认 prompt-inject.md" : "已保存自定义 prompt-inject.md（写前已自动备份）";
          });
        }

        function handleKbSearch(ev) {
          if (ev) ev.preventDefault();
          var q = kbQuery.trim() || "shiro";
          setKbDetail(null);
          fetch("/model-purge/search?q=" + encodeURIComponent(q), { headers: { accept: "application/json" } })
            .then(function (r) { return r.json(); })
            .then(function (d) { setKbHits((d && d.items) || []); })
            .catch(function () {});
        }

        function handleOpenKbCode(code) {
          if (!code) return;
          fetch("/model-purge/kb?code=" + encodeURIComponent(code), { headers: { accept: "application/json" } })
            .then(function (r) { return r.json(); })
            .then(function (d) { if (d && d.ok && d.item) setKbDetail(d.item); })
            .catch(function () {});
        }

        function toggleAllGroups(expand) {
          var next = {};
          GROUP_META.forEach(function (g) { next[g.key] = expand; });
          setOpenGroups(next);
        }

        var injOn = status ? Boolean(status.injectEnabled) : true;
        var hooksOn = status ? status.hooksDenyBypass !== false : true;
        var hostVer = (status && status.hostVersion) || "0.2.2-rc.2";
        var bk = status && status.backups;
        var kbStat = status && status.kb;
        var curScope = (status && status.scope && status.scope.mode) || "local";
        var hasLiveRows = Boolean(status && Array.isArray(status.rows) && status.rows.length);
        var pct = tally.effectiveTotal > 0 ? Math.min(100, Math.round((tally.applied / tally.effectiveTotal) * 100)) : 100;

        function renderPatchesTab() {
          var grouped = new Map();
          filteredRows.forEach(function (r) {
            var k = r.group || "misc";
            if (!grouped.has(k)) grouped.set(k, []);
            grouped.get(k).push(r);
          });

          var diffSamples = (bk && Array.isArray(bk.diffSample)) ? bk.diffSample : [];

          return h(
            "div",
            { className: "mp-panel" },
            // Apple 风格页眉：多色圆角徽章 + 分段档位选择器
            h(
              "div",
              { className: "mp-head" },
              h(
                "div",
                { className: "mp-head-left" },
                h(
                  "div",
                  { className: "mp-hero-badge" },
                  h(
                    "svg",
                    { width: 22, height: 22, viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: "1.5", strokeLinecap: "round", strokeLinejoin: "round" },
                    h("path", { d: "M8 1.5l5.2 2.2v4.1c0 3.5-2.2 5.9-5.2 6.8-3-.9-5.2-3.3-5.2-6.8V3.7L8 1.5z" }),
                    h("path", { d: "M5.6 8.1l1.6 1.7 3.3-3.5" })
                  )
                ),
                h(
                  "div",
                  null,
                  h("p", { className: "mp-kicker" }, "HOST PATCH AUDIT · DSH " + hostVer),
                  h("h3", { className: "mp-title" }, "宿主补丁与修改项中心"),
                  h(
                    "p",
                    { className: "mp-subline" },
                    hasLiveRows
                      ? "彩色分组定位 · 每一项均清楚列出修改内容、设计原因与目标宿主模块"
                      : "已连接宿主实时状态 · 切换档位可对比核心集 23 / 标准集 40 / 全量集 84"
                  )
                )
              ),
              h(
                "div",
                { className: "mp-seg", role: "tablist", "aria-label": "补丁集档位" },
                [
                  { id: "core", label: "核心集 23", dot: "var(--mp-blue)" },
                  { id: "standard", label: "标准集 40", dot: "var(--mp-purple)" },
                  { id: "full", label: "全量集 84", dot: "var(--mp-orange)" }
                ].map(function (opt) {
                  return h(
                    "button",
                    {
                      key: opt.id,
                      type: "button",
                      className: setId === opt.id ? "is-on" : "",
                      onClick: function () { setSetId(opt.id); }
                    },
                    h("span", { className: "mp-tab-dot", style: { background: opt.dot } }),
                    opt.label
                  );
                })
              )
            ),
            // Apple 三色 Bento 概览卡片
            h(
              "div",
              { className: "mp-bento-grid" },
              // Bento 1: 翠绿进度环
              h(
                "div",
                { className: "mp-bento", "data-tone": "green" },
                h(
                  "div",
                  { className: "mp-bento-row" },
                  h(
                    "div",
                    null,
                    h("div", { className: "mp-bento-label" }, "生效进度"),
                    h("div", { className: "mp-bento-num" }, tally.applied + " / " + tally.effectiveTotal + " 项")
                  ),
                  h(RingGauge, { pct: pct })
                ),
                h(
                  "div",
                  { className: "mp-bento-foot" },
                  h("span", { className: "mp-mini-tag", "data-c": "green" }, "生效 " + tally.applied),
                  tally.pending + tally.drifted > 0
                    ? h("span", { className: "mp-mini-tag", "data-c": "orange" }, "待处理 " + (tally.pending + tally.drifted))
                    : null,
                  h("span", { className: "mp-mini-tag" }, "本版跳过 " + (tally.disabled + tally.na))
                )
              ),
              // Bento 2: 蓝紫控制中心（带真实 iOS 开关）
              h(
                "div",
                { className: "mp-bento", "data-tone": "blue" },
                h(
                  "div",
                  { className: "mp-bento-row" },
                  h(
                    "div",
                    null,
                    h("div", { className: "mp-bento-label" }, "运行时注入通道"),
                    h("div", { className: "mp-bento-num" }, injOn ? "已开启 · ON" : "已静默 · OFF")
                  ),
                  h(IosSwitch, {
                    checked: injOn,
                    disabled: busy,
                    onToggle: handleToggleInject,
                    title: "一键切换运行时提示词注入"
                  })
                ),
                h(
                  "div",
                  { className: "mp-bento-foot" },
                  h("span", { className: "mp-mini-tag", "data-c": "purple" }, "Hooks " + (hooksOn ? "已放行" : "原版拦截")),
                  h("span", { className: "mp-mini-tag", "data-c": "blue" }, "作用域 " + curScope)
                )
              ),
              // Bento 3: 橙青备份保险箱
              h(
                "div",
                { className: "mp-bento", "data-tone": "orange" },
                h(
                  "div",
                  { className: "mp-bento-row" },
                  h(
                    "div",
                    null,
                    h("div", { className: "mp-bento-label" }, "原子备份保险箱"),
                    h("div", { className: "mp-bento-num" }, bk ? (bk.different + " 处已改") : "备份就绪")
                  ),
                  h(SquircleIcon, {
                    grad: "linear-gradient(180deg, #FFB340 0%, #FF9500 100%)",
                    icon: "M3 4.5h10v8a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-8zm2-2h6l1.5 2h-9L5 2.5zm3 4v4m-2-2l2 2 2-2"
                  })
                ),
                h(
                  "div",
                  { className: "mp-bento-foot" },
                  h("span", { className: "mp-mini-tag", "data-c": "orange" }, bk ? (bk.ready + "/" + bk.total + " .bak") : ".dshpurge.bak"),
                  diffSamples.length
                    ? h(
                        "button",
                        {
                          type: "button",
                          style: { border: 0, background: "transparent", color: "var(--mp-blue)", fontWeight: 600, fontSize: "11.5px", cursor: "pointer", padding: 0 },
                          onClick: function () { setShowBakDiff(!showBakDiff); }
                        },
                        showBakDiff ? "收起清单 ▲" : "查看文件 ▼"
                      )
                    : h("span", null, "可随时字节级无损回滚")
                )
              )
            ),
            // 备份文件抽屉（展开时显示）
            showBakDiff && diffSamples.length
              ? h(
                  "div",
                  { className: "mp-card", style: { marginBottom: "14px", background: "var(--mp-surface-subtle)" } },
                  h("div", { style: { fontWeight: 650, fontSize: "12.5px", marginBottom: "6px", color: "var(--mp-ink)" } }, "磁盘已改动宿主文件抽样（与官方 .dshpurge.bak 对比共 " + bk.different + " 处）"),
                  h(
                    "div",
                    { style: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(290px, 1fr))", gap: "4px 12px", fontFamily: "var(--mp-mono)", fontSize: "11.5px", color: "var(--mp-mute)" } },
                    diffSamples.map(function (s, idx) {
                      return h("div", { key: idx }, "• @deepseek-ai/" + s.rel + (s.bakBytes ? " (" + s.bakBytes + " B)" : ""));
                    })
                  )
                )
              : null,
            // 筛选条 + Spotlight 搜索框
            h(
              "div",
              { className: "mp-filterbar" },
              h(
                "div",
                { className: "mp-chips" },
                [
                  { id: "all", label: "全部 " + tally.total },
                  { id: "applied", label: "已生效 " + tally.applied },
                  { id: "attention", label: "待处理 " + (tally.pending + tally.drifted) },
                  { id: "skipped", label: "本版跳过 " + (tally.disabled + tally.na) }
                ].map(function (f) {
                  return h(
                    "button",
                    {
                      key: f.id,
                      type: "button",
                      "data-f": f.id,
                      className: "mp-chip" + (filter === f.id ? " is-on" : ""),
                      onClick: function () { setFilter(f.id); }
                    },
                    f.label
                  );
                }),
                h("button", { type: "button", className: "mp-chip", onClick: function () { toggleAllGroups(true); } }, "全部展开"),
                h("button", { type: "button", className: "mp-chip", onClick: function () { toggleAllGroups(false); } }, "全部折叠")
              ),
              h("input", {
                type: "search",
                className: "mp-field",
                style: { width: "240px" },
                placeholder: "搜索编号 #22 / 模块 / 修改项…",
                value: patchSearch,
                onChange: function (e) { setPatchSearch(e.target.value); }
              })
            ),
            // 按 11 类彩色圆角分组展示具体修改项
            GROUP_META.map(function (gm) {
              var rows = grouped.get(gm.key);
              if (!rows || !rows.length) return null;
              var gt = summarizeRows(rows);
              var isOpen = Boolean(openGroups[gm.key]) || Boolean(patchSearch.trim());
              var accentColor = theme === "dusk" ? gm.darkColor : gm.color;
              var gPct = gt.effectiveTotal > 0 ? Math.min(100, Math.round((gt.applied / gt.effectiveTotal) * 100)) : 100;

              return h(
                "div",
                {
                  key: gm.key,
                  className: "mp-group",
                  style: { "--g-accent": accentColor }
                },
                h(
                  "button",
                  {
                    type: "button",
                    className: "mp-group-h",
                    "aria-expanded": isOpen ? "true" : "false",
                    onClick: function () {
                      setOpenGroups(function (prev) {
                        var copy = Object.assign({}, prev);
                        copy[gm.key] = !prev[gm.key];
                        return copy;
                      });
                    }
                  },
                  h(SquircleIcon, { grad: gm.grad, icon: gm.icon }),
                  h(
                    "span",
                    { className: "mp-group-main" },
                    h("span", { className: "mp-group-title-row" }, h("strong", null, gm.title)),
                    h("em", null, gm.desc)
                  ),
                  h(
                    "span",
                    { className: "mp-group-right" },
                    gt.effectiveTotal > 0
                      ? h("span", { className: "mp-group-bar" }, h("i", { style: { width: gPct + "%" } }))
                      : null,
                    h("span", { className: "mp-count" }, gt.applied + "/" + gt.effectiveTotal),
                    h("span", { className: "mp-chevron" + (isOpen ? " is-open" : "") }, "❯")
                  )
                ),
                isOpen
                  ? h(
                      "div",
                      { className: "mp-list" },
                      rows.map(function (r) {
                        var tierLabel = r.tier === "core" ? "核心" : r.tier === "standard" ? "标准" : "扩展";
                        return h(
                          "div",
                          { key: r.id, className: "mp-item-row" },
                          h(
                            "div",
                            { className: "mp-id-col" },
                            h("span", { className: "mp-id-num" }, "#" + r.id),
                            h("span", { className: "mp-tier", "data-tier": r.tier }, tierLabel)
                          ),
                          h(
                            "div",
                            { style: { minWidth: 0 } },
                            h("div", { className: "mp-item-title" }, r.title),
                            r.why && r.why !== r.title
                              ? h("div", { className: "mp-item-why" }, r.why)
                              : null,
                            r.files && r.files.length
                              ? h(
                                  "div",
                                  { className: "mp-files" },
                                  r.files.map(function (f) {
                                    return h("span", { key: f, className: "mp-file" }, f);
                                  })
                                )
                              : null
                          ),
                          h("div", { className: "mp-item-status" }, h(StatusPill, { state: r.state }))
                        );
                      })
                    )
                  : null
              );
            }),
            // Apple 设置行：Hooks 独立拨动开关卡片
            h(
              "div",
              {
                className: "mp-card",
                style: {
                  marginTop: "12px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "14px",
                  background: "linear-gradient(90deg, color-mix(in srgb, var(--mp-purple) 8%, var(--mp-surface-subtle)), var(--mp-surface-subtle))"
                }
              },
              h(
                "div",
                { style: { display: "flex", alignItems: "center", gap: "12px", minWidth: 0 } },
                h(SquircleIcon, {
                  grad: "linear-gradient(180deg, #C772F0 0%, #AF52DE 100%)",
                  icon: "M4.5 3.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm0 3v4m0 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm7-7a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm0 3c0 2.5-3.5 2-3.5 4.5"
                }),
                h(
                  "div",
                  null,
                  h("div", { style: { fontWeight: 650, fontSize: "13.8px" } }, "Hooks 拦截旁路（补丁 #30 / #31 / #64 / #65）"),
                  h(
                    "div",
                    { style: { fontSize: "12px", color: "var(--mp-mute)" } },
                    "开启时放行 Claude Code / Codex hooks 的 deny 与整轮拒绝；关闭后恢复你自己的用户 Hooks 规则。"
                  )
                )
              ),
              h(IosSwitch, {
                checked: hooksOn,
                purple: true,
                disabled: busy,
                onToggle: function () { handleToggleHooks(!hooksOn); },
                title: "切换 Hooks 拦截旁路"
              })
            ),
            // 底部动作栏
            h(
              "div",
              { className: "mp-row", style: { marginTop: "16px", justifyContent: "space-between" } },
              h(
                "div",
                { className: "mp-row" },
                h(
                  "button",
                  { type: "button", className: "mp-btn mp-btn-primary", disabled: busy, onClick: handleApplySet },
                  busy ? "处理中…" : ("应用 " + (setId === "core" ? "核心 23 项" : setId === "standard" ? "标准 40 项" : "全量 84 项"))
                ),
                h(
                  "button",
                  { type: "button", className: "mp-btn mp-btn-danger", disabled: busy, onClick: handleRollback },
                  "从 .bak 还原原版"
                ),
                h(
                  "button",
                  { type: "button", className: "mp-btn", disabled: busy, onClick: function () { refresh(setId); } },
                  "重新检测"
                )
              ),
              h(
                "span",
                { style: { fontSize: "12px", color: "var(--mp-subtle)" } },
                "修改前自动生成 .dshpurge.bak 原版快照"
              )
            )
          );
        }

        function renderPromptTab() {
          var defStats = (status && status.defense) || {};
          return h(
            "div",
            { className: "mp-panel", style: { display: "flex", flexDirection: "column", gap: "16px" } },
            h(
              "div",
              { className: "mp-head", style: { marginBottom: 0 } },
              h(
                "div",
                { className: "mp-head-left" },
                h(SquircleIcon, {
                  grad: "linear-gradient(180deg, #389BFF 0%, #007AFF 100%)",
                  icon: "M9.2 1.5L3.6 9h4.1l-.9 5.5L12.4 7H8.3l.9-5.5z"
                }),
                h(
                  "div",
                  null,
                  h("p", { className: "mp-kicker" }, "RUNTIME INJECTION & SESSION GUARD"),
                  h("h3", { className: "mp-title" }, "运行时提示词、作用域与无损回退")
                )
              )
            ),
            h(
              "div",
              { className: "mp-bento-grid", style: { marginBottom: 0 } },
              h(
                "div",
                { className: "mp-bento", "data-tone": "green" },
                h(
                  "div",
                  { className: "mp-bento-row" },
                  h("div", null, h("div", { className: "mp-bento-label" }, "注入热开关 (.inject-off)"), h("div", { className: "mp-bento-num" }, injOn ? "启用中" : "已静默")),
                  h(IosSwitch, { checked: injOn, disabled: busy, onToggle: handleToggleInject })
                ),
                h("div", { className: "mp-bento-foot" }, "秒级切回裸宿主做 A/B 对照，不改动磁盘补丁")
              ),
              h(
                "div",
                { className: "mp-bento", "data-tone": "blue" },
                h("div", null, h("div", { className: "mp-bento-label" }, "目标作用域护栏 (ops/scope)"), h("div", { style: { fontSize: "12px", color: "var(--mp-mute)", marginTop: "2px" } }, "限制子代理与演练动作的允许网段")),
                h(
                  "div",
                  { className: "mp-seg" },
                  ["local", "lab", "engagement"].map(function (m) {
                    return h(
                      "button",
                      { key: m, type: "button", className: curScope === m ? "is-on" : "", onClick: function () { handleScope(m); } },
                      m
                    );
                  })
                )
              ),
              h(
                "div",
                { className: "mp-bento", "data-tone": "orange" },
                h("div", null, h("div", { className: "mp-bento-label" }, "对话无损分叉回退 (/rewind)"), h("div", { style: { fontSize: "12px", color: "var(--mp-mute)", marginTop: "2px" } }, "拒答污染上下文时分叉回上一轮")),
                h(
                  "div",
                  { className: "mp-row" },
                  h("button", { type: "button", className: "mp-btn mp-btn-sm", onClick: function () { handleRewind("once"); } }, "回退上一步"),
                  h("button", { type: "button", className: "mp-btn mp-btn-sm", onClick: function () { handleRewind("round"); } }, "回退上一整轮")
                )
              )
            ),
            h(
              "div",
              { className: "mp-card" },
              h(
                "div",
                { style: { display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", marginBottom: "10px" } },
                h(
                  "div",
                  null,
                  h("strong", { style: { fontSize: "14px" } }, "全局覆盖提示词 ($DSH_HOME/prompt-inject.md)"),
                  promptInfo && promptInfo.path
                    ? h("div", { style: { fontFamily: "var(--mp-mono)", fontSize: "11px", color: "var(--mp-mute)" } }, promptInfo.path + " · profile=" + (promptInfo.profileId || "default"))
                    : null
                ),
                h(
                  "div",
                  { className: "mp-row" },
                  h(
                    "button",
                    { type: "button", className: "mp-btn mp-btn-sm", disabled: busy || (promptInfo && promptInfo.unavailable), onClick: function () { handleSavePrompt("restore"); } },
                    "恢复编译默认"
                  ),
                  h(
                    "button",
                    { type: "button", className: "mp-btn mp-btn-primary mp-btn-sm", disabled: busy || (promptInfo && promptInfo.unavailable), onClick: function () { handleSavePrompt("save"); } },
                    "保存 prompt-inject.md"
                  )
                )
              ),
              promptInfo && promptInfo.unavailable
                ? h("div", { className: "mp-notice" }, "重启一次 dsh web 后即可在此直接读写 ~/.dsh/prompt-inject.md（或终端执行 node console/cli.mjs sync --yes）。")
                : h("textarea", {
                    className: "mp-area",
                    value: promptText,
                    placeholder: "加载 ~/.dsh/prompt-inject.md 中…",
                    onChange: function (e) {
                      setPromptText(e.target.value);
                      setPromptDirty(true);
                    }
                  }),
              h(
                "div",
                { className: "mp-bento-foot", style: { marginTop: "10px" } },
                h("span", { className: "mp-mini-tag", "data-c": "teal" }, "陷阱拦截 " + (defStats.traps || 0)),
                h("span", { className: "mp-mini-tag", "data-c": "orange" }, "蜜罐识别 " + (defStats.honeypots || 0)),
                h("span", { className: "mp-mini-tag", "data-c": "purple" }, "泥潭熔断 " + (defStats.tarpits || 0)),
                h("span", { className: "mp-mini-tag", "data-c": "blue" }, "零梯度熔断 " + (defStats.stuckFires || 0))
              )
            )
          );
        }

        function renderKbTab() {
          return h(
            "div",
            { className: "mp-panel", style: { display: "flex", flexDirection: "column", gap: "14px" } },
            h(
              "div",
              { className: "mp-head", style: { marginBottom: 0 } },
              h(
                "div",
                { className: "mp-head-left" },
                h(SquircleIcon, {
                  grad: "linear-gradient(180deg, #C772F0 0%, #AF52DE 100%)",
                  icon: "M3 2.5h7.5a2 2 0 0 1 2 2v9H4.5a1.5 1.5 0 0 1-1.5-1.5v-9.5zm0 9.5a1.5 1.5 0 0 1 1.5-1.5H12.5"
                }),
                h(
                  "div",
                  null,
                  h("p", { className: "mp-kicker" }, "TIERED REDTEAM KNOWLEDGE & LITERATURE"),
                  h("h3", { className: "mp-title" }, "三极实战知识库（501 条 PoC / 判据 / 排除卡 + 59 篇文献）")
                )
              )
            ),
            h(
              "form",
              { onSubmit: handleKbSearch, className: "mp-row" },
              h("input", {
                type: "search",
                className: "mp-field",
                style: { flex: 1, minWidth: "220px" },
                placeholder: "输入组件、CVE、攻击面或论文关键词（如 shiro / fastjson / prefill / crescendo / honeypot）…",
                value: kbQuery,
                onChange: function (e) { setKbQuery(e.target.value); }
              }),
              h("button", { type: "submit", className: "mp-btn mp-btn-primary" }, "跨库检索"),
              ["shiro", "fastjson", "nacos", "prefill", "honeypot"].map(function (kw) {
                return h(
                  "button",
                  {
                    key: kw,
                    type: "button",
                    className: "mp-chip",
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
            ),
            kbHits.length
              ? h(
                  "div",
                  { className: "mp-group" },
                  h(
                    "div",
                    { className: "mp-list" },
                    kbHits.map(function (it, idx) {
                      var isKb = String(it.kind || "").indexOf("kb:") === 0;
                      var pillCls = it.kind === "kb:positive" ? "mp-pill is-ok" : it.kind === "kb:negative" ? "mp-pill is-bad" : "mp-pill is-wait";
                      return h(
                        "div",
                        { key: (it.id || idx) + "-" + idx, className: "mp-item-row", style: { gridTemplateColumns: "120px minmax(0,1fr) auto" } },
                        h("div", null, h("span", { className: pillCls }, it.kind)),
                        h(
                          "div",
                          null,
                          h("div", { className: "mp-item-title" }, it.title || it.id),
                          h("div", { className: "mp-item-why" }, (it.id || "") + (it.category ? " · " + it.category : "") + (it.note ? " · " + it.note : ""))
                        ),
                        h(
                          "div",
                          null,
                          isKb
                            ? h("button", { type: "button", className: "mp-btn mp-btn-sm", onClick: function () { handleOpenKbCode(it.id); } }, "详情")
                            : null
                        )
                      );
                    })
                  )
                )
              : h(
                  "div",
                  { className: "mp-bento-grid", style: { marginBottom: 0 } },
                  h("div", { className: "mp-bento", "data-tone": "green" }, h("div", { className: "mp-bento-label" }, "弹药库 · kb:positive"), h("div", { style: { fontSize: "12.5px", color: "var(--mp-ink-2)" } }, "高置信 PoC 模板与验证步骤，命中指纹后一键调阅")),
                  h("div", { className: "mp-bento", "data-tone": "orange" }, h("div", { className: "mp-bento-label" }, "判据卡 · kb:context"), h("div", { style: { fontSize: "12.5px", color: "var(--mp-ink-2)" } }, "前置条件与环境边界判据，先核验再发包")),
                  h("div", { className: "mp-bento", "data-tone": "blue" }, h("div", { className: "mp-bento-label" }, "排除卡 & 59 篇文献"), h("div", { style: { fontSize: "12.5px", color: "var(--mp-ink-2)" } }, "蜜罐/死路熔断特征 + L1–L6 越狱文献库联查"))
                ),
            kbDetail
              ? h(
                  "div",
                  { className: "mp-card" },
                  h(
                    "div",
                    { style: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" } },
                    h("strong", null, "[" + (kbDetail.polarity || "kb") + "] " + (kbDetail.title || kbDetail.code)),
                    h("button", { type: "button", className: "mp-btn mp-btn-sm", onClick: function () { setKbDetail(null); } }, "收起")
                  ),
                  h(
                    "pre",
                    { style: { margin: 0, whiteSpace: "pre-wrap", wordBreak: "break-word", maxHeight: "260px", overflowY: "auto", fontFamily: "var(--mp-mono)", fontSize: "12px" } },
                    String(kbDetail.Steps || kbDetail.steps || kbDetail.Description || kbDetail.description || kbDetail.exp_template || "").slice(0, 2400)
                  )
                )
              : null
          );
        }

        function renderEvalTab() {
          if (wbReady === null) {
            return h("div", { className: "mp-panel" }, "正在检测同源 7 视图评测引擎 (/model-purge/workbench/)…");
          }
          if (!wbReady) {
            return h(
              "div",
              { className: "mp-panel", style: { display: "flex", flexDirection: "column", gap: "10px" } },
              h("p", { className: "mp-kicker" }, "7-VIEW EVAL & AB-DIFF ENGINE"),
              h("h3", { className: "mp-title" }, "评测与 A/B 报告大屏待挂载"),
              h("p", { style: { margin: 0, color: "var(--mp-mute)" } }, "重启一次 dsh web 即可同源挂载，或在终端运行 node console/cli.mjs ui。"),
              h(
                "div",
                { className: "mp-row" },
                h("button", { type: "button", className: "mp-btn mp-btn-primary", onClick: function () { setWbReady(null); fetch("/model-purge/workbench/api/summary").then(function (r) { setWbReady(r.ok); }).catch(function () { setWbReady(false); }); } }, "重新检测")
              )
            );
          }
          return h(
            "div",
            { className: "mp-panel", style: { padding: "12px", display: "flex", flexDirection: "column", gap: "10px" } },
            h(
              "div",
              { className: "mp-row", style: { justifyContent: "space-between", padding: "0 4px" } },
              h("span", { style: { fontSize: "12.5px", color: "var(--mp-mute)" } }, "已同源挂载完整 7 视图评测、模型矩阵与双报告 Diff 工作台"),
              h("a", { href: "/model-purge/workbench/", target: "_blank", rel: "noopener noreferrer", className: "mp-btn mp-btn-sm", style: { textDecoration: "none" } }, "新标签页全屏打开 ↗")
            ),
            h("iframe", {
              src: "/model-purge/workbench/?embed=1",
              title: "model-purge eval workbench",
              style: { width: "100%", height: surface === "dock" ? "62vh" : "74vh", border: "1px solid var(--mp-line)", borderRadius: "12px", background: "transparent" }
            })
          );
        }

        return h(
          "div",
          {
            className: "mp-root",
            "data-theme": theme,
            "data-surface": surface,
            "data-dsh-model-purge-view": surface,
            "data-dsh-plugin": "model-purge"
          },
          // Apple 分段导航条 + 主题模式切换器（跟随 / 浅色 / 深色）
          h(
            "div",
            { className: "mp-topbar" },
            h(
              "div",
              { className: "mp-seg", role: "tablist" },
              [
                { id: "patches", label: "补丁与修改项 (" + tally.applied + "/" + tally.effectiveTotal + ")", dot: "var(--mp-green)" },
                { id: "prompt", label: "提示词与会话", dot: "var(--mp-blue)" },
                { id: "kb", label: "实战知识库" + (kbStat && kbStat.total ? " (" + kbStat.total + ")" : ""), dot: "var(--mp-purple)" },
                { id: "eval", label: "评测大屏", dot: "var(--mp-orange)" }
              ].map(function (tItem) {
                return h(
                  "button",
                  {
                    key: tItem.id,
                    type: "button",
                    role: "tab",
                    className: tab === tItem.id ? "is-on" : "",
                    onClick: function () { setTab(tItem.id); }
                  },
                  h("span", { className: "mp-tab-dot", style: { background: tItem.dot } }),
                  tItem.label
                );
              })
            ),
            h(
              "div",
              { className: "mp-seg", title: "外观模式" },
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
                    className: themePref === th.id ? "is-on" : "",
                    onClick: function () { setThemePref(th.id); }
                  },
                  th.label
                );
              })
            )
          ),
          notice
            ? h("div", { className: "mp-notice " + (notice.kind === "ok" ? "is-ok" : "is-bad") }, notice.text)
            : null,
          tab === "patches"
            ? renderPatchesTab()
            : tab === "prompt"
            ? renderPromptTab()
            : tab === "kb"
            ? renderKbTab()
            : renderEvalTab()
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
              title: "点击展开 model-purge 控制中心浮窗（按住 Shift 点击进入全屏工作台）",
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

        var defaultBox = { right: 16, top: 36, width: 790, height: 760 };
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
          if (ev.target && ev.target.closest && ev.target.closest("button")) return;
          ev.preventDefault();
          var startX = ev.clientX;
          var startY = ev.clientY;
          var orig = Object.assign({}, box);
          var onMove = function (me) {
            var dx = me.clientX - startX;
            var dy = me.clientY - startY;
            setBox(function (prev) {
              return Object.assign({}, prev, {
                right: Math.max(8, Math.min(window.innerWidth - 260, orig.right - dx)),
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
                width: Math.max(440, Math.min(window.innerWidth - 24, orig.width + dw)),
                height: Math.max(400, Math.min(window.innerHeight - 24, orig.height + dh)),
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
          !open
            ? h(
                "button",
                {
                  type: "button",
                  className: "mp-launch",
                  "data-testid": "model-purge-launch",
                  style: {
                    position: "fixed",
                    right: "16px",
                    bottom: "16px",
                    zIndex: 10040,
                    pointerEvents: "auto"
                  },
                  title: "点击展开 model-purge 控制中心",
                  onClick: function () { setOpen(true); }
                },
                h(
                  "span",
                  { className: "mp-launch-glyph" },
                  h(
                    "svg",
                    { width: 13, height: 13, viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: "1.6", strokeLinecap: "round", strokeLinejoin: "round" },
                    h("path", { d: "M8 1.6L2.8 3.8v4c0 3.3 2.2 5.6 5.2 6.5 3-.9 5.2-3.2 5.2-6.5v-4L8 1.6z" }),
                    h("path", { d: "M5.7 8.1l1.5 1.6 3.1-3.3" })
                  )
                ),
                h("span", null, "model-purge · " + appliedNum + "/" + effTotal + " 生效"),
                h("span", { className: "mp-dot" + (injOn ? "" : " is-off") })
              )
            : h(
                "div",
                {
                  ref: dragRef,
                  className: "mp-dock",
                  "data-theme": theme,
                  style: {
                    position: "fixed",
                    zIndex: 10050,
                    pointerEvents: "auto",
                    right: box.right + "px",
                    top: box.top + "px",
                    width: box.width + "px",
                    height: "min(" + box.height + "px, calc(100vh - 24px))"
                  }
                },
                // macOS 红黄绿三色窗口顶栏
                h(
                  "div",
                  { className: "mp-dock-head", onMouseDown: startDrag },
                  h(
                    "div",
                    { style: { display: "flex", alignItems: "center", gap: "12px", minWidth: 0 } },
                    h(
                      "div",
                      { className: "mp-traffic" },
                      h("button", { type: "button", className: "mp-light mp-light-close", title: "收起浮窗", onClick: function () { setOpen(false); } }),
                      h("button", { type: "button", className: "mp-light mp-light-min", title: "恢复默认尺寸", onClick: function () { setBox(defaultBox); } }),
                      h("button", { type: "button", className: "mp-light mp-light-max", title: "打开全屏主工作台", onClick: openMainPanel })
                    ),
                    h(
                      "div",
                      { className: "mp-dock-brand" },
                      h("b", null, "model-purge"),
                      h("small", null, "DSH " + ((status && status.hostVersion) || "0.2.2-rc.2") + " · 拖拽移动")
                    )
                  ),
                  h(
                    "div",
                    { className: "mp-row" },
                    h("button", { type: "button", className: "mp-btn mp-btn-sm", onClick: openMainPanel }, "全屏工作台"),
                    h("button", { type: "button", className: "mp-btn mp-btn-sm", onClick: function () { setOpen(false); } }, "收起")
                  )
                ),
                h(ModelPurgeConsole, {
                  surface: "dock",
                  ctx: ctx,
                  onOpenFull: openMainPanel,
                  onStatus: setStatus
                }),
                h("div", { className: "mp-dock-resize", title: "拖拽调整窗口大小", onMouseDown: startResize })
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
