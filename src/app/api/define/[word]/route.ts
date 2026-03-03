import { NextRequest, NextResponse } from "next/server";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ word: string }> }
) {
  const { word } = await params;
  const w = encodeURIComponent(word.trim().toLowerCase());

  // Fetch everything in parallel: definition, rhymes, word family, sounds-like
  const [dictRes, rhymesRes, familyRes] = await Promise.allSettled([
    fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${w}`).then((r) =>
      r.ok ? r.json() : null
    ),
    fetch(`https://api.datamuse.com/words?rel_rhy=${w}&max=8`).then((r) => r.json()),
    fetch(`https://api.datamuse.com/words?rel_jjb=${w}&max=6`).then((r) => r.json()),
  ]);

  const dictData = dictRes.status === "fulfilled" ? dictRes.value : null;
  const rhymes = rhymesRes.status === "fulfilled" ? rhymesRes.value : [];
  const family = familyRes.status === "fulfilled" ? familyRes.value : [];

  // If Free Dictionary worked, attach extras and return
  if (dictData && Array.isArray(dictData) && dictData.length > 0) {
    dictData[0]._rhymes = rhymes.map((r: { word: string }) => r.word);
    dictData[0]._associations = family.map((f: { word: string }) => f.word);
    return NextResponse.json(dictData);
  }

  // Fallback: build from Datamuse
  try {
    const [defRes, relRes] = await Promise.all([
      fetch(`https://api.datamuse.com/words?sp=${w}&md=dps&max=1`),
      fetch(`https://api.datamuse.com/words?ml=${w}&max=8`),
    ]);

    const defData = await defRes.json();
    const relData = await relRes.json();

    if (defData.length > 0 && defData[0].defs && defData[0].defs.length > 0) {
      const entry = defData[0];
      const synonyms = relData.map((r: { word: string }) => r.word);

      const meanings: Record<string, string[]> = {};
      for (const d of entry.defs) {
        const [pos, ...rest] = d.split("\t");
        const def = rest.join("\t");
        const posName =
          pos === "n" ? "noun" : pos === "v" ? "verb" :
          pos === "adj" ? "adjective" : pos === "adv" ? "adverb" : pos;
        if (!meanings[posName]) meanings[posName] = [];
        meanings[posName].push(def);
      }

      const shaped = [{
        word: entry.word,
        phonetic: null,
        phonetics: [],
        meanings: Object.entries(meanings).map(([pos, defs]) => ({
          partOfSpeech: pos,
          definitions: defs.map((d) => ({ definition: d })),
          synonyms: pos === Object.keys(meanings)[0] ? synonyms : [],
          antonyms: [],
        })),
        _rhymes: rhymes.map((r: { word: string }) => r.word),
        _associations: family.map((f: { word: string }) => f.word),
        source: "datamuse",
      }];

      return NextResponse.json(shaped);
    }
  } catch {
    // Fall through
  }

  return NextResponse.json(
    { error: "not_found", word: word.trim().toLowerCase() },
    { status: 404 }
  );
}
