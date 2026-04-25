'use client';

import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { cn } from '@/lib/utils/cn';

interface Props {
  /** Comma-separated MIME types or extensions. Defaults to PDF. */
  accept?: string;
  maxBytes?: number;
  onFile: (file: File) => void;
  disabled?: boolean;
  hint?: string;
}

const FALLBACK_HINT = '把简历 PDF 拖进来，或点击选择文件（≤ 8 MB）';

export function FileDrop({
  accept = 'application/pdf,.pdf',
  maxBytes = 8 * 1024 * 1024,
  onFile,
  disabled,
  hint,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [hover, setHover] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filename, setFilename] = useState<string | null>(null);

  function handle(file: File | undefined) {
    if (!file) return;
    if (file.size > maxBytes) {
      setError(`文件过大（${(file.size / 1024 / 1024).toFixed(1)}MB）`);
      return;
    }
    setError(null);
    setFilename(file.name);
    onFile(file);
  }

  function onChange(e: ChangeEvent<HTMLInputElement>) {
    handle(e.target.files?.[0]);
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setHover(false);
    if (disabled) return;
    handle(e.dataTransfer.files?.[0]);
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setHover(true);
      }}
      onDragLeave={() => setHover(false)}
      onDrop={onDrop}
      onClick={() => !disabled && inputRef.current?.click()}
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors cursor-pointer',
        hover ? 'border-foreground/50 bg-foreground/5' : 'border-foreground/20',
        disabled && 'cursor-not-allowed opacity-50',
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={onChange}
        disabled={disabled}
      />
      <p className="text-sm font-medium">{filename ?? hint ?? FALLBACK_HINT}</p>
      {error && <p className="mt-2 text-xs text-red-500">{error}</p>}
    </div>
  );
}
