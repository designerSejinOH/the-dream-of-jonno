"use client";

import { useRef, useState, type ReactNode } from "react";

/** 클릭해서 고르거나 파일을 끌어다 놓는 영역 */
export function Dropzone({
  onFiles,
  multiple = false,
  disabled = false,
  className = "",
  children,
}: {
  onFiles: (files: File[]) => void;
  multiple?: boolean;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const accept = (list: FileList | null) => {
    const files = [...(list ?? [])].filter((file) => file.type.startsWith("image/"));
    if (files.length > 0) onFiles(multiple ? files : files.slice(0, 1));
  };

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        className={`dropzone ${over ? "is-over" : ""} ${className}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          setOver(false);
          if (!disabled) accept(event.dataTransfer.files);
        }}
      >
        {children}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple={multiple}
        hidden
        onChange={(event) => {
          accept(event.target.files);
          event.target.value = "";
        }}
      />
    </>
  );
}
