// Small helpers shared by components. Short labels for kinds of document: capitals, no vowels.

const VOWELS = /[aeiou]/gi;

/** The text without its vowels. The first letter stays, also when it is a vowel, so the word is still
    recognizable: "Interface" gives "Intrfc", "Test" gives "Tst". */
export function removeVowels(text: string): string {
  return text.slice(0, 1) + text.slice(1).replace(VOWELS, '');
}

/** A kind's tag as a label: all capitals, vowels removed. A tag that is already an acronym (all capitals,
    such as SAD or API) stays as it is, since its letters each stand for a word. */
export function docTag(tag: string): string {
  if (tag === tag.toUpperCase()) return tag;
  return removeVowels(tag).toUpperCase();
}
