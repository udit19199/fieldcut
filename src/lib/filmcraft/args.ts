import type { Args } from "./types";

const present = (a: Args, k: string): boolean => a[k] !== undefined && a[k] !== null;

export const num = (a: Args, k: string): number => {
  const v = a[k];
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  if (typeof n !== "number" || !Number.isFinite(n)) throw new Error(`"${k}" must be a number`);
  return n;
};

export const optNum = (a: Args, k: string): number | undefined => (present(a, k) ? num(a, k) : undefined);

export const str = (a: Args, k: string): string => {
  const v = a[k];
  if (typeof v !== "string" || v === "") throw new Error(`"${k}" must be a non-empty string`);
  return v;
};

export const optStr = (a: Args, k: string): string | undefined => (present(a, k) ? str(a, k) : undefined);

export const optBool = (a: Args, k: string): boolean | undefined => {
  if (!present(a, k)) return undefined;
  const v = a[k];
  if (typeof v !== "boolean") throw new Error(`"${k}" must be true or false`);
  return v;
};

export const oneOf = <T extends string>(a: Args, k: string, options: readonly T[]): T => {
  const v = str(a, k);
  const hit = options.find((o) => o === v);
  if (hit === undefined) throw new Error(`"${k}" must be one of: ${options.join(", ")}`);
  return hit;
};

export const optOneOf = <T extends string>(a: Args, k: string, options: readonly T[]): T | undefined =>
  present(a, k) ? oneOf(a, k, options) : undefined;
