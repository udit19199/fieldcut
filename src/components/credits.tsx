const LINK =
  "text-muted underline decoration-line-strong underline-offset-4 hover:text-text hover:decoration-text";

export function Credits() {
  return (
    <ul className="flex flex-col gap-1.5 text-meta text-faint md:flex-row md:flex-wrap md:gap-x-6">
      <li>
        Editor:{" "}
        <a className={LINK} href="https://github.com/storytold/filmcraft" target="_blank" rel="noreferrer">
          FilmCraft
        </a>{" "}
        v0.21.0 (open source, MIT/Apache-2.0, by the ArtCraft team)
      </li>
      <li>
        Hook ranking:{" "}
        <a className={LINK} href="https://convictionlabs.ai/hook-model" target="_blank" rel="noreferrer">
          AttentionGrab
        </a>{" "}
        by Conviction Labs
      </li>
      <li>An entry for a hiring challenge; not affiliated with Higgsfield</li>
    </ul>
  );
}
