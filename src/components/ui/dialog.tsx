import * as Dialog from "@radix-ui/react-dialog";
import type { ReactNode } from "react";

export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
  testId,
  wide = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  testId?: string;
  wide?: boolean;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px]" />
        <Dialog.Content
          data-testid={testId}
          className={
            wide
              ? "fixed left-1/2 top-1/2 z-50 max-h-[min(100%-2rem,42rem)] w-[min(100%-2rem,44rem)] -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-2xl border border-line bg-white p-5 shadow-2xl"
              : "fixed left-1/2 top-1/2 z-50 max-h-[min(100%-2rem,40rem)] w-[min(100%-2rem,36rem)] -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-2xl border border-line bg-white p-5 shadow-2xl"
          }
        >
          <Dialog.Title className="text-xs font-semibold tracking-[0.16em] text-gold">{title}</Dialog.Title>
          {description ? <Dialog.Description className="mt-2 text-sm text-muted">{description}</Dialog.Description> : null}
          <div className="mt-4">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
