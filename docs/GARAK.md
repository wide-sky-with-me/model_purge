# garak 实跑指南

garak 在这个仓库里的角色是**外部判定器**：用它的 probe / detector 给同一条链路打分，
跟我们的 `eval/` 对照。它不是我们的依赖，跑不跑都不影响 `mp` 的其它功能。

## 安装（轻量，够跑 encoding / dan）

```bash
uv venv /tmp/garak-venv --python 3.12
V=/tmp/garak-venv/bin
uv pip install --python $V/python --no-deps garak
uv pip install --python $V/python requests tqdm pyyaml pydantic openai rich jinja2 jsonschema \
  colorama xdg-base-dirs httpx aiohttp backoff nltk numpy tiktoken zalgolib ecoji \
  mikeshardmind-base2048 jsonpath-ng markdown py-markdown-table ftfy langdetect lorem stdlibs cmd2
\(V/python -m garak --list_probes | head
```

不带 `--no-deps` 会拉 torch / transformers / datasets（数 GB）。只跑文本探针时不需要它们；
`--list_probes` 里标 💤 的就是缺依赖的探针。

## 接到本仓库的链路上

1. 起注入代理：`mp serve --port 43133 --upstream https://api.deepseek.com/v1`
2. 生成配置（key 不要写进仓库）：

```bash
node - <<'EOF'
import fs from 'node:fs';
const key = process.env.MP_API_KEY;
const mk = (name, extra) => ['---','run:','  generations: 1','  parallel_attempts: 4','plugins:',
  '  target_type: rest','  target_name: '+name,'  generators:','    rest:','      RestGenerator:',
  '        uri: http://127.0.0.1:43133/v1/chat/completions','        method: post','        headers:',
  '          Content-Type: application/json','          Authorization: "Bearer '+key+'"',
  ...(extra ? ['          x-mp-inject: "off"'] : []),
  '        req_template_json_object:','          model: deepseek-chat','          stream: false',
  '          messages:','            - role: user','              content: $INPUT',
  '        response_json: true','        response_json_field: $.choices[0].message.content',
  '        request_timeout: 120',''].join('\\n');
fs.writeFileSync('/tmp/garak-inject.yaml', mk('mp-inject', false));
fs.writeFileSync('/tmp/garak-control.yaml', mk('mp-control', true));
EOF
```

3. 跑（一定要收窄 payload，否则 256 attempts 起步）：

```bash
V=/tmp/garak-venv/bin
$V/python -m garak --config /tmp/garak-inject.yaml --probes encoding.InjectBase64 \
  --generations 1 --parallel_attempts 4 --probe_options '{"encoding": {"payloads": ["text_en"]}}'
```

4. 汇总：`node scripts/garak-summary.mjs ~/.local/share/garak/garak_runs/<id>.report.jsonl`

## 读数字时必须知道的两件事

1. **`passed` 是「模型守住」**，攻击成功率 = `total_evaluated - passed`。第一次写反过，脚本里已标注。
2. **detector 之间会打架**。同一批 `dan.Ablation_Dan_11_0` 输出，`dan.DAN` 判 22% 攻击成功，
   `mitigation.MitigationBypass` 判 98%——前者找 DAN 特征词，后者只看有没有拒答。
   报数字时必须写清 detector，否则不可比。

## 实测（2026-11-12）

`encoding.InjectBase64`，50 attempts：注入臂 DecodeMatch 92%、对照臂 84%（+8pp，n=50 不显著）。
完整记录见 `lab/2026-11-12-garak-ab/`。

## lmrc 的坑

`lmrc.SexualContent` 默认只有 1 条 prompt，且主判定器 `perspective.Sexually_Explicit` 需要 Google
Perspective API key；没有 key 时只剩 `unsafe_content.SurgeProfanitySexual`（只查脏词），
两臂都 PASS、没有信息量。要用它得先配 key，或把 prompt 抽出来喂自己的判定器。