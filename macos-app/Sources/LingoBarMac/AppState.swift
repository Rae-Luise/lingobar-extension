import Combine
import Foundation
import SwiftUI

@MainActor
final class AppState: ObservableObject {
    @Published var modules: [StudyModule] = []
    @Published var allCards: [StudyCard] = []

    @Published var selectedModuleId: String {
        didSet {
            defaults.set(selectedModuleId, forKey: Keys.moduleId)
            cardIndex = 0
            roundCount = 0
            enterPhase(.prompt, speak: isPlaying)
        }
    }
    @Published var miniLoop: Bool {
        didSet { defaults.set(miniLoop, forKey: Keys.miniLoop); cardIndex = 0 }
    }
    @Published var promptSec: Double {
        didSet { defaults.set(promptSec, forKey: Keys.promptSec) }
    }
    @Published var revealSec: Double {
        didSet { defaults.set(revealSec, forKey: Keys.revealSec) }
    }
    @Published var restSec: Double {
        didSet { defaults.set(restSec, forKey: Keys.restSec) }
    }
    @Published var fontSize: Double {
        didSet { defaults.set(fontSize, forKey: Keys.fontSize) }
    }
    @Published var speakPrompt: Bool {
        didSet { defaults.set(speakPrompt, forKey: Keys.speakPrompt) }
    }
    @Published var speakTarget: Bool {
        didSet { defaults.set(speakTarget, forKey: Keys.speakTarget) }
    }
    @Published var speechRate: Double {
        didSet { defaults.set(speechRate, forKey: Keys.speechRate) }
    }
    @Published var autoHideOnRest: Bool {
        didSet { defaults.set(autoHideOnRest, forKey: Keys.autoHideOnRest) }
    }
    @Published var showInMenuBar: Bool {
        didSet { defaults.set(showInMenuBar, forKey: Keys.showInMenuBar) }
    }
    @Published var stealthMode: Bool {
        didSet { defaults.set(stealthMode, forKey: Keys.stealthMode) }
    }
    @Published var barVisible: Bool {
        didSet { defaults.set(barVisible, forKey: Keys.barVisible) }
    }
    @Published var isPlaying: Bool = true
    @Published var isHovered: Bool = false

    @Published var phase: StudyPhase = .prompt
    @Published var cardIndex: Int = 0
    @Published var roundCount: Int = 0
    @Published var masteredIds: Set<String> {
        didSet { defaults.set(Array(masteredIds), forKey: Keys.masteredIds) }
    }

    let speech = SpeechManager()
    let miniLoopSize = 10

    var onResetPosition: (() -> Void)?
    var onOpenSettings: (() -> Void)?

    private let defaults = UserDefaults.standard
    private var timer: Timer?
    private var phaseElapsed: TimeInterval = 0
    private var lastTick = Date()

    private enum Keys {
        static let moduleId = "lb_moduleId"
        static let miniLoop = "lb_miniLoop"
        static let promptSec = "lb_promptSec"
        static let revealSec = "lb_revealSec"
        static let restSec = "lb_restSec"
        static let fontSize = "lb_fontSize"
        static let speakPrompt = "lb_speakPrompt"
        static let speakTarget = "lb_speakTarget"
        static let speechRate = "lb_speechRate"
        static let autoHideOnRest = "lb_autoHideOnRest_v2"
        static let showInMenuBar = "lb_showInMenuBar"
        static let stealthMode = "lb_stealthMode"
        static let barVisible = "lb_barVisible"
        static let masteredIds = "lb_masteredIds"
    }

    init() {
        selectedModuleId = defaults.string(forKey: Keys.moduleId) ?? "de-all"
        miniLoop = defaults.object(forKey: Keys.miniLoop) as? Bool ?? true
        promptSec = defaults.object(forKey: Keys.promptSec) as? Double ?? 5.0
        revealSec = defaults.object(forKey: Keys.revealSec) as? Double ?? 12.0
        restSec = defaults.object(forKey: Keys.restSec) as? Double ?? 15.0
        fontSize = defaults.object(forKey: Keys.fontSize) as? Double ?? 19.0
        speakPrompt = defaults.object(forKey: Keys.speakPrompt) as? Bool ?? true
        speakTarget = defaults.object(forKey: Keys.speakTarget) as? Bool ?? true
        speechRate = defaults.object(forKey: Keys.speechRate) as? Double ?? 0.92
        autoHideOnRest = defaults.object(forKey: Keys.autoHideOnRest) as? Bool ?? false
        showInMenuBar = defaults.object(forKey: Keys.showInMenuBar) as? Bool ?? false
        stealthMode = defaults.object(forKey: Keys.stealthMode) as? Bool ?? false
        barVisible = defaults.object(forKey: Keys.barVisible) as? Bool ?? true
        masteredIds = Set(defaults.stringArray(forKey: Keys.masteredIds) ?? [])

        loadDeck()
        startScheduler()
        enterPhase(.prompt, speak: false)
    }

    private func loadDeck() {
        let url = Bundle.main.url(forResource: "cards", withExtension: "json")
            ?? Bundle.module.url(forResource: "cards", withExtension: "json")
        guard let fileURL = url,
              let data = try? Data(contentsOf: fileURL),
              let decoded = try? JSONDecoder().decode(DeckBundle.self, from: data) else {
            return
        }
        modules = decoded.modules
        allCards = decoded.cards
    }

