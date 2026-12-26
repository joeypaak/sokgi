#import <Foundation/Foundation.h>
#import <ScreenCaptureKit/ScreenCaptureKit.h>
#import <CoreMedia/CoreMedia.h>
#include <stdlib.h>
#include <string.h>
#include "system_darwin.h"

// Defined in Go (system_darwin.go, //export sokgiSystemAudio).
extern void sokgiSystemAudio(uintptr_t handle, float *samples, int count);

@interface SokgiAudioOutput : NSObject <SCStreamOutput, SCStreamDelegate>
@property(nonatomic) uintptr_t handle;
@property(nonatomic, strong) dispatch_queue_t audioQueue;
@property(nonatomic, strong) SCStream *stream;
- (void)detach;
@end

@implementation SokgiAudioOutput
- (void)detach {
  // Go deletes the handle as soon as we return. Wait for an in-flight
  // callback and make any later buffers harmless, even if Stop timed out.
  dispatch_sync(self.audioQueue, ^{
    self.handle = 0;
  });
  [self.stream removeStreamOutput:self type:SCStreamOutputTypeAudio error:NULL];
  self.stream = nil;
}

- (void)stream:(SCStream *)stream
    didOutputSampleBuffer:(CMSampleBufferRef)buffer
                   ofType:(SCStreamOutputType)type {
  if (!self.handle || type != SCStreamOutputTypeAudio || !CMSampleBufferIsValid(buffer)) return;
  CMItemCount frames = CMSampleBufferGetNumSamples(buffer);
  if (frames <= 0) return;

  // Ask CoreMedia how big the buffer list is, then fetch it.
  size_t listSize = 0;
  CMSampleBufferGetAudioBufferListWithRetainedBlockBuffer(buffer, &listSize, NULL, 0, NULL, NULL, 0, NULL);
  if (listSize == 0) return;
  AudioBufferList *list = malloc(listSize);
  CMBlockBufferRef block = NULL;
  OSStatus st = CMSampleBufferGetAudioBufferListWithRetainedBlockBuffer(
      buffer, NULL, list, listSize, NULL, NULL,
      kCMSampleBufferFlag_AudioBufferList_Assure16ByteAlignment, &block);
  if (st != noErr) {
    free(list);
    return;
  }

  // Average all channels into one. ScreenCaptureKit delivers float32,
  // usually one buffer per channel ("non-interleaved").
  float *mono = calloc((size_t)frames, sizeof(float));
  int channels = 0;
  for (UInt32 b = 0; b < list->mNumberBuffers; b++) {
    AudioBuffer ab = list->mBuffers[b];
    UInt32 ch = ab.mNumberChannels ? ab.mNumberChannels : 1;
    size_t n = ab.mDataByteSize / sizeof(float) / ch;
    if (n > (size_t)frames) n = (size_t)frames;
    const float *src = ab.mData;
    for (UInt32 c = 0; c < ch; c++) {
      for (size_t i = 0; i < n; i++) mono[i] += src[i * ch + c];
      channels++;
    }
  }
  if (channels > 1) {
    for (CMItemCount i = 0; i < frames; i++) mono[i] /= (float)channels;
  }
  sokgiSystemAudio(self.handle, mono, (int)frames);
  free(mono);
  if (block) CFRelease(block);
  free(list);
}
@end

static char *copyError(NSError *e, const char *fallback) {
  const char *msg = e ? e.localizedDescription.UTF8String : fallback;
  return strdup(msg ? msg : "unknown error");
}

void *sokgi_system_start(uintptr_t handle, char **err) {
  @autoreleasepool {
    __block SCShareableContent *content = nil;
    __block NSError *failure = nil;
    dispatch_semaphore_t done = dispatch_semaphore_create(0);
    [SCShareableContent getShareableContentWithCompletionHandler:^(SCShareableContent *c, NSError *e) {
      content = c;
      failure = e;
      dispatch_semaphore_signal(done);
    }];
    if (dispatch_semaphore_wait(done, dispatch_time(DISPATCH_TIME_NOW, 10 * NSEC_PER_SEC))) {
      *err = copyError(nil, "timed out waiting for a display");
      return NULL;
    }
    if (!content || content.displays.count == 0) {
      *err = copyError(failure, "no display to capture");
      return NULL;
    }

    SCContentFilter *filter = [[SCContentFilter alloc] initWithDisplay:content.displays.firstObject
                                                     excludingWindows:@[]];
    SCStreamConfiguration *cfg = [[SCStreamConfiguration alloc] init];
    cfg.capturesAudio = YES;
    cfg.excludesCurrentProcessAudio = YES;
    cfg.sampleRate = 48000;
    cfg.channelCount = 2;
    // We only want audio; keep the video side as small and slow as possible.
    cfg.width = 2;
    cfg.height = 2;
    cfg.minimumFrameInterval = CMTimeMake(1, 1);

    SokgiAudioOutput *out = [[SokgiAudioOutput alloc] init];
    out.handle = handle;
    SCStream *stream = [[SCStream alloc] initWithFilter:filter configuration:cfg delegate:out];
    out.stream = stream;
    NSError *addErr = nil;
    dispatch_queue_t q = dispatch_queue_create("sh.paak.sokgi.system-audio", DISPATCH_QUEUE_SERIAL);
    out.audioQueue = q;
    if (![stream addStreamOutput:out type:SCStreamOutputTypeAudio sampleHandlerQueue:q error:&addErr]) {
      *err = copyError(addErr, "could not add audio output");
      return NULL;
    }

    __block NSError *startErr = nil;
    dispatch_semaphore_t started = dispatch_semaphore_create(0);
    [stream startCaptureWithCompletionHandler:^(NSError *e) {
      startErr = e;
      dispatch_semaphore_signal(started);
    }];
    if (dispatch_semaphore_wait(started, dispatch_time(DISPATCH_TIME_NOW, 10 * NSEC_PER_SEC))) {
      [out detach];
      [stream stopCaptureWithCompletionHandler:nil];
      *err = copyError(nil, "timed out starting system audio");
      return NULL;
    }
    if (startErr) {
      [out detach];
      *err = copyError(startErr, "could not start capture");
      return NULL;
    }
    // Hand ownership to the caller; sokgi_system_stop releases it.
    return (__bridge_retained void *)out;
  }
}

void sokgi_system_stop(void *ref) {
  if (!ref) return;
  @autoreleasepool {
    SokgiAudioOutput *out = (__bridge_transfer SokgiAudioOutput *)ref;
    dispatch_semaphore_t done = dispatch_semaphore_create(0);
    [out.stream stopCaptureWithCompletionHandler:^(NSError *e) {
      dispatch_semaphore_signal(done);
    }];
    dispatch_semaphore_wait(done, dispatch_time(DISPATCH_TIME_NOW, 5 * NSEC_PER_SEC));
    [out detach];
  }
}
