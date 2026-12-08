"use client";

import * as React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";

export function Modal({
  open,
  onOpenChange,
  title,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/40" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-32px)] max-w-[560px] -translate-x-1/2 -translate-y-1/2 rounded-control border border-mist bg-paper p-6 shadow-overlay focus:outline-none"
        >
          <div className="mb-4 flex items-center justify-between gap-4">
            <Dialog.Title className="font-text text-[18px] font-medium text-ink">
              {title}
            </Dialog.Title>
            <Dialog.Close
              aria-label={`Close ${title}`}
              className="flex h-[44px] w-[44px] items-center justify-center rounded-control text-ink hover:bg-fog"
            >
              <X className="h-5 w-5 stroke-[1.5]" />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
