#include <string.h>
#include "native_darwin.h"

static CFURLRef url_for(const char *path) {
	return CFURLCreateFromFileSystemRepresentation(NULL, (const UInt8 *)path, (CFIndex)strlen(path), false);
}

static AudioStreamBasicDescription float_format(int channels) {
	AudioStreamBasicDescription d = {0};
	d.mSampleRate = 16000;
	d.mFormatID = kAudioFormatLinearPCM;
	d.mFormatFlags = kAudioFormatFlagIsFloat | kAudioFormatFlagIsPacked;
	d.mBitsPerChannel = 32;
	d.mChannelsPerFrame = (UInt32)channels;
	d.mFramesPerPacket = 1;
	d.mBytesPerFrame = 4 * (UInt32)channels;
	d.mBytesPerPacket = d.mBytesPerFrame;
	return d;
}

int sokgi_decoder_open(const char *path, ExtAudioFileRef *out, int *channels, SInt64 *expected) {
	CFURLRef url = url_for(path);
	if (!url) return -1;
	OSStatus st = ExtAudioFileOpenURL(url, out);
	CFRelease(url);
	if (st) return (int)st;

	AudioStreamBasicDescription file = {0};
	UInt32 size = sizeof(file);
	st = ExtAudioFileGetProperty(*out, kExtAudioFileProperty_FileDataFormat, &size, &file);
	if (st || file.mChannelsPerFrame == 0) { ExtAudioFileDispose(*out); return st ? (int)st : -1; }
	*channels = (int)file.mChannelsPerFrame;

	// AudioToolbox may signal a clean EOF halfway through a truncated FLAC.
	// Sokgi records at 16 kHz, so these frame counts need no resampling.
	*expected = 0;
	if (file.mFormatID == kAudioFormatFLAC && file.mSampleRate == 16000) {
		SInt64 frames = 0;
		size = sizeof(frames);
		if (!ExtAudioFileGetProperty(*out, kExtAudioFileProperty_FileLengthFrames, &size, &frames))
			*expected = frames;
	}

	AudioStreamBasicDescription client = float_format(*channels);
	st = ExtAudioFileSetProperty(*out, kExtAudioFileProperty_ClientDataFormat, sizeof(client), &client);
	if (st) { ExtAudioFileDispose(*out); return (int)st; }
	return 0;
}

int sokgi_decoder_read(ExtAudioFileRef f, float *buf, int frames, int channels) {
	AudioBufferList list;
	list.mNumberBuffers = 1;
	list.mBuffers[0].mNumberChannels = (UInt32)channels;
	list.mBuffers[0].mDataByteSize = (UInt32)(frames * channels * 4);
	list.mBuffers[0].mData = buf;
	UInt32 n = (UInt32)frames;
	if (ExtAudioFileRead(f, &n, &list)) return -1;
	return (int)n;
}

int sokgi_encoder_create(const char *path, int format, ExtAudioFileRef *out) {
	AudioStreamBasicDescription dst = {0};
	dst.mSampleRate = 16000;
	dst.mChannelsPerFrame = 1;
	AudioFileTypeID type;
	if (format == 1) {
		dst.mFormatID = kAudioFormatFLAC;
		dst.mFormatFlags = kAppleLosslessFormatFlag_16BitSourceData;
		type = kAudioFileFLACType;
	} else {
		dst.mFormatID = kAudioFormatMPEG4AAC;
		type = kAudioFileM4AType;
	}
	// Let AudioToolbox fill in the remaining fields for this codec.
	UInt32 size = sizeof(dst);
	AudioFormatGetProperty(kAudioFormatProperty_FormatInfo, 0, NULL, &size, &dst);

	CFURLRef url = url_for(path);
	if (!url) return -1;
	OSStatus st = ExtAudioFileCreateWithURL(url, type, &dst, NULL, kAudioFileFlags_EraseFile, out);
	CFRelease(url);
	if (st) return (int)st;

	AudioStreamBasicDescription client = float_format(1);
	st = ExtAudioFileSetProperty(*out, kExtAudioFileProperty_ClientDataFormat, sizeof(client), &client);
	if (st) { ExtAudioFileDispose(*out); return (int)st; }
	return 0;
}

int sokgi_encoder_write(ExtAudioFileRef f, const float *buf, int frames) {
	AudioBufferList list;
	list.mNumberBuffers = 1;
	list.mBuffers[0].mNumberChannels = 1;
	list.mBuffers[0].mDataByteSize = (UInt32)(frames * 4);
	list.mBuffers[0].mData = (void *)buf;
	return (int)ExtAudioFileWrite(f, (UInt32)frames, &list);
}

int sokgi_audiofile_close(ExtAudioFileRef f) { return (int)ExtAudioFileDispose(f); }

double sokgi_file_duration(const char *path) {
	CFURLRef url = url_for(path);
	if (!url) return -1;
	ExtAudioFileRef f;
	OSStatus st = ExtAudioFileOpenURL(url, &f);
	CFRelease(url);
	if (st) return -1;
	SInt64 frames = 0;
	UInt32 size = sizeof(frames);
	AudioStreamBasicDescription file = {0};
	UInt32 fsize = sizeof(file);
	double out = -1;
	if (!ExtAudioFileGetProperty(f, kExtAudioFileProperty_FileLengthFrames, &size, &frames) &&
	    !ExtAudioFileGetProperty(f, kExtAudioFileProperty_FileDataFormat, &fsize, &file) &&
	    file.mSampleRate > 0) {
		out = (double)frames / file.mSampleRate;
	}
	ExtAudioFileDispose(f);
	return out;
}
