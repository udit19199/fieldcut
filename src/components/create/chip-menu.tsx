"use client";

import {
  Menu,
  MenuContent,
  MenuGroupLabel,
  MenuItemIndicator,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from "@ui-sdk/react/menu";
import { IconCheck } from "../icons";
import { chip } from "../ui";
import type { ChipMenuProps, Option } from "./chip-group";

function groupsOf(
  options: Option<string | number>[],
): { name: string; options: Option<string | number>[] }[] {
  const groups: { name: string; options: Option<string | number>[] }[] = [];
  for (const option of options) {
    const name = option.group ?? "";
    const last = groups.at(-1);
    if (last && last.name === name) last.options.push(option);
    else groups.push({ name, options: [option] });
  }
  return groups;
}

export default function ChipMenuView({
  label,
  icon,
  display,
  options,
  value,
  onChange,
  width = "w-44",
}: ChipMenuProps<string | number>) {
  const choose = (next: string) => {
    const option = options.find((entry) => String(entry.value) === next);
    if (option) onChange(option.value);
  };
  return (
    <Menu>
      <MenuTrigger aria-label={`${label}: ${display}`} className={chip(false)}>
        {icon}
        {display}
      </MenuTrigger>
      <MenuContent
        side="top"
        align="start"
        sideOffset={8}
        collisionPadding={12}
        className={`pop float m-0 flex max-h-[min(50dvh,var(--available-height))] flex-col overflow-y-auto rounded-xl border-0 p-1 text-text ${width}`}
      >
        {groupsOf(options).map((group) => (
          <MenuRadioGroup
            key={group.name}
            name={group.name || label}
            value={group.options.some((option) => option.value === value) ? String(value) : null}
            onValueChange={choose}
          >
            {group.name && (
              <MenuGroupLabel className="px-2.5 pt-2 pb-1 text-caps font-medium text-faint uppercase">
                {group.name}
              </MenuGroupLabel>
            )}
            {group.options.map((option) => (
              <MenuRadioItem
                key={String(option.value)}
                value={String(option.value)}
                label={option.label}
                closeOnSelect
                className="flex h-8 w-full cursor-default items-center gap-2 rounded-lg px-2.5 text-left text-label text-muted outline-offset-[-2px] data-checked:text-text data-highlighted:bg-pressed data-highlighted:text-text"
              >
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                {option.hint && (
                  <span className="shrink-0 font-mono text-meta text-faint tnum">{option.hint}</span>
                )}
                <MenuItemIndicator keepMounted className="text-accent data-unchecked:invisible">
                  <IconCheck size={14} />
                </MenuItemIndicator>
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
        ))}
      </MenuContent>
    </Menu>
  );
}
