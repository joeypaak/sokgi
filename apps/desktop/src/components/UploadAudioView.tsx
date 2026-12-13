import { platform } from '../platform';
import { useEffect, useRef, useState } from 'react';
import { FileAudio, Square, Import } from 'lucide-react';
import { isTauri } from '../lib/backend';
import type { TranscriptSegment } from '@sokgi/shared/session';

interface UploadAudioViewProps {
  uploadProgress: { filename: string; percent: number; stage: string } | null;
  isDraggingNative?: boolean;
  busy?: boolean;
  stopping?: boolean;
  onPickNativeFiles: () => void;
  onCancelUpload: () => void;
  onMockImportComplete: (title: string, segments: TranscriptSegment[]) => void;
}

export function UploadAudioView({
  uploadProgress,
  isDraggingNative = false,
  busy = false,
  stopping = false,
  onPickNativeFiles,
  onCancelUpload,
  onMockImportComplete,
}: UploadAudioViewProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const timersRef = useRef<number[]>([]);
  const [browserDragging, setBrowserDragging] = useState(false);
  const [browserBusy, setBrowserBusy] = useState(false);
  const [mockProgress, setMockProgress] = useState<{
    filename: string;
    percent: number;
    stage: string;
  } | null>(null);

  const isDragging = Boolean(isDraggingNative || browserDragging);
  const isBusy = Boolean(busy || browserBusy);
  const activeProgress = uploadProgress ?? mockProgress;

  const clearBrowserTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => clearBrowserTimers, []);

  const handleStop = () => {
    if (isTauri()) {
      onCancelUpload();
    } else {
      clearBrowserTimers();
      setBrowserBusy(false);
      setMockProgress(null);
    }
  };

  const simulateTranscribe = (filenames: string[]) => {
    if (filenames.length === 0) return;
    clearBrowserTimers();
    setBrowserBusy(true);

    const runOne = (idx: number) => {
      const filename = filenames[idx];
      const cleanTitle = filename.replace(/\.[^/.]+$/, '') || 'Imported Audio';
      setMockProgress({ filename, percent: 20, stage: 'Decoding audio...' });

      const steps = [50, 85, 100];
      steps.forEach((pct, stepIdx) => {
        const outerId = window.setTimeout(() => {
          setMockProgress({
            filename,
            percent: pct,
            stage: pct < 100 ? 'Transcribing locally...' : 'Done',
          });
          if (pct === 100) {
            const innerId = window.setTimeout(() => {
              onMockImportComplete(cleanTitle, [
                {
                  id: `imp-${Date.now()}-${idx}`,
                  timestampSec: 0,
                  text: `Imported "${filename}" and transcribed locally on-device.`,
                },
              ]);
              if (idx + 1 < filenames.length) {
                runOne(idx + 1);
              } else {
                setBrowserBusy(false);
                setMockProgress(null);
              }
            }, 200);
            timersRef.current.push(innerId);
          }
        }, (stepIdx + 1) * 300);
        timersRef.current.push(outerId);
      });
    };

    runOne(0);
  };

  const handleBrowserFiles = (files: FileList | null) => {
    if (!files || files.length === 0 || isBusy) return;
    simulateTranscribe(Array.from(files).map((f) => f.name));
  };

  return (
    <div className="upload-view">
      <div
        className={`upload-card ${isDragging ? 'is-dragging' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          if (!isTauri()) setBrowserDragging(true);
        }}
        onDragLeave={() => {
          if (!isTauri()) setBrowserDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setBrowserDragging(false);
          if (!isTauri()) {
            handleBrowserFiles(e.dataTransfer.files);
          }
        }}
      >
        <FileAudio size={28} strokeWidth={1.5} className="upload-icon" />
        <h2 className="upload-title">
          {isDragging ? 'Drop audio files to transcribe' : 'Transcribe local audio files'}
        </h2>
        <p className="upload-desc">
          Drag &amp; drop a WAV, MP3, M4A, FLAC, or OGG file here, or choose
          from your {platform.device}. Decoded and transcribed 100% on your device.
        </p>

        <input
          ref={inputRef}
          type="file"
          accept="audio/*"
          multiple
          style={{ display: 'none' }}
          onChange={(e) => handleBrowserFiles(e.target.files)}
        />

        <div className="upload-actions">
          {isBusy ? (
            <button
              type="button"
              className="dock-record-btn is-recording"
              disabled={stopping}
              onClick={handleStop}
            >
              <Square size={11} fill="currentColor" strokeWidth={0} />
              <span>{stopping ? 'Stopping...' : 'Stop'}</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                className="primary-btn"
                onClick={() =>
                  isTauri() ? onPickNativeFiles() : inputRef.current?.click()
                }
              >
                <Import size={14} strokeWidth={1.7} />
                <span>Choose audio file</span>
              </button>

              {!isTauri() && (
                <button
                  type="button"
                  className="dock-pill-btn"
                  onClick={() => simulateTranscribe(['lecture-recording.m4a'])}
                >
                  Try sample audio
                </button>
              )}
            </>
          )}
        </div>

        {activeProgress && (
          <div className="upload-progress">
            <div className="inspector-meta-row">
              <span className="inspector-meta-label">
                {activeProgress.stage} ({activeProgress.filename})
              </span>
              <span className="inspector-meta-value">
                {activeProgress.percent}%
              </span>
            </div>
            <div className="upload-progress-bar">
              <div
                className="upload-progress-fill"
                style={{ width: `${activeProgress.percent}%` }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
