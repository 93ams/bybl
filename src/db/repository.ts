import { BookEvent, BookReadModel, ContactEvent, ContactReadModel, ContactCategoryEvent, ContactCategoryReadModel, BookQuoteAddedPayload, BookQuoteDeletedPayload, BookReadingSessionLoggedPayload, AuthorEvent, AuthorReadModel, RatingMetricEvent, RatingMetricReadModel, BookAuthorLinkedPayload, BookAuthorUnlinkedPayload, BookCustomRatingUpdatedPayload } from '../domain/types';
import { applyBookEventToReadModel, applyContactCategoryEvent, applyAuthorEventToReadModel, applyRatingMetricEventToReadModel, applyBadgeEventToReadModel } from '../domain/projections';
import { applyContactEventToReadModel } from '../domain/contactProjections';
import { v4 as uuidv4 } from 'uuid';
import { SQLiteDatabase } from 'expo-sqlite';

export async function getBookReadModel(db: SQLiteDatabase, aggregateId: string): Promise<BookReadModel | null> {
  const row = await db.getFirstAsync('SELECT b.*, COALESCE(c.name, b.currentBorrowerName) as currentBorrowerName FROM books_view b LEFT JOIN contacts_view c ON b.currentBorrowerId = c.id WHERE b.id = ?', [aggregateId]);
  if (row) return row as BookReadModel;
  return null;
}

export async function getBookByIsbn(db: SQLiteDatabase, isbn: string): Promise<BookReadModel | null> {
  const row = await db.getFirstAsync('SELECT b.*, COALESCE(c.name, b.currentBorrowerName) as currentBorrowerName FROM books_view b LEFT JOIN contacts_view c ON b.currentBorrowerId = c.id WHERE b.isbn = ?', [isbn]);
  if (row) return row as BookReadModel;
  return null;
}

