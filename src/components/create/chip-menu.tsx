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

import { IconCheck } from "@/components/ui/icons";

import { chip } from "../ui";
import type { ChipMenuProps, Option } from "./chip-group";

function groupsOf(
  options: Option<string | number>[],
): { name: string; options: Option<string | number>[] }[] {
  const groups: { name: string; options: Option<string | number>[] }[] = [];
  for (const option of options) {
    const name = option.group ?? "";
    const last = groups.at(-1);
    if (last && last.name === name) {
      last.options.push(option);
    } else {
      groups.push({ name, options: [option] });
    }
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
    if (option) {
      onChange(option.value);
    }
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
        className={`pop float text-text m-0 flex max-h-[min(50dvh,var(--available-height))] flex-col overflow-y-auto rounded-md p-1 ${width}`}
      >
        {groupsOf(options).map((group) => (
          <MenuRadioGroup
            key={group.name}
            name={group.name || label}
            value={group.options.some((option) => option.value === value) ? String(value) : null}
            onValueChange={choose}
          >
            {group.name && (
              <MenuGroupLabel className="text-tag text-muted px-2.5 pt-2 pb-1">{group.name}</MenuGroupLabel>
            )}
            {group.options.map((option) => (
              <MenuRadioItem
                key={String(option.value)}
                value={String(option.value)}
                label={option.label}
                closeOnSelect
                className="text-meta text-soft data-checked:text-text data-highlighted:bg-hover data-highlighted:text-text flex h-8 w-full cursor-default items-center gap-2 rounded-sm px-2.5 text-left outline-offset-[-2px]"
              >
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                <MenuItemIndicator keepMounted className="text-text data-unchecked:invisible">
                  <IconCheck />
                </MenuItemIndicator>
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
        ))}
      </MenuContent>
    </Menu>
  );
}
