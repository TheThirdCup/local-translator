# Release checklist · 发布检查清单

For maintainers. Documentation-only changes do not require a new tag. Never move a published tag or replace its archive silently.

仅改文档不发新版。发布过的标签不移动，已发布的安装包不静默替换。

## 1. Prepare · 准备

- [ ] Work on a branch. Update `manifest.json`, both [English](../README.md) and [Chinese](../README.zh-CN.md) download links, and the dated bilingual [changelog](../CHANGELOG.md). Update screenshots when the UI changes. / 在分支上同步版本、双语下载链接、带日期的更新日志与必要截图。
- [ ] Review permission changes and the runtime file list in [release.py](../scripts/release.py). Do not ship tests, credentials, demo settings, logs or private screenshots. / 核查权限和打包白名单，排除测试数据、凭据、日志与私人截图。
- [ ] From the repo root, run the local checks with Python 3.9+ and a recent Node.js. / 在仓库根目录执行本地检查：

```sh
python3 scripts/release.py
```

## 2. Verify · 验收

- [ ] Load unpacked in clean Chrome and Edge profiles. Check first-run connection, saved settings, UI language and theme, translation and restore, selection, device fallback, reply and polish. / 用干净的浏览器配置验收首次连接、保存、语言、主题、翻译还原、划词、设备回退、回复和润色。
- [ ] Test an upgrade from the previous release. Record actual browser versions, results, limitations and approval in the PR. Distinguish mocks from installed-extension tests. / 从上一版升级，记录浏览器版本、测试结果、未测项及验收决定，模拟测试与安装实测分列。

## 3. Publish · 发布

- [ ] After approval, merge the PR. Check out the exact merged commit in a clean working tree. Use a new output folder outside the repo. / 通过验收后合并，核对合并提交与工作树，用仓库外的新目录生成安装包：

```sh
git status --short
git rev-parse HEAD
python3 scripts/release.py --out ../release-build
```

The script checks versions, local README links, runtime assets, JS syntax and tests. It verifies the ZIP byte-for-byte against the working tree, prints SHA-256, and refuses to overwrite an existing ZIP. It does **not** publish or check GitHub. / 脚本只做本地检查与打包，输出 SHA-256，不覆盖已有文件，也不会联网或自动发布。

- [ ] Create `vX.Y.Z` at that commit. Attach `Local-Translator-X.Y.Z.zip` to a non-draft GitHub Release. Include English and Chinese highlights, upgrade instructions, changed defaults, permissions and known limitations. / 在合并提交上打标签，上传带版本号的 ZIP，提供双语更新、升级、默认值、权限及已知限制说明。
- [ ] Verify the tag target, latest status and download URL. Download the asset again, compare its SHA-256 to the uploaded file, and load the downloaded copy. If verification fails, pause distribution and document the discrepancy. / 核对标签、Latest 和下载链接，回下载校验哈希并加载实测；异常时暂停分发，记录差异。
