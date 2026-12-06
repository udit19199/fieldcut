"use client";

import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { IconCheck } from "../icons";
import { chip } from "../ui";

export function Popover({
  label,
  trigger,
  triggerClass,
  side = "top",
  align = "start",
  children,
}: {
  label: string;
  trigger: ReactNode;
  triggerClass: string;
  side?: "top" | "bottom";
  align?: "start" | "end";
  children(close: () => void): ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const keys = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        root.current?.querySelector<HTMLButtonElement>("button")?.focus();
      }
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        const items = [...(panel.current?.querySelectorAll<HTMLElement>("[role='menuitemradio']") ?? [])];
        if (items.length === 0) return;
        event.preventDefault();
        const index = items.indexOf(document.activeElement as HTMLElement);
        const next = event.key === "ArrowDown" ? index + 1 : index - 1;
        items[(next + items.length) % items.length]?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", keys);
    const first = panel.current?.querySelector<HTMLElement>("[aria-checked='true'], input, button");
    first?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", keys);
    };
  }, [open]);

  const place = `${side === "top" ? "bottom-full mb-2" : "top-full mt-2"} ${align === "start" ? "left-0" : "right-0"}`;
  const origin = `${side === "top" ? "bottom" : "top"} ${align === "start" ? "left" : "right"}`;

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={id}
        aria-label={label}
        className={triggerClass}
        onClick={() => {
          setShown(true);
          setOpen(!open);
        }}
      >
        {trigger}
      </button>
      <div
        ref={panel}
        id={id}
        inert={!open}
        style={{ transformOrigin: origin }}
        onTransitionEnd={(event) => {
          if (!open && event.target === event.currentTarget) setShown(false);
        }}
        className={`float absolute z-30 rounded-xl p-1 transition-[opacity,transform,visibility] ${place} ${open ? "visible scale-100 opacity-100 duration-(--duration-pop) ease-(--ease-out)" : "invisible scale-[0.97] opacity-0 duration-(--duration-exit) ease-(--ease-out)"}`}
      >
        {(open || shown) && children(() => setOpen(false))}
      </div>
    </div>
  );
}

export type Option<T> = { value: T; label: string; hint?: string; group?: string };

export function ChipMenu<T extends string | number>({
  label,
  icon,
  display,
  options,
  value,
  onChange,
  width = "w-44",
}: {
  label: string;
  icon?: ReactNode;
  display: string;
  options: Option<T>[];
  value: T;
  onChange(value: T): void;
  width?: string;
}) {
  return (
    <Popover
      label={`${label}: ${display}`}
      triggerClass={chip(false)}
      trigger={
        <>
          {icon}
          {display}
        </>
      }
    >
      {(close) => (
        <div
          role="menu"
          aria-label={label}
          className={`flex max-h-[50dvh] flex-col overflow-y-auto ${width}`}
        >
          {options.map((option, index) => (
            <div key={String(option.value)}>
              {option.group && option.group !== options[index - 1]?.group && (
                <p className="px-2.5 pt-2 pb-1 text-caps font-medium text-faint uppercase">{option.group}</p>
              )}
              <button
                type="button"
                role="menuitemradio"
                aria-checked={option.value === value}
                onClick={() => {
                  onChange(option.value);
                  close();
                }}
                className="flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-left text-label text-muted outline-offset-[-2px] hover:bg-pressed hover:text-text aria-checked:text-text"
              >
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                {option.hint && (
                  <span className="shrink-0 font-mono text-meta text-faint tnum">{option.hint}</span>
                )}
                <span className={option.value === value ? "text-accent" : "invisible"}>
                  <IconCheck size={14} />
                </span>
              </button>
            </div>
          ))}
        </div>
      )}
    </Popover>
  );
}
