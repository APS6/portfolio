import type { APIRoute } from "astro";
import { readHistory } from "../../lib/argus";

export const GET: APIRoute = async () => {
  const history = await readHistory();
  if (!history) {
    return new Response(JSON.stringify({ error: "unavailable" }), {
      status: 503,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  }
  return new Response(JSON.stringify(history), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "s-maxage=60, stale-while-revalidate=300",
    },
  });
};
