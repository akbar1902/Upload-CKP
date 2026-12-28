"use client";

import React, { useCallback, useState } from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { SikapIcon } from '@/components/ui/sikap-icon';

interface UploadDropzoneProps {
  onFileSelected: (file: File) => void;
  disabled?: boolean;
  error?: string;
}

const ACCEPTED_TYPES = [
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
];
const MAX_SIZE = 5 * 1024 * 1024;

export function UploadDropzone({ onFileSelected, disabled, error }: UploadDropzoneProps) {
  const [dragOver, setDragOver] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  const validateFile = useCallback((file: File): string | null => {
    if (!ACCEPTED_TYPES.includes(file.type) && !file.name.endsWith('.xlsx') && !file.name.endsWith('.xls')) {
      return 'Format berkas tidak didukung. Pilih berkas .xlsx atau .xls.';
    }
    if (file.size > MAX_SIZE) {
      return `Ukuran berkas melebihi batas ${MAX_SIZE / (1024 * 1024)} MB.`;
    }
    return null;
  }, []);

  const handleFile = useCallback(
    (file: File) => {
      const err = validateFile(file);
      if (err) {
        setFileError(err);
        setSelectedFile(null);
        return;
      }
      setFileError(null);
      setSelectedFile(file);
      onFileSelected(file);
    },
    [validateFile, onFileSelected]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      if (disabled) return;
      const file = e.dataTransfer.files[0];
      if (file) handleFile(file);
    },
    [disabled, handleFile]
  );

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) handleFile(file);
    },
    [handleFile]
  );

  const clearFile = () => {
    setSelectedFile(null);
    setFileError(null);
  };

  const displayError = fileError || error;

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        className={cn(
          'relative border-[1.5px] border-dashed rounded-[14px] p-8 text-center transition-[border-color,background-color] duration-150 cursor-pointer',
          disabled && 'opacity-50 cursor-not-allowed'
        )}
        style={{
          borderColor: dragOver
            ? 'var(--aksen-cerah)'
            : displayError
              ? 'var(--bahaya)'
              : selectedFile && !displayError
                ? 'var(--ok)'
                : 'var(--garis-input)',
          background: dragOver
            ? 'var(--aksen-lembut)'
            : displayError
              ? 'var(--bahaya-lembut)'
              : selectedFile && !displayError
                ? 'var(--ok-lembut)'
                : 'var(--permukaan-halus)',
        }}
      >
        <input
          type="file"
          accept=".xlsx,.xls"
          onChange={handleChange}
          disabled={disabled}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
        />

        {selectedFile && !displayError ? (
          <div className="flex flex-col items-center gap-2.5">
            <div
              className="w-11 h-11 rounded-[12px] flex items-center justify-center"
              style={{ background: 'var(--permukaan)', color: 'var(--ok-tinta)' }}
              aria-hidden="true"
            >
              <SikapIcon name="file" size={20} />
            </div>
            <div>
              <p className="text-[14px] font-medium" style={{ color: 'var(--tinta)' }}>
                {selectedFile.name}
              </p>
              <p className="angka-tabular text-[12px] mt-0.5" style={{ color: 'var(--sekunder)' }}>
                {(selectedFile.size / 1024).toFixed(1)} KB
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="relative z-10"
              onClick={(e) => {
                e.stopPropagation();
                clearFile();
              }}
            >
              <SikapIcon name="close" size={14} />
              <span>Ganti berkas</span>
            </Button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2.5">
            <div
              className="w-11 h-11 rounded-[12px] flex items-center justify-center"
              style={{
                background: dragOver ? 'var(--permukaan)' : 'var(--kontrol)',
                color: dragOver ? 'var(--aksen-tinta)' : 'var(--sekunder)',
              }}
              aria-hidden="true"
            >
              <SikapIcon name="upload" size={20} />
            </div>
            <div>
              <p className="text-[14px] font-medium" style={{ color: 'var(--tinta)' }}>
                {dragOver ? 'Lepaskan berkas Excel di sini' : 'Seret berkas Excel ke sini'}
              </p>
              <p className="text-[12.5px] mt-0.5" style={{ color: 'var(--redup)' }}>
                atau klik untuk memilih (.xlsx, .xls, maks 5 MB)
              </p>
            </div>
          </div>
        )}
      </div>

      {displayError && (
        <div
          className="flex items-start gap-2.5 p-3 rounded-[10px]"
          style={{ background: 'var(--bahaya-lembut)', color: 'var(--bahaya-tinta)' }}
          role="alert"
        >
          <SikapIcon name="warning" size={16} className="mt-0.5" />
          <p className="text-[13px] font-medium">{displayError}</p>
        </div>
      )}
    </div>
  );
}
