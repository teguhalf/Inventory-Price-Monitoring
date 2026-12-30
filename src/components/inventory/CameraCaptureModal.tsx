import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, SwitchCamera, X, AlertCircle } from 'lucide-react';

interface CameraCaptureModalProps {
  onCancel: () => void;
  onCapture: (dataUrl: string) => void;
}

export function CameraCaptureModal({ onCancel, onCapture }: CameraCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    setReady(false);
    setError(null);
    stopStream();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError('Browser atau perangkat Anda tidak mendukung akses kamera langsung.');
      return;
    }

    navigator.mediaDevices
      .getUserMedia({
        video: { facingMode, width: { ideal: 1280 }, height: { ideal: 1280 } },
        audio: false,
      })
      .then((stream) => {
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
        setReady(true);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Izin kamera ditolak. Berikan izin kamera di browser Anda untuk mengambil foto.'
            : 'Gagal membuka kamera. Pastikan perangkat memiliki kamera yang aktif.'
        );
      });

    return () => {
      active = false;
      stopStream();
    };
  }, [facingMode, stopStream]);

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || !ready) return;

    const width = video.videoWidth || 1024;
    const height = video.videoHeight || 1024;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    stopStream();
    onCapture(dataUrl);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Ambil Foto dari Kamera
          </h3>
          <button
            type="button"
            onClick={() => {
              stopStream();
              onCancel();
            }}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Tutup kamera"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {error ? (
            <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-6 text-center space-y-2">
              <AlertCircle className="mx-auto h-9 w-9 text-rose-500" />
              <p className="text-sm text-rose-700 dark:text-rose-300">{error}</p>
            </div>
          ) : (
            <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-black">
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className="h-full w-full object-cover"
              />
              {!ready && (
                <div className="absolute inset-0 flex items-center justify-center text-xs text-white/80">
                  Membuka kamera...
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
              disabled={Boolean(error)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              <SwitchCamera className="h-4 w-4" />
              Ganti Kamera
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  stopStream();
                  onCancel();
                }}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Batal
              </button>
              {!error && (
                <button
                  type="button"
                  onClick={handleCapture}
                  disabled={!ready}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                >
                  <Camera className="h-4 w-4" />
                  Ambil Gambar
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
