# 在 Mac 上给现有预览版补包

本次把 **Mac 0.11.0（Apple 芯片，macOS 13+）** 上传到 [desktop-preview-1](https://github.com/Water001-maker/jingyu/releases/tag/desktop-preview-1)。整个构建在自己的 Mac 上完成，不占 GitHub Actions 额度。保留现有 Windows 包、离线文档和校验文件。

## 第一次准备

1. 安装支持 Swift 6 的 Xcode（16 或更新版本），打开一次，完成组件安装。终端运行 `xcrun swiftc --version` 确认显示 Swift 6。
2. 准备 Node.js 22.13+、npm、Git 和 GitHub CLI。已经安装 Homebrew 的 Mac 可以用下面的命令装缺少的工具。
3. 用有 `Water001-maker/jingyu` 写权限的账号登录。若已经登录，跳过登录步骤。

```bash
brew install node@22 gh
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
git fetch origin --tags &&
node desktop/mac/release.mjs --upload
```

脚本会检查发布页、标签和写权限，从和 Windows 包相同的提交 `95af92a` 提取构建所需文件，在临时目录安装图标依赖 sharp，再调用原版 Swift 构建脚本。无需安装整个网站的依赖，也不会部署网站。尚未提交的本机改动不会进入这个包。

上传前会重新解压 ZIP，检查应用标识、版本、arm64 架构、可执行权限、签名和图像。上传后核对 GitHub 返回的两份 SHA-256，更新预览版标题和 Mac 待补说明。不会新建 Release、移动标签或覆盖已有附件。

| 只想完成其中一步 | 在仓库根目录运行 |
| --- | --- |
| 只读检查本地标签和 GitHub 发布状态 | `node desktop/mac/release.mjs --check` |
| 本地构建、解压验证，不上传 | `node desktop/mac/release.mjs --build` |
| 构建并上传，或从附件上传中断处继续 | `node desktop/mac/release.mjs --upload` |

## 怎么确认成功

打开[发布页](https://github.com/Water001-maker/jingyu/releases/tag/desktop-preview-1)，展开 Assets。原来三份附件都应保留，再加上这两份。相同文件也在本机 `outputs/desktop-preview-1/`。

- `Jingyu-macOS-arm64-0.11.0.zip`
- `Jingyu-macOS-arm64-0.11.0.zip.sha256`

如需复查下载到 Mac 的包，在一个空目录运行以下命令。确认控制台显示 `OK`，再打开解压出的桌宠，检查菜单栏海浪、拖动和「快速开始 → 沙滩接球」，退出游戏后看伙伴是否回到原位。

```bash
gh release download desktop-preview-1 -R Water001-maker/jingyu -p 'Jingyu-macOS-arm64-0.11.0.zip*'
shasum -a 256 -c Jingyu-macOS-arm64-0.11.0.zip.sha256 &&
ditto -x -k Jingyu-macOS-arm64-0.11.0.zip unpacked &&
codesign --verify --deep --strict "unpacked/鲸语桌宠.app"
```

## 签名与异常处理

- **签名**　沿用 `JINGYU_SIGN_IDENTITY` 或本仓库 `jingyu.macSigningIdentity` 设置。都没配置时用临时签名。本次流程不做 Apple 公证，其他 Mac 打开下载包可能受系统限制。面向公众分发前应另行完成 Developer ID 签名与公证。
- **上传中断**　保留本地输出，重新运行 `--upload`。已有 Mac 包和本地校验值相同时，脚本只补缺少的附件或说明。如果同名文件内容不同，请先核对来源，不要删除旧包。
- **仓库或标签找不到**　检查 `gh auth status` 和 `git remote -v`，执行 `git fetch origin --tags`。本次脚本只给上述标签补包。新版本请使用新标签和对应的源码。
- **想测试最新改动**　按 [Mac 使用说明的本地构建章节](README.md#本地构建) 运行完整的图形测试。补包脚本做的是文件与签名验证，不会自动启动桌宠或跑图形测试。
