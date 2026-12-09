import { IconX } from "@/components/ui/icons";

export function SessionError({ text }: { text: string | null }) {
  if (!text) {
    return null;
  }
  return (
    <p
      role="alert"
      className="enter border-danger/40 text-meta text-danger flex gap-2 rounded-md border px-3 py-2.5 break-words"
    >
      <span className="mt-px">
        <IconX />
      </span>
      {text}
    </p>
  );
}
