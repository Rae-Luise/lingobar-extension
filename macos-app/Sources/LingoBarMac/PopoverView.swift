import AppKit
import SwiftUI

struct PopoverView: View {
    @ObservedObject var state: AppState

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            // Header + Quick Controls
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text("LingoBar Mac 悬浮条")
                        .font(.headline)
                    Text("DE A2→B1 (200) · EN C1 (100)")
                        .font(.caption)
                        .foregroundColor(.secondary)
                }
                Spacer()
                Button(state.barVisible ? "隐藏浮条" : "显示浮条") {
                    state.toggleVisible()
                }
                .controlSize(.small)
            }

            HStack(spacing: 8) {
                Button(state.isPlaying ? "⏸ 暂停 (⌥P)" : "▶ 继续 (⌥P)") {
                    state.togglePlay()
                }
                .frame(maxWidth: .infinity)

                Button("🔊 重播 (⌥R)") {
                    state.replayAudio()
                }
                .frame(maxWidth: .infinity)

                Button("下一条 →") {
                    state.nextCardNow()
                }
            }
            .controlSize(.small)

            Divider()

            // Module & Mini-loop
            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    Text("学习模块")
                        .font(.subheadline.weight(.semibold))
                    Spacer()
                    Text("已掌握 \(state.masteredInCurrentModule)/\(state.totalInCurrentModule)")
                        .font(.caption.monospacedDigit())
                        .foregroundColor(.secondary)
                }

                Picker("", selection: $state.selectedModuleId) {
                    ForEach(state.modules) { mod in
                        Text(mod.label).tag(mod.id)
                    }
                }
                .labelsHidden()

                HStack {
                    Toggle("德语 10 词迷你循环（已掌握自动替补）", isOn: $state.miniLoop)
                        .font(.caption)
                    Spacer()
                    Button("重置") {
                        state.resetMastery()
                    }
                    .buttonStyle(.link)
                    .font(.caption)
                }
            }

            Divider()

            // Audio Settings (MacBook Home Advantage!)
            VStack(alignment: .leading, spacing: 6) {
                Text("有声跟读（自动选用最高清系统语音）")
                    .font(.subheadline.weight(.semibold))

                Toggle("① 出题时朗读中文提示", isOn: $state.speakPrompt)
                    .font(.caption)
                Toggle("② 揭晓时朗读德语 / 英语地道句", isOn: $state.speakTarget)
                    .font(.caption)

                HStack {
                    Text("语速")
                        .font(.caption)
                        .foregroundColor(.secondary)
                    Slider(value: $state.speechRate, in: 0.75...1.15, step: 0.05)
                    Text(String(format: "%.2fx", state.speechRate))
                        .font(.caption.monospacedDigit())
                        .frame(width: 38, alignment: .trailing)
                }

                HStack {
                    Text("DE: \(state.speech.voiceSummary(for: "de")) · EN: \(state.speech.voiceSummary(for: "en"))")
                        .font(.caption2)
                        .foregroundColor(.secondary)
                        .lineLimit(1)
                        .truncationMode(.tail)
                    Spacer()
                    Button("下载高清语音") {
                        if let url = URL(string: "x-apple.systempreferences:com.apple.Accessibility-Settings.extension") {
                            NSWorkspace.shared.open(url)
                        }
                    }
                    .buttonStyle(.link)
                    .font(.caption2)
                }
            }

            Divider()

            // Small-screen Display & Pacing
            VStack(alignment: .leading, spacing: 6) {
                Text("小屏防挡 & 节拍")
                    .font(.subheadline.weight(.semibold))

                Toggle("冷却休眠时自动隐身（小屏强烈推荐）", isOn: $state.autoHideOnRest)
                    .font(.caption)
                Toggle("在顶部菜单栏同步显示文字", isOn: $state.showInMenuBar)
                    .font(.caption)
                Toggle("极简半透明模式", isOn: $state.stealthMode)
                    .font(.caption)

                HStack {
                    Text("字号")
                        .font(.caption)
                        .foregroundColor(.secondary)
                        .frame(width: 44, alignment: .leading)
                    Slider(value: $state.fontSize, in: 14...30, step: 2)
                    Text("\(Int(state.fontSize))pt")
                        .font(.caption.monospacedDigit())
                        .frame(width: 36, alignment: .trailing)
                }

                HStack {
                    Text("抢答")
                        .font(.caption)
                        .foregroundColor(.secondary)
                        .frame(width: 44, alignment: .leading)
                    Slider(value: $state.promptSec, in: 3...10, step: 1)
                    Text("\(Int(state.promptSec))s")
                        .font(.caption.monospacedDigit())
                        .frame(width: 36, alignment: .trailing)
                }

                HStack {
                    Text("对照")
                        .font(.caption)
                        .foregroundColor(.secondary)
                        .frame(width: 44, alignment: .leading)
                    Slider(value: $state.revealSec, in: 5...20, step: 1)
                    Text("\(Int(state.revealSec))s")
                        .font(.caption.monospacedDigit())
                        .frame(width: 36, alignment: .trailing)
                }

                HStack {
                    Text("冷却")
                        .font(.caption)
                        .foregroundColor(.secondary)
                        .frame(width: 44, alignment: .leading)
                    Picker("", selection: $state.restSec) {
                        Text("3 秒（演示）").tag(3.0)
                        Text("15 秒").tag(15.0)
                        Text("45 秒").tag(45.0)
                        Text("2 分钟").tag(120.0)
                    }
                    .labelsHidden()
                    .controlSize(.small)
                }
            }

            Divider()

            HStack {
                Button("重置浮条位置") {
                    state.onResetPosition?()
                }
                .controlSize(.small)
                Spacer()
                Text("⌥R重播 · ⌥P暂停 · ⌥H显隐")
                    .font(.caption2)
                    .foregroundColor(.secondary)
                Spacer()
                Button("退出") {
                    NSApp.terminate(nil)
                }
                .controlSize(.small)
            }
        }
        .padding(14)
        .frame(width: 356)
    }
}
