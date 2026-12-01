// PostgreSQL timestamps retain six fractional digits. Date.parse alone truncates
// a cutoff one microsecond after JST midnight to midnight and rejects that day.
export function timestampMicros(value: string): bigint {
  const match = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.(\d{1,6}))?(?:Z|[+-]\d{2}:\d{2})$/.exec(value);
  const milliseconds = Date.parse(value);
  if (!match || !Number.isFinite(milliseconds)) throw new Error("日時の形式が不正です。");
  return BigInt(milliseconds) * BigInt(1000) + BigInt((match[1] ?? "").padEnd(6, "0").slice(3));
}
