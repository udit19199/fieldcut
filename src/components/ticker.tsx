export function Ticker({ text }: { text: string }) {
  return (
    <span className="inline-flex overflow-hidden font-mono tnum">
      <span className="sr-only">{text}</span>
      {[...text].map((char, index) => (
        <span
          key={`${String(index)}-${char}`}
          aria-hidden="true"
          className="inline-block transition-[translate,opacity] duration-(--duration) ease-(--ease-out) starting:-translate-y-[60%] starting:opacity-0"
        >
          {char}
        </span>
      ))}
    </span>
  );
}
