"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { importGuestMatches } from "@/app/actions";
import { displayGuestMatches, readGuestRecords } from "@/lib/guest-records";
import { GUEST_MATCHES_STORAGE_KEY as key, firstImportableBatch, identifyGuestMatches, removeImportedGuestMatches, withGuestWrite } from "@/lib/guest-storage";

function snapshot(raw = window.localStorage.getItem(key) ?? "[]") {
  const rows = readGuestRecords(raw);
  const visible = new Set<unknown>(displayGuestMatches(rows));
  return { raw, count: rows.length, hidden: rows.filter(row => !visible.has(row)) };
}

type Operation = "import" | "discard";

export function GuestImportPrompt({ ownerId }: { ownerId: string }) {
  const [displayed, setDisplayed] = useState<ReturnType<typeof snapshot>>({ raw: "[]", count: 0, hidden: [] });
  const [pending, setPending] = useState<Operation | null>(null);
  const [message, setMessage] = useState("");
  const busy = useRef(false);
  const importBlocked = useRef(false);
  const [storageFailed, setStorageFailed] = useState(false);
  const { count, hidden } = displayed;
  const discardCount = count - hidden.length;

  useEffect(() => {
    try {
      setDisplayed(snapshot());
    } catch {
      setMessage("端末の戦績を読み込めませんでした。データは削除していません。");
    }
  }, []);

  function stillCurrent() {
    const raw = window.localStorage.getItem(key) ?? "[]";
    if (raw === displayed.raw) return true;
    const latest = snapshot(raw);
    setDisplayed(latest);
    setMessage(latest.count ? "ゲスト戦績が変更されました。件数と内容を確認してから、もう一度操作してください。"
      : "この端末にゲスト戦績はありません。");
    return false;
  }

  async function run(operation: Operation) {
    if (busy.current || importBlocked.current || !count || (operation === "discard" && !discardCount)) return;
    busy.current = true;
    setPending(operation);
    setMessage("");
    try {
      if (!stillCurrent()) return;
      if (operation === "discard" && !window.confirm(
        `この端末のゲスト戦績${discardCount}件を破棄しますか？\nこの操作は元に戻せません。取り込み済みの正式データには影響しません。`
      )) return;

      // Imports can overlap (the server deduplicates IDs), but a discard must
      // not race an import in another tab. Never queue destructive operations.
      const locks = window.navigator?.locks;
      const execute = operation === "import" ? submit : discard;
      if (!locks) return await execute();
      const mode = operation === "import" ? "shared" : "exclusive";
      await locks.request(key + ":transfer", { mode, ifAvailable: true }, async lock => {
        if (!lock) {
          setMessage("別のタブでゲスト戦績を処理中です。完了後にもう一度操作してください。");
          return;
        }
        await execute();
      });
    } catch {
      setMessage("端末の戦績を更新できませんでした。保存設定とデータ形式を確認してください。");
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  async function discard() {
    await withGuestWrite(() => {
      // A dialog can stay open while another tab adds or edits records.
      if (!stillCurrent()) return;
      const remaining = JSON.stringify(hidden);
      if (hidden.length) window.localStorage.setItem(key, remaining);
      else window.localStorage.removeItem(key);
      setDisplayed(snapshot(remaining));
      setMessage(`この端末のゲスト戦績${discardCount}件を破棄しました。`);
    });
  }

  async function submit() {
    const submitted = await withGuestWrite(() => {
      if (!stillCurrent()) return;
      const identified = identifyGuestMatches(displayed.raw);
      window.localStorage.setItem(key, identified);
      setDisplayed(snapshot(identified));
      return identified;
    });
    if (!submitted) return;
    try {
      const rows = displayGuestMatches(readGuestRecords(submitted));
      const result = await firstImportableBatch(rows, async (batch, offset) => {
        // Never import rows edited or removed while an earlier page was in flight.
        if (offset && window.localStorage.getItem(key) !== submitted) {
          setDisplayed(snapshot());
          return { ok: false, importedIds: [], message: "ゲスト戦績が変更されました。内容を確認してから、もう一度取り込んでください。" };
        }
        const form = new FormData();
        form.set("guest_matches_json", JSON.stringify(batch));
        form.set("guest_import_owner", ownerId);
        return importGuestMatches(form);
      });
      if (result.ok && result.importedIds.length > 0) {
        importBlocked.current = true;
        try {
          await withGuestWrite(() => {
            const latest = window.localStorage.getItem(key) ?? "[]";
            const remaining = removeImportedGuestMatches(latest, submitted, result.importedIds);
            window.localStorage.setItem(key, remaining);
            setDisplayed(snapshot(remaining));
          });
          importBlocked.current = false;
        } catch {
          setStorageFailed(true);
          setMessage("DBへの取り込みは完了しましたが、端末の取り込み済み情報を更新できませんでした。重複を避けるため、この画面からの再取り込みを停止しました。再読み込みや再試行の前にホームの保存済み戦績と端末データを確認してください。");
          return;
        }
      }
      setMessage(result.message);
    } catch {
      setMessage("取り込み結果を確認できませんでした。端末の戦績は保持しています。再試行する前にホームの保存済み戦績を確認してください。");
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    return run("import");
  }

  if (count === 0) return message ? <p role="status" className="rounded-md border border-slate-200 bg-white p-3 text-sm">{message}</p> : null;

  return (
    <section className="grid gap-3 rounded-md border border-amber-200 bg-amber-50 p-4">
      {message ? <p role="status" className="text-sm font-semibold text-amber-950">{message}</p> : null}
      <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-center">
        <div>
          <h2 className="font-bold text-amber-950">ゲスト入力した戦績があります</h2>
          <p className="mt-1 text-sm leading-6 text-amber-950">この端末のゲスト戦績 {count} 件のうち、取り込める分をログイン中のアカウントに保存できます。{count > 200 && "1回に最大200件を取り込みます。"}</p>
          {hidden.length > 0 && <p className="mt-1 text-sm text-amber-950">
            形式を確認できない{hidden.length}件は破棄せず、端末に残します。
          </p>}
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <form onSubmit={onSubmit}>
            <button className="min-h-11 rounded-md bg-ink px-4 text-sm font-bold text-white" disabled={pending !== null || storageFailed} type="submit">
              {pending === "import" ? "取り込み中..." : "正式データに取り込む"}
            </button>
          </form>
          {discardCount > 0 && <button className="min-h-11 rounded-md border border-amber-300 bg-white px-4 text-sm font-bold text-amber-950" disabled={pending !== null || storageFailed} type="button"
            onClick={() => run("discard")}>
            破棄
          </button>}
        </div>
      </div>
    </section>
  );
}
