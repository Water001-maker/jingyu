# 鲸语桌宠 0.23.0 打包与发布

Windows 和 macOS 共用 desktop/windows 中的业务逻辑、界面、资源清单和版本号。Mac 版打包器在 desktop/mac/runtime，前台识别与屏幕主题提取由 Swift 辅助程序完成。旧版 Swift 界面仅作维护，legacy-build.sh 不用于新版发布。

## 在 Mac 上打包

切换到要发布的提交，保证桌宠目录和 public 下的输入文件已经提交。使用 Node 22.13 或更高版本、Xcode、Python 3。首次使用可创建独立环境。

~~~bash
python3 -m venv "$HOME/.jingyu-dmg"
source "$HOME/.jingyu-dmg/bin/activate"
python -m pip install dmgbuild==2.0.0
node desktop/mac/release.mjs --build
~~~

脚本从 Git 归档构建，使用锁定依赖。通用 DMG、Apple 芯片 ZIP 和各自的 SHA-256 在 outputs/desktop-v0.23.0。默认使用本地临时签名，未做 Apple 公证。脚本会检查架构和签名，在当前芯片上启动隔离访客测试，解压 ZIP、挂载 DMG 并校验内部应用。菜单截图为 outputs/deck-macos.png。

## 使用 GitHub Actions

在仓库 Actions 中选择 Build Mac desktop pet，点 Run workflow 并指定目标分支。构建机只读仓库。完成后下载 Jingyu-macOS 和 Mac-menu 附件，检查日志与菜单截图。工作流固定收集目录名仍为 desktop-preview-1，实际应用版本由共享 package.json 决定。

## 上传

先确认 Windows 包来自同一提交，建立对应版本的 Git 标签和草稿 Release。使用 GitHub CLI 上传已验证的附件，发布前核对每项摘要。首次打开说明见[安装指南](README.md#第一次打开)。

~~~bash
gh release upload desktop-v0.23.0 outputs/desktop-v0.23.0/Jingyu-macOS-*
gh release view desktop-v0.23.0 --json assets
~~~

若选择重新构建并上传，可在已创建并拉取相应标签后执行 node desktop/mac/release.mjs --publish。脚本不会覆盖同名附件。先校验来源再发布，不要把本地画室、会话或账号文件加入安装包。
