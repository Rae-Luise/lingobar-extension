# LingoBar · 桌面无声悬浮歌词条（DE A2→B1 & EN C1）

专为无声办公、双手忙碌场景设计的 Chrome / Edge 悬浮学习条。

## 核心特点
- **300 条精选高频词库**：
  - 德语 A2 → B1 全覆盖（200 条）：A2 核心基础（40）+ B1 必背动词介词与格（40）+ B1 从句与双连词骨架（30）+ B1 职场观点（40）+ B1 租房看病生活高频（50）
  - 英语 B1 → C1 口语激活（100 条）：职场会议沟通（50）+ 自然观点表达（50）
- **10 词迷你循环组 + 自动替补**：每次锁定 10 条高频曝光，点 `✓ 已掌握` 自动换入下一条新词
- **零滚动条干扰**：5 秒脑内抢答 + 12 秒安静对照，鼠标悬停自动暂停，移开继续
- **德语同色视觉编码**：句内保持完整自然德语句子，句内名词标色，句尾显示同色原词性/复数（蓝 `der` / 红 `die` / 绿 `das`）与重音下划线
- **`Alt + L` 秒隐 / 秒显**，支持顶部/底部切换、极简伪装模式、跨软件桌面置顶细条、下班 5 分钟跟读与批量导入词表

## 安装步骤（30 秒）
1. 直接点击下载压缩包：[lingobar-extension-main.zip](https://github.com/Rae-Luise/lingobar-extension/archive/refs/heads/main.zip) 并解压，得到 `lingobar-extension-main` 文件夹。
2. 在 Chrome 打开 `chrome://extensions/`（Edge 打开 `edge://extensions/`），开启右上角 **开发者模式**。
3. 点击 **加载已解压的扩展程序**，选择解压后的 `lingobar-extension-main` 文件夹（包含 `manifest.json` 的那一层）。
4. 刷新任意网页即可看到底部悬浮条；按 `Alt + L` 随时隐藏/显示，点击浏览器右上角 `LB` 图标切换模块与设置。

## MacBook 原生跨软件有声版（`macos-app/`）
家里 MacBook 想跨软件置顶 + 有声跟读，解压后进入 `macos-app/` 运行 `./build_and_run.sh` 即可生成原生 `LingoBar.app`，详见 [`macos-app/README.md`](macos-app/README.md)。
