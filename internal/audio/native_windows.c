#define COBJMACROS
#include "native_windows.h"
#include <mferror.h>
#include <propvarutil.h>
#include <string.h>

// Media Foundation counts time in steps of 100 nanoseconds.
#define TICKS 10000000LL

// Stops the function with the error if a call failed.
#define TRY(call) do { hr = (call); if (FAILED(hr)) goto end; } while (0)
#define RELEASE(p) do { if (p) IUnknown_Release((IUnknown *)(p)); } while (0)

HRESULT sokgi_mf_start(void) {
	HRESULT hr = CoInitializeEx(NULL, COINIT_MULTITHREADED);
	if (FAILED(hr)) return hr;
	hr = MFStartup(MF_VERSION, MFSTARTUP_LITE);
	if (FAILED(hr)) CoUninitialize();
	return hr;
}

void sokgi_mf_stop(void) {
	MFShutdown();
	CoUninitialize();
}

HRESULT sokgi_reader_open(const wchar_t *path, IMFSourceReader **out, int *rate, int *channels) {
	const DWORD audio = (DWORD)MF_SOURCE_READER_FIRST_AUDIO_STREAM;
	IMFSourceReader *r = NULL;
	IMFMediaType *want = NULL, *got = NULL;
	UINT32 n = 0;
	HRESULT hr;

	TRY(MFCreateSourceReaderFromURL(path, NULL, &r));
	// Only the sound: a video file would otherwise decode its picture too.
	TRY(IMFSourceReader_SetStreamSelection(r, (DWORD)MF_SOURCE_READER_ALL_STREAMS, FALSE));
	TRY(IMFSourceReader_SetStreamSelection(r, audio, TRUE));
	TRY(MFCreateMediaType(&want));
	TRY(IMFMediaType_SetGUID(want, &MF_MT_MAJOR_TYPE, &MFMediaType_Audio));
	TRY(IMFMediaType_SetGUID(want, &MF_MT_SUBTYPE, &MFAudioFormat_Float));
	TRY(IMFSourceReader_SetCurrentMediaType(r, audio, NULL, want));
	TRY(IMFSourceReader_GetCurrentMediaType(r, audio, &got));
	TRY(IMFMediaType_GetUINT32(got, &MF_MT_AUDIO_SAMPLES_PER_SECOND, &n));
	*rate = (int)n;
	TRY(IMFMediaType_GetUINT32(got, &MF_MT_AUDIO_NUM_CHANNELS, &n));
	*channels = (int)n;
	*out = r;
	r = NULL;
end:
	RELEASE(want);
	RELEASE(got);
	RELEASE(r);
	return hr;
}

HRESULT sokgi_reader_next(IMFSourceReader *r, float **buf, int *count, int *done) {
	IMFSample *sample = NULL;
	IMFMediaBuffer *mem = NULL;
	BYTE *data = NULL;
	DWORD size = 0, flags = 0;
	HRESULT hr;

	*buf = NULL;
	*count = 0;
	*done = 0;
	TRY(IMFSourceReader_ReadSample(r, (DWORD)MF_SOURCE_READER_FIRST_AUDIO_STREAM, 0, NULL, &flags, NULL, &sample));
	if (flags & MF_SOURCE_READERF_ERROR) { hr = E_FAIL; goto end; }
	if (flags & MF_SOURCE_READERF_CURRENTMEDIATYPECHANGED) { hr = MF_E_INVALIDMEDIATYPE; goto end; }
	if (flags & MF_SOURCE_READERF_ENDOFSTREAM) *done = 1;
	if (!sample) goto end;
	TRY(IMFSample_ConvertToContiguousBuffer(sample, &mem));
	TRY(IMFMediaBuffer_Lock(mem, &data, NULL, &size));
	*buf = CoTaskMemAlloc(size ? size : 1);
	if (*buf) {
		memcpy(*buf, data, size);
		*count = (int)(size / sizeof(float));
	} else {
		hr = E_OUTOFMEMORY;
	}
	IMFMediaBuffer_Unlock(mem);
end:
	RELEASE(mem);
	RELEASE(sample);
	return hr;
}

void sokgi_reader_close(IMFSourceReader *r) { RELEASE(r); }

double sokgi_reader_duration(IMFSourceReader *r) {
	PROPVARIANT v;
	PropVariantInit(&v);
	double sec = -1;
	if (SUCCEEDED(IMFSourceReader_GetPresentationAttribute(r, (DWORD)MF_SOURCE_READER_MEDIASOURCE, &MF_PD_DURATION, &v)) && v.vt == VT_UI8) {
		sec = (double)v.uhVal.QuadPart / TICKS;
	}
	PropVariantClear(&v);
	return sec;
}

