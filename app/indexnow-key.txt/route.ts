/**
 * The IndexNow key file at `/indexnow-key.txt`. When the backend tells
 * Bing and other IndexNow engines that Oja Square pages changed
 * (`oja-backend/src/modules/marketplace/services/indexNow.service.ts`),
 * they fetch this file and check it holds the same key, which proves the
 * request comes from whoever runs oja.com.ng.
 *
 * Set the same `INDEXNOW_KEY` here and on the backend. Without it this is a 404.
 */
export const dynamic = "force-dynamic";

export function GET() {
  const key = (process.env.INDEXNOW_KEY ?? "").trim();
  if (!/^[a-zA-Z0-9-]{8,128}$/.test(key)) {
    return new Response("Not found", { status: 404 });
  }
  return new Response(key, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}
