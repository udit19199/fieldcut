import { useMemo, useSyncExternalStore } from "react";

export function useObjectUrl(blob: Blob | null): string | null {
  const link = useMemo(() => {
    let url: string | null = null;
    return {
      subscribe(changed: () => void) {
        if (!blob) return () => undefined;
        const made = URL.createObjectURL(blob);
        url = made;
        changed();
        return () => {
          URL.revokeObjectURL(made);
          url = null;
        };
      },
      get: () => url,
    };
  }, [blob]);
  return useSyncExternalStore(link.subscribe, link.get, () => null);
}
