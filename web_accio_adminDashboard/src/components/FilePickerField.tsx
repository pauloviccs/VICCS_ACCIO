import React, { useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, FolderOpen, Loader2 } from 'lucide-react';
import { dashboardApi } from '../lib/api';
import type { LoadingConfigResponse, LoadingVideoItem } from '../types';

export interface FilePickerFieldProps {
  token: string;
  accept: string;
  label?: string;
  hint?: string;
  value?: string;
  disabled?: boolean;
  targetField?: string;
  onUploaded: (result: {
    url: string;
    filename: string;
    sizeBytes: number;
    kind: 'video' | 'audio' | 'image';
    autoApplied: boolean;
    videos: LoadingVideoItem[];
    configState?: LoadingConfigResponse;
  }) => void | Promise<void>;
  onError?: (message: string) => void;
}

export function detectFileAcceptForField(fieldPath: string, label = ''): string | null {
  const key = `${fieldPath} ${label}`.toLowerCase();
  if (key.includes('videourl') || key.includes('video_url') || /\.(mp4|webm)\b/.test(key)) {
    return '.mp4,.webm,video/mp4,video/webm';
  }
  if (key.includes('posterurl') || key.includes('poster_url') || key.includes('imageurl') || key.includes('iconurl') || /\.(png|jpg|jpeg|webp)\b/.test(key)) {
    return '.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp';
  }
  if (key.includes('audiourl') || key.includes('audio_url') || /\.(mp3|ogg|wav)\b/.test(key)) {
    return '.mp3,.ogg,.wav,audio/mpeg,audio/ogg,audio/wav';
  }
  if (key.includes('fileurl') || key.includes('file_url') || key.includes('asseturl')) {
    return '.mp4,.webm,.mp3,.ogg,.wav,.png,.jpg,.jpeg,.webp';
  }
  return null;
}

export const FilePickerField: React.FC<FilePickerFieldProps> = ({
  token,
  accept,
  label = 'Selecionar arquivo e aplicar',
  hint = 'Clique para abrir a pasta ou arraste um arquivo aqui',
  value,
  disabled = false,
  targetField,
  onUploaded,
  onError,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [lastFile, setLastFile] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (file: File | undefined) => {
    if (!file || disabled || uploading) return;
    setError(null);
    setUploading(true);
    setProgress(0);
    try {
      const res = await dashboardApi.uploadLoadingAsset(token, file, {
        targetField,
        onProgress: (pct) => setProgress(pct),
      });
      setProgress(100);
      setLastFile(res.asset.filename);
      await onUploaded({
        url: res.asset.url,
        filename: res.asset.filename,
        sizeBytes: res.asset.sizeBytes,
        kind: res.asset.kind,
        autoApplied: res.asset.autoApplied,
        videos: res.videos || [],
        configState: res.configState,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao enviar arquivo.';
      setError(msg);
      onError?.(msg);
    } finally {
      setUploading(false);
    }
  };

  const openPicker = () => {
    if (disabled || uploading) return;
    inputRef.current?.click();
  };

  return (
    <div className="space-y-1.5">
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        disabled={disabled || uploading}
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          e.target.value = '';
          void handleFile(picked);
        }}
      />

      <button
        type="button"
        disabled={disabled || uploading}
        onClick={openPicker}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled && !uploading) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const dropped = e.dataTransfer?.files?.[0];
          void handleFile(dropped);
        }}
        className={`w-full border border-dashed px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors ${
          dragging
            ? 'border-[#F5D276] bg-[#3B1014]/80'
            : 'border-[#D89B35]/45 bg-[#120c0c] hover:border-[#F5D276]/80 hover:bg-[#1e1012]'
        } ${disabled || uploading ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {uploading ? (
            <Loader2 className="h-4 w-4 text-[#F5D276] animate-spin shrink-0" />
          ) : (
            <FolderOpen className="h-4 w-4 text-[#D89B35] shrink-0" />
          )}
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#F5D276] truncate">
              {uploading ? `Enviando e aplicando… ${progress}%` : label}
            </div>
            <div className="text-[10.5px] text-[#96877a] truncate">
              {value ? `Atual: ${value}` : hint}
            </div>
          </div>
        </div>
        <span className="shrink-0 px-2 py-0.5 text-[10px] font-display uppercase tracking-[0.1em] border border-[#D89B35]/40 text-[#f3ede2] bg-[#2B080A]/70">
          Procurar…
        </span>
      </button>

      {uploading && (
        <div className="h-1.5 w-full bg-[#0A0808] border border-[#D89B35]/25 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#9E4F1C] via-[#D89B35] to-[#F5D276] transition-all duration-150"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      {lastFile && !uploading && !error && (
        <div className="flex items-center gap-1.5 text-[11px] text-emerald-300">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Aplicado automaticamente: {lastFile}</span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-1.5 text-[11px] text-red-300">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
};
