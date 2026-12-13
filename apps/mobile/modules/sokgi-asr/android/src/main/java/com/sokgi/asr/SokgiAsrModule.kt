package com.sokgi.asr

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import uniffi.sokgi_mobile.Progress
import uniffi.sokgi_mobile.Transcriber
import uniffi.sokgi_mobile.modelsReady

class SokgiAsrModule : Module(), Progress {
  private val engine = Transcriber()

  override fun definition() = ModuleDefinition {
    Name("SokgiAsr")
    Events("onProgress")
    Function("modelsReady") { directory: String -> modelsReady(directory) }
    Function("prepare") { engine.prepare() }
    Function("cancel") { engine.cancel() }
    OnDestroy { engine.cancel() }
    AsyncFunction("transcribe") { directory: String, audio: String, duration: Double ->
      engine.run(directory, audio, duration, this@SokgiAsrModule)
    }
  }

  override fun update(message: String) {
    sendEvent("onProgress", mapOf("message" to message))
  }
}
