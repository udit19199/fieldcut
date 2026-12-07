"use client";

import { useEditSession } from "@/lib/session";

import { EditView } from "./edit-view";

export function EditPage() {
  return <EditView session={useEditSession()} />;
}
