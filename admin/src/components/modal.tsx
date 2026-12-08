"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * 네이티브 <dialog> 기반 모달: ESC, 포커스 가두기, 최상단 레이어를 브라우저가 처리합니다.
 * 바깥(배경)을 클릭하면 닫힙니다. busy일 때는 닫히지 않습니다.
 */
export function Modal({
  open,
  onClose,
  busy = false,
  size = "md",
  label,
  children,
}: {
  open: boolean;
  onClose: () => void;
  busy?: boolean;
  size?: "sm" | "md" | "lg";
  label: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const requestClose = () => {
    if (!busy) onClose();
  };

  return (
    <dialog
      ref={ref}
      aria-label={label}
      className={`modal modal-${size}`}
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      onClick={(event) => {
        if (event.target === ref.current) requestClose();
      }}
    >
      {open ? <div className="modal-surface">{children}</div> : null}
    </dialog>
  );
}
