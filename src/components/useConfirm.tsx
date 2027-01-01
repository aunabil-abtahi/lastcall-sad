"use client";

import React, { useCallback, useState } from "react";
import { ModalDialog } from "./ModalDialog";

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel: string;
  /** Red confirm button, for actions that remove or block something. */
  danger?: boolean;
}

/**
 * Asks before a serious action:
 *   const { confirm, confirmDialog } = useConfirm();
 *   if (!(await confirm({ ... }))) return;
 * Render `confirmDialog` once anywhere in the component.
 */
export function useConfirm() {
  const [request, setRequest] = useState<
    (ConfirmOptions & { resolve: (accepted: boolean) => void }) | null
  >(null);

  const confirm = useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => setRequest({ ...options, resolve })),
    []
  );

  const answer = (accepted: boolean) => {
    request?.resolve(accepted);
    setRequest(null);
  };

  const confirmDialog = request ? (
    <ModalDialog labelledBy="confirm-title" onClose={() => answer(false)} className="max-w-md">
      <h2 id="confirm-title" className="font-display text-lg font-bold">
        {request.title}
      </h2>
      <p className="mt-2 text-sm text-[#4B5563]">{request.message}</p>
      <div className="mt-5 flex justify-end gap-2">
        <button
          type="button"
          onClick={() => answer(false)}
          className="rounded-lg border border-[#E5E0D6] bg-white px-4 py-2 text-sm font-medium hover:bg-[#F2EFE9] cursor-pointer"
        >
          Go back
        </button>
        <button
          type="button"
          onClick={() => answer(true)}
          className={`rounded-lg px-4 py-2 text-sm font-semibold text-white cursor-pointer ${
            request.danger ? "bg-[#B91C1C] hover:bg-[#991B1B]" : "bg-[#162040] hover:bg-[#1E2954]"
          }`}
        >
          {request.confirmLabel}
        </button>
      </div>
    </ModalDialog>
  ) : null;

  return { confirm, confirmDialog };
}
