import { BookReadModel, BookEvent } from './types';

export function applyBookEventToReadModel(
  currentReadModel: BookReadModel | null,
  event: BookEvent
): BookReadModel {
  const { eventType, payload, aggregateId, createdAt } = event;

  switch (eventType) {
    case 'BookRegistered':
      if (currentReadModel !== null) {
        throw new Error('Book already registered');
      }
      if ('isbn' in payload) {
         return {
           id: aggregateId,
           isbn: payload.isbn,
           title: payload.selectedMetadata.title,
           authorSearch: payload.selectedMetadata.authors.join(', '),
           currentStatus: 'AVAILABLE',
           currentBorrowerId: null,
           currentBorrowerName: null,
           coverUrl: payload.selectedMetadata.coverUrl,
           updatedAt: createdAt,
           rating: payload.customMetadata?.rating ?? 0,
           notes: payload.customMetadata?.notes ?? '',
           readingStatus: payload.customMetadata?.readingStatus ?? 'UNREAD',
           startedReadingDate: payload.customMetadata?.startedReadingDate ?? null,
           finishedReadingDate: payload.customMetadata?.finishedReadingDate ?? null,
           originType: payload.customMetadata?.originType,
           purchaseLocation: payload.customMetadata?.purchaseLocation,
           purchasePrice: payload.customMetadata?.purchasePrice,
           purchaseCurrency: payload.customMetadata?.purchaseCurrency,
           purchaseDate: payload.customMetadata?.purchaseDate,
           giftedByContactId: payload.customMetadata?.giftedByContactId,
           giftedByName: payload.customMetadata?.giftedByName,
           giftOccasion: payload.customMetadata?.giftOccasion,
           currentPage: payload.customMetadata?.currentPage ?? 0,
           totalPages: payload.customMetadata?.totalPages ?? 0,
           locationId: payload.customMetadata?.locationId,
           subLocation: payload.customMetadata?.subLocation,
           tags: JSON.stringify(payload.customMetadata?.tags ?? []),
           language: payload.selectedMetadata.language,
           createdAt: createdAt
         };
      }
      throw new Error('Invalid payload for BookRegistered');

    case 'BookLent':
      if (currentReadModel === null) {
        throw new Error('Book not registered');
      }
      if ('borrowerId' in payload || 'borrowerName' in payload) {
        return {
          ...currentReadModel,
          currentStatus: 'LENT',
          currentBorrowerId: payload.borrowerId ?? null,
          currentBorrowerName: payload.borrowerName ?? null,
          dueDate: payload.dueDate ?? currentReadModel.dueDate,
          updatedAt: createdAt,
        };
      }
      throw new Error('Invalid payload for BookLent');

    case 'BookReturned':
      if (currentReadModel === null) {
        throw new Error('Book not registered');
      }
      if ('returnedDate' in payload) {
        return {
          ...currentReadModel,
          currentStatus: 'AVAILABLE',
          currentBorrowerId: null,
          currentBorrowerName: null,
          dueDate: undefined,
          updatedAt: createdAt,
        };
      }
      throw new Error('Invalid payload for BookReturned');

    case 'BookLoanReversed':
      if (currentReadModel === null) {
        throw new Error('Book not registered');
      }
      if ('reversedDate' in payload && 'reason' in payload) {
        return {
          ...currentReadModel,
          currentStatus: 'AVAILABLE',
          currentBorrowerId: null,
          currentBorrowerName: null,
          dueDate: undefined,
          updatedAt: createdAt,
        };
      }
      throw new Error('Invalid payload for BookLoanReversed');

    case 'BookMetadataUpdated':
      if (currentReadModel === null) {
        throw new Error('Book not registered');
      }
      if ('title' in payload && 'authors' in payload) {
        return {
          ...currentReadModel,
          title: payload.title,
          authorSearch: payload.authors.join(', '),
          coverUrl: payload.coverUrl !== undefined ? payload.coverUrl : currentReadModel.coverUrl,
          isbn: payload.isbn !== undefined ? payload.isbn : currentReadModel.isbn,
          updatedAt: createdAt,
        };
      }
      throw new Error('Invalid payload for BookMetadataUpdated');

    case 'BookRatingUpdated':
      if (currentReadModel === null) {
        throw new Error('Book not registered');
      }
      if ('rating' in payload) {
        return {
          ...currentReadModel,
          rating: payload.rating,
          updatedAt: createdAt,
        };
      }
      throw new Error('Invalid payload for BookRatingUpdated');

    case 'BookNotesUpdated':
      if (currentReadModel === null) {
        throw new Error('Book not registered');
      }
      if ('notes' in payload) {
        return {
          ...currentReadModel,
          notes: payload.notes,
          updatedAt: createdAt,
        };
      }
      throw new Error('Invalid payload for BookNotesUpdated');

    case 'BookReadingStatusUpdated':
      if (currentReadModel === null) {
        throw new Error('Book not registered');
      }
      if ('readingStatus' in payload) {
        return {
          ...currentReadModel,
          readingStatus: payload.readingStatus,
          startedReadingDate: payload.startedReadingDate !== undefined ? payload.startedReadingDate : (currentReadModel.startedReadingDate ?? null),
          finishedReadingDate: payload.finishedReadingDate !== undefined ? payload.finishedReadingDate : (currentReadModel.finishedReadingDate ?? null),
          updatedAt: createdAt,
        };
      }
      throw new Error('Invalid payload for BookReadingStatusUpdated');

    case 'BookOriginUpdated':
      if (currentReadModel === null) {
        throw new Error('Book not registered');
      }
      return {
        ...currentReadModel,
        originType: payload.originType,
        purchaseLocation: payload.purchaseLocation,
        purchasePrice: payload.purchasePrice,
        purchaseCurrency: payload.purchaseCurrency,
        purchaseDate: payload.purchaseDate,
        giftedByContactId: payload.giftedByContactId,
        giftedByName: payload.giftedByName,
        giftOccasion: payload.giftOccasion,
        updatedAt: createdAt,
      };

    case 'BookReadingProgressUpdated':
      if (currentReadModel === null) {
        throw new Error('Book not registered');
      }
      if ('currentPage' in payload && 'totalPages' in payload) {
        return {
          ...currentReadModel,
          currentPage: payload.currentPage,
          totalPages: payload.totalPages,
          updatedAt: createdAt,
        };
      }
      throw new Error('Invalid payload for BookReadingProgressUpdated');

    case 'BookTagsUpdated':
      if (currentReadModel === null) {
        throw new Error('Book not registered');
      }
      if ('tags' in payload) {
        return {
          ...currentReadModel,
          tags: JSON.stringify(payload.tags),
          updatedAt: createdAt,
        };
      }
      throw new Error('Invalid payload for BookTagsUpdated');

    case 'BookLocationUpdated':
      if (currentReadModel === null) {
        throw new Error('Book not registered');
      }
      return {
        ...currentReadModel,
        locationId: payload.locationId ?? undefined,
        subLocation: payload.subLocation ?? undefined,
        updatedAt: createdAt,
      };

    case 'BookLanguageUpdated':
      if (currentReadModel === null) {
        throw new Error('Book not registered');
      }
      if ('language' in payload) {
        return {
          ...currentReadModel,
          language: payload.language,
          updatedAt: createdAt,
        };
      }
      throw new Error('Invalid payload for BookLanguageUpdated');

    case 'BookQuoteAdded':
    case 'BookQuoteDeleted':
    case 'BookReadingSessionLogged':
    case 'BookAuthorLinked':
    case 'BookAuthorUnlinked':
    case 'BookCustomRatingUpdated':
      if (currentReadModel === null) {
        throw new Error('Book not registered');
      }
      return {
        ...currentReadModel,
        updatedAt: createdAt,
      };

    case 'BookDeleted':
      if (currentReadModel === null) {
        throw new Error('Book not registered');
      }
      return {
        ...currentReadModel,
        currentStatus: 'DELETED',
        updatedAt: createdAt,
      };

    case 'BookToReadPositionUpdated':
      if (currentReadModel === null) {
        throw new Error('Book not registered');
      }
      if ('positionIndex' in payload) {
        return {
          ...currentReadModel,
          toReadPosition: payload.positionIndex,
          updatedAt: createdAt,
        };
      }
      throw new Error('Invalid payload for BookToReadPositionUpdated');

    default:
      throw new Error(`Unhandled event type: ${eventType}`);
  }
}

