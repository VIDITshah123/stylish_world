"use client";

import * as React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";

export interface DrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  side?: "right" | "left" | "bottom";
  children: React.ReactNode;
}

export function Drawer({
  open,
  onOpenChange,
  title,
  side = "right",
  children,
}: DrawerProps) {
  const positionClasses: Record<NonNullable<DrawerProps["side"]>, string> = {
    right:
      "inset-y-0 right-0 w-full max-w-[420px] rounded-t-sheet md:rounded-none",
    left: "inset-y-0 left-0 w-full max-w-[360px]",
    bottom:
      "inset-x-0 bottom-0 max-h-[88vh] rounded-t-sheet md:inset-y-0 md:right-0 md:left-auto md:max-h-none md:w-[420px] md:rounded-none",
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/40 transition-opacity duration-panel ease-standard" />
        <Dialog.Content
          aria-describedby={undefined}
          className={`fixed z-50 flex flex-col bg-paper shadow-overlay focus:outline-none ${positionClasses[side]}`}
        >
          <div className="flex items-center justify-between border-b border-mist px-5 py-4">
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
          <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
