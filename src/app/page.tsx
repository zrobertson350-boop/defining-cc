"use client";

import { useState, useEffect, useCallback, useRef } from "react";

interface WordEntry {
  word: string;
  preview: string | null;
  syllables: number | null;
}

interface DictEntry {
  word: string;
  phonetic?: string;
  phonetics?: { text?: string; audio?: string }[];
  meanings: {
    partOfSpeech: string;
    definitions: { definition: string; example?: string }[];
    synonyms?: string[];
    antonyms?: string[];
  }[];
  origin?: string;
  _rhymes?: string[];
  _associations?: string[];
}

const loadingLines = [
  "Flipping through the pages...",
  "Consulting the lexicon...",
  "Dusting off the archives...",
  "Tracing the etymology...",
  "Asking the scholars...",
  "Unrolling the scrolls...",
];

const notFoundLines = [
  "This word has eluded our scribes.",
  "Even the oldest dictionaries drew a blank.",
  "A word so rare, it hasn't been catalogued yet.",
  "The lexicographers are still debating this one.",
];

function syllabify(word: string, count: number | null): string {
  if (!count || count <= 1 || word.length <= 3) return word;
  const vowels = new Set("aeiouyAEIOUY");
  const chars = word.split("");
  const isV = chars.map((c) => vowels.has(c));
  const breaks: number[] = [];
  for (let i = 1; i < chars.length - 1; i++) {
    if (isV[i - 1] && !isV[i]) breaks.push(i);
  }
  const needed = count - 1;
  if (breaks.length === 0) return word;
  let selected: number[];
  if (breaks.length <= needed) { selected = breaks; }
  else {
    const step = breaks.length / needed;
    selected = [];
    for (let i = 0; i < needed; i++) selected.push(breaks[Math.round(i * step)]);
  }
  selected.sort((a, b) => a - b);
  let result = "";
  let last = 0;
  for (const bp of selected) { result += word.slice(last, bp) + "\u00b7"; last = bp; }
  result += word.slice(last);
  return result;
}

