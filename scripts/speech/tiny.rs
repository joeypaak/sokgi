// SPDX-License-Identifier: GPL-3.0-or-later
// Read a TZF model, then one 16 kHz mono float32 recording per frame.
// Frames start with a little-endian byte count. Output is one line per input.
use std::io::{self, Read, Write};
use tinyasr::{Files, Models, Transcription};

fn frame(input: &mut impl Read) -> io::Result<Vec<u8>> {
    let mut size = [0; 4];
    input.read_exact(&mut size)?;
    let mut data = vec![0; u32::from_le_bytes(size) as usize];
    input.read_exact(&mut data)?;
    Ok(data)
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let lang = std::env::args().nth(1).ok_or("language required")?;
    let mut input = io::stdin().lock();
    let mut models = Models::load(Files {
        asr: &frame(&mut input)?,
        vad: include_bytes!("silero_vad.onnx"),
    })?;
    models.set_threads(std::thread::available_parallelism()?.get().min(4));
    Transcription::new(&models, &lang, 4)?;
    println!("ready");
    io::stdout().flush()?;
    while let Ok(data) = frame(&mut input) {
        let pcm: Vec<_> = data
            .chunks_exact(4)
            .map(|s| f32::from_le_bytes(s.try_into().unwrap()))
            .collect();
        let mut pass = Transcription::new(&models, &lang, 4)?;
        // The voice detector can miss a sentence starting at sample zero.
        pass.push(&[0.0; 4000]);
        pass.push(&pcm);
        pass.push(&[0.0; 4000]);
        pass.finish();
        let mut text = String::new();
        for word in pass.flatten() {
            if !word.join && !text.is_empty() {
                text.push(' ');
            }
            text.push_str(&word.text);
        }
        println!("{}", text.replace(['\r', '\n'], " "));
        io::stdout().flush()?;
    }
    Ok(())
}
