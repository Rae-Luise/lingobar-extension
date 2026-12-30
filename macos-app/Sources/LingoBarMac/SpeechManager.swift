import AVFoundation
import Foundation

final class SpeechManager: NSObject, AVSpeechSynthesizerDelegate {
    private let synthesizer = AVSpeechSynthesizer()
    private var bestVoices: [String: AVSpeechSynthesisVoice] = [:]

    override init() {
        super.init()
        synthesizer.delegate = self
        refreshBestVoices()
    }

    func refreshBestVoices() {
        let allVoices = AVSpeechSynthesisVoice.speechVoices()
        bestVoices["de"] = pickBestVoice(from: allVoices, prefixes: ["de-DE", "de-AT", "de-CH", "de"])
        bestVoices["en"] = pickBestVoice(from: allVoices, prefixes: ["en-US", "en-GB", "en-AU", "en"])
        bestVoices["zh"] = pickBestVoice(from: allVoices, prefixes: ["zh-CN", "zh-TW", "zh"])
    }

    private func qualityRank(_ quality: AVSpeechSynthesisVoiceQuality) -> Int {
        switch quality {
        case .premium: return 3
        case .enhanced: return 2
        case .default: return 1
        @unknown default: return 0
        }
    }

    private func pickBestVoice(from voices: [AVSpeechSynthesisVoice], prefixes: [String]) -> AVSpeechSynthesisVoice? {
        for prefix in prefixes {
            let matching = voices.filter { $0.language.lowercased().hasPrefix(prefix.lowercased()) }
            if let top = matching.max(by: { qualityRank($0.quality) < qualityRank($1.quality) }) {
                return top
            }
        }
        return nil
    }

    func voiceSummary(for langKey: String) -> String {
        guard let v = bestVoices[langKey] else { return "系统默认" }
        let q: String
        switch v.quality {
        case .premium: q = "优质"
        case .enhanced: q = "增强"
        default: q = "标准"
        }
        return "\(v.name) (\(q))"
    }

    func speak(_ text: String, langKey: String, rateMultiplier: Double) {
        let cleaned = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !cleaned.isEmpty else { return }

        if synthesizer.isSpeaking {
            synthesizer.stopSpeaking(at: .immediate)
        }

        let utterance = AVSpeechUtterance(string: cleaned)
        if let voice = bestVoices[langKey] {
            utterance.voice = voice
        } else {
            let fallbackLang = langKey == "de" ? "de-DE" : (langKey == "zh" ? "zh-CN" : "en-US")
            utterance.voice = AVSpeechSynthesisVoice(language: fallbackLang)
        }

        // Map user multiplier (0.75 - 1.15) cleanly around AVSpeechUtteranceDefaultSpeechRate (~0.5)
        let scaledRate = Float(Double(AVSpeechUtteranceDefaultSpeechRate) * rateMultiplier)
        utterance.rate = min(max(scaledRate, AVSpeechUtteranceMinimumSpeechRate), AVSpeechUtteranceMaximumSpeechRate)
        utterance.volume = 1.0
        synthesizer.speak(utterance)
    }

    func stop() {
        if synthesizer.isSpeaking {
            synthesizer.stopSpeaking(at: .immediate)
        }
    }
}