export async function saveEvent(
  db: SQLiteDatabase,
  aggregateId: string,
  eventType: BookEvent['eventType'],
  payload: BookEvent['payload']
): Promise<void> {
  // 1. Fetch current read model
  const currentReadModel = await getBookReadModel(db, aggregateId);

  // 2. Fetch sequence number
  const seqRow = await db.getFirstAsync<{ maxSeq: number | null }>('SELECT MAX(sequenceNumber) as maxSeq FROM event_store WHERE aggregateId = ?', [aggregateId]);
  const nextSequenceNumber = (seqRow?.maxSeq ?? 0) + 1;

  const event: BookEvent = {
    id: uuidv4(),
    aggregateId,
    aggregateType: 'BOOK',
    eventType,
    sequenceNumber: nextSequenceNumber,
    userId: 'local_user',
    createdAt: new Date().toISOString(),
    syncStatus: 'PENDING',
    payload
  };

  // 3. Run projection
  const nextReadModel = applyBookEventToReadModel(currentReadModel, event);

  // 4. Save to db
  await tx(db, async () => {
    await db.runAsync(
      `INSERT INTO event_store (id, aggregateId, aggregateType, eventType, sequenceNumber, userId, createdAt, syncStatus, payload) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [event.id, event.aggregateId, event.aggregateType, event.eventType, event.sequenceNumber, event.userId, event.createdAt, event.syncStatus, JSON.stringify(event.payload)]
    );

      if (nextReadModel.currentStatus === 'DELETED') {
        await db.runAsync(`DELETE FROM books_view WHERE id = ?`, [nextReadModel.id]);
      } else {
        await db.runAsync(
          `INSERT OR REPLACE INTO books_view (id, isbn, title, authorSearch, currentStatus, currentBorrowerId, currentBorrowerName, coverUrl, updatedAt, rating, notes, readingStatus, startedReadingDate, finishedReadingDate, originType, purchaseLocation, purchasePrice, purchaseCurrency, purchaseDate, giftedByContactId, giftedByName, giftOccasion, currentPage, totalPages, locationId, subLocation, tags, dueDate, language, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            nextReadModel.id,
            nextReadModel.isbn,
            nextReadModel.title,
            nextReadModel.authorSearch,
            nextReadModel.currentStatus,
            nextReadModel.currentBorrowerId ?? null,
            nextReadModel.currentBorrowerName ?? null,
            nextReadModel.coverUrl ?? null,
            nextReadModel.updatedAt,
            nextReadModel.rating ?? 0,
            nextReadModel.notes ?? '',
            nextReadModel.readingStatus ?? 'UNREAD',
            nextReadModel.startedReadingDate ?? null,
            nextReadModel.finishedReadingDate ?? null,
            nextReadModel.originType ?? null,
            nextReadModel.purchaseLocation ?? null,
            nextReadModel.purchasePrice ?? null,
            nextReadModel.purchaseCurrency ?? null,
            nextReadModel.purchaseDate ?? null,
            nextReadModel.giftedByContactId ?? null,
            nextReadModel.giftedByName ?? null,
            nextReadModel.giftOccasion ?? null,
            nextReadModel.currentPage ?? 0,
            nextReadModel.totalPages ?? 0,
            nextReadModel.locationId ?? null,
            nextReadModel.subLocation ?? null,
            nextReadModel.tags ?? '[]',
            nextReadModel.dueDate ?? null,
            nextReadModel.language ?? null,
            nextReadModel.createdAt ?? '',
          ]
        );
      }

      // Update contacts_view lentBooksCount if borrower changed
      if (['BookLent', 'BookReturned', 'BookLoanReversed', 'BookDeleted'].includes(event.eventType)) {
        const borrowerIdsToUpdate = new Set([currentReadModel?.currentBorrowerId, nextReadModel?.currentBorrowerId].filter(Boolean));
        for (const bId of borrowerIdsToUpdate) {
          if (bId) {
            await db.runAsync(
              `UPDATE contacts_view SET lentBooksCount = (SELECT COUNT(*) FROM books_view WHERE books_view.currentBorrowerId = contacts_view.id AND books_view.currentStatus = 'LENT') WHERE id = ?`, 
              [bId]
            );
          }
        }
      }

      if (event.eventType === 'BookQuoteAdded') {
        const qPayload = event.payload as BookQuoteAddedPayload;
        await db.runAsync(
          `INSERT OR REPLACE INTO quotes_view (id, bookId, quote, pageNumber, lineNumber, createdAt) VALUES (?, ?, ?, ?, ?, ?)`,
          [qPayload.quoteId, event.aggregateId, qPayload.quote, qPayload.pageNumber ?? null, qPayload.lineNumber ?? null, qPayload.createdAt]
        );
      } else if (event.eventType === 'BookQuoteDeleted') {
        const qPayload = event.payload as BookQuoteDeletedPayload;
        await db.runAsync(`DELETE FROM quotes_view WHERE id = ?`, [qPayload.quoteId]);
      } else if (event.eventType === 'BookReadingSessionLogged') {
        const sPayload = event.payload as BookReadingSessionLoggedPayload;
        const durationMinutes = Math.round((new Date(sPayload.endTime).getTime() - new Date(sPayload.startTime).getTime()) / 60000);
        await db.runAsync(
          `INSERT OR REPLACE INTO reading_sessions_view (id, bookId, startTime, endTime, durationMinutes, pagesRead, notes, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [sPayload.sessionId, event.aggregateId, sPayload.startTime, sPayload.endTime, durationMinutes, sPayload.pagesRead ?? null, sPayload.notes ?? null, event.createdAt]
        );
      } else if (event.eventType === 'BookAuthorLinked') {
        const aPayload = event.payload as BookAuthorLinkedPayload;
        await db.runAsync(`INSERT OR IGNORE INTO book_authors_view (bookId, authorId) VALUES (?, ?)`, [event.aggregateId, aPayload.authorId]);
      } else if (event.eventType === 'BookAuthorUnlinked') {
        const aPayload = event.payload as BookAuthorUnlinkedPayload;
        await db.runAsync(`DELETE FROM book_authors_view WHERE bookId = ? AND authorId = ?`, [event.aggregateId, aPayload.authorId]);
      } else if (event.eventType === 'BookCustomRatingUpdated') {
        const rPayload = event.payload as BookCustomRatingUpdatedPayload;
        await db.runAsync(
          `INSERT OR REPLACE INTO book_custom_ratings_view (bookId, metricId, score, createdAt) VALUES (?, ?, ?, ?)`,
          [event.aggregateId, rPayload.metricId, rPayload.score, event.createdAt]
        );
      }
    });
}

export async function searchContacts(db: SQLiteDatabase, query: string): Promise<ContactReadModel[]> {
  if (!query) {
    return await db.getAllAsync('SELECT * FROM contacts_view ORDER BY name ASC');
  }
  return await db.getAllAsync('SELECT * FROM contacts_view WHERE name LIKE ? ORDER BY name ASC', [`%${query}%`]);
}

export async function getContactReadModel(db: SQLiteDatabase, aggregateId: string): Promise<ContactReadModel | null> {
  const row = await db.getFirstAsync('SELECT * FROM contacts_view WHERE id = ?', [aggregateId]);
  if (row) return row as ContactReadModel;
  return null;
}

export async function saveContactEvent(
  db: SQLiteDatabase,
  aggregateId: string,
  eventType: ContactEvent['eventType'],
  payload: ContactEvent['payload']
): Promise<void> {
  const currentReadModel = await getContactReadModel(db, aggregateId);

  const seqRow = await db.getFirstAsync<{ maxSeq: number | null }>('SELECT MAX(sequenceNumber) as maxSeq FROM event_store WHERE aggregateId = ?', [aggregateId]);
  const nextSequenceNumber = (seqRow?.maxSeq ?? 0) + 1;

  const event: ContactEvent = {
    id: uuidv4(),
    aggregateId,
    aggregateType: 'CONTACT',
    eventType,
    sequenceNumber: nextSequenceNumber,
    userId: 'local_user',
    createdAt: new Date().toISOString(),
    syncStatus: 'PENDING',
    payload
  };

  const nextReadModel = applyContactEventToReadModel(currentReadModel, event);

  await tx(db, async () => {
    await db.runAsync(
      `INSERT INTO event_store (id, aggregateId, aggregateType, eventType, sequenceNumber, userId, createdAt, syncStatus, payload) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [event.id, event.aggregateId, event.aggregateType, event.eventType, event.sequenceNumber, event.userId, event.createdAt, event.syncStatus, JSON.stringify(event.payload)]
    );

    if (eventType === 'ContactDeleted') {
      await db.runAsync(`DELETE FROM contacts_view WHERE id = ?`, [nextReadModel.id]);
    } else {
      await db.runAsync(
        `INSERT OR REPLACE INTO contacts_view (id, name, section, createdAt) VALUES (?, ?, ?, ?)`,
        [nextReadModel.id, nextReadModel.name, nextReadModel.section ?? 'General', nextReadModel.createdAt]
      );
    }
  });
}

