export type TextRange = { start: number; end: number }

const occurrences = (text: string, term: string): TextRange[] => {
  const ranges: TextRange[] = []
  for (let start = text.indexOf(term); start !== -1; start = text.indexOf(term, start + 1)) {
    ranges.push({ start, end: start + term.length })
  }
  return ranges
}

const MARKS = /\p{M}/gu

const foldCharacter = (character: string) => {
  const folded = character.toLowerCase().normalize("NFD").replace(MARKS, "")
  return folded.length === character.length ? folded : character
}

/**
 * Lowercase and without accents, so `cafe` finds `Café`. Each character keeps its length (one
 * that wouldn't, like `İ`, stays as it is), so offsets into the result fit the original text.
 */
export const foldText = (text: string) => [...text].map(foldCharacter).join("")

export const searchTerms = (query: string) => foldText(query).split(/\s+/).filter(Boolean)

/** Where the query's terms appear in the text, case-insensitively, sorted with overlaps joined. */
export const matchRanges = (text: string, query: string): TextRange[] => {
  const lower = foldText(text)
  const sorted = searchTerms(query)
    .flatMap((term) => occurrences(lower, term))
    .sort((a, b) => a.start - b.start)
  return sorted.reduce<TextRange[]>((joined, range) => {
    const last = joined.at(-1)
    if (last && range.start <= last.end) {
      return [...joined.slice(0, -1), { start: last.start, end: Math.max(last.end, range.end) }]
    }
    return [...joined, range]
  }, [])
}