export default function Home() {
  const [activeLetter, setActiveLetter] = useState("a");
  const [words, setWords] = useState<WordEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedWord, setSelectedWord] = useState<string | null>(null);
  const [selectedPreview, setSelectedPreview] = useState<string | null>(null);
  const [definition, setDefinition] = useState<DictEntry[] | null>(null);
  const [defLoading, setDefLoading] = useState(false);
  const [defError, setDefError] = useState<string | null>(null);
  const [animPhase, setAnimPhase] = useState<"typing" | "revealing" | "done">("typing");
  const [typedText, setTypedText] = useState("");
  const [revealStep, setRevealStep] = useState(0);
  const [loadingLine, setLoadingLine] = useState(loadingLines[0]);
  // Cycle between display modes: "dots-between" (syl·la·ble) and "dots-beside" (syllable ●●●)
  const [displayMode, setDisplayMode] = useState<"dots-between" | "dots-beside">("dots-between");
  const typingRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Cycle display mode every 4 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      setDisplayMode((m) => m === "dots-between" ? "dots-beside" : "dots-between");
    }, 4000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    setLoading(true); setWords([]);
    fetch(`/api/words/${activeLetter}`)
      .then((r) => r.json())
      .then((data) => { if (Array.isArray(data)) setWords(data); setLoading(false); })
      .catch(() => setLoading(false));
  }, [activeLetter]);

  useEffect(() => {
    if (!defLoading) return;
    let i = 0;
    const interval = setInterval(() => { i = (i + 1) % loadingLines.length; setLoadingLine(loadingLines[i]); }, 1200);
    return () => clearInterval(interval);
  }, [defLoading]);

  useEffect(() => {
    if (!selectedWord || animPhase !== "typing") return;
    const word = selectedWord;
    let i = 0; setTypedText("");
    const type = () => {
      if (i <= word.length) { setTypedText(word.slice(0, i)); i++; typingRef.current = setTimeout(type, 45 + Math.random() * 25); }
      else { typingRef.current = setTimeout(() => setAnimPhase("revealing"), 200); }
    };
    typingRef.current = setTimeout(type, 120);
    return () => { if (typingRef.current) clearTimeout(typingRef.current); };
  }, [selectedWord, animPhase]);

  useEffect(() => {
    if (animPhase !== "revealing") return;
    let step = 0; setRevealStep(0);
    const reveal = () => { step++; setRevealStep(step); if (step < 14) setTimeout(reveal, 90); else setAnimPhase("done"); };
    setTimeout(reveal, 60);
  }, [animPhase]);

  const lookupWord = useCallback((word: string, preview?: string | null) => {
    if (typingRef.current) clearTimeout(typingRef.current);
    setSelectedWord(word); setSelectedPreview(preview || null);
    setDefLoading(true); setDefError(null); setDefinition(null);
    setAnimPhase("typing"); setTypedText(""); setRevealStep(0);
    setLoadingLine(loadingLines[Math.floor(Math.random() * loadingLines.length)]);
    fetch(`/api/define/${encodeURIComponent(word)}`)
      .then((r) => r.json())
      .then((data) => { if (data.error) setDefError(data.error); else setDefinition(data); setDefLoading(false); })
      .catch(() => { setDefError("not_found"); setDefLoading(false); });
  }, []);

  const closeModal = useCallback(() => {
    if (typingRef.current) clearTimeout(typingRef.current);
    setSelectedWord(null); setSelectedPreview(null); setDefinition(null); setDefError(null);
    setAnimPhase("typing"); setTypedText(""); setRevealStep(0);
  }, []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") closeModal(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [closeModal]);

  const filtered = search.trim() ? words.filter((w) => w.word.toLowerCase().includes(search.toLowerCase())) : words;
  const colCount = 4;
  const perCol = Math.ceil(filtered.length / colCount);
  const columns: WordEntry[][] = [];
  for (let i = 0; i < colCount; i++) columns.push(filtered.slice(i * perCol, (i + 1) * perCol));

  const entry = definition?.[0];
  const phonetic = entry?.phonetic || entry?.phonetics?.find((p) => p.text)?.text || "";
  const audioUrl = entry?.phonetics?.find((p) => p.audio)?.audio;
  const origin = entry?.origin;
  const allSynonyms = entry?.meanings.flatMap((m) => m.synonyms || []).slice(0, 12) || [];
  const allAntonyms = entry?.meanings.flatMap((m) => m.antonyms || []).slice(0, 8) || [];
  const allExamples = entry?.meanings.flatMap((m) => m.definitions.filter((d) => d.example).map((d) => ({ example: d.example!, pos: m.partOfSpeech }))) || [];
  const rhymes = (entry as DictEntry & { _rhymes?: string[] })?._rhymes || [];
  const associations = (entry as DictEntry & { _associations?: string[] })?._associations || [];

  const vis = (step: number) => revealStep >= step && animPhase !== "typing" ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3 pointer-events-none";

  const posColor = (pos: string) =>
    pos === "noun" ? "bg-sky-900/40 text-sky-400 border-sky-800" :
    pos === "verb" ? "bg-violet-900/40 text-violet-400 border-violet-800" :
    pos === "adjective" ? "bg-amber-900/40 text-amber-400 border-amber-800" :
    pos === "adverb" ? "bg-emerald-900/40 text-emerald-400 border-emerald-800" :
    "bg-zinc-800 text-zinc-400 border-zinc-700";

  const posColorSmall = (pos: string) =>
    pos === "noun" ? "text-sky-500" : pos === "verb" ? "text-violet-500" :
    pos === "adjective" ? "text-amber-500" : pos === "adverb" ? "text-emerald-500" : "text-zinc-500";

  return (
    <div className="min-h-screen flex flex-col">
      {/* ═══ HEADER ═══ */}
      <header className="bg-zinc-950 border-b border-zinc-800 sticky top-0 z-30">
        <div className="max-w-[1800px] mx-auto px-4 sm:px-6">
          <div className="flex items-center justify-between py-4 gap-4">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white shrink-0">
              defining<span className="text-amber-500">.cc</span>
            </h1>
            <div className="relative w-full max-w-md">
              <input type="text" value={search} onChange={(e) => setSearch(e.target.value)}
                placeholder={`Filter ${activeLetter.toUpperCase()}-words...`}
                className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-100 text-sm placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent" />
              <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
            <span className="text-sm text-zinc-500 hidden sm:block shrink-0 tabular-nums">{filtered.length.toLocaleString()} words</span>
          </div>
          <nav className="flex gap-0.5 pb-3 overflow-x-auto">
            {"abcdefghijklmnopqrstuvwxyz".split("").map((letter) => (
              <button key={letter} onClick={() => { setActiveLetter(letter); setSearch(""); closeModal(); }}
                className={`w-9 h-9 rounded-md text-sm font-bold uppercase transition-all shrink-0 ${activeLetter === letter ? "bg-blue-600 text-white" : "text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"}`}>
                {letter}
              </button>
            ))}
          </nav>
        </div>
      </header>

      {/* ═══ WORD COLUMNS ═══ */}
      <main className="flex-1 overflow-y-auto p-4 sm:p-6">
        {loading ? (
          <div className="flex items-center justify-center py-32">
            <div className="text-center">
              <div className="inline-block w-8 h-8 border-[3px] border-zinc-700 border-t-blue-500 rounded-full animate-spin mb-4" />
              <p className="text-zinc-500 text-sm">Loading {activeLetter.toUpperCase()} words...</p>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <p className="text-center text-zinc-500 py-32">{search ? `No matches for "${search}"` : "No words found."}</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-0 max-w-[1800px] mx-auto">
            {columns.map((col, ci) => (
              <div key={ci} className={ci < 3 ? "border-r border-zinc-800/60" : ""}>
                {col.map((w) => (
                  <button key={w.word} onClick={() => lookupWord(w.word, w.preview)}
                    className={`w-full text-left px-3 py-[7px] rounded-md transition-all duration-150 group flex items-center gap-2 ${selectedWord === w.word ? "bg-blue-950/50 text-blue-400" : "hover:bg-zinc-900 text-zinc-300"}`}>
                    {/* Cycling display: dots-between and dots-beside */}
                    <span className="relative shrink-0 overflow-hidden">
                      {/* Syllabified text (ap·pre·hen·sion) */}
                      <span className={`block font-medium text-[15px] transition-all duration-700 ease-in-out ${displayMode === "dots-between" ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-4 absolute top-0 left-0"}`}>
                        {syllabify(w.word, w.syllables).charAt(0).toUpperCase() + syllabify(w.word, w.syllables).slice(1)}
                      </span>
                      {/* Plain text + dots beside */}
                      <span className={`block font-medium text-[15px] transition-all duration-700 ease-in-out whitespace-nowrap ${displayMode === "dots-beside" ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4 absolute top-0 left-0"}`}>
                        {w.word}
                        {w.syllables && w.syllables > 1 && (
                          <span className="inline-flex gap-[3px] ml-2 items-center align-middle">
                            {Array.from({ length: w.syllables }).map((_, i) => (
                              <span key={i} className="w-[5px] h-[5px] rounded-full bg-blue-500/60" />
                            ))}
                          </span>
                        )}
                      </span>
                    </span>
                    {w.preview && (
                      <span className="text-zinc-600 text-xs truncate hidden xl:inline">{w.preview}</span>
                    )}
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}
      </main>

      {/* ═══ DEFINITION MODAL ═══ */}
      {selectedWord && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto" style={{ animation: "fadeIn 0.2s ease-out" }}>
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={closeModal} />
          <div className="relative w-full max-w-3xl mx-4 my-6 sm:my-12 rounded-2xl shadow-2xl overflow-hidden border border-zinc-800" style={{ animation: "modalUp 0.4s cubic-bezier(0.16,1,0.3,1)" }}>

            <button onClick={closeModal} className="absolute top-4 right-4 z-20 text-zinc-500 hover:text-white p-2 rounded-full hover:bg-white/10 transition-all">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
            </button>

            {/* ── HERO ── */}
            <div className="relative bg-black px-8 sm:px-12 pt-16 pb-12 overflow-hidden">
              <div className="absolute top-0 left-0 right-0 h-1" style={{ background: "linear-gradient(90deg, #3b82f6, #8b5cf6, #ec4899, #f59e0b, #3b82f6)", backgroundSize: "200% 100%", animation: "shimmer 3s linear infinite" }} />
              <span className="absolute -right-6 -top-8 text-[200px] font-black text-white/[0.03] leading-none select-none pointer-events-none">{selectedWord[0]?.toUpperCase()}</span>

              <p className="text-blue-400/80 text-[11px] font-mono tracking-[0.4em] uppercase mb-5" style={{ animation: "fadeIn 0.3s ease-out 0.1s both" }}>defining</p>

              <h2 className="text-5xl sm:text-6xl md:text-7xl font-black text-white tracking-tight leading-[1.05]">
                {typedText}<span className="inline-block w-[3px] h-[0.8em] bg-blue-400 ml-1 align-baseline" style={{ animation: "blink 0.7s step-end infinite" }} />
              </h2>

              {(phonetic || audioUrl) && (
                <div className={`mt-5 flex items-center gap-4 transition-all duration-500 ${vis(1)}`}>
                  {phonetic && <span className="text-zinc-400 text-lg font-mono">{phonetic}</span>}
                  {audioUrl && (
                    <button onClick={() => new Audio(audioUrl).play()} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 text-blue-300 text-sm hover:bg-white/15 transition-colors">
                      <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 8.5v7a4.49 4.49 0 0 0 2.5-3.5zM14 3.23v2.06a6.51 6.51 0 0 1 0 13.42v2.06A8.51 8.51 0 0 0 14 3.23z"/></svg>
                      Listen
                    </button>
                  )}
                </div>
              )}

              {entry?.meanings?.[0]?.definitions?.[0]?.definition && (
                <p className={`mt-6 text-zinc-300/80 text-lg sm:text-xl font-light leading-relaxed max-w-2xl transition-all duration-600 ${vis(2)}`}>
                  {entry.meanings[0].definitions[0].definition}
                </p>
              )}
            </div>

            {/* ── BODY ── */}
            <div className="bg-zinc-950 px-8 sm:px-12 py-8 space-y-7">

              {defLoading && (
                <div className="flex flex-col items-center py-16 gap-5">
                  <div className="relative w-16 h-16">
                    <div className="absolute inset-0 border-[3px] border-zinc-800 rounded-full" />
                    <div className="absolute inset-0 border-[3px] border-transparent border-t-blue-500 rounded-full" style={{ animation: "spin 0.8s linear infinite" }} />
                    <svg className="absolute inset-0 m-auto w-6 h-6 text-zinc-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                    </svg>
                  </div>
                  <p className="text-zinc-500 text-sm italic" style={{ animation: "fadeIn 0.3s ease-out" }}>{loadingLine}</p>
                </div>
              )}

              {defError && !defLoading && (
                <div className="text-center py-14">
                  <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-zinc-900 border-2 border-dashed border-zinc-700 mb-5">
                    <svg className="w-8 h-8 text-zinc-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                    </svg>
                  </div>
                  <p className="text-zinc-400 text-lg italic mb-2">{notFoundLines[selectedWord.length % notFoundLines.length]}</p>
                  {selectedPreview && (
                    <div className="mt-6 max-w-md mx-auto text-left bg-amber-950/30 border border-amber-800/30 rounded-xl p-5">
                      <p className="text-xs font-bold uppercase tracking-wider text-amber-500/70 mb-2">What we know</p>
                      <p className="text-sm text-amber-200/70 leading-relaxed">{selectedPreview}</p>
                    </div>
                  )}
                </div>
              )}

              {/* ── Definitions ── */}
              {entry && !defLoading && entry.meanings.map((m, mi) => (
                <div key={mi} className={`transition-all duration-500 ${vis(3 + mi)}`}>
                  <div className="flex items-center gap-3 mb-4">
                    <span className={`text-xs font-bold uppercase tracking-[0.15em] px-3 py-1.5 rounded-lg border ${posColor(m.partOfSpeech)}`}>{m.partOfSpeech}</span>
                    <div className="flex-1 h-px bg-zinc-800" />
                  </div>
                  <div className="space-y-4 ml-1">
                    {m.definitions.slice(0, 5).map((d, di) => (
                      <div key={di} className="flex gap-4 group/def">
                        <span className="text-xl font-black text-zinc-700 leading-none mt-1 w-7 shrink-0 text-right group-hover/def:text-blue-500 transition-colors">{di + 1}</span>
                        <div className="flex-1 min-w-0">
                          <p className="text-[15px] text-zinc-200 leading-relaxed">{d.definition}</p>
                          {d.example && (
                            <p className="mt-2 text-sm italic text-zinc-500 border-l-2 border-zinc-700 pl-3 leading-relaxed">&ldquo;{d.example}&rdquo;</p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}

              {/* ── Example Sentences ── */}
              {allExamples.length > 1 && entry && (
                <div className={`transition-all duration-500 ${vis(6)}`}>
                  <div className="bg-sky-950/30 border border-sky-800/30 rounded-xl p-6">
                    <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-sky-400/70 mb-4 flex items-center gap-2">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" /></svg>
                      In Context
                    </h3>
                    <div className="space-y-3">
                      {allExamples.slice(0, 4).map((ex, i) => (
                        <div key={i} className="flex gap-3 items-start">
                          <span className={`text-[10px] font-bold uppercase mt-1 shrink-0 ${posColorSmall(ex.pos)}`}>{ex.pos.slice(0, 3)}</span>
                          <p className="text-sm text-zinc-400 leading-relaxed italic">&ldquo;{ex.example}&rdquo;</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* ── Etymology ── */}
              {origin && entry && (
                <div className={`transition-all duration-500 ${vis(7)}`}>
                  <div className="relative bg-amber-950/20 border border-amber-800/30 rounded-xl p-6 overflow-hidden">
                    <div className="absolute -right-4 -bottom-4 text-[80px] text-amber-800/10 font-serif select-none pointer-events-none leading-none">&sect;</div>
                    <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-amber-400/70 mb-3 flex items-center gap-2">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                      Etymology &amp; Origin
                    </h3>
                    <p className="text-sm text-amber-200/60 leading-relaxed">{origin}</p>
                  </div>
                </div>
              )}

              {/* ── Pronunciation Guide ── */}
              {phonetic && entry && (
                <div className={`transition-all duration-500 ${vis(8)}`}>
                  <div className="bg-violet-950/20 border border-violet-800/30 rounded-xl p-6">
                    <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-violet-400/70 mb-3 flex items-center gap-2">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" /></svg>
                      How to Pronounce
                    </h3>
                    <div className="flex items-center gap-4">
                      <span className="text-2xl font-mono text-violet-300">{phonetic}</span>
                      {audioUrl && (
                        <button onClick={() => new Audio(audioUrl).play()} className="px-4 py-2 rounded-lg bg-violet-900/40 text-violet-300 text-sm font-medium hover:bg-violet-900/60 transition-colors border border-violet-800/40">
                          Hear it spoken
                        </button>
                      )}
                    </div>
                    <p className="mt-3 text-xs text-violet-400/40 leading-relaxed">
                      Stress falls on the syllable after the <span className="font-mono text-violet-400/60">&#x2C8;</span> mark. The <span className="font-mono text-violet-400/60">&#x259;</span> (schwa) is a quick, neutral &quot;uh&quot; — the most common vowel sound in English.
                    </p>
                  </div>
                </div>
              )}

              {/* ── Synonyms & Antonyms ── */}
              {(allSynonyms.length > 0 || allAntonyms.length > 0) && entry && (
                <div className={`transition-all duration-500 ${vis(9)}`}>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {allSynonyms.length > 0 && (
                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-zinc-500 mb-3">Synonyms</h3>
                        <div className="flex flex-wrap gap-2">
                          {allSynonyms.map((s) => (
                            <button key={s} onClick={() => lookupWord(s)} className="px-3 py-1.5 rounded-lg bg-blue-950/40 text-blue-300 text-sm hover:bg-blue-900/40 transition-all border border-blue-800/30">{s}</button>
                          ))}
                        </div>
                      </div>
                    )}
                    {allAntonyms.length > 0 && (
                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-zinc-500 mb-3">Antonyms</h3>
                        <div className="flex flex-wrap gap-2">
                          {allAntonyms.map((a) => (
                            <button key={a} onClick={() => lookupWord(a)} className="px-3 py-1.5 rounded-lg bg-rose-950/40 text-rose-300 text-sm hover:bg-rose-900/40 transition-all border border-rose-800/30">{a}</button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ── Rhymes With ── */}
              {rhymes.length > 0 && entry && (
                <div className={`transition-all duration-500 ${vis(10)}`}>
                  <div className="bg-pink-950/20 border border-pink-800/30 rounded-xl p-5">
                    <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-pink-400/70 mb-3 flex items-center gap-2">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" /></svg>
                      Rhymes With
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {rhymes.map((r) => (
                        <button key={r} onClick={() => lookupWord(r)} className="px-3 py-1.5 rounded-lg bg-pink-950/40 text-pink-300 text-sm hover:bg-pink-900/40 transition-colors border border-pink-800/30">{r}</button>
                      ))}
                    </div>
                    <p className="mt-3 text-[11px] text-pink-500/30 italic">Useful for poetry, songwriting, and wordplay.</p>
                  </div>
                </div>
              )}

              {/* ── Often Described As ── */}
              {associations.length > 0 && entry && (
                <div className={`transition-all duration-500 ${vis(11)}`}>
                  <div className="bg-emerald-950/20 border border-emerald-800/30 rounded-xl p-5">
                    <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-400/70 mb-3 flex items-center gap-2">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
                      Often Described As
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {associations.map((a) => (
                        <span key={a} className="px-3 py-1.5 rounded-lg bg-emerald-950/40 text-emerald-300 text-sm border border-emerald-800/30">{a}</span>
                      ))}
                    </div>
                    <p className="mt-3 text-[11px] text-emerald-500/30 italic">Words commonly used to describe &ldquo;{selectedWord}&rdquo; in real-world usage.</p>
                  </div>
                </div>
              )}

              {/* ── Linguistic Insight ── */}
              {entry && (
                <div className={`transition-all duration-500 ${vis(12)}`}>
                  <div className="bg-zinc-900/60 rounded-xl p-6 border border-zinc-800">
                    <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-zinc-500 mb-5 flex items-center gap-2">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" /></svg>
                      Linguistic Insight
                    </h3>
                    <div className="space-y-4">
                      {/* Language Root */}
                      {origin && (
                        <div className="flex gap-3">
                          <span className="text-amber-500/70 text-sm mt-0.5 shrink-0">Root</span>
                          <p className="text-sm text-zinc-300 leading-relaxed">
                            {origin.toLowerCase().includes("latin") ? "Latin origin — typically found in academic, legal, and scientific writing. Entered English through scholarly or ecclesiastical channels." :
                             origin.toLowerCase().includes("greek") ? "Greek origin — common in philosophy, medicine, and the sciences. These words often carry precision and intellectual weight." :
                             origin.toLowerCase().includes("french") || origin.toLowerCase().includes("anglo-french") ? "French origin — entered English after the Norman Conquest (1066). French-derived words tend to sound more formal and refined than their Germanic equivalents." :
                             origin.toLowerCase().includes("german") || origin.toLowerCase().includes("dutch") ? "Germanic origin — part of English's oldest vocabulary layer. These words tend to feel earthier and more direct." :
                             origin.toLowerCase().includes("old english") || origin.toLowerCase().includes("anglo-saxon") ? "Old English origin — among the most ancient words still in everyday use. Core vocabulary inherited from Anglo-Saxon settlers." :
                             origin.toLowerCase().includes("arabic") ? "Arabic origin — arrived through trade, mathematics, or the sciences during the medieval period." :
                             origin.toLowerCase().includes("italian") ? "Italian origin — often related to music, art, architecture, or cuisine." :
                             origin.toLowerCase().includes("spanish") ? "Spanish origin — typically entered English through exploration, colonization, or cultural exchange in the Americas." :
                             "This word's etymology reveals its journey across languages and centuries into modern English."}
                          </p>
                        </div>
                      )}

                      {/* Register / Formality */}
                      <div className="flex gap-3">
                        <span className="text-violet-500/70 text-sm mt-0.5 shrink-0">Register</span>
                        <p className="text-sm text-zinc-300 leading-relaxed">
                          {selectedWord && selectedWord.length >= 10 ? "Formal register — a longer word that carries weight in academic writing, professional communication, and literary prose. Consider shorter alternatives in casual speech." :
                           selectedWord && selectedWord.length >= 7 ? "Standard register — versatile across both written and spoken English. Appropriate for essays, journalism, and everyday conversation." :
                           "Informal register — short, punchy, and direct. Ideal for everyday speech and accessible writing. These words form the backbone of English."}
                        </p>
                      </div>

                      {/* Usage Tip */}
                      <div className="flex gap-3">
                        <span className="text-emerald-500/70 text-sm mt-0.5 shrink-0">Tip</span>
                        <p className="text-sm text-zinc-300 leading-relaxed">
                          {entry.meanings.length > 1 ? `This word functions as ${entry.meanings.map((m) => m.partOfSpeech === "noun" ? "a noun" : m.partOfSpeech === "verb" ? "a verb" : m.partOfSpeech === "adjective" ? "an adjective" : m.partOfSpeech === "adverb" ? "an adverb" : m.partOfSpeech).join(" and ")} — pay attention to context to determine which meaning is intended. Versatile words like this are prized in concise writing.` :
                           allSynonyms.length > 3 ? `With ${allSynonyms.length} synonyms available, this word sits in a rich semantic neighborhood. Choose it when you want its specific connotation — no two synonyms mean exactly the same thing.` :
                           selectedWord && /^[aeiou]/i.test(selectedWord) ? `Remember: use "an" instead of "a" before this word, since it starts with a vowel sound.` :
                           `A focused word with a clear purpose. When you reach for it, readers will know exactly what you mean.`}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <style jsx>{`
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes modalUp { from { opacity: 0; transform: translateY(40px) scale(0.96); } to { opacity: 1; transform: translateY(0) scale(1); } }
        @keyframes blink { 0%, 100% { opacity: 1; } 50% { opacity: 0; } }
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes shimmer { to { background-position: -200% 0; } }
      `}</style>
    </div>
  );
}
