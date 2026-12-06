"use client";

import { Composer } from "./composer";

export function Dock({ onSubmitted }: { onSubmitted?(): void }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(60px+env(safe-area-inset-bottom))] z-30 px-3 pb-3 md:bottom-0 md:left-(--rail) md:px-6 md:pb-5">
      <div className="pointer-events-auto mx-auto max-w-[760px]">
        <Composer onSubmitted={onSubmitted} />
      </div>
    </div>
  );
}
