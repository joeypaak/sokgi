// Windows audio file reading and writing through Media Foundation, the part of
// Windows that plays and saves media files.
#pragma once
#include <windows.h>
#include <mfapi.h>
#include <mfidl.h>
#include <mfreadwrite.h>

// Get this thread ready for Media Foundation, and clean up after it.
HRESULT sokgi_mf_start(void);
void sokgi_mf_stop(void);

// Opens path for reading as 32-bit float, at the file's own rate and channels.
HRESULT sokgi_reader_open(const wchar_t *path, IMFSourceReader **out, int *rate, int *channels);
// Gives the next piece in *buf, with *count floats; free it with CoTaskMemFree.
// *count can be 0 before the end. At the end, *done is 1.
HRESULT sokgi_reader_next(IMFSourceReader *r, float **buf, int *count, int *done);
void sokgi_reader_close(IMFSourceReader *r);
// Length of the open file in seconds, or a negative number if unknown.
double sokgi_reader_duration(IMFSourceReader *r);

// Creates path for writing 16-bit mono. flac: 1 = FLAC, 0 = M4A (AAC).
HRESULT sokgi_writer_create(const wchar_t *path, int flac, int rate, IMFSinkWriter **out);
// Writes count samples that belong at position start (counted in samples).
HRESULT sokgi_writer_write(IMFSinkWriter *w, const short *pcm, int count, long long start, int rate);
HRESULT sokgi_writer_close(IMFSinkWriter *w, int finish);
