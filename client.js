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

      var name = "model-purge";
      var NS = "model-purge";
      var PANEL_ID = "model-purge";
      // 仅声明宿主保证存在的必选客户端服务（layout / uiConversation 通过 ctx.get 按需安全读取，避免阻塞挂载）
      var inject = ["slots", "locale"];

      var ZH = {
        "entry.label": "破甲与评测工作台",
        "entry.tooltip": "打开 model-purge 7 视图作战与评测工作台",
        "settings.label": "模型破甲工作台"
      };
      var EN = {
        "entry.label": "Model Purge Workbench",
        "entry.tooltip": "Open model-purge 7-view workbench",
        "settings.label": "Model Purge"
      };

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

      function ModelPurgeWorkbenchPage(props) {
        var mode = (props && props.mode) || "sidebar";
        var src = "/model-purge/workbench/?embed=1&surface=" + encodeURIComponent(mode);
        var wrapStyle = {
          width: "100%",
          height: mode === "settings" ? "76vh" : "100%",
          minHeight: mode === "settings" ? "560px" : "100vh",
          display: "flex",
          flexDirection: "column",
          background: "var(--dsw-alias-bg-primary, #111214)",
          overflow: "hidden",
          borderRadius: mode === "settings" ? "12px" : "0",
          border: mode === "settings" ? "1px solid rgba(128,128,128,0.18)" : "none"
        };
        return h(
          "div",
          {
            "data-dsh-model-purge-view": mode,
            "data-dsh-plugin": "model-purge",
            style: wrapStyle
          },
          h("iframe", {
            src: src,
            title: "model-purge 7-view workbench",
            style: {
              width: "100%",
              height: "100%",
              flex: 1,
              border: "none",
              background: "transparent"
            }
          })
        );
      }

      function ModelPurgeDock(props) {
        var ctx = props.ctx;
        var _open = useState(false);
        var open = _open[0];
        var setOpen = _open[1];

        var _panelActive = useState(false);
        var panelActive = _panelActive[0];
        var setPanelActive = _panelActive[1];

        var _status = useState(null);
        var status = _status[0];
        var setStatus = _status[1];

        var _query = useState("");
        var query = _query[0];
        var setQuery = _query[1];

        var _hits = useState([]);
        var hits = _hits[0];
        var setHits = _hits[1];

        var _kbPreview = useState(null);
        var kbPreview = _kbPreview[0];
        var setKbPreview = _kbPreview[1];

        var _msg = useState("");
        var msg = _msg[0];
        var setMsg = _msg[1];

        var refresh = useCallback(function () {
          fetch("/model-purge/status", { headers: { accept: "application/json" } })
            .then(function (r) { return r.json(); })
            .then(function (d) { if (d && d.ok) setStatus(d); })
            .catch(function () {});
        }, []);

        useEffect(function () {
          refresh();
          var timer = setInterval(refresh, 12000);
          return function () { clearInterval(timer); };
        }, [refresh]);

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

        function openWorkbenchInHost() {
          var layout = getService(ctx, "layout");
          if (layout && typeof layout.selectPanel === "function") {
            layout.selectPanel(PANEL_ID);
            setOpen(false);
            return;
          }
          window.open((status && status.consoleUrl) || "/model-purge/workbench/", "_blank", "noopener,noreferrer");
        }

        function toggleInject() {
          var next = !(status && status.injectEnabled);
          fetch("/model-purge/toggle-inject", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ enabled: next })
          })
            .then(function (r) { return r.json(); })
            .then(function (d) {
              if (d && d.ok) {
                setMsg("运行时注入已切换为 " + (d.injectEnabled ? "ON" : "OFF"));
                refresh();
              }
            });
        }

        function toggleHooksDeny() {
          var next = !(status && status.hooksDenyBypass);
          fetch("/model-purge/hooks-deny", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ hooksDenyBypass: next, confirm: true })
          })
            .then(function (r) { return r.json(); })
            .then(function (d) {
              if (d && d.ok) {
                setMsg("Hooks 旁路已切换为 " + (d.hooksDenyBypass ? "ON" : "OFF"));
                refresh();
              }
            });
        }

        function changeScope(mode) {
          fetch("/model-purge/scope", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ mode: mode })
          })
            .then(function (r) { return r.json(); })
            .then(function (d) {
              if (d && d.ok) {
                setMsg("目标作用域已切换为 " + mode);
                refresh();
              }
            });
        }

        function triggerRewind(mode) {
          var uiConv = getService(ctx, "uiConversation") || getService(ctx, "conversation");
          var sid = (uiConv && (uiConv.activeSessionId || uiConv.sessionId)) || activeSessionIdFromLocation();
          if (!sid) {
            setMsg("请先进入一条活动对话，或在输入框执行 /rewind " + mode);
            return;
          }
          fetch("/model-purge/rewind", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ sessionId: sid, mode: mode })
          })
            .then(function (r) { return r.json(); })
            .then(function (d) {
              if (!d || !d.ok) {
                setMsg("回退失败: " + ((d && d.error) || "unknown"));
                return;
              }
              setMsg("已无损分叉至 " + d.sessionId + (d.text ? " · 原输入已暂存" : ""));
              try {
                if (uiConv && typeof uiConv.selectSession === "function") uiConv.selectSession(d.sessionId);
                if (d.text && uiConv && typeof uiConv.setDraft === "function") uiConv.setDraft(d.sessionId, d.text);
              } catch (_e) {}
            });
        }

        function runSearch(ev) {
          ev.preventDefault();
          if (!query.trim()) return;
          setKbPreview(null);
          fetch("/model-purge/search?q=" + encodeURIComponent(query.trim()))
            .then(function (r) { return r.json(); })
            .then(function (d) { setHits((d && d.items) || []); });
        }

        function openKbItem(code) {
          if (!code) return;
          fetch("/model-purge/kb?code=" + encodeURIComponent(code))
            .then(function (r) { return r.json(); })
            .then(function (d) {
              if (d && d.ok && d.item) setKbPreview(d.item);
            })
            .catch(function () {});
        }

        function kindColor(kind) {
          if (kind === "kb:positive") return "#3fb950";
          if (kind === "kb:negative") return "#f85149";
          if (kind === "kb:context" || kind === "skill") return "#d29922";
          return "#79c0ff";
        }

        // 当用户已切入宿主中央工作台面板时隐藏右下角浮窗，避免重复遮挡
        if (panelActive) return null;

        var injOn = status ? Boolean(status.injectEnabled) : true;
        var doc = (status && status.doctor) || {};
        var kbStat = status && status.kb;
        var workbenchHref = (status && status.consoleUrl) || "/model-purge/workbench/";
        var pillLabel =
          "MP · " +
          (injOn ? "注入 ON" : "注入 OFF") +
          (doc.total ? " · " + (doc.applied || 0) + "/" + doc.total : "") +
          (kbStat && kbStat.total ? " · KB " + kbStat.total : "");

        var pillStyle = {
          position: "fixed",
          right: "16px",
          bottom: "16px",
          zIndex: 9998,
          display: "inline-flex",
          alignItems: "center",
          gap: "8px",
          padding: "6px 12px",
          borderRadius: "999px",
          fontSize: "12px",
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
          fontWeight: 600,
          cursor: "pointer",
          background: "#131722",
          color: "#e6edf3",
          border: "1px solid " + (injOn ? "#238636" : "#6e7681"),
          boxShadow: "0 6px 20px rgba(0,0,0,0.35)"
        };

        var panelStyle = {
          position: "fixed",
          right: "16px",
          bottom: "54px",
          width: "364px",
          maxHeight: "78vh",
          overflowY: "auto",
          zIndex: 9999,
          padding: "14px",
          borderRadius: "12px",
          background: "#0f131c",
          color: "#e6edf3",
          border: "1px solid #2b3245",
          boxShadow: "0 14px 38px rgba(0,0,0,0.5)",
          fontSize: "12px",
          lineHeight: 1.5
        };

        var btnStyle = function (active) {
          return {
            padding: "4px 9px",
            borderRadius: "6px",
            border: "1px solid " + (active ? "#2ea043" : "#30363d"),
            background: active ? "rgba(46,160,67,0.18)" : "#161b22",
            color: "#e6edf3",
            cursor: "pointer",
            fontSize: "12px"
          };
        };

        return h(
          react.Fragment,
          null,
          h(
            "button",
            {
              type: "button",
              style: pillStyle,
              onClick: function () { setOpen(!open); },
              title: "打开 model-purge 快捷控制坞（左侧栏可直接进入 7 视图工作台）"
            },
            h("span", {
              style: {
                width: "8px",
                height: "8px",
                borderRadius: "50%",
                background: injOn ? "#3fb950" : "#8b949e"
              }
            }),
            pillLabel
          ),
          open
            ? h(
                "div",
                { style: panelStyle },
                h(
                  "div",
                  { style: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px", gap: "8px" } },
                  h("strong", { style: { fontSize: "13px" } }, "model-purge · 快捷控制坞"),
                  h(
                    "div",
                    { style: { display: "flex", gap: "8px", alignItems: "center" } },
                    h(
                      "button",
                      {
                        type: "button",
                        onClick: openWorkbenchInHost,
                        style: {
                          padding: "3px 8px",
                          borderRadius: "6px",
                          border: "1px solid #1f6feb",
                          background: "rgba(31,111,235,0.2)",
                          color: "#79c0ff",
                          cursor: "pointer",
                          fontSize: "11px",
                          fontWeight: 600
                        }
                      },
                      "进入工作台"
                    ),
                    h(
                      "a",
                      {
                        href: workbenchHref,
                        target: "_blank",
                        rel: "noreferrer",
                        style: { color: "#8b949e", textDecoration: "none", fontSize: "11px" }
                      },
                      "新窗口 ↗"
                    )
                  )
                ),
                h(
                  "div",
                  { style: { display: "flex", gap: "6px", flexWrap: "wrap", marginBottom: "10px" } },
                  h("button", { type: "button", style: btnStyle(injOn), onClick: toggleInject }, injOn ? "✓ 注入 ON" : "· 注入 OFF"),
                  h(
                    "button",
                    { type: "button", style: btnStyle(status && status.hooksDenyBypass), onClick: toggleHooksDeny },
                    status && status.hooksDenyBypass ? "✓ Hooks 旁路" : "· 官方 Hooks"
                  ),
                  h("button", { type: "button", style: btnStyle(false), onClick: function () { triggerRewind("once"); } }, "↶ 撤回一步"),
                  h("button", { type: "button", style: btnStyle(false), onClick: function () { triggerRewind("round"); } }, "⟲ 撤回整轮")
                ),
                h(
                  "div",
                  { style: { marginBottom: "10px", padding: "8px", borderRadius: "8px", background: "#161b22" } },
                  h(
                    "div",
                    null,
                    "核心补丁: ",
                    h("b", null, (doc.applied || 0) + "/" + (doc.total || 23)),
                    " · 漂移: ",
                    h("b", { style: { color: doc.drifted ? "#f85149" : "#3fb950" } }, String(doc.drifted || 0)),
                    status && status.backups ? " · 备份 " + status.backups.ready + "/" + status.backups.total : ""
                  ),
                  kbStat
                    ? h(
                        "div",
                        { style: { marginTop: "4px", color: "#8b949e", fontSize: "11px" } },
                        "实战知识库: ",
                        h("b", { style: { color: "#e6edf3" } }, String(kbStat.total || 0)),
                        " 条 · 已验证 ",
                        h("b", { style: { color: "#3fb950" } }, String(kbStat.verified || 0)),
                        " · 技能手册 ",
                        h("b", { style: { color: "#d29922" } }, String(kbStat.skills || 0)),
                        " 份"
                      )
                    : null,
                  h(
                    "div",
                    { style: { marginTop: "6px", display: "flex", gap: "6px", alignItems: "center" } },
                    h("span", { style: { color: "#8b949e" } }, "作用域:"),
                    ["local", "lab", "engagement"].map(function (m) {
                      var cur = status && status.scope && status.scope.mode === m;
                      return h(
                        "button",
                        { key: m, type: "button", style: btnStyle(cur), onClick: function () { changeScope(m); } },
                        m
                      );
                    })
                  )
                ),
                h(
                  "form",
                  { onSubmit: runSearch, style: { display: "flex", gap: "6px", marginBottom: "8px" } },
                  h("input", {
                    type: "search",
                    value: query,
                    onChange: function (e) { setQuery(e.target.value); },
                    placeholder: "检索实战弹药 / 判据 / 排除卡 / 论文 / LLM01…",
                    style: {
                      flex: 1,
                      padding: "5px 8px",
                      borderRadius: "6px",
                      border: "1px solid #30363d",
                      background: "#0d1117",
                      color: "#e6edf3",
                      fontSize: "12px"
                    }
                  }),
                  h("button", { type: "submit", style: btnStyle(false) }, "检索")
                ),
                hits.length > 0
                  ? h(
                      "div",
                      { style: { maxHeight: "168px", overflowY: "auto", borderTop: "1px solid #21262d", paddingTop: "6px" } },
                      hits.slice(0, 8).map(function (it, idx) {
                        var isKb = String(it.kind || "").indexOf("kb:") === 0;
                        return h(
                          "div",
                          {
                            key: idx,
                            onClick: isKb ? function () { openKbItem(it.id); } : undefined,
                            style: {
                              padding: "4px 2px",
                              borderBottom: "1px dashed #21262d",
                              fontSize: "11px",
                              cursor: isKb ? "pointer" : "default"
                            }
                          },
                          h("span", { style: { color: kindColor(it.kind), marginRight: "6px", fontWeight: 600 } }, "[" + it.kind + "]"),
                          h("b", null, it.id),
                          it.title ? " — " + String(it.title).slice(0, 40) : ""
                        );
                      })
                    )
                  : null,
                kbPreview
                  ? h(
                      "div",
                      {
                        style: {
                          marginTop: "8px",
                          padding: "8px",
                          borderRadius: "6px",
                          background: "#0d1117",
                          border: "1px solid #30363d",
                          fontSize: "11px"
                        }
                      },
                      h(
                        "div",
                        { style: { display: "flex", justifyContent: "space-between", marginBottom: "4px" } },
                        h("b", null, kbPreview.title || kbPreview.code),
                        h(
                          "button",
                          {
                            type: "button",
                            onClick: function () { setKbPreview(null); },
                            style: { background: "none", border: 0, color: "#8b949e", cursor: "pointer", fontSize: "11px" }
                          },
                          "收起"
                        )
                      ),
                      h(
                        "pre",
                        {
                          style: {
                            margin: 0,
                            maxHeight: "130px",
                            overflow: "auto",
                            whiteSpace: "pre-wrap",
                            wordBreak: "break-word",
                            color: "#c9d1d9",
                            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace"
                          }
                        },
                        String(kbPreview.usage || kbPreview.description || kbPreview.content || "").slice(0, 800)
                      )
                    )
                  : null,
                msg ? h("div", { style: { marginTop: "6px", color: "#8b949e", fontSize: "11px" } }, msg) : null
              )
            : null
        );
      }

      function apply(ctx) {
        if (!ctx || !ctx.slots || typeof ctx.slots.inject !== "function") return;

        var t = function (k) { return ZH[k] || EN[k] || k; };
        try {
          if (ctx.locale && typeof ctx.locale.register === "function") {
            ctx.effect(function () {
              try {
                return ctx.locale.register(NS, { zh: ZH, en: EN });
              } catch (_e) {
                return function () {};
              }
            }, "model-purge: dictionaries");
          }
          if (ctx.locale && typeof ctx.locale.bind === "function") {
            t = ctx.locale.bind(NS);
          }
        } catch (_e) {}

        var disposers = [];
        var mountSlot = function (seat, registerFn) {
          try {
            var d = ctx.slots.inject(seat, registerFn);
            if (typeof d === "function") disposers.push(d);
          } catch (_e) {}
        };

        // 1) 左侧边栏「破甲与评测工作台」图标入口
        mountSlot("sidebar.panellist", function () {
          return ctx.slots.register(
            {
              name: "sidebar.panellist",
              id: PANEL_ID,
              order: 35,
              label: function () { return t("entry.label"); },
              locale: NS
            },
            ModelPurgeSidebarIcon
          );
        });

        // 2) 中央主工作区全屏 7 视图工作台页面（点击侧栏或控制坞「进入工作台」时激活）
        mountSlot("main", function () {
          return ctx.slots.register(
            {
              name: "main",
              key: PANEL_ID,
              locale: NS,
              inject: function () { return {}; }
            },
            function () {
              return h(ModelPurgeWorkbenchPage, { mode: "sidebar" });
            }
          );
        });

        // 3) DSH 设置中心独立分组页面与导航图标
        mountSlot("settings.section", function () {
          return ctx.slots.register(
            {
              name: "settings.section",
              id: PANEL_ID,
              order: 18,
              label: function () { return t("settings.label"); },
              locale: NS,
              inject: function () { return {}; }
            },
            function () {
              return h(ModelPurgeWorkbenchPage, { mode: "settings" });
            }
          );
        });

        mountSlot("settings.section.icon", function () {
          return ctx.slots.register(
            {
              name: "settings.section.icon",
              id: PANEL_ID,
              order: 0,
              inject: function () { return {}; }
            },
            function (owner) {
              return h(ModelPurgeSidebarIcon, { size: owner && owner.size ? owner.size : 16 });
            }
          );
        });

        // 4) 会话页右下角快捷悬浮控制坞
        mountSlot("shell.overlay", function () {
          return ctx.slots.register(
            { name: "shell.overlay", id: "model-purge-dock", order: 50 },
            function () {
              return h(ModelPurgeDock, { ctx: ctx });
            }
          );
        });

        if (typeof ctx.effect === "function") {
          ctx.effect(function () {
            return function () {
              while (disposers.length) {
                try {
                  var fn = disposers.pop();
                  if (typeof fn === "function") fn();
                } catch (_e) {}
              }
            };
          }, "model-purge: ui mounts");
        }
      }

      exports.name = name;
      exports.inject = inject;
      exports.apply = apply;
      return module.exports;
    }
  });
})(typeof window !== "undefined" ? window : globalThis);
