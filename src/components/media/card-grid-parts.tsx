"use client";

import { createParts } from "@ui-sdk/react/primitive";

import { cardGrid } from "./card-grid";

export const { Root: CardGrid, Item: CardGridItem } = createParts(cardGrid, { root: "ul", item: "button" });
