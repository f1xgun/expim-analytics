import { AlertTriangle } from "lucide-react";

import { ModalDialog } from "./ModalDialog";

export interface ConfirmDialogState {
  title: string;
  description: string;
  confirmLabel: string;
  tone: "danger" | "neutral";
  onConfirm: () => Promise<void>;
}

interface ConfirmDialogProps {
  dialog: ConfirmDialogState | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDialog({ dialog, busy, onCancel, onConfirm }: ConfirmDialogProps) {
  if (!dialog) {
    return null;
  }

  return (
    <ModalDialog title={dialog.title} locked={busy} errorMessage={null} onClose={onCancel}>
      <div className="space-y-4 px-5 py-4">
        <div className="flex items-start gap-3">
          {dialog.tone === "danger" && (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600">
              <AlertTriangle className="h-5 w-5" />
            </div>
          )}
          <p className="text-sm leading-relaxed text-slate-600">{dialog.description}</p>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-200 px-4 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
          >
            Отмена
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`inline-flex h-10 items-center justify-center rounded-lg px-4 text-sm font-medium text-white transition disabled:opacity-50 ${
              dialog.tone === "danger"
                ? "bg-red-600 hover:bg-red-700"
                : "bg-slate-900 hover:bg-slate-800"
            }`}
          >
            {busy ? "Выполняем..." : dialog.confirmLabel}
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
