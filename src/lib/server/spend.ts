import { randomUUID } from "node:crypto";

import { db, transaction } from "./db";
import { HttpError } from "./http";

const UNITS = 10_000;
export const DEFAULT_CAP_USD = 2;
export const MIN_CAP_USD = 0.25;
export const MAX_CAP_USD = 100;

export type LedgerEntry = {
  id: string;
  day: string;
  kind: string;
  detail: string;
  reserved_usd: number;
  actual_usd: number | null;
  status: "reserved" | "settled" | "refunded";
  created_at: string;
};

type Row = Omit<LedgerEntry, "reserved_usd" | "actual_usd"> & { reserved: number; actual: number | null };

const capRow = db.prepare("SELECT daily_cap FROM account WHERE user_id = ?");
const setCapRow = db.prepare(
  "INSERT INTO account (user_id, daily_cap) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET daily_cap = excluded.daily_cap",
);
const spentRow = db.prepare(
  "SELECT COALESCE(SUM(COALESCE(actual, reserved)), 0) AS used FROM spend WHERE user_id = ? AND day = ? AND status <> 'refunded'",
);
const insert = db.prepare(
  "INSERT INTO spend (id, user_id, day, kind, detail, reserved, actual, status, created_at) VALUES (?, ?, ?, ?, ?, ?, NULL, 'reserved', ?)",
);
const settleRow = db.prepare("UPDATE spend SET actual = ?, status = ? WHERE id = ? AND status = 'reserved'");
const ledgerRows = db.prepare(
  "SELECT id, day, kind, detail, reserved, actual, status, created_at FROM spend WHERE user_id = ? AND day >= ? ORDER BY created_at DESC LIMIT 500",
);

const ledgerTotal = db.prepare(
  "SELECT COALESCE(SUM(COALESCE(actual, reserved)), 0) AS total FROM spend WHERE user_id = ? AND day >= ? AND status <> 'refunded'",
);

const units = (usd: number) => Math.round(usd * UNITS);
const usd = (value: number) => value / UNITS;
const today = () => new Date().toISOString().slice(0, 10);
const money = (value: number) => `$${value.toFixed(2)}`;

export const capUsd = (userId: string): number =>
  usd((capRow.get(userId) as { daily_cap: number } | undefined)?.daily_cap ?? units(DEFAULT_CAP_USD));

export function setCap(userId: string, value: number): number {
  if (!Number.isFinite(value) || value < MIN_CAP_USD || value > MAX_CAP_USD) {
    throw new HttpError(400, `Set a daily cap between ${money(MIN_CAP_USD)} and ${money(MAX_CAP_USD)}.`);
  }
  setCapRow.run(userId, units(value));
  return capUsd(userId);
}

export const spentTodayUsd = (userId: string): number =>
  usd((spentRow.get(userId, today()) as { used: number }).used);

const resetIn = () => {
  const hours = Math.ceil((Date.parse(`${today()}T00:00:00Z`) + 86_400_000 - Date.now()) / 3_600_000);
  return `at 00:00 UTC, in about ${hours} h`;
};

export function reserve(userId: string, kind: string, detail: string, maxUsd: number): string {
  return transaction(() => {
    const cap = capUsd(userId);
    const spent = spentTodayUsd(userId);
    if (units(spent) + units(maxUsd) > units(cap)) {
      throw new HttpError(
        429,
        `This needs up to ${money(maxUsd)}, which would pass your daily spend cap of ${money(cap)} (${money(spent)} used today). Raise the cap in Fieldcut settings or wait for the reset ${resetIn()}.`,
      );
    }
    const id = randomUUID();
    insert.run(id, userId, today(), kind, detail.slice(0, 200), units(maxUsd), new Date().toISOString());
    return id;
  });
}

export const settle = (id: string, actualUsd: number): void => {
  settleRow.run(units(actualUsd), "settled", id);
};

export const refund = (id: string): void => {
  settleRow.run(0, "refunded", id);
};

export function ledger(userId: string, days: number): { entries: LedgerEntry[]; total_usd: number } {
  const since = new Date(Date.now() - (days - 1) * 86_400_000).toISOString().slice(0, 10);
  const entries = (ledgerRows.all(userId, since) as Row[]).map(({ reserved, actual, ...row }) => ({
    ...row,
    reserved_usd: usd(reserved),
    actual_usd: actual === null ? null : usd(actual),
  }));
  return { entries, total_usd: usd((ledgerTotal.get(userId, since) as { total: number }).total) };
}

export const spendingView = (userId: string) => ({
  daily_cap_usd: capUsd(userId),
  spent_today_usd: spentTodayUsd(userId),
  ledger: ledger(userId, 30),
});

export type Spending = ReturnType<typeof spendingView>;
