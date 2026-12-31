export type NotesRevealPresentation =
  | 'covert-swap'
  | 'typing-reveal'
  | 'instant-reveal';

export interface SavedPredictionNote {
  readonly id: string;
  readonly title: string;
  readonly decoyText: string;
  readonly predictionText: string;
  readonly revealPresentation: NotesRevealPresentation;
  readonly updatedAt: number;
}

const NOTES_STORAGE_KEY = 'apex.v1.notesSelf';

export const DEFAULT_PREDICTION_NOTES: readonly SavedPredictionNote[] = [
  {
    id: 'note-preset-1',
    title: 'Show Shopping List',
    decoyText: '• Espresso beans\n• Sparkle water\n• Black sharpie\n• AA batteries',
    predictionText: 'You will think of the Seven of Diamonds.',
    revealPresentation: 'covert-swap',
    updatedAt: 1,
  },
  {
    id: 'note-preset-2',
    title: 'Travel Ideas',
    decoyText: '• Lisbon\n• Zurich\n• Vienna\n• Oslo',
    predictionText: 'Your chosen destination is Kyoto.',
    revealPresentation: 'typing-reveal',
    updatedAt: 2,
  },
];

export function sanitizeNoteText(raw: string, maxLength: number): string {
  return String(raw ?? '').slice(0, maxLength);
}

export function loadSavedPredictionNotes(
  storage: Storage | null = typeof window !== 'undefined' ? window.localStorage : null,
): SavedPredictionNote[] {
  if (!storage) {
    return [...DEFAULT_PREDICTION_NOTES];
  }
  try {
    const raw = storage.getItem(NOTES_STORAGE_KEY);
    if (!raw) {
      return [...DEFAULT_PREDICTION_NOTES];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [...DEFAULT_PREDICTION_NOTES];
    }
    const valid: SavedPredictionNote[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') {
        continue;
      }
      const id = typeof item.id === 'string' && item.id ? item.id : `note-${valid.length + 1}`;
      const title = sanitizeNoteText(item.title ?? 'Untitled Note', 60);
      const decoyText = sanitizeNoteText(item.decoyText ?? '', 400);
      const predictionText = sanitizeNoteText(item.predictionText ?? '', 240);
      const revealPresentation: NotesRevealPresentation =
        item.revealPresentation === 'typing-reveal' ||
        item.revealPresentation === 'instant-reveal'
          ? item.revealPresentation
          : 'covert-swap';
      valid.push({
        id,
        title,
        decoyText,
        predictionText,
        revealPresentation,
        updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : Date.now(),
      });
    }
    return valid.length > 0 ? valid : [...DEFAULT_PREDICTION_NOTES];
  } catch {
    return [...DEFAULT_PREDICTION_NOTES];
  }
}

export function persistPredictionNotes(
  notes: readonly SavedPredictionNote[],
  storage: Storage | null = typeof window !== 'undefined' ? window.localStorage : null,
): void {
  if (!storage) {
    return;
  }
  try {
    storage.setItem(NOTES_STORAGE_KEY, JSON.stringify(notes));
  } catch {
    // Ignore quota errors cleanly
  }
}
