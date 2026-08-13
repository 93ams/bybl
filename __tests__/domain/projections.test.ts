import { applyBookEventToReadModel } from '../../src/domain/projections';
import { BookEvent, BookRegisteredPayload, BookLentPayload, BookReturnedPayload } from '../../src/domain/types';

describe('Book Projections', () => {
  const aggregateId = 'test-book-uuid';
  let readModel: any = null;

  it('should handle BookRegistered', () => {
    const event: BookEvent = {
      id: 'event-1',
      aggregateId,
      aggregateType: 'BOOK',
      eventType: 'BookRegistered',
      sequenceNumber: 1,
      userId: 'local_user',
      createdAt: '2026-08-01T00:00:00Z',
      syncStatus: 'PENDING',
      payload: {
        isbn: '1234567890',
        selectedMetadata: {
          title: 'Test Book',
          authors: ['Author One', 'Author Two'],
          coverUrl: 'http://example.com/cover.jpg',
        },
        customMetadata: {}
      } as BookRegisteredPayload
    };

    readModel = applyBookEventToReadModel(null, event);
    
    expect(readModel).toEqual({
      id: aggregateId,
      isbn: '1234567890',
      title: 'Test Book',
      authorSearch: 'Author One, Author Two',
      currentStatus: 'AVAILABLE',
      currentBorrowerName: null,
      coverUrl: 'http://example.com/cover.jpg',
      updatedAt: '2026-08-01T00:00:00Z',
      rating: 0,
      notes: '',
      readingStatus: 'UNREAD',
      startedReadingDate: null,
      finishedReadingDate: null,
      originType: undefined,
      purchaseLocation: undefined,
      purchasePrice: undefined,
      purchaseCurrency: undefined,
      purchaseDate: undefined,
      giftedByContactId: undefined,
      giftedByName: undefined,
      giftOccasion: undefined,
      currentPage: 0,
      totalPages: 0,
      locationId: undefined,
      subLocation: undefined,
      tags: '[]',
    });
  });

  it('should handle BookOriginUpdated', () => {
    const event: BookEvent = {
      id: 'event-origin',
      aggregateId,
      aggregateType: 'BOOK',
      eventType: 'BookOriginUpdated',
      sequenceNumber: 2,
      userId: 'local_user',
      createdAt: '2026-08-01T00:30:00Z',
      syncStatus: 'PENDING',
      payload: {
        originType: 'PURCHASED',
        purchaseLocation: 'Waterstones',
        purchasePrice: 15.99,
        purchaseCurrency: 'GBP',
        purchaseDate: '2026-07-15'
      }
    };

    readModel = applyBookEventToReadModel(readModel, event);
    expect(readModel.originType).toBe('PURCHASED');
    expect(readModel.purchaseLocation).toBe('Waterstones');
    expect(readModel.purchasePrice).toBe(15.99);
  });

  it('should handle BookReadingProgressUpdated', () => {
    const event: BookEvent = {
      id: 'event-progress',
      aggregateId,
      aggregateType: 'BOOK',
      eventType: 'BookReadingProgressUpdated',
      sequenceNumber: 3,
      userId: 'local_user',
      createdAt: '2026-08-01T00:40:00Z',
      syncStatus: 'PENDING',
      payload: {
        currentPage: 150,
        totalPages: 300
      }
    };

    readModel = applyBookEventToReadModel(readModel, event);
    expect(readModel.currentPage).toBe(150);
    expect(readModel.totalPages).toBe(300);
  });

  it('should handle BookTagsUpdated', () => {
    const event: BookEvent = {
      id: 'event-tags',
      aggregateId,
      aggregateType: 'BOOK',
      eventType: 'BookTagsUpdated',
      sequenceNumber: 4,
      userId: 'local_user',
      createdAt: '2026-08-01T00:50:00Z',
      syncStatus: 'PENDING',
      payload: {
        tags: ['Sci-Fi', 'Favorites']
      }
    };

    readModel = applyBookEventToReadModel(readModel, event);
    expect(readModel.tags).toBe(JSON.stringify(['Sci-Fi', 'Favorites']));
  });

  it('should handle BookRatingUpdated', () => {

    const event: BookEvent = {
      id: 'event-rating',
      aggregateId,
      aggregateType: 'BOOK',
      eventType: 'BookRatingUpdated',
      sequenceNumber: 2,
      userId: 'local_user',
      createdAt: '2026-08-01T01:00:00Z',
      syncStatus: 'PENDING',
      payload: { rating: 5 }
    };

    readModel = applyBookEventToReadModel(readModel, event);
    expect(readModel.rating).toBe(5);
  });

  it('should handle BookNotesUpdated', () => {
    const event: BookEvent = {
      id: 'event-notes',
      aggregateId,
      aggregateType: 'BOOK',
      eventType: 'BookNotesUpdated',
      sequenceNumber: 3,
      userId: 'local_user',
      createdAt: '2026-08-01T02:00:00Z',
      syncStatus: 'PENDING',
      payload: { notes: 'Great software design book!' }
    };

    readModel = applyBookEventToReadModel(readModel, event);
    expect(readModel.notes).toBe('Great software design book!');
  });

  it('should handle BookReadingStatusUpdated', () => {
    const event: BookEvent = {
      id: 'event-status',
      aggregateId,
      aggregateType: 'BOOK',
      eventType: 'BookReadingStatusUpdated',
      sequenceNumber: 4,
      userId: 'local_user',
      createdAt: '2026-08-01T03:00:00Z',
      syncStatus: 'PENDING',
      payload: {
        readingStatus: 'READING',
        startedReadingDate: '2026-08-01',
        finishedReadingDate: null
      }
    };

    readModel = applyBookEventToReadModel(readModel, event);
    expect(readModel.readingStatus).toBe('READING');
    expect(readModel.startedReadingDate).toBe('2026-08-01');
  });

  it('should handle BookLent', () => {
    const event: BookEvent = {
      id: 'event-2',
      aggregateId,
      aggregateType: 'BOOK',
      eventType: 'BookLent',
      sequenceNumber: 5,
      userId: 'local_user',
      createdAt: '2026-08-02T00:00:00Z',
      syncStatus: 'PENDING',
      payload: {
        borrowerName: 'Alice',
        lentDate: '2026-08-02T00:00:00Z'
      } as BookLentPayload
    };

    readModel = applyBookEventToReadModel(readModel, event);
    
    expect(readModel.currentStatus).toBe('LENT');
    expect(readModel.currentBorrowerName).toBe('Alice');
    expect(readModel.updatedAt).toBe('2026-08-02T00:00:00Z');
  });

  it('should handle BookReturned', () => {
    const event: BookEvent = {
      id: 'event-3',
      aggregateId,
      aggregateType: 'BOOK',
      eventType: 'BookReturned',
      sequenceNumber: 6,
      userId: 'local_user',
      createdAt: '2026-08-03T00:00:00Z',
      syncStatus: 'PENDING',
      payload: {
        returnedDate: '2026-08-03T00:00:00Z'
      } as BookReturnedPayload
    };

    readModel = applyBookEventToReadModel(readModel, event);
    
    expect(readModel.currentStatus).toBe('AVAILABLE');
    expect(readModel.currentBorrowerName).toBeNull();
    expect(readModel.updatedAt).toBe('2026-08-03T00:00:00Z');
  });
});