// An uncompressed or compressed mono type with 16 bits per sample.
static HRESULT mono(const GUID *subtype, int rate, IMFMediaType **out) {
	IMFMediaType *t = NULL;
	HRESULT hr;
	TRY(MFCreateMediaType(&t));
	TRY(IMFMediaType_SetGUID(t, &MF_MT_MAJOR_TYPE, &MFMediaType_Audio));
	TRY(IMFMediaType_SetGUID(t, &MF_MT_SUBTYPE, subtype));
	TRY(IMFMediaType_SetUINT32(t, &MF_MT_AUDIO_BITS_PER_SAMPLE, 16));
	TRY(IMFMediaType_SetUINT32(t, &MF_MT_AUDIO_SAMPLES_PER_SECOND, (UINT32)rate));
	TRY(IMFMediaType_SetUINT32(t, &MF_MT_AUDIO_NUM_CHANNELS, 1));
	*out = t;
	t = NULL;
end:
	RELEASE(t);
	return hr;
}

HRESULT sokgi_writer_create(const wchar_t *path, int flac, int rate, IMFSinkWriter **out) {
	IMFAttributes *opts = NULL;
	IMFSinkWriter *w = NULL;
	IMFMediaType *file = NULL, *pcm = NULL;
	DWORD stream = 0;
	HRESULT hr;

	// Say which kind of file it is; the name ends in .part while we write.
	TRY(MFCreateAttributes(&opts, 1));
	TRY(IMFAttributes_SetGUID(opts, &MF_TRANSCODE_CONTAINERTYPE, flac ? &MFTranscodeContainerType_FLAC : &MFTranscodeContainerType_MPEG4));
	TRY(MFCreateSinkWriterFromURL(path, NULL, opts, &w));

	TRY(mono(flac ? &MFAudioFormat_FLAC : &MFAudioFormat_AAC, rate, &file));
	if (!flac) {
		// 12,000 bytes per second (96 kbit/s) is the least that Windows offers.
		TRY(IMFMediaType_SetUINT32(file, &MF_MT_AUDIO_AVG_BYTES_PER_SECOND, 12000));
	}
	TRY(IMFSinkWriter_AddStream(w, file, &stream));
	TRY(mono(&MFAudioFormat_PCM, rate, &pcm));
	TRY(IMFMediaType_SetUINT32(pcm, &MF_MT_AUDIO_BLOCK_ALIGNMENT, 2));
	TRY(IMFMediaType_SetUINT32(pcm, &MF_MT_AUDIO_AVG_BYTES_PER_SECOND, (UINT32)rate * 2));
	TRY(IMFSinkWriter_SetInputMediaType(w, stream, pcm, NULL));
	TRY(IMFSinkWriter_BeginWriting(w));
	*out = w;
	w = NULL;
end:
	RELEASE(pcm);
	RELEASE(file);
	RELEASE(w);
	RELEASE(opts);
	return hr;
}

HRESULT sokgi_writer_write(IMFSinkWriter *w, const short *pcm, int count, long long start, int rate) {
	IMFMediaBuffer *mem = NULL;
	IMFSample *sample = NULL;
	BYTE *data = NULL;
	const DWORD size = (DWORD)count * 2;
	HRESULT hr;

	TRY(MFCreateMemoryBuffer(size, &mem));
	TRY(IMFMediaBuffer_Lock(mem, &data, NULL, NULL));
	memcpy(data, pcm, size);
	IMFMediaBuffer_Unlock(mem);
	TRY(IMFMediaBuffer_SetCurrentLength(mem, size));
	TRY(MFCreateSample(&sample));
	TRY(IMFSample_AddBuffer(sample, mem));
	TRY(IMFSample_SetSampleTime(sample, start * TICKS / rate));
	TRY(IMFSample_SetSampleDuration(sample, (LONGLONG)count * TICKS / rate));
	TRY(IMFSinkWriter_WriteSample(w, 0, sample));
end:
	RELEASE(sample);
	RELEASE(mem);
	return hr;
}

HRESULT sokgi_writer_close(IMFSinkWriter *w, int finish) {
	HRESULT hr = finish ? IMFSinkWriter_Finalize(w) : S_OK;
	RELEASE(w);
	return hr;
}
