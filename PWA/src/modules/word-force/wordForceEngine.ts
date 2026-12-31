export type LexiconBankId = 'cities' | 'novels' | 'objects';

export const LEXICON_BANKS: Readonly<Record<LexiconBankId, readonly string[]>> = {
  cities: [
    'PARIS', 'TOKYO', 'KYOTO', 'LONDON', 'VIENNA', 'LISBON', 'ZURICH', 'OSLO',
    'PRAGUE', 'VENICE', 'CAIRO', 'SEOUL', 'MADRID', 'DUBLIN', 'ATHENS', 'BERLIN',
  ],
  novels: [
    '1984', 'DUNE', 'ODYSSEY', 'HAMLET', 'DRACULA', 'INFERNO', 'FRANKENSTEIN',
    'GATSBY', 'EMMA', 'MACBETH', 'OTHELLO', 'ULYSSES',
  ],
  objects: [
    'COMPASS', 'KEY', 'WATCH', 'MIRROR', 'CANDLE', 'ENVELOPE', 'CAMERA', 'COIN',
    'LANTERN', 'PENDULUM', 'LOCKET', 'NOTEBOOK',
  ],
};

export function getWordListForBank(
  bank: LexiconBankId,
  forceWord: string,
): string[] {
  const base = [...(LEXICON_BANKS[bank] ?? LEXICON_BANKS.cities)];
  const cleanForce = forceWord.trim().toUpperCase();
  if (cleanForce && !base.includes(cleanForce)) {
    base.splice(Math.floor(base.length / 2), 0, cleanForce);
  }
  return base;
}
