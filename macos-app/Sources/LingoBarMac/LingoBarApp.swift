import AppKit
import Combine
import SwiftUI

final class FloatingPanel: NSPanel {
    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }

    init(contentRect: NSRect) {
        super.init(
            contentRect: contentRect,
            styleMask: [.borderless, .nonactivatingPanel],
            backing: .buffered,
            defer: false
        )
        level = .floating
        isFloatingPanel = true
        hidesOnDeactivate = false
        isOpaque = false
        backgroundColor = .clear
        hasShadow = false
        isMovableByWindowBackground = true
        collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .ignoresCycle]
    }
}

@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate {
    private var statusItem: NSStatusItem!
    private var popover: NSPopover!
    private var settingsWindow: NSWindow?
    private var panel: FloatingPanel!
    private var hostingView: NSHostingView<FloatingBarView>!
    private var state: AppState!
    private let hotKeys = HotKeyManager()
    private var cancellables = Set<AnyCancellable>()
    private var isProgrammaticMove = false

    private let posXKey = "lb_panel_pos_x"
    private let posYKey = "lb_panel_pos_y"

    func applicationDidFinishLaunching(_ notification: Notification) {
        state = AppState()
        state.onResetPosition = { [weak self] in
            self?.resetPanelPosition()
        }
        state.onOpenSettings = { [weak self] in
            self?.openSettingsWindow()
        }

        setupStatusBar()
        setupFloatingPanel()
        setupBindings()
        setupHotKeys()
    }

    private func setupStatusBar() {
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        updateStatusBarAppearance()
        if let button = statusItem.button {
            button.action = #selector(togglePopover(_:))
            button.target = self
        }

        popover = NSPopover()
        popover.behavior = .transient
        popover.contentViewController = NSHostingController(rootView: PopoverView(state: state))
    }

    private func updateStatusBarAppearance() {
        guard let button = statusItem.button else { return }
        if state.showInMenuBar {
            button.image = nil
            button.title = state.menuBarTitle
            button.font = NSFont.systemFont(ofSize: 12, weight: .medium)
        } else {
            if let img = NSImage(systemSymbolName: "captions.bubble.fill", accessibilityDescription: "LingoBar") {
                img.isTemplate = true
                button.image = img
                button.title = ""
            } else {
                button.image = nil
                button.title = "LB"
            }
        }
    }

    private func openSettingsWindow() {
        state.speech.refreshBestVoices()
        if let win = settingsWindow {
            win.makeKeyAndOrderFront(nil)
            NSApp.activate(ignoringOtherApps: true)
            return
        }
        let hosting = NSHostingController(rootView: PopoverView(state: state))
        let win = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 372, height: 590),
            styleMask: [.titled, .closable],
            backing: .buffered,
            defer: false
        )
        win.title = "LingoBar 设置"
        win.isReleasedWhenClosed = false
        win.level = .floating
        win.contentViewController = hosting
        win.center()
        settingsWindow = win
        win.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    private func setupFloatingPanel() {
        let initialRect = NSRect(x: 200, y: 600, width: 580, height: 110)
        panel = FloatingPanel(contentRect: initialRect)
        panel.delegate = self

        hostingView = NSHostingView(rootView: FloatingBarView(state: state))
        hostingView.sizingOptions = [.intrinsicContentSize]
        panel.contentView = hostingView

        restoreOrCenterTopPosition()
        updatePanelVisibility()
    }

    private func setupBindings() {
        state.objectWillChange
            .receive(on: RunLoop.main)
            .sink { [weak self] _ in
                DispatchQueue.main.async {
                    self?.syncUI()
                }
            }
            .store(in: &cancellables)
    }

    private func syncUI() {
        updateStatusBarAppearance()
        resizePanelPreservingTopEdge()
        updatePanelVisibility()
    }

    private func updatePanelVisibility() {
        if state.shouldShowFloatingPanel {
            if !panel.isVisible {
                panel.orderFrontRegardless()
            }
        } else {
            if panel.isVisible {
                panel.orderOut(nil)
            }
        }
    }

    private func setPanelFrameSafely(_ frame: NSRect) {
        isProgrammaticMove = true
        panel.setFrame(frame, display: true)
        isProgrammaticMove = false
    }

    private func resizePanelPreservingTopEdge() {
        let fitting = hostingView.fittingSize
        guard fitting.width > 10, fitting.height > 10 else { return }
        var frame = panel.frame
        let topY = frame.maxY
        frame.size = fitting
        frame.origin.y = topY - fitting.height
        frame.origin = clampOrigin(frame.origin, size: fitting)
        setPanelFrameSafely(frame)
    }

    private func restoreOrCenterTopPosition() {
        let defaults = UserDefaults.standard
        let fitting = hostingView.fittingSize
        let width = max(fitting.width, 540)
        let height = max(fitting.height, 100)

        if defaults.object(forKey: posXKey) != nil && defaults.object(forKey: posYKey) != nil {
            let savedX = defaults.double(forKey: posXKey)
            let savedY = defaults.double(forKey: posYKey)
            let clamped = clampOrigin(NSPoint(x: savedX, y: savedY), size: NSSize(width: width, height: height))
            setPanelFrameSafely(NSRect(origin: clamped, size: NSSize(width: width, height: height)))
        } else {
            resetPanelPosition()
        }
    }

    private func resetPanelPosition() {
        UserDefaults.standard.removeObject(forKey: posXKey)
        UserDefaults.standard.removeObject(forKey: posYKey)

        let screenFrame = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1280, height: 800)
        let fitting = hostingView.fittingSize
        let width = max(fitting.width, 540)
        let height = max(fitting.height, 100)
        let x = screenFrame.midX - width / 2
        let y = screenFrame.maxY - height - 8
        setPanelFrameSafely(NSRect(x: x, y: y, width: width, height: height))
    }

    private func clampOrigin(_ origin: NSPoint, size: NSSize) -> NSPoint {
        let screenFrame = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1280, height: 800)
        let minX = screenFrame.minX + 6
        let maxX = max(minX, screenFrame.maxX - size.width - 6)
        let minY = screenFrame.minY + 6
        let maxY = max(minY, screenFrame.maxY - size.height - 6)
        return NSPoint(
            x: min(max(origin.x, minX), maxX),
            y: min(max(origin.y, minY), maxY)
        )
    }

    func windowDidMove(_ notification: Notification) {
        guard !isProgrammaticMove else { return }
        let origin = panel.frame.origin
        UserDefaults.standard.set(Double(origin.x), forKey: posXKey)
        UserDefaults.standard.set(Double(origin.y), forKey: posYKey)
    }

    private func setupHotKeys() {
        hotKeys.onReplay = { [weak self] in
            Task { @MainActor in
                self?.state.replayAudio()
            }
        }
        hotKeys.onTogglePlay = { [weak self] in
            Task { @MainActor in
                self?.state.togglePlay()
            }
        }
        hotKeys.onToggleVisible = { [weak self] in
            Task { @MainActor in
                self?.state.toggleVisible()
            }
        }
        hotKeys.onOpenSettings = { [weak self] in
            Task { @MainActor in
                self?.openSettingsWindow()
            }
        }
        hotKeys.registerAll()
    }

    @objc private func togglePopover(_ sender: AnyObject?) {
        guard let button = statusItem.button else { return }
        if popover.isShown {
            popover.performClose(sender)
        } else {
            state.speech.refreshBestVoices()
            popover.show(relativeTo: button.bounds, of: button, preferredEdge: .minY)
            NSApp.activate(ignoringOtherApps: true)
        }
    }
}

@main
enum LingoBarMain {
    @MainActor
    static func main() {
        let app = NSApplication.shared
        let delegate = AppDelegate()
        app.delegate = delegate
        app.setActivationPolicy(.accessory)
        withExtendedLifetime(delegate) {
            app.run()
        }
    }
}
