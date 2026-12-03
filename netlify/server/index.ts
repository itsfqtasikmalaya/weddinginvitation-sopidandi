import type { Config } from "@netlify/server";
import { desc, lt } from "drizzle-orm";
import { drizzle } from "drizzle-orm/netlify-db";
import { rsvps } from "../../db/schema.ts";

export const config: Config = { path: "/api/rsvp" };

const db = drizzle({});
const pageSize = 12;
const maxBodyBytes = 8192;
const headers = { "Cache-Control": "no-store" };
const publicFields = { id: rsvps.id, name: rsvps.name, attendance: rsvps.attendance, wish: rsvps.wish };

function invalid(message: string, status = 400) {
  return Response.json({ error: message }, { status, headers });
}

async function readSubmission(request: Request): Promise<typeof rsvps.$inferInsert | null> {
  if (!request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let byteCount = 0;
  let body = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    byteCount += value.byteLength;
    if (byteCount > maxBodyBytes) {
      await reader.cancel();
      return null;
    }
    body += decoder.decode(value, { stream: true });
  }

  try {
    const submission = JSON.parse(body + decoder.decode());
    if (!submission || typeof submission !== "object") return null;
    const name = typeof submission.name === "string" ? submission.name.trim() : "";
    const wish = typeof submission.wish === "string" ? submission.wish.trim() : null;
    const { attendance, guestCount } = submission;
    if (!name || name.length > 80 || wish === null || wish.length > 500 || /\0/.test(name + wish)) return null;
    if (attendance !== "attending" && attendance !== "not_attending") return null;
    if (!Number.isInteger(guestCount) || guestCount < 1 || guestCount > 5) return null;
    return { name, attendance, wish, guestCount: attendance === "attending" ? guestCount : 0 };
  } catch {
    return null;
  }
}

export default async function handleRsvp(request: Request) {
  const url = new URL(request.url);
  if (url.pathname !== "/api/rsvp") return invalid("Halaman tidak ditemukan.", 404);

  try {
    if (request.method === "GET") {
      const before = url.searchParams.get("before");
      const cursor = before === null ? undefined : Number(before);
      if (cursor !== undefined && (!Number.isInteger(cursor) || cursor < 1 || cursor > 2147483647)) {
        return invalid("Halaman ucapan tidak valid.");
      }
      const rows = await db.select(publicFields)
        .from(rsvps)
        .where(cursor === undefined ? undefined : lt(rsvps.id, cursor))
        .orderBy(desc(rsvps.id))
        .limit(pageSize + 1);
      return Response.json({ items: rows.slice(0, pageSize), next: rows.length > pageSize ? rows[pageSize - 1].id : null }, { headers });
    }

    if (request.method === "POST") {
      if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
        return invalid("Format kiriman tidak didukung.", 415);
      }
      if (Number(request.headers.get("content-length")) > maxBodyBytes) {
        return invalid("Kiriman terlalu panjang.", 413);
      }
      const submission = await readSubmission(request);
      if (!submission) return invalid("Periksa nama, status kehadiran, jumlah tamu, dan panjang ucapan.");
      const [item] = await db.insert(rsvps).values(submission).returning(publicFields);
      return Response.json({ item }, { status: 201, headers });
    }

    return new Response(null, { status: 405, headers: { ...headers, Allow: "GET, POST" } });
  } catch (error) {
    const cause = error instanceof Error ? (error.cause ?? error) : null;
    const code = cause && typeof cause === "object" && "code" in cause ? cause.code : null;
    console.error("RSVP storage request failed.", typeof code === "string" && /^[A-Z0-9_]{1,32}$/.test(code) ? code : "");
    return invalid("Buku ucapan sedang tidak tersedia. Silakan coba lagi.", 503);
  }
}
