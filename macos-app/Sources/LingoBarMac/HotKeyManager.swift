import Carbon
import Foundation

final class HotKeyManager {
    static let signature: OSType = 0x4C424152 // 'LBAR'

    private var eventHandlerRef: EventHandlerRef?
    private var hotKeyRefs: [EventHotKeyRef?] = []

    var onReplay: (() -> Void)?
    var onTogglePlay: (() -> Void)?
    var onToggleVisible: (() -> Void)?
    var onOpenSettings: (() -> Void)?

    func registerAll() {
        unregisterAll()

        var eventSpec = EventTypeSpec(
            eventClass: OSType(kEventClassKeyboard),
            eventKind: UInt32(kEventHotKeyPressed)
        )

        let selfPtr = Unmanaged.passUnretained(self).toOpaque()
        let status = InstallEventHandler(
            GetApplicationEventTarget(),
            { _, eventRef, userData -> OSStatus in
                guard let eventRef = eventRef, let userData = userData else {
                    return OSStatus(eventNotHandledErr)
                }
                var hotKeyID = EventHotKeyID()
                let err = GetEventParameter(
                    eventRef,
                    EventParamName(kEventParamDirectObject),
                    EventParamType(typeEventHotKeyID),
                    nil,
                    MemoryLayout<EventHotKeyID>.size,
                    nil,
                    &hotKeyID
                )
                guard err == noErr, hotKeyID.signature == HotKeyManager.signature else {
                    return OSStatus(eventNotHandledErr)
                }
                let manager = Unmanaged<HotKeyManager>.fromOpaque(userData).takeUnretainedValue()
                DispatchQueue.main.async {
                    manager.handleHotKey(id: hotKeyID.id)
                }
                return noErr
            },
            1,
            &eventSpec,
            selfPtr,
            &eventHandlerRef
        )

        guard status == noErr else { return }

        // Option + R -> Replay current sentence audio
        registerKey(id: 1, keyCode: UInt32(kVK_ANSI_R), modifiers: UInt32(optionKey))
        // Option + P -> Pause / Resume
        registerKey(id: 2, keyCode: UInt32(kVK_ANSI_P), modifiers: UInt32(optionKey))
        // Option + H -> Hide / Show floating bar
        registerKey(id: 3, keyCode: UInt32(kVK_ANSI_H), modifiers: UInt32(optionKey))
        // Option + , -> Open Settings window
        registerKey(id: 4, keyCode: UInt32(kVK_ANSI_Comma), modifiers: UInt32(optionKey))
    }

    private func registerKey(id: UInt32, keyCode: UInt32, modifiers: UInt32) {
        var ref: EventHotKeyRef?
        let hotKeyID = EventHotKeyID(signature: HotKeyManager.signature, id: id)
        let status = RegisterEventHotKey(
            keyCode,
            modifiers,
            hotKeyID,
            GetApplicationEventTarget(),
            0,
            &ref
        )
        if status == noErr {
            hotKeyRefs.append(ref)
        }
    }

    private func handleHotKey(id: UInt32) {
        switch id {
        case 1: onReplay?()
        case 2: onTogglePlay?()
        case 3: onToggleVisible?()
        case 4: onOpenSettings?()
        default: break
        }
    }

    func unregisterAll() {
        for ref in hotKeyRefs {
            if let ref = ref {
                UnregisterEventHotKey(ref)
            }
        }
        hotKeyRefs.removeAll()
        if let handler = eventHandlerRef {
            RemoveEventHandler(handler)
            eventHandlerRef = nil
        }
    }

    deinit {
        unregisterAll()
    }
}
