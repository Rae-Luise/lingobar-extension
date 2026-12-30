import SwiftUI

struct DeckBundle: Codable {
    let modules: [StudyModule]
    let cards: [StudyCard]
}

struct StudyModule: Codable, Identifiable, Hashable {
    let id: String
    let lang: String
    let label: String
    let desc: String
}

struct TextSegment: Codable, Hashable {
    let text: String
    let bold: Bool
    let underline: Bool
    let gender: String?
}

struct GenderPill: Codable, Hashable {
    let article: String
    let label: String
}

struct StudyCard: Codable, Identifiable, Hashable {
    let id: String
    let lang: String
    let module: String
    let tag: String
    let prompt: String
    let b1: String?
    let cloze: String?
    let segments: [TextSegment]
    let pills: [GenderPill]
    let targetPlain: String
    let skeleton: String
    let note: String
}

enum StudyPhase: String {
    case prompt
    case reveal
    case rest
}

enum GenderPalette {
    static func foreground(for article: String?) -> Color {
        switch article?.lowercased() {
        case "der": return Color(red: 0.38, green: 0.65, blue: 0.98)
        case "die": return Color(red: 0.97, green: 0.44, blue: 0.44)
        case "das": return Color(red: 0.29, green: 0.87, blue: 0.50)
        default: return .primary
        }
    }

    static func background(for article: String?) -> Color {
        foreground(for: article).opacity(0.16)
    }

    static func border(for article: String?) -> Color {
        foreground(for: article).opacity(0.45)
    }
}
