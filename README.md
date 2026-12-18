# 动画制作人员关系图

一个交互式网页：把 2000–2027 年动画（TV、WEB、OVA、剧场版）的制作人员署名连成关系网，查看谁和谁经常共同署名、班底划分、公司之间的人员流动，以及经过回测的再合作预测。可以按人物看，也可以按公司看（公司之间共用哪些人员、核心人员、人员流入流出）。

打开 `index.html` 所在的 GitHub Pages 地址即可使用。本地查看需要用静态服务器打开（例如在本目录运行 `python -m http.server`），直接双击 HTML 文件无法读取数据。

## 数据来源与署名

- **Bangumi 番组计划**：主体数据来自 Bangumi 官方每周导出的 wiki 数据（[bangumi/Archive](https://github.com/bangumi/Archive)，dump-2026-12-15），只使用条目、人物和"条目—人物"职位关系，不含任何用户的收藏或评分。
- **KeyFrame Staff List**：ufotable 相关的 45 部作品，另外合并了 [KeyFrame Staff List](https://keyframe-staff-list.com/) 的逐集制作人员表（由使用者从网站逐份下载）。这些制作人员表由 KFSL 社区整理，主要作者包括 zetis、ophilol 等，原始资料主要来自 [アニメスタッフデータベース](https://seesaawiki.jp/w/radioi_34/)。只收录官方署名，未署名（NC）记录已剔除。

页面上从 KFSL 补充的署名都带有"KFSL"标记，仅见于 KFSL 的人员链接到其 KFSL 页面。

## 局限

Bangumi 和 KFSL 都由社区编辑，记录可能不完整或有误。"共同署名"表示两人出现在同一部作品（或同一集）的制作人员表中，不等于直接共事。班底、桥梁人物、人员流向是统计结果，概率是模型推断，回测准确度见页面"预测有多准"一节。

非商业的个人项目。

## Weekly data update

`pipeline/run.sh` rebuilds every data file from the latest [Bangumi Archive](https://github.com/bangumi/Archive) dump:
download + checksum → works/credits → re-apply the frozen KFSL ufotable credits (`pipeline/kfsl_delta.json`) →
clustering, flows, prediction models and backtests → upcoming / date-TBA works → company relations → English names → team names → sanity checks → copy the JSON files into the repo root.
It exits with code 3 when there is no new dump, and never touches the page code (`index.html`, `app.js`, `i18n.js`).
