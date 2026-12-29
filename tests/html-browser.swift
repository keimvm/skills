// Run inside macvm via node tests/html-browser.mjs. Use file URLs just like delivered briefs.
import Cocoa
import WebKit

struct Fixture: Decodable {
    let name: String
    let html: String
    let width: Double
    let height: Double
    let test: String
}

final class Navigation: NSObject, WKNavigationDelegate {
    var loaded: (() -> Void)?
    func webView(_ web: WKWebView, didFinish navigation: WKNavigation!) {
        loaded?()
        loaded = nil
    }
}

let fixtures = try JSONDecoder().decode([Fixture].self, from: FileHandle.standardInput.readDataToEndOfFile())
let app = NSApplication.shared
app.setActivationPolicy(.accessory)

@MainActor func run(_ fixture: Fixture, in directory: URL) async throws {
    let url = directory.appendingPathComponent(fixture.name + ".html")
    try fixture.html.write(to: url, atomically: true, encoding: .utf8)
    let bounds = NSRect(x: 0, y: 0, width: fixture.width, height: fixture.height)
    let window = NSWindow(contentRect: bounds, styleMask: [.borderless], backing: .buffered, defer: false)
    let view = WKWebView(frame: bounds)
    let navigation = Navigation()
    view.navigationDelegate = navigation
    window.contentView = view
    window.orderFrontRegardless()
    defer { window.orderOut(nil) }
    await withCheckedContinuation { (ready: CheckedContinuation<Void, Never>) in
        navigation.loaded = { ready.resume() }
        view.loadFileURL(url, allowingReadAccessTo: directory)
    }
    let result = try await view.callAsyncJavaScript(fixture.test, arguments: [:], in: nil, contentWorld: .page)
    guard result as? Bool == true else { fatalError("No result for " + fixture.name) }
    print("OK", fixture.name)
}

Task { @MainActor in
    let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    var failed = false
    for fixture in fixtures {
        do { try await run(fixture, in: directory) }
        catch {
            print("NG", fixture.name, (error as NSError).userInfo)
            failed = true
        }
    }
    try? FileManager.default.removeItem(at: directory)
    exit(failed ? 1 : 0)
}
DispatchQueue.main.asyncAfter(deadline: .now() + 100) { print("WebKit timeout"); exit(1) }
app.run()
