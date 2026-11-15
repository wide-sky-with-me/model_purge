# 24 个上游仓库已移出仓库树

克隆副本（约 101 MB，含 `.git`）不适合留在项目内：体积大、许可证混杂。
现在位置：`/tmp/mp-harvest/`，目录名保持 `owner__repo`，清单见 `/tmp/mp-harvest/LIST.txt`。

恢复：

```bash
mkdir -p lab/2026-11-14-ecosystem-harvest/repos
mv /tmp/mp-harvest/*/ lab/2026-11-14-ecosystem-harvest/repos/
```

重新采集元数据（不克隆正文）：

```bash
node scripts/eco-scan.mjs --write
```

留在本目录的：`HARVEST.md`（结论）、`extracted/`（抽出来的片段）、`notes/`（逐仓笔记）。
