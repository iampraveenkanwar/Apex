export type DeckStackSystem = 'mnemonica' | 'aronson' | 'si-stebbins';

export const MNEMONICA_STACK: readonly string[] = [
  '4♣', '2♥', '7♦', '3♣', '4♥', '6♦', 'A♠', '5♥', '9♠', '2♠', 'Q♥', '3♦', 'Q♣',
  '8♥', '6♠', '5♠', '9♥', 'K♣', '2♦', 'J♥', '3♠', '8♠', '6♥', '10♣', '5♦', 'K♦',
  '2♣', '3♥', '8♦', '5♣', 'K♠', 'J♦', '8♣', '10♠', 'K♥', 'J♣', '7♠', '10♥', 'A♦',
  '4♠', '7♥', '4♦', 'A♣', '9♣', 'J♠', 'Q♦', '7♣', 'Q♠', '10♦', '6♣', 'A♥', '9♦',
];

export const ARONSON_STACK: readonly string[] = [
  'J♠', 'K♣', '5♣', '2♥', '9♠', 'A♠', '3♥', '6♣', '8♦', 'A♣', '10♠', '5♥', '2♦',
  'K♦', '7♦', '8♣', '3♠', 'A♦', '7♠', '5♠', 'Q♦', 'A♥', '8♠', '3♦', '7♥', 'Q♥',
  '5♦', '7♣', '4♥', 'K♥', '4♦', '10♦', 'J♣', 'J♥', '10♣', 'J♦', '4♠', '10♥', '6♥',
  '3♣', '2♠', '9♥', 'K♠', '6♠', '4♣', '8♥', '9♣', 'Q♠', '6♦', 'Q♣', '2♣', '9♦',
];

export function generateSiStebbinsStack(): string[] {
  const suits = ['♣', '♥', '♠', '♦'];
  const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const cards: string[] = [];
  let val = 0; // A=0 (1), +3 each step
  for (let i = 0; i < 52; i += 1) {
    const rank = ranks[val % 13];
    const suit = suits[i % 4];
    cards.push(`${rank}${suit}`);
    val += 3;
  }
  return cards;
}

export function getStackCards(system: DeckStackSystem): readonly string[] {
  if (system === 'aronson') return ARONSON_STACK;
  if (system === 'si-stebbins') return generateSiStebbinsStack();
  return MNEMONICA_STACK;
}

export function formatCardDisplay(cardName: string): {
  readonly label: string;
  readonly isRed: boolean;
} {
  const trimmed = cardName.trim() || '4♣';
  const isRed =
    trimmed.includes('♥') ||
    trimmed.includes('♦') ||
    /hearts|diamonds/i.test(trimmed);
  return { label: trimmed, isRed };
}

export function findCardPositionInStack(
  system: DeckStackSystem,
  cardQuery: string,
): number | null {
  const stack = getStackCards(system);
  const q = cardQuery.trim().toUpperCase();
  const idx = stack.findIndex((c) => c.toUpperCase() === q);
  return idx >= 0 ? idx + 1 : null;
}
