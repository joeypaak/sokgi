import ExpoModulesCore

public final class SokgiAsrModule: Module, Progress, @unchecked Sendable {
  private let engine = Transcriber()

  public func definition() -> ModuleDefinition {
    Name("SokgiAsr")
    Events("onProgress")
    Function("modelsReady") { (directory: String) in
      modelsReady(directory: directory)
    }
    Function("prepare") { self.engine.prepare() }
    Function("cancel") { self.engine.cancel() }
    OnDestroy { self.engine.cancel() }
    AsyncFunction("transcribe") { (directory: String, audio: String, duration: Double) throws -> String in
      try self.engine.run(directory: directory, audioUri: audio, duration: duration, progress: self)
    }.runOnQueue(DispatchQueue.global(qos: .userInitiated))
  }

  public func update(message: String) {
    sendEvent("onProgress", ["message": message])
  }
}
