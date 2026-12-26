"use client";

import * as Primitive from "@radix-ui/react-dialog";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const Dialog = Primitive.Root;
export const DialogTrigger = Primitive.Trigger;
export const DialogClose = Primitive.Close;
export const DialogTitle = Primitive.Title;
export const DialogDescription = Primitive.Description;

export function DialogContent({ className, ...props }: ComponentProps<typeof Primitive.Content>) {
  return (
    <Primitive.Portal>
      <Primitive.Overlay className="fixed inset-0 z-[80] bg-black/55" />
      <Primitive.Content
        className={cn("fixed inset-0 z-[81] m-auto flex h-dvh w-full flex-col overflow-hidden bg-card text-card-foreground shadow-xl outline-none md:h-[90vh] md:w-[90vw] md:max-w-3xl md:rounded-xl md:border", className)}
        {...props}
      />
    </Primitive.Portal>
  );
}
