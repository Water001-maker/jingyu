# 在 Mac 上给现有预览版补包

本次把 **Mac 0.12.0（通用 DMG 和 Apple 芯片 ZIP，macOS 13+）** 上传到 [desktop-preview-1](https://github.com/Water001-maker/jingyu/releases/tag/desktop-preview-1)。整个构建在自己的 Mac 上完成，不占 GitHub Actions 额度。保留现有 Windows 包、离线文档和校验文件。

## 第一次准备

1. 安装支持 Swift 6 的 Xcode（16 或更新版本），打开一次，完成组件安装。终端运行 `xcrun swiftc --version` 确认显示 Swift 6。
2. 准备 Node.js 22.13+、npm、Git、GitHub CLI 和 uv（或已安装的 dmgbuild 2.0.0）。已经安装 Homebrew 的 Mac 可以用下面的命令装缺少的工具。
3. 用有 `Water001-maker/jingyu` 写权限的账号登录。若已经登录，跳过登录步骤。

```bash
brew install node@22 gh uv
export PATH="$(brew --prefix node@22)/bin:$PATH"
node -v
gh auth login --hostname github.com --git-protocol https --web
gh auth status
```

如果 Mac 还没有仓库，在准备放项目的文件夹里执行下面两行。已有仓库就直接在项目根目录打开终端。

```bash
gh repo clone Water001-maker/jingyu
cd jingyu
```

## 一次打包并上传

在 **main** 分支执行。若当前在其他分支，先保存手上的改动并切回 main。脚本位于 main，旧发布标签里没有这个脚本。

```bash
git pull --ff-only origin main &&
node desktop/mac/release.mjs --upload
```

脚本会检查仓库写权限、发布页和 GitHub main 最新提交。请先提交 Mac 源码改动并同步到 main。打包从当前提交提取文件，将提交号写入应用的 `JingyuRevision`，在临时目录安装 sharp，无需安装网站依赖。旧版下载标签仅用于定位发布页。

上传前会挂载通用 DMG、解压 ZIP，核对版本、架构和签名。两种格式和各自的校验文件全部通过 GitHub 摘要核对后，才会更新原发布页的下载链接和源码出处。不会移动旧标签或覆盖旧附件。

| 只想完成其中一步 | 在仓库根目录运行 |
| --- | --- |
| 只读检查 main 同步和 GitHub 发布状态 | `node desktop/mac/release.mjs --check` |
| 本地构建、解压验证，不上传 | `node desktop/mac/release.mjs --build` |
| 构建并上传，或从附件上传中断处继续 | `node desktop/mac/release.mjs --upload` |

## 怎么确认成功

打开[发布页](https://github.com/Water001-maker/jingyu/releases/tag/desktop-preview-1)，展开 Assets。保留旧附件，确认下面两个包和对应的校验文件都已上传。相同文件也在本机 `outputs/desktop-preview-1/`。

- `Jingyu-macOS-universal-0.12.0.dmg` 及同名 `.sha256`
- `Jingyu-macOS-arm64-0.12.0.zip`
- `Jingyu-macOS-arm64-0.12.0.zip.sha256`

如需复查下载到 Mac 的包，在一个空目录运行以下命令。确认控制台显示 `OK`，再打开解压出的桌宠，检查菜单栏海浪、拖动和「快速开始 → 沙滩接球」，退出游戏后看伙伴是否回到原位。

```bash
gh release download desktop-preview-1 -R Water001-maker/jingyu -p 'Jingyu-macOS-arm64-0.12.0.zip*'
shasum -a 256 -c Jingyu-macOS-arm64-0.12.0.zip.sha256 &&
ditto -x -k Jingyu-macOS-arm64-0.12.0.zip unpacked &&
codesign --verify --deep --strict "unpacked/鲸语桌宠.app"
```

## 签名与异常处理

- **签名**　沿用 `JINGYU_SIGN_IDENTITY` 或本仓库 `jingyu.macSigningIdentity` 设置。都没配置时用临时签名。本次流程不做 Apple 公证，其他 Mac 打开下载包可能受系统限制。面向公众分发前应另行完成 Developer ID 签名与公证。
- **上传中断**　保留本地输出，重新运行 `--upload`。已有 Mac 包和本地校验值相同时，脚本只补缺少的附件或说明。如果同名文件内容不同，请先核对来源，不要删除旧包。
- **仓库或发布页找不到**　检查 `gh auth status` 和 `git remote -v`，确认已经拉取最新的 main。
- **想测试最新改动**　按 [Mac 使用说明的本地构建章节](README.md#本地构建) 运行完整的图形测试。补包脚本做的是文件与签名验证，不会自动启动桌宠或跑图形测试。
