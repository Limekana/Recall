export type StudyMode = 'flashcards' | 'learn' | 'review' | 'test' | 'match' | 'rapid' | 'blast';
export type QuestionKind = 'choice' | 'typed' | 'true-false';

export interface StudySet {
  id: string;
  title: string;
  subject: string;
  tags: string[];
  archived: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Card {
  id: string;
  setId: string;
  term: string;
  definition: string;
  starred: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface CardProgress {
  cardId: string;
  mastery: number;
  timesSeen: number;
  correctCount: number;
  incorrectCount: number;
  streak: number;
  lastSeen: number | null;
  nextReview: number;
}

export interface StudySession {
  id: string;
  setId: string;
  mode: StudyMode;
  startedAt: number;
  finishedAt: number;
  score: number;
  total: number;
  weakCardIds: string[];
  metadata?: Record<string, number | string | boolean>;
}

export interface AnswerEvent {
  correct: boolean;
  kind: QuestionKind;
  answeredAt: number;
}

export interface TestQuestion {
  id: string;
  cardId: string;
  kind: QuestionKind;
  prompt: string;
  answer: string;
  options?: string[];
  shownStatement?: string;
  expectedBoolean?: boolean;
  /** Answers of the set's other cards, so grading never accepts one of them as a typo. */
  otherAnswers?: string[];
}

export interface ImportRow {
  index: number;
  cells: string[];
  valid: boolean;
  error?: string;
}

/** Records a deletion so sync can propagate it instead of resurrecting the item from another device. */
export interface Tombstone {
  id: string;
  kind: 'set' | 'card';
  deletedAt: number;
}

export interface RecallSnapshot {
  version: 1;
  sets: StudySet[];
  cards: Card[];
  progress: CardProgress[];
  sessions: StudySession[];
  /** Optional so snapshots from older app builds stay valid. */
  deleted?: Tombstone[];
}

export interface SyncMetadata {
  id: 'primary';
  userId: string | null;
  deviceId: string;
  deviceLabel: string;
  lastSyncedRevision: number;
  lastSyncedHash: string;
  lastSyncedAt: number | null;
  autoSync: boolean;
}
