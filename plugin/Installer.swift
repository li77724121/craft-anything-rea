import AppKit
import SwiftUI

@main
struct CraftREAInstaller: App {
    @State private var installing = false
    @State private var finished = false
    @State private var message = ""

    var body: some Scene {
        Window("安装 Craft REA", id: "installer") {
            VStack(alignment: .leading, spacing: 16) {
                Label("安装 Craft REA", systemImage: "square.and.arrow.down")
                    .font(.system(size: 27, weight: .bold))
                Text("把本机 REA 研究工具接入 Craft Anything。需要先装好 Craft Anything、REA 和 Node.js。")
                    .foregroundStyle(.secondary)
                if !message.isEmpty {
                    ScrollView {
                        Text(message)
                            .font(.callout).textSelection(.enabled)
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .frame(height: 103)
                }
                Spacer(minLength: 0)
                HStack {
                    if installing {
                        ProgressView().controlSize(.small)
                        Text("正在安装并读取工具清单…").font(.callout)
                    }
                    Spacer()
                    if finished {
                        Button("打开 Craft Anything") {
                            NSWorkspace.shared.open(URL(fileURLWithPath: "/Applications/Craft Anything.app"))
                        }
                    } else {
                        Button("安装到本机", action: install).buttonStyle(.borderedProminent).disabled(installing)
                    }
                }
            }
            .padding(24)
            .frame(width: 475, height: 275)
        }
        .windowResizability(.contentSize)
    }

    private func install() {
        guard !installing,
              let script = Bundle.main.url(forResource: "install", withExtension: "sh") else { return }
        installing = true
        message = ""
        Task {
            let result = await Task.detached { runInstaller(script) }.value
            message = result.message
            finished = result.succeeded
            installing = false
        }
    }
}

private func runInstaller(_ script: URL) -> (succeeded: Bool, message: String) {
    do {
        let output = Pipe()
        let process = Process()
        process.executableURL = URL(fileURLWithPath: "/bin/bash")
        process.arguments = [script.path]
        process.standardInput = FileHandle.nullDevice
        process.standardOutput = output
        process.standardError = output
        try process.run()
        let data = output.fileHandleForReading.readDataToEndOfFile()
        process.waitUntilExit()
        return (process.terminationStatus == 0, String(decoding: data, as: UTF8.self))
    } catch {
        return (false, error.localizedDescription)
    }
}
