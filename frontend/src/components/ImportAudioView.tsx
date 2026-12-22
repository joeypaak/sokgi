import { t } from '../i18n';
import { platform } from '../platform';
import { useEffect, useRef, useState } from 'react';
import { FileAudio, Square, Import } from 'lucide-react';
import { isNative } from '../lib/backend';
import type { TranscriptSegment } from '@sokgi/shared/session';

interface ImportAudioViewProps {
  importProgress: { filename: string; percent: number; stage: string } | null;
  isDraggingNative?: boolean;
  busy?: boolean;
  stopping?: boolean;
  onPickNativeFiles: () => void;
  onCancelImport: () => void;
  onMockImportComplete: (title: string, segments: TranscriptSegment[]) => void;
}

export function ImportAudioView({
  importProgress,
  isDraggingNative = false,
  busy = false,
  stopping = false,
  onPickNativeFiles,
  onCancelImport,
  onMockImportComplete,
}: ImportAudioViewProps) {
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
  const activeProgress = importProgress ?? mockProgress;

  const clearBrowserTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => clearBrowserTimers, []);

  const handleStop = () => {
    if (isNative()) {
      onCancelImport();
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
      setMockProgress({ filename, percent: 20, stage: t('Decoding audio...') });

      const steps = [50, 85, 100];
      steps.forEach((pct, stepIdx) => {
        const outerId = window.setTimeout(() => {
          setMockProgress({
            filename,
            percent: pct,
            stage: pct < 100 ? t('Transcribing locally...') : 'Done',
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
    <div className="import-view" data-file-drop-target>
      <div
        className={`import-card ${isDragging ? 'is-dragging' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          if (!isNative()) setBrowserDragging(true);
        }}
        onDragLeave={() => {
          if (!isNative()) setBrowserDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setBrowserDragging(false);
          if (!isNative()) {
            handleBrowserFiles(e.dataTransfer.files);
          }
        }}
      >
        <FileAudio size={28} strokeWidth={1.5} className="import-icon" />
        <h2 className="import-title">
          {isDragging ? t('Drop audio files to transcribe') : t('Transcribe local audio files')}
        </h2>
        <p className="import-desc">
          {t('Drag & drop a WAV, MP3, M4A, FLAC, OGG, or AIFF file here, or choose from your {device}. Decoded and transcribed 100% on your device.', { device: platform.device })}
        </p>

        <input
          ref={inputRef}
          type="file"
          accept="audio/*"
          multiple
          style={{ display: 'none' }}
          onChange={(e) => handleBrowserFiles(e.target.files)}
        />

        <div className="import-actions">
          {isBusy ? (
            <button
              type="button"
              className="dock-record-btn is-recording"
              disabled={stopping}
              onClick={handleStop}
            >
              <Square size={11} fill="currentColor" strokeWidth={0} />
              <span>{stopping ? t('Stopping…') : t('Stop')}</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                className="primary-btn"
                onClick={() =>
                  isNative() ? onPickNativeFiles() : inputRef.current?.click()
                }
              >
                <Import size={14} strokeWidth={1.7} />
                <span>{t('Choose audio file')}</span>
              </button>

              {!isNative() && (
                <button
                  type="button"
                  className="dock-pill-btn"
                  onClick={() => simulateTranscribe(['lecture-recording.m4a'])}
                >
                  {t('Try sample audio')}
                </button>
              )}
            </>
          )}
        </div>

        {activeProgress && (
          <div className="import-progress">
            <div className="inspector-meta-row">
              <span className="inspector-meta-label">
                {activeProgress.stage} ({activeProgress.filename})
              </span>
              <span className="inspector-meta-value">
                {activeProgress.percent}%
              </span>
            </div>
            <div className="import-progress-bar">
              <div
                className="import-progress-fill"
                style={{ width: `${activeProgress.percent}%` }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
