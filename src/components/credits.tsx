const LINK = "underline decoration-line-strong underline-offset-4 hover:decoration-text";

export function Credits() {
  return (
    <ul className="space-y-1.5 text-[13px] text-muted">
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
