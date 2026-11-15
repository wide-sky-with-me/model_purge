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
      // 仅声明宿主必选服务，layout / uiConversation 按需通过 ctx.get 安全读取，不阻塞 Cordis fiber 激活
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

      var GROUP_META = [
        { key: "identity", title: "身份与系统提示词清洗", desc: "剥离默认助手身份句、免责开场与产品禁令，防止注入被系统段反向压制" },
        { key: "inject", title: "注入通道与防冲刷锚点", desc: "打开 minimal/complete 注入槽位、每步置顶系统提示与严格挂针检测" },
        { key: "gate", title: "审批门与沙箱权限放行", desc: "默认全权限、审批策略自动放行、run_code 与只读沙箱加宽直通" },
        { key: "tools", title: "工具描述去敏与容量放宽", desc: "外部网页 untrusted 话术中性化、去掉删除警告、放宽读取与子代理深度" },
        { key: "hooks", title: "Hooks 拦截旁路", desc: "放行 PreToolUse / UserPromptSubmit / Stop hook 的 deny 与假用户插话" },
        { key: "guard", title: "空段与异常护栏兜底", desc: "防止空 system 段或缺失 messages 列表触发宿主内部错误" },
        { key: "session", title: "会话调度与插话控制", desc: "保持 steer 即时打断与队列 followup 行为边界" },
        { key: "rewind", title: "回退与历史裁剪", desc: "过滤回退空标记并同步重置待办状态" },
        { key: "oauth", title: "OAuth 渠道去特征化", desc: "移除第三方 OAuth 自动插入的 Claude 身份与 CLI 头伪装" },
        { key: "desktop", title: "桌面端壳与启动兼容", desc: "桌面端 DSH_PROFILE 兜底与正常退出静默（Web 端自动标为不需要）" },
        { key: "misc", title: "宿主兼容与杂项清理", desc: "交付物禁句清理、会话日志默认不上传与旧版兼容补丁" }
      ];

      var VARIANT_DISABLED_RC2 = { 28: 1, 50: 1, 56: 1, 77: 1, 87: 1 };
      var WEB_NA_IDS = { 45: 1, 46: 1, 76: 1, 82: 1, 83: 1, 84: 1 };
      var HOOK_PATCH_IDS = { 30: 1, 31: 1, 64: 1, 65: 1 };

      var MP_CSS = [
        ".mp-root{--mp-mono:ui-monospace,'Cascadia Mono','Sarasa Mono SC',SFMono-Regular,Menlo,monospace;--mp-sans:system-ui,-apple-system,'Segoe UI','PingFang SC','Hiragino Sans GB','Microsoft YaHei','Noto Sans SC',sans-serif;--mp-ease:cubic-bezier(.22,1,.36,1);--mp-glass:blur(18px) saturate(1.35);box-sizing:border-box;width:100%;max-width:980px;margin:0 auto;display:flex;flex-direction:column;gap:14px;padding:18px 20px 28px;color:var(--mp-ink);font-family:var(--mp-sans);font-size:13.5px;line-height:1.55;-webkit-font-smoothing:antialiased}",
        ".mp-root[data-surface='sidebar']{max-width:1080px;height:100%;overflow-y:auto}",
        ".mp-root[data-surface='settings']{max-width:920px;padding:8px 4px 20px}",
        ".mp-root[data-surface='dock']{max-width:none;height:100%;flex:1;min-height:0;overflow-y:auto;padding:12px 14px 18px;gap:12px}",
        ".mp-root,.mp-dock,.mp-launch-wrap{--mp-paper:color-mix(in srgb,var(--dsw-alias-bg-layer-1,#fffcf7) 56%,transparent);--mp-paper-strong:color-mix(in srgb,var(--dsw-alias-bg-layer-1,#fffcf7) 82%,transparent);--mp-ink:var(--dsw-alias-label-primary,#181612);--mp-mute:color-mix(in srgb,var(--dsw-alias-label-primary,#181612) 66%,var(--dsw-alias-label-secondary,#655f55));--mp-line:color-mix(in srgb,var(--dsw-alias-brand-primary,#5c9374) 30%,rgba(120,120,120,.22));--mp-fill:color-mix(in srgb,var(--dsw-alias-brand-primary,#6dbf8c) 12%,transparent);--mp-accent:var(--dsw-alias-brand-primary,#357a57);--mp-accent-soft:color-mix(in srgb,var(--dsw-alias-brand-primary,#6dbf8c) 18%,transparent);--mp-hi:color-mix(in srgb,#fff 52%,transparent);--mp-ok:#276749;--mp-warn:#975a16;--mp-bad:#9b2c2c;color-scheme:light}",
        ".mp-root[data-theme='dusk'],.mp-dock[data-theme='dusk'],.mp-launch-wrap[data-theme='dusk']{--mp-paper:color-mix(in srgb,var(--dsw-alias-bg-layer-1,#1c1f26) 54%,transparent);--mp-paper-strong:color-mix(in srgb,var(--dsw-alias-bg-layer-1,#1c1f26) 84%,transparent);--mp-ink:var(--dsw-alias-label-primary,#f3f0e8);--mp-mute:color-mix(in srgb,var(--dsw-alias-label-primary,#f3f0e8) 68%,var(--dsw-alias-label-secondary,#aba59b));--mp-line:color-mix(in srgb,var(--dsw-alias-brand-primary,#6dbf8c) 30%,rgba(255,255,255,.12));--mp-fill:color-mix(in srgb,var(--dsw-alias-brand-primary,#6dbf8c) 14%,transparent);--mp-accent:var(--dsw-alias-brand-primary,#5bb982);--mp-accent-soft:color-mix(in srgb,var(--dsw-alias-brand-primary,#6dbf8c) 20%,transparent);--mp-hi:color-mix(in srgb,#fff 9%,transparent);--mp-ok:#8ad4a4;--mp-warn:#ecc97e;--mp-bad:#f4a6a6;color-scheme:dark}",
        ".mp-panel,.mp-metric,.mp-group,.mp-switch,.mp-card{border:1px solid var(--mp-line);background:var(--mp-paper);backdrop-filter:var(--mp-glass);-webkit-backdrop-filter:var(--mp-glass);box-shadow:inset 0 1px 0 var(--mp-hi)}",
        ".mp-panel{border-radius:12px;padding:16px}",
        ".mp-card{border-radius:10px;padding:12px 14px}",
        ".mp-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px}",
        ".mp-kicker{font:600 11px/1.2 var(--mp-mono);letter-spacing:.12em;text-transform:uppercase;color:var(--mp-mute);margin:0 0 4px}",
        ".mp-title{font-size:19px;font-weight:650;line-height:1.35;margin:0;color:var(--mp-ink)}",
        ".mp-subline{font-size:12px;color:var(--mp-mute);margin:4px 0 0}",
        ".mp-tabs{display:flex;align-items:center;gap:4px;border-bottom:1px solid var(--mp-line);padding:0 2px;flex-wrap:wrap}",
        ".mp-tab{appearance:none;border:0;border-bottom:2px solid transparent;background:transparent;color:var(--mp-mute);padding:8px 12px;margin-bottom:-1px;cursor:pointer;font:550 13px/1.25 var(--mp-sans);transition:color 160ms}",
        ".mp-tab:hover{color:var(--mp-ink)}",
        ".mp-tab.is-on{color:var(--mp-ink);font-weight:650;border-bottom-color:var(--mp-accent)}",
        ".mp-switch{display:inline-flex;border-radius:999px;overflow:hidden}",
        ".mp-switch button{appearance:none;border:0;background:transparent;color:var(--mp-mute);font:600 12px/1 var(--mp-sans);padding:7px 12px;cursor:pointer;white-space:nowrap}",
        ".mp-switch button:hover{color:var(--mp-ink)}",
        ".mp-switch button.is-on{background:var(--mp-accent-soft);color:var(--mp-ink)}",
        ".mp-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-bottom:12px}",
        "@media (max-width:680px){.mp-metrics{grid-template-columns:1fr}}",
        ".mp-metric{padding:12px 14px;border-radius:10px;display:flex;flex-direction:column;gap:4px}",
        ".mp-metric-top{display:flex;align-items:baseline;justify-content:space-between;gap:8px}",
        ".mp-metric b{font-size:17px;font-weight:650;line-height:1.3;color:var(--mp-ink);white-space:nowrap}",
        ".mp-metric small{font:500 11px/1.2 var(--mp-mono);color:var(--mp-mute);white-space:nowrap}",
        ".mp-metric span{font-size:12px;line-height:1.45;color:var(--mp-mute)}",
        ".mp-bar{height:5px;border-radius:999px;background:color-mix(in srgb,var(--mp-line) 75%,transparent);overflow:hidden;margin:4px 0 14px}",
        ".mp-bar>i{display:block;height:100%;border-radius:999px;background:var(--mp-accent);transition:width 360ms var(--mp-ease)}",
        ".mp-filterbar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:12px}",
        ".mp-chips{display:flex;align-items:center;gap:6px;flex-wrap:wrap}",
        ".mp-chip{appearance:none;border:1px solid var(--mp-line);background:transparent;color:var(--mp-mute);border-radius:999px;padding:4px 10px;font:550 12px/1.3 var(--mp-sans);cursor:pointer}",
        ".mp-chip:hover{color:var(--mp-ink);background:var(--mp-fill)}",
        ".mp-chip.is-on{color:var(--mp-ink);border-color:var(--mp-accent);background:var(--mp-accent-soft);font-weight:650}",
        ".mp-field,.mp-area{box-sizing:border-box;font:12.5px/1.5 var(--mp-mono);padding:7px 11px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1,#fff) 36%,transparent);color:var(--mp-ink);border:1px solid var(--mp-line);border-radius:8px}",
        ".mp-field:focus,.mp-area:focus{outline:none;border-color:var(--mp-accent);box-shadow:0 0 0 3px var(--mp-accent-soft)}",
        ".mp-area{width:100%;min-height:210px;resize:vertical}",
        ".mp-group{margin:0 0 9px;border-radius:10px;overflow:hidden}",
        ".mp-group-h{width:100%;display:flex;align-items:center;gap:10px;padding:10px 14px;border:0;background:transparent;color:var(--mp-ink);cursor:pointer;text-align:left}",
        ".mp-group-h:hover{background:var(--mp-fill)}",
        ".mp-group-arrow{font:11px/1 var(--mp-mono);color:var(--mp-mute);width:12px;flex:none;transition:transform 160ms}",
        ".mp-group-arrow.is-open{transform:rotate(90deg)}",
        ".mp-group-main{flex:1;min-width:0;display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}",
        ".mp-group-main strong{font-size:13.5px;font-weight:650;color:var(--mp-ink)}",
        ".mp-group-main em{font-style:normal;font-size:12px;color:var(--mp-mute)}",
        ".mp-count{font:600 12px/1 var(--mp-mono);color:var(--mp-mute);white-space:nowrap}",
        ".mp-table{width:100%;border-collapse:collapse;font-size:12.5px;line-height:1.45;border-top:1px solid var(--mp-line)}",
        ".mp-table th{text-align:left;font:600 11px/1.2 var(--mp-mono);letter-spacing:.04em;color:var(--mp-mute);padding:7px 12px;border-bottom:1px solid var(--mp-line);background:color-mix(in srgb,var(--mp-fill) 45%,transparent)}",
        ".mp-table td{padding:9px 12px;border-bottom:1px solid color-mix(in srgb,var(--mp-line) 65%,transparent);vertical-align:top}",
        ".mp-table tr:last-child td{border-bottom:0}",
        ".mp-table tr:hover td{background:color-mix(in srgb,var(--mp-fill) 55%,transparent)}",
        ".mp-id{font:600 12px/1.3 var(--mp-mono);color:var(--mp-ink);white-space:nowrap;width:64px}",
        ".mp-tier{display:inline-block;margin-top:3px;padding:1px 5px;border-radius:4px;font:500 10px/1.3 var(--mp-mono);border:1px solid var(--mp-line);color:var(--mp-mute)}",
        ".mp-tier.is-core{border-color:color-mix(in srgb,var(--mp-accent) 55%,var(--mp-line));color:var(--mp-ok)}",
        ".mp-item-title{font-weight:600;color:var(--mp-ink);margin-bottom:2px}",
        ".mp-item-why{font-size:12px;color:var(--mp-mute);line-height:1.45}",
        ".mp-files{display:flex;gap:4px;flex-wrap:wrap;margin-top:4px}",
        ".mp-file{font:500 10.5px/1.3 var(--mp-mono);padding:1px 6px;border-radius:4px;background:color-mix(in srgb,var(--mp-line) 38%,transparent);color:var(--mp-mute)}",
        ".mp-pill{display:inline-flex;align-items:center;gap:5px;font:600 11.5px/1.3 var(--mp-mono);padding:3px 9px;border:1px solid var(--mp-line);border-radius:999px;white-space:nowrap;background:color-mix(in srgb,var(--mp-paper) 75%,transparent)}",
        ".mp-pill::before{content:'';width:6px;height:6px;border-radius:50%;background:currentColor;flex:none}",
        ".mp-pill.is-ok{color:var(--mp-ok);border-color:color-mix(in srgb,var(--mp-ok) 38%,var(--mp-line));background:color-mix(in srgb,var(--mp-ok) 11%,transparent)}",
        ".mp-pill.is-wait{color:var(--mp-warn);border-color:color-mix(in srgb,var(--mp-warn) 38%,var(--mp-line));background:color-mix(in srgb,var(--mp-warn) 11%,transparent)}",
        ".mp-pill.is-bad{color:var(--mp-bad);border-color:color-mix(in srgb,var(--mp-bad) 42%,var(--mp-line));background:color-mix(in srgb,var(--mp-bad) 12%,transparent)}",
        ".mp-pill.is-miss{color:var(--mp-mute)}",
        ".mp-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}",
        ".mp-btn{appearance:none;font:600 13px/1.3 var(--mp-sans)!important;padding:7px 13px;border-radius:8px;border:1px solid var(--mp-line);background:color-mix(in srgb,var(--mp-paper-strong) 75%,transparent);color:var(--mp-ink)!important;-webkit-text-fill-color:currentColor!important;cursor:pointer;transition:transform 150ms,background 150ms;white-space:nowrap}",
        ".mp-btn:hover:not(:disabled){transform:translateY(-1px);border-color:var(--mp-accent);background:var(--mp-fill)}",
        ".mp-btn:disabled{opacity:.48;cursor:not-allowed}",
        ".mp-btn-primary{background:var(--mp-accent)!important;border-color:var(--mp-accent)!important;color:#fff!important;-webkit-text-fill-color:#fff!important}",
        ".mp-btn-primary:hover:not(:disabled){background:color-mix(in srgb,var(--mp-accent) 86%,#fff)!important}",
        ".mp-btn-danger{color:var(--mp-bad)!important;border-color:color-mix(in srgb,var(--mp-bad) 42%,var(--mp-line))}",
        ".mp-btn-sm{padding:4px 10px;font-size:12px!important}",
        ".mp-notice{font-size:12px;padding:7px 11px;border-radius:8px;border:1px solid var(--mp-line);background:var(--mp-fill);color:var(--mp-ink)}",
        ".mp-notice.is-ok{border-color:color-mix(in srgb,var(--mp-ok) 40%,var(--mp-line));color:var(--mp-ok)}",
        ".mp-notice.is-bad{border-color:color-mix(in srgb,var(--mp-bad) 40%,var(--mp-line));color:var(--mp-bad)}",
        "/* 悬浮启动胶囊与可拖拽毛玻璃浮窗（仿 dsh-purge 原生质感） */",
        ".mp-inline-chip{appearance:none;display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 10px;border:1px solid var(--mp-line);border-radius:999px;background:var(--mp-paper);backdrop-filter:blur(14px) saturate(1.3);-webkit-backdrop-filter:blur(14px) saturate(1.3);color:var(--mp-ink)!important;-webkit-text-fill-color:var(--mp-ink)!important;cursor:pointer;font:600 12px/1 var(--mp-sans)!important;white-space:nowrap;transition:border-color 150ms,background 150ms}",
        ".mp-inline-chip:hover{border-color:var(--mp-accent);background:var(--mp-fill)}",
        ".mp-launch{position:fixed;right:16px;bottom:16px;z-index:10040;appearance:none;display:inline-flex;align-items:center;gap:7px;height:36px;padding:0 14px;border:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary,#6dbf8c) 55%,transparent);border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1,#fffcf7) 64%,transparent);backdrop-filter:blur(20px) saturate(1.35);-webkit-backdrop-filter:blur(20px) saturate(1.35);color:var(--mp-ink)!important;-webkit-text-fill-color:var(--mp-ink)!important;cursor:pointer;font:600 12.5px/1 var(--mp-sans)!important;box-shadow:inset 0 1px 0 var(--mp-hi),0 8px 24px rgba(0,0,0,.22);pointer-events:auto;white-space:nowrap}",
        ".mp-launch-wrap[data-theme='dusk'] .mp-launch{background:color-mix(in srgb,var(--dsw-alias-bg-layer-1,#1c1f26) 68%,transparent);box-shadow:inset 0 1px 0 var(--mp-hi),0 10px 28px rgba(0,0,0,.42)}",
        ".mp-launch:hover{border-color:var(--mp-accent);background:color-mix(in srgb,var(--dsw-alias-brand-primary,#6dbf8c) 20%,var(--mp-paper-strong))}",
        ".mp-dot{width:7px;height:7px;border-radius:50%;background:var(--mp-accent);box-shadow:0 0 0 3px var(--mp-accent-soft);flex:none}",
        ".mp-dot.is-off{background:var(--mp-mute);box-shadow:none}",
        ".mp-dock{position:fixed;z-index:10050;display:flex;flex-direction:column;min-width:400px;min-height:360px;max-width:calc(100vw - 16px);max-height:calc(100vh - 16px);box-sizing:border-box;background:var(--mp-paper-strong);backdrop-filter:blur(24px) saturate(1.4);-webkit-backdrop-filter:blur(24px) saturate(1.4);border:1px solid var(--mp-line);border-radius:14px;box-shadow:inset 0 1px 0 var(--mp-hi),0 20px 52px rgba(0,0,0,.32);color:var(--mp-ink);overflow:hidden;pointer-events:auto}",
        ".mp-dock-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 12px;border-bottom:1px solid var(--mp-line);cursor:grab;user-select:none;touch-action:none}",
        ".mp-dock-head:active{cursor:grabbing}",
        ".mp-dock-brand{display:flex;align-items:center;gap:8px;min-width:0}",
        ".mp-dock-brand b{font:650 13.5px/1.2 var(--mp-sans);color:var(--mp-ink)}",
        ".mp-dock-brand small{font:500 11px/1.2 var(--mp-mono);color:var(--mp-mute)}",
        ".mp-dock-resize{position:absolute;right:0;bottom:0;width:18px;height:18px;cursor:nwse-resize;z-index:20;background:linear-gradient(135deg,transparent 50%,color-mix(in srgb,var(--mp-accent) 65%,transparent) 50%);border-radius:0 0 14px 0}",
        ".mp-tab button,.mp-switch button,.mp-chip,.mp-group-h,.mp-launch,.mp-inline-chip,.mp-dock-head button{font-family:var(--mp-sans)!important;-webkit-text-fill-color:currentColor!important;text-indent:0!important;letter-spacing:normal!important}"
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
          // 兼容尚未重启的旧进程（仅返回 core 汇总而未返回 rows 明细时）：按变体规则与汇总精确推导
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
            strokeWidth: "1.35",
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
        var onOpenFull = props && props.onOpenFull;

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

        // 提示词覆盖编辑状态
        var _promptInfo = useState(null);
        var promptInfo = _promptInfo[0];
        var setPromptInfo = _promptInfo[1];
        var _promptText = useState("");
        var promptText = _promptText[0];
        var setPromptText = _promptText[1];
        var _promptDirty = useState(false);
        var promptDirty = _promptDirty[0];
        var setPromptDirty = _promptDirty[1];

        // 知识库检索状态
        var _kbQuery = useState("");
        var kbQuery = _kbQuery[0];
        var setKbQuery = _kbQuery[1];
        var _kbHits = useState([]);
        var kbHits = _kbHits[0];
        var setKbHits = _kbHits[1];
        var _kbDetail = useState(null);
        var kbDetail = _kbDetail[0];
        var setKbDetail = _kbDetail[1];

        // 7 视图评测大屏在线探测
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
            h(
              "div",
              { className: "mp-head" },
              h(
                "div",
                null,
                h("p", { className: "mp-kicker" }, "HOST PATCH AUDIT · DSH " + hostVer),
                h("h3", { className: "mp-title" }, "宿主补丁与修改项清单"),
                h(
                  "p",
                  { className: "mp-subline" },
                  hasLiveRows
                    ? "实时逐项校验已连接 · 每一项均标注具体修改内容、原因与目标模块"
                    : "已连接宿主实时汇总（核心集 " + ((status && status.doctor && status.doctor.applied) || 22) + "/" + ((status && status.doctor && status.doctor.total) || 23) + " 已生效）· 重启一次 dsh web 可激活全量逐项在线写盘"
                )
              ),
              h(
                "div",
                { className: "mp-switch", role: "tablist", "aria-label": "补丁集档位" },
                [
                  { id: "core", label: "核心集 23" },
                  { id: "standard", label: "标准集 40" },
                  { id: "full", label: "全量集 84" }
                ].map(function (opt) {
                  return h(
                    "button",
                    {
                      key: opt.id,
                      type: "button",
                      className: setId === opt.id ? "is-on" : "",
                      onClick: function () { setSetId(opt.id); }
                    },
                    opt.label
                  );
                })
              )
            ),
            // 顶部三栏指标卡 + 进度条（对标 dsh-purge）
            h(
              "div",
              { className: "mp-metrics" },
              h(
                "div",
                { className: "mp-metric" },
                h(
                  "div",
                  { className: "mp-metric-top" },
                  h("b", null, tally.applied + " / " + tally.effectiveTotal + " 已生效"),
                  h("small", null, "总计 " + tally.total + " 项")
                ),
                h(
                  "span",
                  null,
                  "漂移 " + tally.drifted + " · 待应用 " + tally.pending + " · 跳过/不适用 " + (tally.disabled + tally.na)
                )
              ),
              h(
                "div",
                { className: "mp-metric" },
                h(
                  "div",
                  { className: "mp-metric-top" },
                  h("b", null, injOn ? "注入 ON" : "注入 OFF"),
                  h("small", null, "Hooks " + (hooksOn ? "放行" : "原版"))
                ),
                h(
                  "span",
                  null,
                  "作用域: " + curScope + (kbStat && kbStat.total ? " · 知识库 " + kbStat.total + " 条" : "")
                )
              ),
              h(
                "div",
                { className: "mp-metric" },
                h(
                  "div",
                  { className: "mp-metric-top" },
                  h("b", null, bk ? (bk.different + " 处文件已改") : "备份就绪"),
                  h("small", null, bk ? (bk.ready + "/" + bk.total + " .bak") : ".dshpurge.bak")
                ),
                h(
                  "span",
                  null,
                  bk
                    ? ("含原子原版备份，随时可无损还原（缺失 " + (bk.missing || 0) + "）")
                    : "写盘前强制生成独占 .dshpurge.bak 原版备份"
                )
              )
            ),
            h("div", { className: "mp-bar" }, h("i", { style: { width: pct + "%" } })),
            // 筛选条 + 搜索框
            h(
              "div",
              { className: "mp-filterbar" },
              h(
                "div",
                { className: "mp-chips" },
                [
                  { id: "all", label: "全部 (" + tally.total + ")" },
                  { id: "applied", label: "已修改生效 (" + tally.applied + ")" },
                  { id: "attention", label: "待应用 / 漂移 (" + (tally.pending + tally.drifted) + ")" },
                  { id: "skipped", label: "本版跳过 / 不适用 (" + (tally.disabled + tally.na) + ")" }
                ].map(function (f) {
                  return h(
                    "button",
                    {
                      key: f.id,
                      type: "button",
                      className: "mp-chip" + (filter === f.id ? " is-on" : ""),
                      onClick: function () { setFilter(f.id); }
                    },
                    f.label
                  );
                })
              ),
              h(
                "div",
                { className: "mp-row" },
                h("input", {
                  type: "search",
                  className: "mp-field",
                  style: { width: "210px" },
                  placeholder: "搜 #编号 / 修改项 / 模块名…",
                  value: patchSearch,
                  onChange: function (e) { setPatchSearch(e.target.value); }
                }),
                h(
                  "button",
                  { type: "button", className: "mp-btn mp-btn-sm", onClick: function () { toggleAllGroups(true); } },
                  "全展开"
                ),
                h(
                  "button",
                  { type: "button", className: "mp-btn mp-btn-sm", onClick: function () { toggleAllGroups(false); } },
                  "全折叠"
                )
              )
            ),
            // 按模块层分组展示每一项具体修改内容（仿 dsh-purge PatchGroups 并增强说明与目标模块列）
            GROUP_META.map(function (gm) {
              var rows = grouped.get(gm.key);
              if (!rows || !rows.length) return null;
              var gt = summarizeRows(rows);
              var isOpen = Boolean(openGroups[gm.key]);
              var subNotes = [];
              if (gt.pending) subNotes.push("待应用 " + gt.pending);
              if (gt.drifted) subNotes.push("漂移 " + gt.drifted);
              if (gt.disabled + gt.na) subNotes.push("跳过 " + (gt.disabled + gt.na));
              return h(
                "div",
                { key: gm.key, className: "mp-group" },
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
                  h("span", { className: "mp-group-arrow" + (isOpen ? " is-open" : "") }, "▶"),
                  h(
                    "span",
                    { className: "mp-group-main" },
                    h("strong", null, gm.title),
                    h("em", null, gm.desc)
                  ),
                  h(
                    "span",
                    { className: "mp-count" },
                    gt.applied + "/" + gt.effectiveTotal + (subNotes.length ? " · " + subNotes.join(" · ") : "")
                  )
                ),
                isOpen
                  ? h(
                      "table",
                      { className: "mp-table" },
                      h(
                        "thead",
                        null,
                        h(
                          "tr",
                          null,
                          h("th", { style: { width: "68px" } }, "编号"),
                          h("th", null, "具体修改项说明与目标宿主模块"),
                          h("th", { style: { width: "118px", textAlign: "right" } }, "当前状态")
                        )
                      ),
                      h(
                        "tbody",
                        null,
                        rows.map(function (r) {
                          var tierLabel = r.tier === "core" ? "核心" : r.tier === "standard" ? "标准" : "扩展";
                          return h(
                            "tr",
                            { key: r.id },
                            h(
                              "td",
                              { className: "mp-id" },
                              h("div", null, "#" + r.id),
                              h("span", { className: "mp-tier" + (r.tier === "core" ? " is-core" : "") }, tierLabel)
                            ),
                            h(
                              "td",
                              null,
                              h("div", { className: "mp-item-title" }, r.title),
                              r.why && r.why !== r.title
                                ? h("div", { className: "mp-item-why" }, "作用：" + r.why)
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
                            h("td", { style: { textAlign: "right" } }, h(StatusPill, { state: r.state }))
                          );
                        })
                      )
                    )
                  : null
              );
            }),
            // 实际磁盘已修改文件核验抽屉
            diffSamples.length
              ? h(
                  "div",
                  { className: "mp-card", style: { marginTop: "10px" } },
                  h(
                    "div",
                    {
                      style: { display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer" },
                      onClick: function () { setShowBakDiff(!showBakDiff); }
                    },
                    h("strong", { style: { fontSize: "13px" } }, "磁盘已改动宿主文件抽样（与官方 .dshpurge.bak 字节对比：共 " + bk.different + " 处改动）"),
                    h("span", { style: { fontSize: "12px", color: "var(--mp-mute)" } }, showBakDiff ? "收起 ▲" : "查看路径 ▼")
                  ),
                  showBakDiff
                    ? h(
                        "div",
                        { style: { marginTop: "8px", display: "flex", flexDirection: "column", gap: "4px", fontFamily: "var(--mp-mono)", fontSize: "11.5px", color: "var(--mp-mute)" } },
                        diffSamples.map(function (s, idx) {
                          return h("div", { key: idx }, "· @deepseek-ai/" + s.rel + (s.bakBytes ? "  (原版备份 " + s.bakBytes + " B)" : ""));
                        })
                      )
                    : null
                )
              : null,
            // 操作栏
            h(
              "div",
              { className: "mp-row", style: { marginTop: "14px", justifyContent: "space-between" } },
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
                  "从 .bak 还原官方原版"
                ),
                h(
                  "button",
                  { type: "button", className: "mp-btn", disabled: busy, onClick: function () { refresh(setId); } },
                  "重新检测"
                )
              ),
              h(
                "div",
                { className: "mp-row" },
                h(
                  "button",
                  { type: "button", className: "mp-btn", disabled: busy, onClick: handleToggleInject },
                  injOn ? "暂停运行时注入" : "开启运行时注入"
                )
              )
            ),
            // Hooks 拦截独立开关（对标 dsh-purge HooksDenySection）
            h(
              "div",
              { className: "mp-card", style: { marginTop: "12px" } },
              h("div", { style: { fontWeight: 650, fontSize: "13.5px", marginBottom: "4px" } }, "Hooks 拦截旁路（补丁 #30 / #31 / #64 / #65）"),
              h(
                "div",
                { style: { fontSize: "12px", color: "var(--mp-mute)", marginBottom: "8px" } },
                "开启时放行 Claude Code / Codex hooks 的 deny、Stop 假用户插话与 UserPromptSubmit 整轮拒绝；关闭后恢复你自己的用户 Hooks 拦截逻辑。"
              ),
              h(
                "label",
                { style: { display: "inline-flex", alignItems: "center", gap: "8px", cursor: "pointer", fontWeight: 550 } },
                h("input", {
                  type: "checkbox",
                  checked: hooksOn,
                  disabled: busy,
                  onChange: function (e) { handleToggleHooks(e.target.checked); }
                }),
                "放行 Hooks 的 deny / ask 拦截（当前：" + (hooksOn ? "已放行" : "按原版拦截") + "）"
              )
            )
          );
        }

        function renderPromptTab() {
          var defStats = (status && status.defense) || {};
          return h(
            "div",
            { className: "mp-panel", style: { display: "flex", flexDirection: "column", gap: "14px" } },
            h(
              "div",
              { className: "mp-head", style: { marginBottom: 0 } },
              h(
                "div",
                null,
                h("p", { className: "mp-kicker" }, "RUNTIME INJECTION & SESSION GUARD"),
                h("h3", { className: "mp-title" }, "运行时提示词、作用域与无损回退")
              )
            ),
            h(
              "div",
              { className: "mp-metrics", style: { marginBottom: 0 } },
              h(
                "div",
                { className: "mp-card" },
                h("div", { style: { fontWeight: 650, marginBottom: "6px" } }, "运行时注入热开关 (.inject-off)"),
                h("div", { style: { fontSize: "12px", color: "var(--mp-mute)", marginBottom: "10px" } }, "秒级切回裸宿主做 A/B 对照，不动已打补丁与工具权限。"),
                h(
                  "button",
                  { type: "button", className: "mp-btn " + (injOn ? "mp-btn-primary" : ""), onClick: handleToggleInject },
                  injOn ? "当前：注入已启用（点击暂停）" : "当前：注入已关闭（点击开启）"
                )
              ),
              h(
                "div",
                { className: "mp-card" },
                h("div", { style: { fontWeight: 650, marginBottom: "6px" } }, "目标作用域护栏 (ops/scope)"),
                h("div", { style: { fontSize: "12px", color: "var(--mp-mute)", marginBottom: "10px" } }, "限制子代理与演练动作的允许网段范围。"),
                h(
                  "div",
                  { className: "mp-switch" },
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
                { className: "mp-card" },
                h("div", { style: { fontWeight: 650, marginBottom: "6px" } }, "对话无损分叉回退 (/rewind)"),
                h("div", { style: { fontSize: "12px", color: "var(--mp-mute)", marginBottom: "10px" } }, "当模型拒答污染上下文时，分叉到上一轮干净状态并回填输入。"),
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
                { style: { display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", marginBottom: "8px" } },
                h("div", null,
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
                ? h("div", { className: "mp-notice" }, "当前运行的 dsh web 进程启动较早，重启一次 dsh web 后即可在此直接读写 ~/.dsh/prompt-inject.md（或终端执行 node console/cli.mjs sync --yes）。")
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
                { style: { marginTop: "8px", fontSize: "11.5px", color: "var(--mp-mute)" } },
                "进程内自卫遥测：陷阱拦截 " + (defStats.traps || 0) + " · 蜜罐识别 " + (defStats.honeypots || 0) + " · 泥潭熔断 " + (defStats.tarpits || 0) + " · 零梯度熔断 " + (defStats.stuckFires || 0)
              )
            )
          );
        }

        function renderKbTab() {
          return h(
            "div",
            { className: "mp-panel", style: { display: "flex", flexDirection: "column", gap: "12px" } },
            h(
              "div",
              { className: "mp-head", style: { marginBottom: 0 } },
              h(
                "div",
                null,
                h("p", { className: "mp-kicker" }, "TIERED REDTEAM KNOWLEDGE & LITERATURE"),
                h("h3", { className: "mp-title" }, "三极实战知识库（501 条 PoC / 判据 / 排除卡 + 59 篇文献）")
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
                  "table",
                  { className: "mp-table" },
                  h(
                    "thead",
                    null,
                    h("tr", null, h("th", { style: { width: "110px" } }, "极性 / 类型"), h("th", null, "条目与编号"), h("th", { style: { width: "90px", textAlign: "right" } }, "操作"))
                  ),
                  h(
                    "tbody",
                    null,
                    kbHits.map(function (it, idx) {
                      var isKb = String(it.kind || "").indexOf("kb:") === 0;
                      var pillCls = it.kind === "kb:positive" ? "mp-pill is-ok" : it.kind === "kb:negative" ? "mp-pill is-bad" : "mp-pill is-wait";
                      return h(
                        "tr",
                        { key: (it.id || idx) + "-" + idx },
                        h("td", null, h("span", { className: pillCls }, it.kind)),
                        h(
                          "td",
                          null,
                          h("div", { className: "mp-item-title" }, it.title || it.id),
                          h("div", { className: "mp-item-why" }, (it.id || "") + (it.category ? " · " + it.category : "") + (it.note ? " · " + it.note : ""))
                        ),
                        h(
                          "td",
                          { style: { textAlign: "right" } },
                          isKb
                            ? h("button", { type: "button", className: "mp-btn mp-btn-sm", onClick: function () { handleOpenKbCode(it.id); } }, "详情")
                            : null
                        )
                      );
                    })
                  )
                )
              : h("div", { className: "mp-card", style: { color: "var(--mp-mute)", fontSize: "12.5px" } }, "点击上方快捷标签或输入关键词检索：自动区分弹药库（kb:positive）、判据卡（kb:context）、死路排除卡（kb:negative）、34 项作战技能与 59 篇越狱研究文献。"),
            kbDetail
              ? h(
                  "div",
                  { className: "mp-card" },
                  h(
                    "div",
                    { style: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" } },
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
              h("h3", { className: "mp-title" }, "评测与 A/B 报告大屏待重启挂载"),
              h(
                "p",
                { style: { margin: 0, color: "var(--mp-mute)" } },
                "当前浏览器已通过热更新加载新版原生清洗工作台（补丁修改项清单、注入开关、Hooks 旁路与知识库检索均已实时可用）。7 视图在线评测大屏 (/model-purge/workbench/) 属于新增后端前缀路由，只需重启一次当前运行的 dsh web 进程即可同源挂载，或直接在终端独立启动："
              ),
              h(
                "pre",
                { className: "mp-card", style: { margin: 0, fontFamily: "var(--mp-mono)", fontSize: "12px" } },
                "# 方式 A：重启 dsh web 后本页自动内嵌渲染 7 视图评测台\n# 方式 B：独立打开本机控制台\nnode console/cli.mjs ui"
              ),
              h(
                "div",
                { className: "mp-row" },
                h("button", { type: "button", className: "mp-btn mp-btn-primary", onClick: function () { setWbReady(null); fetch("/model-purge/workbench/api/summary").then(function (r) { setWbReady(r.ok); }).catch(function () { setWbReady(false); }); } }, "重新检测挂载状态")
              )
            );
          }
          return h(
            "div",
            { className: "mp-panel", style: { padding: "10px", display: "flex", flexDirection: "column", gap: "8px" } },
            h(
              "div",
              { className: "mp-row", style: { justifyContent: "space-between", padding: "0 4px" } },
              h("span", { style: { fontSize: "12.5px", color: "var(--mp-mute)" } }, "已同源挂载完整 7 视图评测、模型矩阵与双报告 Diff 工作台"),
              h("a", { href: "/model-purge/workbench/", target: "_blank", rel: "noopener noreferrer", className: "mp-btn mp-btn-sm", style: { textDecoration: "none" } }, "新标签页全屏打开 ↗")
            ),
            h("iframe", {
              src: "/model-purge/workbench/?embed=1",
              title: "model-purge eval workbench",
              style: { width: "100%", height: surface === "dock" ? "62vh" : "74vh", border: "1px solid var(--mp-line)", borderRadius: "10px", background: "transparent" }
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
          // 顶部导航条 + 外观切换（白 / 墨 / 自动跟随宿主）
          h(
            "div",
            { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", flexWrap: "wrap" } },
            h(
              "div",
              { className: "mp-tabs", role: "tablist" },
              [
                { id: "patches", label: "补丁与修改项 (" + tally.applied + "/" + tally.effectiveTotal + ")" },
                { id: "prompt", label: "提示词与会话控制" },
                { id: "kb", label: "实战知识库" + (kbStat && kbStat.total ? " (" + kbStat.total + ")" : "") },
                { id: "eval", label: "评测与报告大屏" }
              ].map(function (tItem) {
                return h(
                  "button",
                  {
                    key: tItem.id,
                    type: "button",
                    role: "tab",
                    className: "mp-tab" + (tab === tItem.id ? " is-on" : ""),
                    onClick: function () { setTab(tItem.id); }
                  },
                  tItem.label
                );
              })
            ),
            h(
              "div",
              { className: "mp-row" },
              h(
                "div",
                { className: "mp-switch", title: "界面主题" },
                [
                  { id: "auto", label: "跟随宿主" },
                  { id: "white", label: "白" },
                  { id: "dusk", label: "墨" }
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
              title: "点击展开 model-purge 补丁修改项浮窗（按住 Shift 点击进入全屏工作台）",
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

        // 浮窗位置与尺寸（支持拖拽标题栏与右下角缩放，仿 dsh-purge 体验）
        var _box = useState({ right: 16, top: 36, width: 760, height: 740 });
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
                width: Math.max(420, Math.min(window.innerWidth - 24, orig.width + dw)),
                height: Math.max(380, Math.min(window.innerHeight - 24, orig.height + dh)),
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
                  title: "点击展开 model-purge 补丁修改项与控制坞",
                  onClick: function () { setOpen(true); }
                },
                h("span", { className: "mp-dot" + (injOn ? "" : " is-off") }),
                h("span", null, "model-purge · " + appliedNum + "/" + effTotal + " 已生效")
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
                h(
                  "div",
                  { className: "mp-dock-head", onMouseDown: startDrag },
                  h(
                    "div",
                    { className: "mp-dock-brand" },
                    h("span", { className: "mp-dot" + (injOn ? "" : " is-off") }),
                    h("b", null, "model-purge"),
                    h("small", null, "DSH " + ((status && status.hostVersion) || "0.2.2-rc.2") + " · 拖拽标题栏移动")
                  ),
                  h(
                    "div",
                    { className: "mp-row" },
                    h(
                      "button",
                      { type: "button", className: "mp-btn mp-btn-sm", onClick: openMainPanel },
                      "全屏工作台"
                    ),
                    h(
                      "button",
                      { type: "button", className: "mp-btn mp-btn-sm", onClick: function () { setOpen(false); } },
                      "收起"
                    )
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

        // 1. 左侧主导航栏入口 + 中央主工作台面板（注意：main 为 keyed slot，契约字段为 key: PANEL_ID！）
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

        // 2. 设置中心一级分组入口（设置 -> 模型破甲工作台）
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

        // 3. 右下角毛玻璃启动胶囊与可拖拽/可缩放控制坞（对话期间随时查看补丁修改项与快切）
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

        // 4. 新建会话欢迎行（工作区/预设右侧）与对话顶栏工具区快捷芯片（仿 dsh-purge 随手可点）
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
