import SwiftUI

struct FloatingBarView: View {
    @ObservedObject var state: AppState

    private var barWidth: CGFloat {
        // Compact for 13"/14" MacBook screens while breathing cleanly for larger fonts
        min(max(520, CGFloat(state.fontSize) * 30), 740)
    }

    var body: some View {
        Group {
            if let card = state.currentCard {
                VStack(alignment: .leading, spacing: 6) {
                    headerRow(card: card)
                    mainContent(card: card)
                    subContent(card: card)
                }
                .padding(.horizontal, 15)
                .padding(.vertical, state.stealthMode ? 9 : 12)
                .frame(width: barWidth, alignment: .leading)
                .background(
                    RoundedRectangle(cornerRadius: 14, style: .continuous)
                        .fill(Color(red: 0.09, green: 0.09, blue: 0.11).opacity(state.stealthMode ? 0.76 : 0.92))
                )
                .overlay(
                    RoundedRectangle(cornerRadius: 14, style: .continuous)
                        .stroke(Color.white.opacity(state.isHovered ? 0.28 : 0.14), lineWidth: 1)
                )
                .shadow(color: Color.black.opacity(0.32), radius: 14, x: 0, y: 6)
                .opacity(state.phase == .rest ? 0.55 : 1.0)
                .onHover { hovering in
                    state.isHovered = hovering
                }
            }
        }
        .padding(8)
        .fixedSize()
    }

    private func headerRow(card: StudyCard) -> some View {
        HStack(spacing: 6) {
            Text("⋮⋮")
                .font(.system(size: 11, weight: .bold))
                .foregroundColor(Color.white.opacity(0.4))

            Text(card.tag)
                .font(.system(size: 11, weight: .semibold))
                .foregroundColor(Color.white.opacity(0.92))
                .padding(.horizontal, 6)
                .padding(.vertical, 2)
                .background(Color.white.opacity(0.12))
                .cornerRadius(5)

            Text(phaseText)
                .font(.system(size: 11))
                .foregroundColor(Color.white.opacity(0.65))

            if state.isHovered {
                Text("悬停已暂停")
                    .font(.system(size: 11, weight: .semibold))
                    .foregroundColor(Color(red: 0.58, green: 0.77, blue: 0.99))
                    .padding(.horizontal, 6)
                    .padding(.vertical, 1)
                    .background(Color.blue.opacity(0.24))
                    .cornerRadius(5)
            }

            Spacer(minLength: 8)

            Text(state.counterText)
                .font(.system(size: 11, design: .monospaced))
                .foregroundColor(Color.white.opacity(0.55))

            Group {
                miniBtn("🔊", help: "重播发音 (⌥R)") { state.replayAudio() }
                miniBtn("A-", help: "缩小字号") { state.decreaseFont() }
                miniBtn("A+", help: "放大字号") { state.increaseFont() }
                miniBtn("✓", help: "已掌握，换新词") { state.markCurrentMastered() }
                miniBtn("→", help: "下一条") { state.nextCardNow() }
                miniBtn("⚙", help: "打开设置 (⌥,)") { state.onOpenSettings?() }
                miniBtn("×", help: "隐藏 (⌥H)") { state.toggleVisible() }
            }
        }
    }

    private var phaseText: String {
        switch state.phase {
        case .prompt: return "① 开口抢答"
        case .reveal: return "② 揭晓对照"
        case .rest: return "③ 冷却休眠"
        }
    }

    @ViewBuilder
    private func mainContent(card: StudyCard) -> some View {
        let size = CGFloat(state.stealthMode ? state.fontSize * 0.9 : state.fontSize)

        switch state.phase {
        case .prompt:
            if state.shouldShowClozeInPrompt, let cloze = card.cloze {
                Text(cloze)
                    .font(.system(size: size, weight: .medium))
                    .foregroundColor(.white)
                    .fixedSize(horizontal: false, vertical: true)
            } else {
                Text("“\(card.prompt)”")
                    .font(.system(size: size, weight: .medium))
                    .foregroundColor(.white)
                    .fixedSize(horizontal: false, vertical: true)
            }

        case .reveal:
            VStack(alignment: .leading, spacing: 6) {
                richSentenceText(segments: card.segments, fontSize: size)
                    .lineSpacing(4)
                    .fixedSize(horizontal: false, vertical: true)

                if !card.pills.isEmpty {
                    HStack(spacing: 8) {
                        ForEach(card.pills, id: \.self) { pill in
                            Text(pill.label)
                                .font(.system(size: max(12, size * 0.72), weight: .semibold))
                                .foregroundColor(GenderPalette.foreground(for: pill.article))
                                .padding(.horizontal, 9)
                                .padding(.vertical, 2)
                                .background(GenderPalette.background(for: pill.article))
                                .overlay(
                                    Capsule()
                                        .stroke(GenderPalette.border(for: pill.article), lineWidth: 1)
                                )
                                .clipShape(Capsule())
                        }
                    }
                }
            }

        case .rest:
            Text(card.skeleton)
                .font(.system(size: max(13, size * 0.8), weight: .regular))
                .foregroundColor(Color.white.opacity(0.62))
                .fixedSize(horizontal: false, vertical: true)
        }
    }

    private func subContent(card: StudyCard) -> some View {
        let subSize = max(11.5, CGFloat(state.fontSize) * 0.65)
        let text: String
        switch state.phase {
        case .prompt:
            if card.lang == "en" {
                text = card.b1 != nil ? "B1：\(card.b1!)  →  张嘴换成地道口语" : "张嘴用自然英语说一遍…"
            } else if state.shouldShowClozeInPrompt {
                text = "提示：\(card.prompt)（补全词与格）"
            } else if let cloze = card.cloze {
                text = "骨架提示：\(cloze)"
            } else {
                text = "张嘴组织德语句子与词性…"
            }
        case .reveal:
            text = card.note.isEmpty ? card.skeleton : "\(card.skeleton) · \(card.note)"
        case .rest:
            text = "按住顶部可自由拖动 · ⌥R 重播发音 · ⌥H 隐藏"
        }

        return Text(text)
            .font(.system(size: subSize))
            .foregroundColor(Color.white.opacity(0.62))
            .fixedSize(horizontal: false, vertical: true)
    }

    private func richSentenceText(segments: [TextSegment], fontSize: CGFloat) -> Text {
        segments.reduce(Text("")) { partial, seg in
            var piece = Text(seg.text)
                .font(.system(size: fontSize, weight: (seg.bold || seg.gender != nil) ? .bold : .medium))
            if seg.underline {
                piece = piece.underline(true, color: seg.gender != nil ? GenderPalette.foreground(for: seg.gender) : .white)
            }
            if let gender = seg.gender {
                piece = piece.foregroundColor(GenderPalette.foreground(for: gender))
            } else {
                piece = piece.foregroundColor(.white)
            }
            return partial + piece
        }
    }

    private func miniBtn(_ title: String, help: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title)
                .font(.system(size: 11, weight: .medium))
                .foregroundColor(Color.white.opacity(0.85))
                .padding(.horizontal, 6)
                .padding(.vertical, 2)
                .background(Color.white.opacity(0.08))
                .overlay(
                    RoundedRectangle(cornerRadius: 5)
                        .stroke(Color.white.opacity(0.18), lineWidth: 0.8)
                )
                .cornerRadius(5)
        }
        .buttonStyle(.plain)
        .help(help)
    }
}