export async function updateContactAndLoans(
  db: SQLiteDatabase,
  contactId: string,
  oldName: string,
  newName: string,
  newSection: string
): Promise<void> {
  await saveContactEvent(db, contactId, 'ContactUpdated', {
    name: newName,
    section: newSection
  });
}

export async function getLocations(db: SQLiteDatabase): Promise<LocationReadModel[]> {
  return await db.getAllAsync<LocationReadModel>('SELECT * FROM locations_view ORDER BY name ASC');
}

export async function saveLocationEvent(
  db: SQLiteDatabase,
  aggregateId: string,
  eventType: LocationEvent['eventType'],
  payload: LocationEvent['payload']
): Promise<void> {
  const seqRow = await db.getFirstAsync<{ maxSeq: number | null }>('SELECT MAX(sequenceNumber) as maxSeq FROM event_store WHERE aggregateId = ?', [aggregateId]);
  const nextSequenceNumber = (seqRow?.maxSeq ?? 0) + 1;

  const event: LocationEvent = {
    id: uuidv4(),
    aggregateId,
    aggregateType: 'LOCATION',
    eventType,
    sequenceNumber: nextSequenceNumber,
    userId: 'local_user',
    createdAt: new Date().toISOString(),
    syncStatus: 'PENDING',
    payload
  };

  await tx(db, async () => {
    await db.runAsync(
      `INSERT INTO event_store (id, aggregateId, aggregateType, eventType, sequenceNumber, userId, createdAt, syncStatus, payload) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [event.id, event.aggregateId, event.aggregateType, event.eventType, event.sequenceNumber, event.userId, event.createdAt, event.syncStatus, JSON.stringify(event.payload)]
    );

    if (eventType === 'LocationDeleted') {
      await db.runAsync(`DELETE FROM locations_view WHERE id = ?`, [aggregateId]);
    } else if (eventType === 'LocationRegistered') {
      const p = payload as LocationRegisteredPayload;
      await db.runAsync(
        `INSERT OR REPLACE INTO locations_view (id, name, parentId, createdAt) VALUES (?, ?, ?, ?)`,
        [aggregateId, p.name, p.parentId ?? null, event.createdAt]
      );
    }
  });
}

export async function getQuotesForBook(db: SQLiteDatabase, bookId: string): Promise<BookQuoteReadModel[]> {
  return await db.getAllAsync<BookQuoteReadModel>('SELECT * FROM quotes_view WHERE bookId = ? ORDER BY createdAt DESC', [bookId]);
}

export async function addQuoteToBook(
  db: SQLiteDatabase,
  bookId: string,
  quote: string,
  pageNumber?: number,
  lineNumber?: number,
  notes?: string,
  photoUrl?: string
): Promise<void> {
  const quoteId = uuidv4();
  const createdAt = new Date().toISOString();
  await saveEvent(db, bookId, 'BookQuoteAdded', {
    quoteId,
    quote,
    pageNumber,
    lineNumber,
    notes,
    photoUrl,
    createdAt
  });
  await db.runAsync(
    `INSERT INTO quotes_view (id, bookId, quote, pageNumber, lineNumber, notes, photoUrl, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [quoteId, bookId, quote, pageNumber ?? null, lineNumber ?? null, notes ?? null, photoUrl ?? null, createdAt]
  );
}

export async function deleteQuoteFromBook(
  db: SQLiteDatabase,
  bookId: string,
  quoteId: string
): Promise<void> {
  await saveEvent(db, bookId, 'BookQuoteDeleted', { quoteId });
  await db.runAsync(`DELETE FROM quotes_view WHERE id = ?`, [quoteId]);
}

export async function reprojectAllEvents(db: SQLiteDatabase): Promise<void> {
  await tx(db, async () => {
    await db.runAsync(`DELETE FROM books_view`);
    await db.runAsync(`DELETE FROM contacts_view`);
    await db.runAsync(`DELETE FROM contact_categories_view`);
    await db.runAsync(`DELETE FROM locations_view`);
    await db.runAsync(`DELETE FROM quotes_view`);
    await db.runAsync(`DELETE FROM reading_sessions_view`);
    await db.runAsync(`DELETE FROM authors_view`);
    await db.runAsync(`DELETE FROM book_authors_view`);
    await db.runAsync(`DELETE FROM rating_metrics_view`);
    await db.runAsync(`DELETE FROM book_custom_ratings_view`);
    await db.runAsync(`DELETE FROM books_fts`);
    await db.runAsync(`DELETE FROM quotes_fts`);

    const events = await db.getAllAsync<{
      id: string;
      aggregateId: string;
      aggregateType: string;
      eventType: string;
      sequenceNumber: number;
      userId: string;
      createdAt: string;
      syncStatus: string;
      payload: string;
    }>('SELECT * FROM event_store ORDER BY sequenceNumber ASC, createdAt ASC');

    const bookModels: Map<string, BookReadModel> = new Map();

    for (const rawEvt of events) {
      const payload = JSON.parse(rawEvt.payload);
      if (rawEvt.aggregateType === 'BOOK') {
        const currentModel = bookModels.get(rawEvt.aggregateId) ?? null;
        const bookEvt: BookEvent = {
          id: rawEvt.id,
          aggregateId: rawEvt.aggregateId,
          aggregateType: 'BOOK',
          eventType: rawEvt.eventType as any,
          sequenceNumber: rawEvt.sequenceNumber,
          userId: rawEvt.userId,
          createdAt: rawEvt.createdAt,
          syncStatus: rawEvt.syncStatus as any,
          payload
        };
        const nextModel = applyBookEventToReadModel(currentModel, bookEvt);
        bookModels.set(rawEvt.aggregateId, nextModel);

        if (rawEvt.eventType === 'BookQuoteAdded') {
          const qPayload = payload as BookQuoteAddedPayload;
          await db.runAsync(
            `INSERT OR REPLACE INTO quotes_view (id, bookId, quote, pageNumber, lineNumber, notes, photoUrl, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [qPayload.quoteId, rawEvt.aggregateId, qPayload.quote, qPayload.pageNumber ?? null, qPayload.lineNumber ?? null, qPayload.notes ?? null, qPayload.photoUrl ?? null, qPayload.createdAt]
          );
        } else if (rawEvt.eventType === 'BookQuoteDeleted') {
          const qPayload = payload as BookQuoteDeletedPayload;
          await db.runAsync(`DELETE FROM quotes_view WHERE id = ?`, [qPayload.quoteId]);
        } else if (rawEvt.eventType === 'BookReadingSessionLogged') {
          const sPayload = payload as BookReadingSessionLoggedPayload;
          const durationMinutes = Math.round((new Date(sPayload.endTime).getTime() - new Date(sPayload.startTime).getTime()) / 60000);
          await db.runAsync(
            `INSERT OR REPLACE INTO reading_sessions_view (id, bookId, startTime, endTime, durationMinutes, pagesRead, notes, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [sPayload.sessionId, rawEvt.aggregateId, sPayload.startTime, sPayload.endTime, durationMinutes, sPayload.pagesRead ?? null, sPayload.notes ?? null, rawEvt.createdAt]
          );
        } else if (rawEvt.eventType === 'BookAuthorLinked') {
          const aPayload = payload as BookAuthorLinkedPayload;
          await db.runAsync(`INSERT OR IGNORE INTO book_authors_view (bookId, authorId) VALUES (?, ?)`, [rawEvt.aggregateId, aPayload.authorId]);
        } else if (rawEvt.eventType === 'BookAuthorUnlinked') {
          const aPayload = payload as BookAuthorUnlinkedPayload;
          await db.runAsync(`DELETE FROM book_authors_view WHERE bookId = ? AND authorId = ?`, [rawEvt.aggregateId, aPayload.authorId]);
        } else if (rawEvt.eventType === 'BookCustomRatingUpdated') {
          const rPayload = payload as BookCustomRatingUpdatedPayload;
          await db.runAsync(
            `INSERT OR REPLACE INTO book_custom_ratings_view (bookId, metricId, score, createdAt) VALUES (?, ?, ?, ?)`,
            [rawEvt.aggregateId, rPayload.metricId, rPayload.score, rawEvt.createdAt]
          );
        }
      }
 else if (rawEvt.aggregateType === 'CONTACT') {
        if (rawEvt.eventType === 'ContactRegistered') {
          await db.runAsync(
            `INSERT OR REPLACE INTO contacts_view (id, name, section, createdAt) VALUES (?, ?, ?, ?)`,
            [rawEvt.aggregateId, payload.name, payload.section ?? 'General', rawEvt.createdAt]
          );
        } else if (rawEvt.eventType === 'ContactUpdated') {
          await db.runAsync(
            `UPDATE contacts_view SET name = ?, section = ? WHERE id = ?`,
            [payload.name, payload.section ?? 'General', rawEvt.aggregateId]
          );
        } else if (rawEvt.eventType === 'ContactDeleted') {
          await db.runAsync(`DELETE FROM contacts_view WHERE id = ?`, [rawEvt.aggregateId]);
        }
      } else if (rawEvt.aggregateType === 'CONTACT_CATEGORY') {
        const currentReadModel = await getContactCategoryReadModel(db, rawEvt.aggregateId);
          const nextReadModel = applyContactCategoryEvent(
            currentReadModel,
            rawEvt.eventType as any,
            payload,
            rawEvt.aggregateId,
            rawEvt.createdAt
          );

          if (rawEvt.eventType === 'ContactCategoryDeleted') {
            await db.runAsync(`DELETE FROM contact_categories_view WHERE id = ?`, [rawEvt.aggregateId]);
          } else if (nextReadModel) {
            await db.runAsync(
              `INSERT OR REPLACE INTO contact_categories_view (id, name, color, createdAt) VALUES (?, ?, ?, ?)`,
              [nextReadModel.id, nextReadModel.name, nextReadModel.color ?? null, nextReadModel.createdAt]
            );
          }
      } else if (rawEvt.aggregateType === 'LOCATION') {
        if (rawEvt.eventType === 'LocationRegistered') {
          const lPayload = payload as LocationRegisteredPayload;
          await db.runAsync(
            `INSERT OR REPLACE INTO locations_view (id, name, parentId, createdAt) VALUES (?, ?, ?, ?)`,
            [rawEvt.aggregateId, lPayload.name, lPayload.parentId ?? null, rawEvt.createdAt]
          );
        } else if (rawEvt.eventType === 'LocationDeleted') {
          await db.runAsync(`DELETE FROM locations_view WHERE id = ?`, [rawEvt.aggregateId]);
        }
      } else if (rawEvt.aggregateType === 'AUTHOR') {
        const currentReadModel = await getAuthorReadModel(db, rawEvt.aggregateId);
        const nextReadModel = applyAuthorEventToReadModel(currentReadModel, rawEvt.eventType as any, payload, rawEvt.aggregateId, rawEvt.createdAt);
        if (rawEvt.eventType === 'AuthorDeleted') {
          await db.runAsync(`DELETE FROM authors_view WHERE id = ?`, [rawEvt.aggregateId]);
          await db.runAsync(`DELETE FROM book_authors_view WHERE authorId = ?`, [rawEvt.aggregateId]);
        } else if (nextReadModel) {
          await db.runAsync(
            `INSERT OR REPLACE INTO authors_view (id, name, biography, createdAt, bookCount) VALUES (?, ?, ?, ?, COALESCE((SELECT bookCount FROM authors_view WHERE id = ?), 0))`,
            [nextReadModel.id, nextReadModel.name, nextReadModel.biography ?? null, nextReadModel.createdAt, nextReadModel.id]
          );
        }
      } else if (rawEvt.aggregateType === 'RATING_METRIC') {
        const currentReadModel = await getRatingMetricReadModel(db, rawEvt.aggregateId);
        const nextReadModel = applyRatingMetricEventToReadModel(currentReadModel, rawEvt.eventType as any, payload, rawEvt.aggregateId, rawEvt.createdAt);
        if (rawEvt.eventType === 'RatingMetricDeleted') {
          await db.runAsync(`DELETE FROM rating_metrics_view WHERE id = ?`, [rawEvt.aggregateId]);
          await db.runAsync(`DELETE FROM book_custom_ratings_view WHERE metricId = ?`, [rawEvt.aggregateId]);
        } else if (nextReadModel) {
          await db.runAsync(
            `INSERT OR REPLACE INTO rating_metrics_view (id, name, maxValue, groupName, createdAt) VALUES (?, ?, ?, ?, ?)`,
            [nextReadModel.id, nextReadModel.name, nextReadModel.maxValue, nextReadModel.groupName ?? null, nextReadModel.createdAt]
          );
        }
      } else if (rawEvt.aggregateType === 'BADGE') {
        const currentReadModel = await getBadgeReadModel(db, rawEvt.aggregateId);
        const nextReadModel = applyBadgeEventToReadModel(currentReadModel, rawEvt.eventType as any, payload, rawEvt.aggregateId, rawEvt.createdAt);
        if (rawEvt.eventType === 'BadgeDeleted') {
          await db.runAsync(`DELETE FROM badges_view WHERE id = ?`, [rawEvt.aggregateId]);
        } else if (nextReadModel) {
          await db.runAsync(
            `INSERT OR REPLACE INTO badges_view (id, name, description, targetType, targetValue, unlockedAt, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [nextReadModel.id, nextReadModel.name, nextReadModel.description, nextReadModel.targetType, nextReadModel.targetValue, nextReadModel.unlockedAt ?? null, nextReadModel.createdAt]
          );
        }
      }
    }

    for (const [, nextReadModel] of bookModels.entries()) {
      if (nextReadModel.currentStatus !== 'DELETED') {
        await db.runAsync(
          `INSERT OR REPLACE INTO books_view (id, isbn, title, authorSearch, currentStatus, currentBorrowerName, currentBorrowerId, coverUrl, updatedAt, rating, notes, readingStatus, startedReadingDate, finishedReadingDate, originType, purchaseLocation, purchasePrice, purchaseCurrency, purchaseDate, giftedByContactId, giftedByName, giftOccasion, currentPage, totalPages, locationId, subLocation, tags, dueDate, language, toReadPosition, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            nextReadModel.id,
            nextReadModel.isbn,
            nextReadModel.title,
            nextReadModel.authorSearch,
            nextReadModel.currentStatus,
            nextReadModel.currentBorrowerName ?? null,
            nextReadModel.currentBorrowerId ?? null,
            nextReadModel.coverUrl ?? null,
            nextReadModel.updatedAt,
            nextReadModel.rating ?? 0,
            nextReadModel.notes ?? '',
            nextReadModel.readingStatus ?? 'UNREAD',
            nextReadModel.startedReadingDate ?? null,
            nextReadModel.finishedReadingDate ?? null,
            nextReadModel.originType ?? null,
            nextReadModel.purchaseLocation ?? null,
            nextReadModel.purchasePrice ?? null,
            nextReadModel.purchaseCurrency ?? null,
            nextReadModel.purchaseDate ?? null,
            nextReadModel.giftedByContactId ?? null,
            nextReadModel.giftedByName ?? null,
            nextReadModel.giftOccasion ?? null,
            nextReadModel.currentPage ?? 0,
            nextReadModel.totalPages ?? 0,
            nextReadModel.locationId ?? null,
            nextReadModel.subLocation ?? null,
            nextReadModel.tags ?? '[]',
            nextReadModel.dueDate ?? null,
            nextReadModel.language ?? null,
            nextReadModel.toReadPosition ?? null,
            nextReadModel.createdAt ?? '',
          ]
        );
      }
    }

    // Sync all contacts_view lentBooksCount at the end of reprojection
    await db.runAsync(`
      UPDATE contacts_view 
      SET lentBooksCount = (
        SELECT COUNT(*) 
        FROM books_view 
        WHERE (books_view.currentBorrowerId = contacts_view.id OR books_view.currentBorrowerName = contacts_view.name) 
        AND books_view.currentStatus = 'LENT'
      )
    `);
  });
}

async function tx<T>(db: SQLiteDatabase, fn: (db: SQLiteDatabase) => Promise<T>): Promise<T> {
  await db.execAsync('BEGIN TRANSACTION;');
  try {
    const result = await fn(db);
    await db.execAsync('COMMIT;');
    return result;
  } catch (error) {
    await db.execAsync('ROLLBACK;');
    throw error;
  }
}

export async function getContacts(db: SQLiteDatabase): Promise<ContactReadModel[]> {
  return await db.getAllAsync<ContactReadModel>('SELECT * FROM contacts_view ORDER BY name ASC');
}

export async function getContactByName(db: SQLiteDatabase, name: string): Promise<ContactReadModel | null> {
  const row = await db.getFirstAsync('SELECT * FROM contacts_view WHERE name = ?', [name]);
  if (row) return row as ContactReadModel;
  return null;
}

export async function getBooksByAuthorName(db: SQLiteDatabase, authorName: string): Promise<BookReadModel[]> {
  // Use LIKE to find books where authorSearch contains the author name
  return await db.getAllAsync<BookReadModel>(
    'SELECT * FROM books_view WHERE authorSearch LIKE ? ORDER BY createdAt DESC',
    [`%${authorName}%`]
  );
}

export async function getBooksLentToContact(db: SQLiteDatabase, contactId: string, name: string): Promise<BookReadModel[]> {
  return await db.getAllAsync<BookReadModel>('SELECT b.*, COALESCE(c.name, b.currentBorrowerName) as currentBorrowerName FROM books_view b LEFT JOIN contacts_view c ON b.currentBorrowerId = c.id WHERE b.currentBorrowerId = ? OR b.currentBorrowerName = ? ORDER BY b.updatedAt DESC', [contactId, name]);
}


export interface LendingHistoryItem {
  id: string;
  eventType: string;
  borrowerName?: string;
  lentDate?: string;
  dueDate?: string;
  returnedDate?: string;
  conditionNote?: string;
  createdAt: string;
}

export async function getLendingHistoryForBook(db: SQLiteDatabase, bookId: string): Promise<LendingHistoryItem[]> {
  const rows = await db.getAllAsync<{
    id: string;
    eventType: string;
    createdAt: string;
    payload: string;
  }>(
    `SELECT id, eventType, createdAt, payload FROM event_store WHERE aggregateId = ? AND eventType IN ('BookLent', 'BookReturned', 'BookLoanReversed') ORDER BY createdAt DESC`,
    [bookId]
  );

  return rows.map((r) => {
    const payload = JSON.parse(r.payload);
    return {
      id: r.id,
      eventType: r.eventType,
      borrowerName: payload.borrowerName,
      lentDate: payload.lentDate,
      dueDate: payload.dueDate,
      returnedDate: payload.returnedDate,
      conditionNote: payload.conditionNote,
      createdAt: r.createdAt,
    };
  });
}

export async function getAllLanguages(db: SQLiteDatabase): Promise<string[]> {
  const rows = await db.getAllAsync<{ language: string }>('SELECT DISTINCT language FROM books_view WHERE language IS NOT NULL AND language != "" ORDER BY language ASC');
  return rows.map((r) => r.language);
}

export async function getAllTags(db: SQLiteDatabase): Promise<string[]> {
  const rows = await db.getAllAsync<{ tags: string }>('SELECT tags FROM books_view WHERE tags IS NOT NULL AND tags != ""');
  const tagSet = new Set<string>();
  for (const r of rows) {
    try {
      const list = JSON.parse(r.tags);
      if (Array.isArray(list)) {
        list.forEach((t) => tagSet.add(t));
      }
    } catch {}
  }
  return Array.from(tagSet).sort();
}

export async function getContactCategoryReadModel(db: SQLiteDatabase, aggregateId: string): Promise<ContactCategoryReadModel | null> {
  const row = await db.getFirstAsync('SELECT * FROM contact_categories_view WHERE id = ?', [aggregateId]);
  if (row) return row as ContactCategoryReadModel;
  return null;
}

export async function saveContactCategoryEvent(
  db: SQLiteDatabase,
  aggregateId: string,
  eventType: ContactCategoryEvent['eventType'],
  payload: ContactCategoryEvent['payload']
): Promise<void> {
  const currentReadModel = await getContactCategoryReadModel(db, aggregateId);

  const seqRow = await db.getFirstAsync<{ maxSeq: number | null }>('SELECT MAX(sequenceNumber) as maxSeq FROM event_store WHERE aggregateId = ?', [aggregateId]);
  const nextSequenceNumber = (seqRow?.maxSeq ?? 0) + 1;

  const event: ContactCategoryEvent = {
    id: uuidv4(),
    aggregateId,
    aggregateType: 'CONTACT_CATEGORY',
    eventType,
    sequenceNumber: nextSequenceNumber,
    userId: 'local_user',
    createdAt: new Date().toISOString(),
    syncStatus: 'PENDING',
    payload
  };

  const nextReadModel = applyContactCategoryEvent(
    currentReadModel,
    eventType,
    payload,
    aggregateId,
    event.createdAt
  );

  await tx(db, async () => {
    await db.runAsync(
      `INSERT INTO event_store (id, aggregateId, aggregateType, eventType, sequenceNumber, userId, createdAt, syncStatus, payload) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [event.id, event.aggregateId, event.aggregateType, event.eventType, event.sequenceNumber, event.userId, event.createdAt, event.syncStatus, JSON.stringify(event.payload)]
    );

    if (eventType === 'ContactCategoryDeleted') {
      await db.runAsync(`DELETE FROM contact_categories_view WHERE id = ?`, [aggregateId]);
    } else if (nextReadModel) {
      await db.runAsync(
        `INSERT OR REPLACE INTO contact_categories_view (id, name, color, createdAt) VALUES (?, ?, ?, ?)`,
        [nextReadModel.id, nextReadModel.name, nextReadModel.color ?? null, nextReadModel.createdAt]
      );
    }
  });
}

export async function getContactCategories(db: SQLiteDatabase): Promise<ContactCategoryReadModel[]> {
  return await db.getAllAsync<ContactCategoryReadModel>('SELECT * FROM contact_categories_view ORDER BY name ASC');
}

export async function getBookReadingStats(db: SQLiteDatabase, bookId: string): Promise<{ totalTimeMinutes: number, averagePagesPerHour: number }> {
  const row = await db.getFirstAsync<{ totalMin: number, totalPages: number }>(
    'SELECT SUM(durationMinutes) as totalMin, SUM(pagesRead) as totalPages FROM reading_sessions_view WHERE bookId = ?',
    [bookId]
  );
  
  const totalMin = row?.totalMin || 0;
  const totalPages = row?.totalPages || 0;
  let averagePagesPerHour = 0;

  if (totalMin > 0 && totalPages > 0) {
    averagePagesPerHour = (totalPages / totalMin) * 60;
  }

  return {
    totalTimeMinutes: totalMin,
    averagePagesPerHour: Math.round(averagePagesPerHour)
  };
}

export async function getAuthorReadModel(db: SQLiteDatabase, aggregateId: string): Promise<AuthorReadModel | null> {
  const row = await db.getFirstAsync('SELECT * FROM authors_view WHERE id = ?', [aggregateId]);
  if (row) return row as AuthorReadModel;
  return null;
}

export async function getAuthors(db: SQLiteDatabase): Promise<AuthorReadModel[]> {
  return await db.getAllAsync<AuthorReadModel>('SELECT * FROM authors_view ORDER BY name ASC');
}

export async function saveAuthorEvent(
  db: SQLiteDatabase,
  aggregateId: string,
  eventType: AuthorEvent['eventType'],
  payload: AuthorEvent['payload']
): Promise<void> {
  const currentReadModel = await getAuthorReadModel(db, aggregateId);
  const seqRow = await db.getFirstAsync<{ maxSeq: number | null }>('SELECT MAX(sequenceNumber) as maxSeq FROM event_store WHERE aggregateId = ?', [aggregateId]);
  const nextSequenceNumber = (seqRow?.maxSeq ?? 0) + 1;

  const event: AuthorEvent = {
    id: uuidv4(),
    aggregateId,
    aggregateType: 'AUTHOR',
    eventType,
    sequenceNumber: nextSequenceNumber,
    userId: 'local_user',
    createdAt: new Date().toISOString(),
    syncStatus: 'PENDING',
    payload: payload as any
  };

  const nextReadModel = applyAuthorEventToReadModel(currentReadModel, eventType, payload, aggregateId, event.createdAt);

  await tx(db, async () => {
    await db.runAsync(
      `INSERT INTO event_store (id, aggregateId, aggregateType, eventType, sequenceNumber, userId, createdAt, syncStatus, payload) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [event.id, event.aggregateId, event.aggregateType, event.eventType, event.sequenceNumber, event.userId, event.createdAt, event.syncStatus, JSON.stringify(event.payload)]
    );

    if (eventType === 'AuthorDeleted') {
      await db.runAsync(`DELETE FROM authors_view WHERE id = ?`, [aggregateId]);
      await db.runAsync(`DELETE FROM book_authors_view WHERE authorId = ?`, [aggregateId]);
    } else if (nextReadModel) {
      await db.runAsync(
        `INSERT OR REPLACE INTO authors_view (id, name, biography, createdAt, bookCount) VALUES (?, ?, ?, ?, COALESCE((SELECT bookCount FROM authors_view WHERE id = ?), 0))`,
        [nextReadModel.id, nextReadModel.name, nextReadModel.biography ?? null, nextReadModel.createdAt, nextReadModel.id]
      );
    }
  });
}

export async function getRatingMetricReadModel(db: SQLiteDatabase, id: string): Promise<RatingMetricReadModel | null> {
  return await db.getFirstAsync<RatingMetricReadModel>('SELECT * FROM rating_metrics_view WHERE id = ?', [id]);
}

export async function getBadgeReadModel(db: SQLiteDatabase, id: string): Promise<BadgeReadModel | null> {
  return await db.getFirstAsync<BadgeReadModel>('SELECT * FROM badges_view WHERE id = ?', [id]);
}

export async function getRatingMetrics(db: SQLiteDatabase): Promise<RatingMetricReadModel[]> {
  return await db.getAllAsync<RatingMetricReadModel>('SELECT * FROM rating_metrics_view ORDER BY groupName ASC, name ASC');
}

export async function saveRatingMetricEvent(
  db: SQLiteDatabase,
  aggregateId: string,
  eventType: RatingMetricEvent['eventType'],
  payload: RatingMetricEvent['payload']
): Promise<void> {
  const currentReadModel = await getRatingMetricReadModel(db, aggregateId);
  const seqRow = await db.getFirstAsync<{ maxSeq: number | null }>('SELECT MAX(sequenceNumber) as maxSeq FROM event_store WHERE aggregateId = ?', [aggregateId]);
  const nextSequenceNumber = (seqRow?.maxSeq ?? 0) + 1;

  const event: RatingMetricEvent = {
    id: uuidv4(),
    aggregateId,
    aggregateType: 'RATING_METRIC',
    eventType,
    sequenceNumber: nextSequenceNumber,
    userId: 'local_user',
    createdAt: new Date().toISOString(),
    syncStatus: 'PENDING',
    payload: payload as any
  };

  const nextReadModel = applyRatingMetricEventToReadModel(currentReadModel, eventType, payload, aggregateId, event.createdAt);

  await tx(db, async () => {
    await db.runAsync(
      `INSERT INTO event_store (id, aggregateId, aggregateType, eventType, sequenceNumber, userId, createdAt, syncStatus, payload) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [event.id, event.aggregateId, event.aggregateType, event.eventType, event.sequenceNumber, event.userId, event.createdAt, event.syncStatus, JSON.stringify(event.payload)]
    );

    if (eventType === 'RatingMetricDeleted') {
      await db.runAsync(`DELETE FROM rating_metrics_view WHERE id = ?`, [aggregateId]);
      await db.runAsync(`DELETE FROM book_custom_ratings_view WHERE metricId = ?`, [aggregateId]);
    } else if (nextReadModel) {
      await db.runAsync(
        `INSERT OR REPLACE INTO rating_metrics_view (id, name, maxValue, groupName, createdAt) VALUES (?, ?, ?, ?, ?)`,
        [nextReadModel.id, nextReadModel.name, nextReadModel.maxValue, nextReadModel.groupName ?? null, nextReadModel.createdAt]
      );
    }
  });
}

export async function getBookAuthors(db: SQLiteDatabase, bookId: string): Promise<AuthorReadModel[]> {
  return await db.getAllAsync<AuthorReadModel>(
    'SELECT a.* FROM authors_view a INNER JOIN book_authors_view ba ON a.id = ba.authorId WHERE ba.bookId = ?',
    [bookId]
  );
}

export async function getBookCustomRatings(db: SQLiteDatabase, bookId: string): Promise<{ metricId: string, score: number }[]> {
  return await db.getAllAsync<{ metricId: string, score: number }>(
    'SELECT metricId, score FROM book_custom_ratings_view WHERE bookId = ?',
    [bookId]
  );
}