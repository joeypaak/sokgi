# Recordings are saved as M4A by default

Sokgi 2 saves Session audio as M4A (AAC) by default, or FLAC or WAV if chosen. On macOS these are written with the system's AudioToolbox; WAV is written in pure Go. Sokgi 1's "MP3" and "OGG" settings become M4A. Old OGG files that are brought over still play: they are decoded in pure Go and cached as M4A for the player. Imports accept WAV, MP3, M4A/AAC, FLAC, OGG, AIFF, CAF and the audio of MP4/MOV.

## Considered Options

- **Keep MP3/OGG**: there is no maintained pure-Go MP3 or Vorbis encoder, so it would add C dependencies for a format the OS already does better as AAC.
