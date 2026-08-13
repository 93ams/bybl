export type SyncStatus = 'PENDING' | 'SYNCED' | 'FAILED';
export type ReadingStatus = 'UNREAD' | 'READING' | 'READ';
export type OriginType = 'PURCHASED' | 'GIFT' | 'OTHER';

export type EventType =
  | 'BookRegistered'
  | 'BookLent'
  | 'BookReturned'
  | 'BookLoanReversed'
  | 'BookMetadataUpdated'
  | 'BookDeleted'
  | 'BookRatingUpdated'
  | 'BookNotesUpdated'
  | 'BookReadingStatusUpdated'
  | 'BookOriginUpdated'
  | 'BookReadingProgressUpdated'
  | 'BookTagsUpdated'
  | 'BookLocationUpdated'
  | 'BookLanguageUpdated'
  | 'BookQuoteAdded'
  | 'BookQuoteDeleted'
  | 'BookReadingSessionLogged'
  | 'ContactRegistered'
  | 'ContactUpdated'
  | 'ContactDeleted'
  | 'LocationRegistered'
  | 'LocationDeleted'
  | 'AuthorRegistered'
  | 'AuthorUpdated'
  | 'AuthorDeleted'
  | 'BookAuthorLinked'
  | 'BookAuthorUnlinked'
  | 'RatingMetricCreated'
  | 'RatingMetricUpdated'
  | 'RatingMetricDeleted'
  | 'BookCustomRatingUpdated'
  | 'BookToReadPositionUpdated';

export interface BaseEvent {
  id: string; // MUST be UUID v4 generated on-device
  aggregateId: string; // aggregate ID (UUID v4)
  aggregateType: 'BOOK' | 'CONTACT' | 'LOCATION' | 'CONTACT_CATEGORY' | 'AUTHOR' | 'RATING_METRIC';
  eventType: EventType;
  sequenceNumber: number; // For event ordering per aggregate
  userId: string; // Default to 'local_user' for now
  createdAt: string; // MUST be ISO 8601 UTC string
  syncStatus: SyncStatus; // All new events default to 'PENDING'
}

export interface BookOrigin {
  originType?: OriginType;
  purchaseLocation?: string;
  purchasePrice?: number;
  purchaseCurrency?: string;
  purchaseDate?: string;
  giftedByContactId?: string;
  giftedByName?: string;
  giftOccasion?: string;
}

export interface BookRegisteredPayload {
  isbn: string;
  selectedMetadata: {
    title: string;
    authors: string[];
    coverUrl?: string;
    language?: string;
  };
  customMetadata: {
    purchaseDate?: string;
    purchaseLocation?: string;
    rating?: number;
    notes?: string;
    readingStatus?: ReadingStatus;
    startedReadingDate?: string;
    finishedReadingDate?: string;
    originType?: OriginType;
    purchasePrice?: number;
    purchaseCurrency?: string;
    giftedByContactId?: string;
    giftedByName?: string;
    giftOccasion?: string;
    currentPage?: number;
    totalPages?: number;
    locationId?: string;
    subLocation?: string;
    tags?: string[];
  };
}

export interface BookLentPayload {
  borrowerId?: string; // New ID-based borrowing
  borrowerName?: string; // Legacy ad-hoc name for older events
  lentDate: string; // ISO 8601 UTC
  dueDate?: string; // Optional return due date
  conditionNote?: string; // Condition notes upon lending
}

export interface BookReturnedPayload {
  returnedDate: string; // ISO 8601 UTC
  conditionNote?: string; // Condition notes upon return
}

export interface BookMetadataUpdatedPayload {
  title: string;
  authors: string[];
  coverUrl?: string;
  isbn?: string;
}

export interface BookLoanReversedPayload {
  reason: string;
  reversedDate: string; // ISO 8601 UTC
}

export interface BookDeletedPayload {}

export interface BookRatingUpdatedPayload {
  rating: number; // 0 to 5
}

export interface BookNotesUpdatedPayload {
  notes: string;
}

