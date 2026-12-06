import { IconX } from "../icons";

export function SessionError({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p
      role="alert"
      className="enter flex gap-2 rounded-lg border border-danger/40 px-3 py-2.5 text-meta break-words text-danger"
    >
      <span className="mt-px">
        <IconX />
      </span>
      {text}
    </p>
  );
}