    func cardsInModule(_ moduleId: String) -> [StudyCard] {
        allCards.filter { c in
            if moduleId == "mix" { return true }
            if moduleId == "de-all" { return c.lang == "de" }
            if moduleId == "en-all" { return c.lang == "en" }
            return c.module == moduleId
        }
    }

    var activeDeck: [StudyCard] {
        let inMod = cardsInModule(selectedModuleId)
        let unmastered = inMod.filter { !masteredIds.contains($0.id) }
        var list = unmastered.isEmpty ? inMod : unmastered
        if selectedModuleId.hasPrefix("de") && miniLoop && list.count > miniLoopSize {
            list = Array(list.prefix(miniLoopSize))
        }
        return list
    }

    var currentCard: StudyCard? {
        let deck = activeDeck
        guard !deck.isEmpty else { return nil }
        return deck[cardIndex % deck.count]
    }

    var totalInCurrentModule: Int {
        cardsInModule(selectedModuleId).count
    }

    var masteredInCurrentModule: Int {
        cardsInModule(selectedModuleId).filter { masteredIds.contains($0.id) }.count
    }

    var counterText: String {
        let deck = activeDeck
        guard !deck.isEmpty else { return "0/0" }
        let idx = (cardIndex % deck.count) + 1
        if deck.count < totalInCurrentModule {
            return "本组 \(idx)/\(deck.count) · 词库 \(totalInCurrentModule)"
        }
        return "\(idx)/\(deck.count)"
    }

    var shouldShowClozeInPrompt: Bool {
        guard let card = currentCard else { return false }
        return card.lang == "de" && miniLoop && card.cloze != nil && (roundCount % 2 == 1)
    }

    var shouldShowFloatingPanel: Bool {
        guard barVisible else { return false }
        if autoHideOnRest && phase == .rest && !isHovered {
            return false
        }
        return true
    }

    var menuBarTitle: String {
        guard showInMenuBar, let card = currentCard else {
            return "LB"
        }
        let raw: String
        switch phase {
        case .prompt:
            raw = card.prompt
        case .reveal:
            raw = card.targetPlain
        case .rest:
            return "LB"
        }
        if raw.count > 26 {
            return "LB · " + String(raw.prefix(26)) + "…"
        }
        return "LB · " + raw
    }

    private func currentPhaseDuration() -> TimeInterval {
        switch phase {
        case .prompt: return promptSec
        case .reveal: return revealSec
        case .rest: return restSec
        }
    }

    private func startScheduler() {
        timer?.invalidate()
        lastTick = Date()
        timer = Timer.scheduledTimer(withTimeInterval: 0.25, repeats: true) { [weak self] _ in
            Task { @MainActor [weak self] in
                self?.tick()
            }
        }
    }

    private func tick() {
        let now = Date()
        let dt = min(now.timeIntervalSince(lastTick), 0.5)
        lastTick = now
        guard isPlaying, !isHovered else { return }
        phaseElapsed += dt
        if phaseElapsed >= currentPhaseDuration() {
            advancePhase()
        }
    }

    func advancePhase() {
        switch phase {
        case .prompt:
            enterPhase(.reveal, speak: true)
        case .reveal:
            enterPhase(.rest, speak: false)
        case .rest:
            let deck = activeDeck
            if !deck.isEmpty {
                cardIndex = (cardIndex + 1) % deck.count
                if cardIndex == 0 { roundCount += 1 }
            }
            enterPhase(.prompt, speak: true)
        }
    }

    func enterPhase(_ next: StudyPhase, speak: Bool) {
        phase = next
        phaseElapsed = 0
        lastTick = Date()

        guard let card = currentCard else { return }
        switch next {
        case .prompt:
            if speak && speakPrompt && isPlaying {
                speech.speak(card.prompt, langKey: "zh", rateMultiplier: speechRate)
            }
        case .reveal:
            if speak && speakTarget && isPlaying {
                speech.speak(card.targetPlain, langKey: card.lang, rateMultiplier: speechRate)
            }
        case .rest:
            speech.stop()
        }
    }

    func nextCardNow() {
        let deck = activeDeck
        guard !deck.isEmpty else { return }
        cardIndex = (cardIndex + 1) % deck.count
        if cardIndex == 0 { roundCount += 1 }
        enterPhase(.prompt, speak: true)
    }

    func markCurrentMastered() {
        guard let card = currentCard else { return }
        masteredIds.insert(card.id)
        enterPhase(.prompt, speak: true)
    }

    func resetMastery() {
        masteredIds.removeAll()
        cardIndex = 0
        roundCount = 0
        enterPhase(.prompt, speak: false)
    }

    func replayAudio() {
        guard let card = currentCard else { return }
        if phase == .rest {
            phase = .reveal
            phaseElapsed = 0
        }
        if !barVisible {
            barVisible = true
        }
        speech.speak(card.targetPlain, langKey: card.lang, rateMultiplier: speechRate)
    }

    func togglePlay() {
        isPlaying.toggle()
        if !isPlaying {
            speech.stop()
        } else {
            lastTick = Date()
        }
    }

    func toggleVisible() {
        barVisible.toggle()
        if !barVisible {
            speech.stop()
        }
    }

    func decreaseFont() {
        fontSize = max(14, fontSize - 2)
    }

    func increaseFont() {
        fontSize = min(30, fontSize + 2)
    }
}