export interface BookReadingStatusUpdatedPayload {
  readingStatus: ReadingStatus;
  startedReadingDate?: string | null;
  finishedReadingDate?: string | null;
}

export interface BookOriginUpdatedPayload extends BookOrigin {}

export interface BookReadingProgressUpdatedPayload {
  currentPage: number;
  totalPages: number;
}

export interface BookTagsUpdatedPayload {
  tags: string[];
}

export interface BookLocationUpdatedPayload {
  locationId?: string | null;
  subLocation?: string | null;
}

export interface BookLanguageUpdatedPayload {
  language: string;
}

export interface BookQuoteAddedPayload {
  quoteId: string;
  quote: string;
  pageNumber?: number;
  lineNumber?: number;
  notes?: string;
  photoUrl?: string;
  createdAt: string;
}

export interface BookQuoteDeletedPayload {
  quoteId: string;
}

export interface BookReadingSessionLoggedPayload {
  sessionId: string;
  startTime: string; // ISO 8601 UTC
  endTime: string; // ISO 8601 UTC
  pagesRead?: number;
  notes?: string;
}

export interface BookAuthorLinkedPayload {
  authorId: string;
}

export interface BookAuthorUnlinkedPayload {
  authorId: string;
}

export interface BookCustomRatingUpdatedPayload {
  metricId: string;
  score: number;
}

export interface BookToReadPositionUpdatedPayload {
  positionIndex: number;
}

export interface BookEvent extends BaseEvent {
  eventType: EventType;
  payload:
    | BookRegisteredPayload
    | BookLentPayload
    | BookReturnedPayload
    | BookLoanReversedPayload
    | BookMetadataUpdatedPayload
    | BookDeletedPayload
    | BookRatingUpdatedPayload
    | BookNotesUpdatedPayload
    | BookReadingStatusUpdatedPayload
    | BookOriginUpdatedPayload
    | BookReadingProgressUpdatedPayload
    | BookTagsUpdatedPayload
    | BookLocationUpdatedPayload
    | BookLanguageUpdatedPayload
    | BookQuoteAddedPayload
    | BookQuoteDeletedPayload
    | BookReadingSessionLoggedPayload
    | BookAuthorLinkedPayload
    | BookAuthorUnlinkedPayload
    | BookCustomRatingUpdatedPayload
    | BookToReadPositionUpdatedPayload;
}

export interface BookReadModel {
  id: string; // Matches aggregateId
  isbn: string;
  title: string;
  authorSearch: string; // Comma separated for LIKE queries
  currentStatus: 'AVAILABLE' | 'LENT' | 'DELETED';
  currentBorrowerId?: string | null;
  currentBorrowerName?: string | null;
  coverUrl?: string;
  updatedAt: string; // ISO 8601 UTC
  rating?: number; // 0 to 5
  notes?: string;
  readingStatus?: ReadingStatus;
  startedReadingDate?: string | null;
  finishedReadingDate?: string | null;
  originType?: OriginType;
  purchaseLocation?: string;
  purchasePrice?: number;
  purchaseCurrency?: string;
  purchaseDate?: string;
  giftedByContactId?: string;
  giftedByName?: string;
  giftOccasion?: string;
  currentPage?: number;
  totalPages?: number;
  locationId?: string;
  subLocation?: string;
  tags?: string; // JSON string array of tags e.g. '["Sci-Fi","Favorites"]'
  dueDate?: string;
  language?: string;
  toReadPosition?: number;
  createdAt: string;
}

export interface ContactRegisteredPayload {
  name: string;
  section?: string;
}

export interface ContactUpdatedPayload {
  name: string;
  section?: string;
}

export interface ContactDeletedPayload {}

export interface ContactEvent extends BaseEvent {
  eventType: 'ContactRegistered' | 'ContactUpdated' | 'ContactDeleted';
  payload: ContactRegisteredPayload | ContactUpdatedPayload | ContactDeletedPayload;
}

export interface ContactReadModel {
  id: string;
  name: string;
  section?: string;
  createdAt: string;
  lentBooksCount?: number;
}

export interface LocationRegisteredPayload {
  name: string;
  parentId?: string | null;
}

