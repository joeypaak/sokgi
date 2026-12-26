// macOS audio file reading and writing through AudioToolbox's ExtAudioFile,
// which decodes and encodes most formats and converts sample rates for us.
#pragma once
#include <AudioToolbox/AudioToolbox.h>

// Opens path for reading as 32-bit float at 16 kHz, keeping the file's
// channel count (Go averages the channels). Returns 0 on success.
int sokgi_decoder_open(const char *path, ExtAudioFileRef *out, int *channels, SInt64 *expected);
// Reads up to frames frames into buf. Returns frames read (0 at the end) or -1.
int sokgi_decoder_read(ExtAudioFileRef f, float *buf, int frames, int channels);

// Creates path for writing 16 kHz mono float input. format: 0 = M4A (AAC), 1 = FLAC.
int sokgi_encoder_create(const char *path, int format, ExtAudioFileRef *out);
int sokgi_encoder_write(ExtAudioFileRef f, const float *buf, int frames);

int sokgi_audiofile_close(ExtAudioFileRef f);

// Length of an audio file in seconds, or a negative number if unknown.
double sokgi_file_duration(const char *path);
