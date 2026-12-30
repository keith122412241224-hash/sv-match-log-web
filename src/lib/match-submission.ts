import { MATCH_REQUEST_ID, type MatchSubmissionIntent } from "@/lib/match-request";

const fields = ["environment_id", "my_deck_id", "my_archetype_id", "opponent_deck_id", "opponent_archetype_id", "turn_order", "result", "rank_tier", "master_group", "grandmaster_rating"] as const;
export const MATCH_SUBMISSION_EVENT = "svml:match-submission";
export type PendingMatchSubmission = { id: string; fields: Record<string, string>; nextAction: "home" | "continue" };
const key = (userId: string) => `svml:pending-match:${userId}`;
type SubmissionPhase = "saving" | "checking";
const busy = new Map<string, SubmissionPhase>();
export const isMatchSubmitting = (userId: string) => busy.has(userId);
export const matchSubmissionPhase = (userId: string) => busy.get(userId) ?? "idle";
const announce = () => window.dispatchEvent(new Event(MATCH_SUBMISSION_EVENT));

// sessionStorage survives reload/history in this tab and is separated by user.
// A duplicated tab retains the same pending operation; independent new tabs get
// independent UUIDs. Never silently replace an unreadable/unwritable pending ID.
export function readMatchSubmission(userId: string): PendingMatchSubmission | null {
  const raw = sessionStorage.getItem(key(userId));
  if (!raw) return null;
  const value = JSON.parse(raw) as PendingMatchSubmission;
  if (!value || !MATCH_REQUEST_ID.test(value.id) || !value.fields
    || !fields.every(field => typeof value.fields[field] === "string")
    || (Object.hasOwn(value.fields, "my_build_id") && typeof value.fields.my_build_id !== "string")
    || !["home", "continue"].includes(value.nextAction)) throw Error("保存確認用の入力情報を読み取れません。別の登録を始める前に戦績を確認してください。");
  return value;
}

export function submissionForm(pending: PendingMatchSubmission) {
  const form = new FormData();
  for (const field of fields) form.set(field, pending.fields[field]);
  // Older pending matches and users with no builds omit this field entirely.
  // An explicit empty value means the user selected "構築指定なし".
  if (Object.hasOwn(pending.fields, "my_build_id")) form.set("my_build_id", pending.fields.my_build_id);
  form.set("request_id", pending.id);
  form.set("next_action", pending.nextAction);
  return form;
}

function clearMatching(userId: string, id: string, message: string) {
  if (readMatchSubmission(userId)?.id !== id) throw Error("保存の確認情報が変わりました。画面を更新してください。");
  try {
    sessionStorage.removeItem(key(userId));
    if (readMatchSubmission(userId)?.id === id) throw Error();
  } catch { throw Error(message); }
}

// Explicitly finish a missing or edited request without mutating the match.
export function releaseMatchSubmission(userId: string, id: string) {
  if (busy.has(userId)) throw Error("保存処理中です。しばらくお待ちください。");
  clearMatching(userId, id, "端末の確認情報を解除できませんでした。");
  announce();
}

export async function submitMatchSubmission<T extends { ok: boolean; status?: string }>(
  userId: string | undefined,
  form: FormData,
  save: (form: FormData, intent: MatchSubmissionIntent) => Promise<T>,
  confirmedResendId?: string
): Promise<T> {
  if (!userId) throw Error("ログインし直してください。");
  if (busy.has(userId)) throw Error("保存処理中です。しばらくお待ちください。");
  const values = Object.fromEntries(fields.map(field => [field, String(form.get(field) ?? "")]));
  if (form.has("my_build_id")) values.my_build_id = String(form.get("my_build_id"));
  let pending = readMatchSubmission(userId);
  // Stale recovery clicks must never start a new request or release a newer one.
  if ((form.get("request_id") && form.get("request_id") !== pending?.id)
    || (confirmedResendId !== undefined && (!pending || confirmedResendId !== pending.id))) {
    throw Error("保存の確認情報が変わりました。画面を更新してください。");
  }
  // Only live requests have a phase. After reload, any stored request is
  // unresolved and must remain recoverable with its original ID and payload.
  const phase: SubmissionPhase = pending ? "checking" : "saving";
  if (pending && (pending.fields.my_build_id !== values.my_build_id || fields.some(field => pending?.fields[field] !== values[field]))) {
    throw Error("未確認の保存があります。先に「保存状態を確認」を押してください。元の入力内容は保持しています。");
  }
  if (!pending) {
    pending = { id: crypto.randomUUID(), fields: values, nextAction: form.get("next_action") === "home" ? "home" : "continue" };
    const raw = JSON.stringify(pending);
    try {
      sessionStorage.setItem(key(userId), raw);
      if (sessionStorage.getItem(key(userId)) !== raw) throw Error();
    } catch { throw Error("再試行用の入力情報を端末に保存できません。ブラウザのストレージ設定を確認してください。戦績は送信していません。"); }
  }
  busy.set(userId, phase);
  announce();
  try {
    const request = submissionForm(pending);
    request.set("next_action", String(form.get("next_action") ?? pending.nextAction));
    let response: T;
    const mode = phase === "checking" && !confirmedResendId ? "check" : "save";
    try { response = await save(request, { expectedUserId: userId, mode }); }
    catch { throw Error("保存結果を確認できませんでした。入力内容を保持しています。「保存状態を確認」を押してください。"); }
    if (response.ok) {
      clearMatching(userId, pending.id, "保存済みですが端末の確認情報を更新できません。同じ登録の保存状態を再確認してください。");
    } else if (mode === "save" && response.status === "rejected") {
      clearMatching(userId, pending.id, "未登録ですが端末の確認情報を更新できません。保存状態を確認してください。");
    }
    return response;
  } finally {
    busy.delete(userId);
    announce();
  }
}