export function applyContactCategoryEvent(
  currentReadModel: any | null,
  eventType: string,
  payload: any,
  aggregateId: string,
  createdAt: string
): any | null {
  switch (eventType) {
    case 'ContactCategoryCreated':
      return {
        id: aggregateId,
        name: payload.name,
        color: payload.color,
        createdAt: createdAt,
      };

    case 'ContactCategoryUpdated':
      if (!currentReadModel) throw new Error('Category not found');
      return {
        ...currentReadModel,
        name: payload.name,
        color: payload.color,
      };

    case 'ContactCategoryDeleted':
      return null;

    default:
      throw new Error(`Unhandled event type: ${eventType}`);
  }
}

export function applyAuthorEventToReadModel(
  currentReadModel: any | null,
  eventType: string,
  payload: any,
  aggregateId: string,
  createdAt: string
): any | null {
  switch (eventType) {
    case 'AuthorRegistered':
      return {
        id: aggregateId,
        name: payload.name,
        biography: payload.biography,
        createdAt: createdAt,
        bookCount: 0,
      };
    case 'AuthorUpdated':
      if (!currentReadModel) throw new Error('Author not found');
      return {
        ...currentReadModel,
        name: payload.name,
        biography: payload.biography,
      };
    case 'AuthorDeleted':
      return null;
    default:
      throw new Error(`Unhandled event type: ${eventType}`);
  }
}

export function applyRatingMetricEventToReadModel(
  currentReadModel: any | null,
  eventType: string,
  payload: any,
  aggregateId: string,
  createdAt: string
): any | null {
  switch (eventType) {
    case 'RatingMetricCreated':
      return {
        id: aggregateId,
        name: payload.name,
        maxValue: payload.maxValue,
        groupName: payload.groupName,
        createdAt: createdAt,
      };
    case 'RatingMetricUpdated':
      if (!currentReadModel) throw new Error('Rating metric not found');
      return {
        ...currentReadModel,
        name: payload.name,
        maxValue: payload.maxValue,
        groupName: payload.groupName,
      };
    case 'RatingMetricDeleted':
      return null;
    default:
      throw new Error(`Unhandled event type: ${eventType}`);
  }
}

export function applyBadgeEventToReadModel(
  currentReadModel: any | null,
  eventType: string,
  payload: any,
  aggregateId: string,
  createdAt: string
): any | null {
  if (eventType === 'BadgeDeleted') return null;

  if (eventType === 'BadgeCreated') {
    if (currentReadModel !== null) throw new Error('Badge already exists');
    return {
      id: aggregateId,
      name: payload.name,
      description: payload.description,
      targetType: payload.targetType,
      targetValue: payload.targetValue,
      unlockedAt: null,
      createdAt
    };
  }

  if (currentReadModel === null) throw new Error('Badge not found');

  if (eventType === 'BadgeUnlocked') {
    return {
      ...currentReadModel,
      unlockedAt: payload.unlockedAt
    };
  }

  return currentReadModel;
}
