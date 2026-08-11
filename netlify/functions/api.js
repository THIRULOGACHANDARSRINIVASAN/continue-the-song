import { getStore } from "@netlify/blobs";

const META_STORE = "song-meta";

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store, max-age=0"
    }
  });
}

export default async (req, context) => {
  const url = new URL(req.url);
  const route = url.searchParams.get("route");

  try {
    if (req.method === "GET" && route === "list") {
      const meta = getStore({ name: META_STORE });
      const { blobs } = await meta.list();
      const songs = [];
      for (const b of blobs) {
        const item = await meta.get(b.key, { type: "json" });
        if (item) songs.push(item);
      }
      songs.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      return json({ songs });
    }

    if (req.method === "POST" && route === "add") {
      const body = await req.json();
      const videoId = String(body.videoId || "");
      if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) {
        return json({ error: "Invalid YouTube link." }, 400);
      }

      const meta = getStore({ name: META_STORE });
      const { blobs } = await meta.list();
      for (const b of blobs) {
        const item = await meta.get(b.key, { type: "json" });
        if (item && item.videoId === videoId) {
          return json({
            error: `"${item.title}" is already added (added ${new Date(item.createdAt).toLocaleString()}).`,
            duplicate: {
              id: item.id,
              title: item.title,
              videoId: item.videoId,
              createdAt: item.createdAt
            }
          }, 409);
        }
      }

      const id = crypto.randomUUID();
      const song = {
        id,
        title: String(body.title || "").trim() || "Untitled",
        videoId,
        start: Number(body.start) || 0,
        stop: Number(body.stop) || 10,
        answer: String(body.answer || "").trim(),
        createdAt: Date.now()
      };
      await meta.set(id, JSON.stringify(song));
      return json({ song }, 201);
    }

    if (req.method === "POST" && route === "update") {
      const id = url.searchParams.get("id");
      const meta = getStore({ name: META_STORE });
      const item = await meta.get(id, { type: "json" });
      if (!item) return json({ error: "Song not found" }, 404);

      const body = await req.json();
      const videoId = String(body.videoId || "");
      if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) {
        return json({ error: "Invalid YouTube link." }, 400);
      }
      const song = {
        ...item,
        title: String(body.title || "").trim() || "Untitled",
        videoId,
        start: Number(body.start) || 0,
        stop: Number(body.stop) || 10,
        answer: String(body.answer || "").trim()
      };
      if (song.stop <= song.start) {
        return json({ error: "Stop time must be greater than start time." }, 400);
      }
      await meta.set(id, JSON.stringify(song));
      return json({ song });
    }

    if (req.method === "DELETE" && route === "delete") {
      const id = url.searchParams.get("id");
      const meta = getStore({ name: META_STORE });
      await meta.delete(id);
      return json({ ok: true });
    }

    return json({ error: "Not found" }, 404);
  } catch (err) {
    return json({ error: String((err && err.message) || err) }, 500);
  }
};
