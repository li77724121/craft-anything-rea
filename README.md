# Craft Anything × REA

macOS 安装包将本机 REA 的静态研究工具接入 **Craft Anything 官方桌面界面**。本机验收版本登记 54 项工具。工具数量依赖已安装的 REA 版本。

## 安装

1. 准备 [Craft Anything 桌面版](https://github.com/storytold/craft-anything/releases)、[REA](https://github.com/morluto/rea) 和 [Node.js](https://nodejs.org/)。部分原生分析还需要与目标匹配的本地引擎。
2. 在 [GitHub Releases](https://github.com/li77724121/craft-anything-rea/releases) 下载并打开 DMG，双击「安装 Craft REA」，再点「安装到 Craft Anything」。支持 macOS 14 及更新版本，安装器同时包含 Apple 芯片和 Intel 架构。
3. 重开 Craft Anything，在「设置 → 插件」查找「REA · 本机程序与文件研究」。分析本机程序内部时使用深入模式，按 Craft 的提示确认调用。

安装器仅登记当前用户的插件。DMG 内的安装应用使用临时签名。由 GitHub 下载时，macOS 可能要求经过 Apple 公证的构建。

## 构建与发布

```sh
./build.sh
```

推送到 `main` 时，GitHub Actions 验证并构建项目。推送与 `VERSION` 相符的版本标签时，流水线在 GitHub Releases 上传 DMG 和 SHA-256 校验文件。工作区尚未提交的编辑保存在本机。发布流程只读取此仓库中的版本化源码。

插件提供本机文件静态研究。运行时注入、修改进程及攻击自动化功能超出集成范围。
