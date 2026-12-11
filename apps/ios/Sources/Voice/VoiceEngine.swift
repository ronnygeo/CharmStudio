import Foundation
import SherpaOnnxC

enum VoiceError: LocalizedError {
    case notInstalled, failed
    var errorDescription: String? {
        switch self {
        case .notInstalled: return "The voice is not on this phone yet."
        case .failed: return "The voice could not say that line."
        }
    }
}

/// One synthesised line: 16-bit mono PCM.
struct SpokenLine: Equatable {
    var pcm16: Data
    var sampleRate: Int
    var seconds: Double { Double(pcm16.count / 2) / Double(sampleRate) }
}

/// sherpa-onnx Kokoro en v0_19. One instance, lines said one at a time.
actor VoiceEngine {
    /// Kokoro en v0_19 speaker ids: index = speaker.
    static let speakers = ["af", "af_bella", "af_nicole", "af_sarah", "af_sky", "am_adam", "am_michael",
                           "bf_emma", "bf_isabella", "bm_george", "bm_lewis"]
    static let defaultVoice = "bm_george"      // speaker 9

    static func speakerID(_ name: String) -> Int { speakers.firstIndex(of: name) ?? 9 }

    private let dir: URL
    private var tts: SherpaOnnxOfflineTtsWrapper?
    private var owned: [UnsafeMutablePointer<CChar>] = []

    init(modelDir: URL) { dir = modelDir }
    deinit { owned.forEach { free($0) } }

    private func engine() throws -> SherpaOnnxOfflineTtsWrapper {
        if let t = tts { return t }
        let onnx = ["model.int8.onnx", "model.onnx"].map { dir.appendingPathComponent($0).path }
            .first { FileManager.default.fileExists(atPath: $0) }
        guard let model = onnx else { throw VoiceError.notInstalled }
        // The C struct keeps raw pointers: give it strings that live as long as the engine
        // (the Swift helper's NSString trick hands out pointers that can dangle).
        func c(_ s: String) -> UnsafePointer<CChar> { let p = strdup(s)!; owned.append(p); return UnsafePointer(p) }
        var kokoro = SherpaOnnxOfflineTtsKokoroModelConfig()
        kokoro.model = c(model)
        kokoro.voices = c(dir.appendingPathComponent("voices.bin").path)
        kokoro.tokens = c(dir.appendingPathComponent("tokens.txt").path)
        let data = dir.appendingPathComponent("espeak-ng-data")
        // GOT: espeak keeps its data path in a fixed char[160]; app-container paths are longer, get cut off,
        // and it falls back to /usr/share/espeak-ng-data and aborts. So it gets a short RELATIVE path, from
        // the model folder as the working directory (kept there: espeak opens its files later, lazily).
        guard FileManager.default.fileExists(atPath: data.appendingPathComponent("phontab").path) else { throw VoiceError.notInstalled }
        guard FileManager.default.changeCurrentDirectoryPath(dir.path) else { throw VoiceError.failed }
        setenv("ESPEAK_DATA_PATH", "espeak-ng-data", 1)
        kokoro.data_dir = c("espeak-ng-data")
        kokoro.length_scale = 1.0
        var all = SherpaOnnxOfflineTtsConfig()
        all.model.kokoro = kokoro
        all.model.num_threads = 2
        all.model.provider = c("cpu")
        all.max_num_sentences = 1
        let t = SherpaOnnxOfflineTtsWrapper(config: &all)
        guard t.tts != nil else { throw VoiceError.failed }
        tts = t
        return t
    }

    func speak(_ text: String, voice: String = defaultVoice, speed: Float = 1.0) throws -> SpokenLine {
        let t = try engine()
        let audio = t.generate(text: text, sid: Self.speakerID(voice), speed: speed)
        let samples = audio.samples
        guard !samples.isEmpty else { throw VoiceError.failed }
        var pcm = Data(capacity: samples.count * 2)
        for f in samples {
            let v = Int16(max(-1, min(1, f)) * 32767)
            withUnsafeBytes(of: v.littleEndian) { pcm.append(contentsOf: $0) }
        }
        return SpokenLine(pcm16: pcm, sampleRate: Int(audio.sampleRate))
    }
}
