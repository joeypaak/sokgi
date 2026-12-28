import AVFoundation
import Foundation
import Speech

@main
struct AppleSpeech {
    static func send(_ line: String) {
        FileHandle.standardOutput.write(Data((line + "\n").utf8))
    }

    static func read(_ count: Int) throws -> Data? {
        var data = Data()
        while data.count < count {
            guard let next = try FileHandle.standardInput.read(upToCount: count - data.count),
                  !next.isEmpty else { return nil }
            data.append(next)
        }
        return data
    }

    static func main() async throws {
        guard SpeechTranscriber.isAvailable else { exit(1) }
        let args = CommandLine.arguments
        let languages = ["ko": "ko-KR", "en": "en-US", "ja": "ja-JP"]
        let installed = await SpeechTranscriber.installedLocales
        for (code, identifier) in languages {
            guard let locale = await SpeechTranscriber.supportedLocale(equivalentTo: Locale(identifier: identifier))
            else { continue }
            if args[1] == "list" {
                send(code + (installed.contains(locale) ? " installed" : " available"))
                continue
            }
            guard code == args[2] else { continue }
            let module = SpeechTranscriber(locale: locale, preset: .transcription)
            if args[1] == "install" {
                if let request = try await AssetInventory.assetInstallationRequest(supporting: [module]) {
                    try await request.downloadAndInstall()
                }
                return
            }
            guard installed.contains(locale) else { exit(1) }
            send("ready")
            while let header = try read(4) {
                let size = Int(header.withUnsafeBytes { $0.loadUnaligned(as: UInt32.self) })
                guard let data = try read(size) else { break }
                let result = try await transcribe(data, locale: locale)
                send(result.components(separatedBy: .newlines).joined(separator: " "))
            }
            return
        }
        if args[1] != "list" { exit(1) }
    }

    static func transcribe(_ data: Data, locale: Locale) async throws -> String {
        let transcriber = SpeechTranscriber(locale: locale, preset: .transcription)
        let analyzer = SpeechAnalyzer(modules: [transcriber])
        let frames = AVAudioFrameCount(data.count / 4)
        let format = AVAudioFormat(commonFormat: .pcmFormatInt16, sampleRate: 16000, channels: 1, interleaved: false)!
        let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: frames)!
        buffer.frameLength = frames
        data.withUnsafeBytes { bytes in
            for i in 0..<Int(frames) {
                let value = bytes.loadUnaligned(fromByteOffset: i * 4, as: Float.self)
                buffer.int16ChannelData![0][i] = Int16(max(-1, min(1, value)) * 32767)
            }
        }
        let input = AsyncStream<AnalyzerInput> { stream in
            stream.yield(AnalyzerInput(buffer: buffer))
            stream.finish()
        }
        async let text = collect(transcriber)
        try await analyzer.start(inputSequence: input)
        try await analyzer.finalizeAndFinishThroughEndOfInput()
        return try await text
    }

    static func collect(_ transcriber: SpeechTranscriber) async throws -> String {
        var text = ""
        for try await result in transcriber.results where result.isFinal {
            text += String(result.text.characters)
        }
        return text
    }
}