export interface LocationDeletedPayload {}

export interface LocationEvent extends BaseEvent {
  eventType: 'LocationRegistered' | 'LocationDeleted';
  payload: LocationRegisteredPayload | LocationDeletedPayload;
}

export interface LocationReadModel {
  id: string;
  name: string;
  parentId?: string | null;
  createdAt: string;
}

export interface BookQuoteReadModel {
  id: string;
  bookId: string;
  quote: string;
  pageNumber?: number | null;
  lineNumber?: number | null;
  notes?: string | null;
  photoUrl?: string | null;
  createdAt: string;
}

export interface ReadingSessionReadModel {
  id: string;
  bookId: string;
  startTime: string; // ISO 8601 UTC
  endTime: string; // ISO 8601 UTC
  durationMinutes: number;
  pagesRead?: number | null;
  notes?: string | null;
  createdAt: string;
}

export interface ContactCategoryCreatedPayload {
  name: string;
  color?: string;
}

export interface BadgeCreatedPayload {
  name: string;
  description: string;
  targetType: 'BOOKS_READ' | 'PAGES_READ';
  targetValue: number;
}

export interface BadgeUnlockedPayload {
  unlockedAt: string;
}

export interface BadgeDeletedPayload {}

export type BadgeEvent = BaseEvent & (
  | { eventType: 'BadgeCreated'; payload: BadgeCreatedPayload }
  | { eventType: 'BadgeUnlocked'; payload: BadgeUnlockedPayload }
  | { eventType: 'BadgeDeleted'; payload: BadgeDeletedPayload }
);

export interface BadgeReadModel {
  id: string;
  name: string;
  description: string;
  targetType: 'BOOKS_READ' | 'PAGES_READ';
  targetValue: number;
  unlockedAt?: string | null;
  createdAt: string;
}

export interface ContactCategoryUpdatedPayload {
  name: string;
  color?: string;
}

export interface ContactCategoryDeletedPayload {}

export type ContactCategoryEvent = BaseEvent & (
  | { eventType: 'ContactCategoryCreated'; payload: ContactCategoryCreatedPayload }
  | { eventType: 'ContactCategoryUpdated'; payload: ContactCategoryUpdatedPayload }
  | { eventType: 'ContactCategoryDeleted'; payload: ContactCategoryDeletedPayload }
);

export interface ContactCategoryReadModel {
  id: string;
  name: string;
  color?: string;
  createdAt: string;
}

// Phase 2: Author Management
export interface AuthorRegisteredPayload {
  name: string;
  biography?: string;
}
export interface AuthorUpdatedPayload {
  name: string;
  biography?: string;
}
export interface AuthorDeletedPayload {}

export type AuthorEvent = BaseEvent & (
  | { eventType: 'AuthorRegistered'; payload: AuthorRegisteredPayload }
  | { eventType: 'AuthorUpdated'; payload: AuthorUpdatedPayload }
  | { eventType: 'AuthorDeleted'; payload: AuthorDeletedPayload }
);

export interface AuthorReadModel {
  id: string;
  name: string;
  biography?: string;
  createdAt: string;
  bookCount?: number;
}

// Phase 2: Rating Metrics
export interface RatingMetricCreatedPayload {
  name: string;
  maxValue: number;
  groupName?: string;
}
export interface RatingMetricUpdatedPayload {
  name: string;
  maxValue: number;
  groupName?: string;
}
export interface RatingMetricDeletedPayload {}

export type RatingMetricEvent = BaseEvent & (
  | { eventType: 'RatingMetricCreated'; payload: RatingMetricCreatedPayload }
  | { eventType: 'RatingMetricUpdated'; payload: RatingMetricUpdatedPayload }
  | { eventType: 'RatingMetricDeleted'; payload: RatingMetricDeletedPayload }
);

export interface RatingMetricReadModel {
  id: string;
  name: string;
  maxValue: number;
  groupName?: string;
  createdAt: string;
}

export interface BookCustomRatingReadModel {
  bookId: string;
  metricId: string;
  score: number;
  createdAt: string;
}

