import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

const API = "/.netlify/functions/api";

function fmt(sec) {
  if (!Number.isFinite(sec)) return "00:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function extractVideoId(input) {
  const s = String(input).trim();
  let m = s.match(/youtu\.be\/([A-Za-z0-9_-]{11})/);
  if (m) return m[1];
  m = s.match(/[?&]v=([A-Za-z0-9_-]{11})/);
  if (m) return m[1];
  m = s.match(/\/(?:embed|shorts|v)\/([A-Za-z0-9_-]{11})/);
  if (m) return m[1];
  return null;
}

async function listSongs() {
  const res = await fetch(`${API}?route=list`, { cache: "no-store" });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Could not load songs.");
  return data.songs || [];
}

async function addSongRequest(payload) {
  const res = await fetch(`${API}?route=add`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || "Could not add the song.");
    err.data = data;
    throw err;
  }
  return data.song;
}

async function deleteSongRequest(id) {
  const res = await fetch(`${API}?route=delete&id=${encodeURIComponent(id)}`, {
    method: "DELETE"
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Could not delete the song.");
}

async function updateSongRequest(id, payload) {
  const res = await fetch(`${API}?route=update&id=${encodeURIComponent(id)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Could not update the song.");
  return data.song;
}

function App() {
  const [screen, setScreen] = useState("home");
  const [songs, setSongs] = useState([]);
  const [current, setCurrent] = useState(null);
  const [round, setRound] = useState(0);
  const [phase, setPhase] = useState("ready");
  const [answerShown, setAnswerShown] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [dupId, setDupId] = useState(null);
  const [ytReady, setYtReady] = useState(false);
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState({ title: "", url: "", start: 0, stop: 10, answer: "" });
  const [previewing, setPreviewing] = useState(false);
  const playerRef = useRef(null);
  const timerRef = useRef(null);
  const addFormRef = useRef(null);

  useEffect(() => {
    listSongs().then(setSongs).catch(() => setError("Could not load saved songs."));
  }, []);

  useEffect(() => {
    const createPlayer = () => {
      if (!window.YT) return;
      playerRef.current = new window.YT.Player("yt-player", {
        width: 300,
        height: 200,
        playerVars: {
          controls: 0,
          disablekb: 1,
          fs: 0,
          modestbranding: 1,
          rel: 0,
          iv_load_policy: 3
        },
        events: {
          onReady: () => setYtReady(true)
        }
      });
    };
    if (window.YT) {
      createPlayer();
    } else {
      window.onYouTubeIframeAPIReady = createPlayer;
      if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
        const tag = document.createElement("script");
        tag.src = "https://www.youtube.com/iframe_api";
        document.body.appendChild(tag);
      }
    }
    return () => clearTimeout(timerRef.current);
  }, []);

  const stopVideo = () => {
    clearTimeout(timerRef.current);
    try { playerRef.current?.pauseVideo(); } catch {}
    try { playerRef.current?.stopVideo(); } catch {}
    try { playerRef.current?.clearVideo?.(); } catch {}
  };

  const playSong = (song) => {
    clearTimeout(timerRef.current);
    stopVideo();
    setCurrent(song);
    setAnswerShown(false);
    setPhase("ready");
    setRound((r) => r + 1);
    setScreen("game");
    setError("");
  };

  const nextRound = () => {
    if (!songs.length) return setError("Add at least one song first.");
    const song = songs[Math.floor(Math.random() * songs.length)];
    playSong(song);
  };

  const startGame = () => {
    if (!songs.length) return setError("Add at least one song first.");
    setRound(0);
    nextRound();
  };

  const playClip = () => {
    const p = playerRef.current;
    if (!p || !current || !ytReady) return;
    clearTimeout(timerRef.current);
    try {
      p.loadVideoById({
        videoId: current.videoId,
        startSeconds: current.start,
        endSeconds: current.stop
      });
      p.playVideo();
    } catch {
      return;
    }
    setPhase("playing");
    const duration = Math.max(0.1, current.stop - current.start);
    timerRef.current = setTimeout(() => {
      try { p.pauseVideo(); } catch {}
      setPhase("stopped");
    }, duration * 1000);
  };

  const reveal = () => {
    const p = playerRef.current;
    setAnswerShown(true);
    setPhase("answer");
    if (p && ytReady) {
      clearTimeout(timerRef.current);
      try {
        p.loadVideoById({
          videoId: current.videoId,
          startSeconds: current.stop
        });
        p.playVideo();
      } catch {}
    }
  };

  const addSong = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    setError("");
    try {
      const fd = new FormData(form);
      const url = String(fd.get("url") || "").trim();
      const videoId = extractVideoId(url);
      if (!videoId) throw new Error("That doesn't look like a valid YouTube link.");
      const start = Number(fd.get("start") || 0);
      const stop = Number(fd.get("stop") || 10);
      if (stop <= start) throw new Error("Stop time must be greater than start time.");
      const song = await addSongRequest({
        title: String(fd.get("title") || ""),
        videoId,
        start,
        stop,
        answer: String(fd.get("answer") || "")
      });
      form.reset();
      setDupId(null);
      setSongs((prev) => [song, ...prev]);
    } catch (err) {
      setError(err.message || "Could not add the song.");
      const dup = err.data && err.data.duplicate;
      setDupId(dup ? dup.id : null);
      if (dup) {
        requestAnimationFrame(() => {
          document.getElementById(`song-${dup.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const removeSong = async (id) => {
    setError("");
    try {
      await deleteSongRequest(id);
      setSongs((prev) => prev.filter((s) => s.id !== id));
    } catch (err) {
      setError(err.message || "Could not delete the song.");
    }
  };

  const openEdit = (s) => {
    stopVideo();
    setDraft({
      title: s.title,
      url: `https://www.youtube.com/watch?v=${s.videoId}`,
      start: s.start,
      stop: s.stop,
      answer: s.answer || ""
    });
    setPreviewing(false);
    setError("");
    setEditing(s);
  };

  const closeEdit = () => {
    stopVideo();
    clearTimeout(timerRef.current);
    setPreviewing(false);
    setEditing(null);
  };

  const previewClip = () => {
    const p = playerRef.current;
    if (!p || !ytReady) return;
    const videoId = extractVideoId(draft.url);
    if (!videoId) return;
    const start = Number(draft.start) || 0;
    const stop = Number(draft.stop) || 10;
    clearTimeout(timerRef.current);
    try {
      p.loadVideoById({ videoId, startSeconds: start, endSeconds: stop });
      p.playVideo();
    } catch {
      return;
    }
    setPreviewing(true);
    const duration = Math.max(0.1, stop - start);
    timerRef.current = setTimeout(() => {
      try { p.pauseVideo(); } catch {}
      setPreviewing(false);
    }, duration * 1000);
  };

  const previewAdd = () => {
    const form = addFormRef.current;
    if (!form) return;
    const p = playerRef.current;
    if (!p || !ytReady) return;
    const fd = new FormData(form);
    const videoId = extractVideoId(String(fd.get("url") || "").trim());
    if (!videoId) return;
    const start = Number(fd.get("start") || 0);
    const stop = Number(fd.get("stop") || 10);
    clearTimeout(timerRef.current);
    try {
      p.loadVideoById({ videoId, startSeconds: start, endSeconds: stop });
      p.playVideo();
    } catch {
      return;
    }
    setPreviewing(true);
    const duration = Math.max(0.1, stop - start);
    timerRef.current = setTimeout(() => {
      try { p.pauseVideo(); } catch {}
      setPreviewing(false);
    }, duration * 1000);
  };

  const saveSong = async (e) => {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    setError("");
    try {
      const videoId = extractVideoId(draft.url);
      if (!videoId) throw new Error("That doesn't look like a valid YouTube link.");
      const start = Number(draft.start) || 0;
      const stop = Number(draft.stop) || 10;
      if (stop <= start) throw new Error("Stop time must be greater than start time.");
      const song = await updateSongRequest(editing.id, {
        title: draft.title,
        videoId,
        start,
        stop,
        answer: draft.answer
      });
      stopVideo();
      setEditing(null);
      setSongs((prev) => prev.map((s) => (s.id === song.id ? song : s)));
    } catch (err) {
      setError(err.message || "Could not update the song.");
    } finally {
      setBusy(false);
    }
  };

  const homeScreen = (
    <div className="app">
      <header>
        <div className="logo">🎵</div>
        <h1>Continue the Song</h1>
        <p>Family Music Challenge</p>
      </header>
      {error && <div className="error">{error}</div>}
      <main className="home-grid">
        <section className="card">
          <h2>🎵 Add Songs</h2>
          <p className="muted">Paste a YouTube link and set where the music should stop.</p>
          <form ref={addFormRef} onSubmit={addSong} className="form">
            <input name="title" placeholder="Song title"/>
            <input name="url" type="url" placeholder="https://www.youtube.com/watch?v=..." required/>
            <div className="two">
              <label>Start (seconds)<input name="start" type="number" min="0" step="0.1" defaultValue="0"/></label>
              <label>Stop (seconds)<input name="stop" type="number" min="0.1" step="0.1" defaultValue="10"/></label>
            </div>
            <textarea name="answer" placeholder="Lyrics to reveal after the stop..."></textarea>
            <div className="mark">
              <button type="button" className="big replay" onClick={previewAdd}>{previewing ? "🔊 Playing…" : "▶️ Preview"}</button>
              <button className="primary" disabled={busy}>{busy ? "Adding…" : "➕ Add Song"}</button>
            </div>
          </form>
          <p className="muted small-note">If a video is already added, it will be skipped.</p>
        </section>

        <section className="card">
          <h2>📋 Song Library <span className="count">{songs.length}</span></h2>
          <p className="muted">All songs currently added to the game.</p>
          {!songs.length && <p className="muted">No songs yet — add one on the left.</p>}
          <div className="song-list">
            {songs.map((s, i) => (
              <div className={`song-row${dupId === s.id ? " highlight" : ""}`} id={`song-${s.id}`} key={s.id}>
                <div className="song-info">
                  <b>Track {i + 1}</b>
                  <small>{fmt(s.start)} → {fmt(s.stop)}</small>
                  <small className="added-note">Added {new Date(s.createdAt).toLocaleString()}</small>
                  {dupId === s.id && <small className="dup-note">⚠️ Duplicate — already added.</small>}
                </div>
                <div className="row-actions">
                  <button className="play-now" onClick={() => playSong(s)}>▶️ Play</button>
                  <button className="edit" onClick={() => openEdit(s)}>Edit</button>
                  <button className="danger" onClick={() => removeSong(s.id)}>Delete</button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>
      <button className="start" onClick={startGame} disabled={!songs.length}>🎮 START GAME</button>
      {editing && (
        <div className="modal-backdrop" onClick={closeEdit}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>✏️ Edit Song</h2>
            {error && <div className="error">{error}</div>}
            <form onSubmit={saveSong} className="form">
              <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="Song title"/>
              <input value={draft.url} onChange={(e) => setDraft({ ...draft, url: e.target.value })} type="url" placeholder="https://www.youtube.com/watch?v=..." required/>
              <div className="two">
                <label>Start (seconds)<input value={draft.start} onChange={(e) => setDraft({ ...draft, start: e.target.value })} type="number" min="0" step="0.1"/></label>
                <label>Stop (seconds)<input value={draft.stop} onChange={(e) => setDraft({ ...draft, stop: e.target.value })} type="number" min="0.1" step="0.1"/></label>
              </div>
              <textarea value={draft.answer} onChange={(e) => setDraft({ ...draft, answer: e.target.value })} placeholder="Lyrics to reveal after the stop..."></textarea>
              <div className="mark">
                <button type="button" className="big replay" onClick={previewClip}>{previewing ? "🔊 Playing…" : "▶️ Preview"}</button>
                <button className="primary" disabled={busy}>{busy ? "Saving…" : "💾 Save"}</button>
              </div>
            </form>
            <button className="ghost close" onClick={closeEdit}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );

  const gameScreen = (
    <div className="app game">
      <header className="game-head">
        <button className="ghost" onClick={() => { stopVideo(); setCurrent(null); setAnswerShown(false); setPhase("ready"); setScreen("home"); }}>← Library</button>
        <div className="round-label">🎵 ROUND {round}</div>
        <div className="scores"><span>🎵 {songs.length} songs</span></div>
      </header>

      <main className="game-card">
        <div className="round-label">🎵 YOUR TURN</div>
        <h1>{phase === "ready" ? "Ready?" : phase === "playing" ? "Listen carefully..." : phase === "stopped" ? "⏸️ STOP!" : "🎉 ANSWER"}</h1>
        <p className="song-name">{phase === "ready" ? "A random song is waiting" : current ? `Track ${songs.findIndex((s) => s.id === current.id) + 1}` : ""}</p>

        {phase === "ready" && <button className="big primary" onClick={playClip}>▶️ PLAY</button>}
        {phase === "playing" && <div className="playing"><span>🔊</span><div className="bars"><i/><i/><i/><i/><i/></div></div>}
        {phase === "stopped" && !answerShown && <>
          <div className="turn">🎤 <b>Continue the song!</b></div>
          <div className="mark">
            <button className="big replay" onClick={playClip}>🔁 REPLAY</button>
            <button className="big reveal" onClick={reveal}>👀 REVEAL ANSWER</button>
          </div>
        </>}
        {answerShown && <>
          <div className="answer">{current?.answer || "No answer entered for this song."}</div>
          <button className="big primary" onClick={nextRound}>▶️ NEXT SONG</button>
        </>}
        {phase === "playing" && <p className="muted">The music will stop automatically at the configured time.</p>}
      </main>
    </div>
  );

  return (
    <>
      <div id="yt-player" className="yt-hidden" />
      {screen === "home" ? homeScreen : gameScreen}
    </>
  );
}

createRoot(document.getElementById("root")).render(<App />);
