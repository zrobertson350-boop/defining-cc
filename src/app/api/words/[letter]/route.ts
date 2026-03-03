import { NextRequest, NextResponse } from "next/server";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ letter: string }> }
) {
  const { letter } = await params;
  const l = letter.toLowerCase().replace(/[^a-z]/g, "");
  if (!l || l.length !== 1) {
    return NextResponse.json({ error: "Invalid letter" }, { status: 400 });
  }

  try {
    // md=d for definitions, md=s for syllable count, md=r for pronunciation
    const res = await fetch(
      `https://api.datamuse.com/words?sp=${l}*&max=1000&md=ds`,
      { next: { revalidate: 86400 } }
    );
    const data = await res.json();

    const words = data
      .filter((w: { word: string }) => /^[a-z]+$/i.test(w.word))
      .map((w: { word: string; defs?: string[]; numSyllables?: number }) => ({
        word: w.word,
        preview: w.defs && w.defs.length > 0
          ? w.defs[0].replace(/^\w+\t/, "")
          : null,
        syllables: w.numSyllables || null,
      }));

    return NextResponse.json(words);
  } catch {
    return NextResponse.json({ error: "Failed to fetch words" }, { status: 500 });
  }
}
