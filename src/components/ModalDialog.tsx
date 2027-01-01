"use client";

import React, { useLayoutEffect, useRef } from "react";

export interface ModalDialogProps {
  labelledBy: string;
  onClose: () => void;
  children: React.ReactNode;
  className?: string;
}

/**
 * Modal built on the native <dialog>, which keeps focus inside, closes on Escape and returns
 * focus to the button that opened it. Render it only while it should be open.
 */
export function ModalDialog({ labelledBy, onClose, children, className = "" }: ModalDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  // Layout effect, so close() runs while the element is still in the page and focus can return
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className={`m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-[#E5E0D6] bg-white p-0 text-[#162040] shadow-xl backdrop:bg-[#162040]/55 ${className}`}
    >
      <div className="p-6">{children}</div>
    </dialog>
  );
}
