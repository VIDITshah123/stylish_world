"use client";

import * as React from "react";
import * as AccordionPrimitive from "@radix-ui/react-accordion";
import { ChevronDown } from "lucide-react";

export const Accordion = AccordionPrimitive.Root;

export function AccordionItem({
  className = "",
  ...props
}: React.ComponentPropsWithoutRef<typeof AccordionPrimitive.Item>) {
  return (
    <AccordionPrimitive.Item
      className={`border-b border-mist ${className}`}
      {...props}
    />
  );
}

export function AccordionTrigger({
  className = "",
  children,
  ...props
}: React.ComponentPropsWithoutRef<typeof AccordionPrimitive.Trigger>) {
  return (
    <AccordionPrimitive.Header asChild>
      <h2 className="flex">
        <AccordionPrimitive.Trigger
          className={`group flex min-h-[56px] flex-1 items-center justify-between py-3 text-left text-[15px] font-medium tracking-[0.02em] text-ink transition-colors hover:text-graphite ${className}`}
          {...props}
        >
          <span>{children}</span>
          <ChevronDown
            className="h-4 w-4 shrink-0 stroke-[1.5] text-pewter transition-transform duration-state ease-standard group-data-[state=open]:rotate-180"
            aria-hidden="true"
          />
        </AccordionPrimitive.Trigger>
      </h2>
    </AccordionPrimitive.Header>
  );
}

export function AccordionContent({
  className = "",
  children,
  ...props
}: React.ComponentPropsWithoutRef<typeof AccordionPrimitive.Content>) {
  return (
    <AccordionPrimitive.Content
      className={`overflow-hidden pb-4 text-[15px] leading-[24px] text-graphite ${className}`}
      {...props}
    >
      {children}
    </AccordionPrimitive.Content>
  );
}
