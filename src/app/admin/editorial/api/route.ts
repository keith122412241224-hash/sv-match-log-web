import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { CreatorError, creatorClient } from "@/lib/creator/server";
import { isArticleSlug } from "@/lib/editorial-article";

export const dynamic = "force-dynamic";
const reply = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

async function readBody(req: NextRequest, max: number) {
  const stream = req.body?.getReader();
  if (!stream) throw new CreatorError("送信内容がありません。");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await stream.read();
    if (done) return Buffer.concat(chunks, size);
    size += value.length;
    if (size > max) {
      await stream.cancel();
      throw new CreatorError("データが大きすぎます。画像は1枚4MBまでです。", 413);
    }
    chunks.push(value);
  }
}

async function photo(req: NextRequest, contentType: string) {
  const limit = 4 * 1024 * 1024;
  const raw = await readBody(req, limit + 16384);
  const form = await new Response(new Uint8Array(raw), { headers: { "Content-Type": contentType } }).formData();
  const file = form.get("image");
  if (!file || typeof file === "string" || !file.size || file.size > limit)
    throw new CreatorError("4MB以下の画像を選択してください。");
  const bytes = Buffer.from(await file.arrayBuffer());
  const source = sharp(bytes, { limitInputPixels: 25000000, failOn: "error" });
  const info = await source.metadata();
  if (!["png", "jpeg", "webp"].includes(info.format ?? "") || (info.pages ?? 1) !== 1)
    throw new CreatorError("JPEG、PNG、WebPの静止画に対応しています。");
  // Normalize orientation and strip metadata. Keep slide text legible on zoom.
  for (const [edge, quality] of [[2400, 92], [1920, 84], [1600, 76]]) {
    const webp = await source.clone().rotate().resize(edge, edge, { fit: "inside", withoutEnlargement: true })
      .webp({ quality }).toBuffer();
    if (webp.length <= 1048576) return webp.toString("base64");
  }
  throw new CreatorError("画像を圧縮できませんでした。小さい画像でお試しください。", 413);
}

export async function POST(request: NextRequest) {
  try {
    if (request.headers.get("origin") !== request.nextUrl.origin)
      throw new CreatorError("操作元を確認できません。", 403);
    const { client } = await creatorClient();
    const type = request.headers.get("content-type") ?? "";
    if (type.startsWith("multipart/form-data;")) {
      const encoded = await photo(request, type);
      const result = await client.rpc("save_editorial_image", { p_base64: encoded });
      if (result.error) throw new CreatorError("画像を保存できません。再度お試しください。", 503);
      return reply({ data: result.data });
    }
    if (type.split(";")[0] !== "application/json") throw new CreatorError("JSONを指定してください。", 415);
    const body = JSON.parse((await readBody(request, 2 * 1024 * 1024)).toString("utf8"));
    const { action, slug, revision, confirmed, content } = body;
    const create = action === "save" && slug == null;
    const confirm = action === "stop" || action === "publish";
    const update = (action === "save" && !create) || confirm;
    if (!["list", "read", "save", "publish", "stop"].includes(action) ||
        ((action === "read" || update) && (typeof slug !== "string" || !isArticleSlug(slug))) ||
        (update && (!Number.isSafeInteger(revision) || revision < 1)) ||
        (confirm && (confirmed !== true || content != null)) ||
        (action === "save" && (!content || typeof content !== "object" || (create && revision != null))))
      throw new CreatorError("操作内容、対象記事、改訂番号を確認してください。");
    const result = await client.rpc("manage_editorial_article", {
      p_action: action, p_slug: slug ?? null, p_revision: revision ?? null,
      p_content: action === "save" ? content : null, p_confirmed: confirm && confirmed === true,
    });
    if (result.error) {
      if (result.error.code === "40001") throw new CreatorError("他の操作で更新されました。記事を開き直してください。", 409);
      if (result.error.code === "P0001") throw new CreatorError(result.error.message);
      throw new CreatorError("記事を処理できませんでした。再読み込みしてご確認ください。", 503);
    }
    return reply({ data: result.data });
  } catch (error) {
    if (error instanceof CreatorError) return reply({ error: error.message }, error.status);
    return reply({ error: "入力内容と画像の形式・サイズを確認してください。" }, 400);
  }
}
