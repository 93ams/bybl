import * as SQLite from 'expo-sqlite';

export const DATABASE_NAME = 'bukz_v2.db';

export async function getDb() {
  return await SQLite.openDatabaseAsync(DATABASE_NAME);
}

export async function initializeDatabase(db: SQLite.SQLiteDatabase) {
  if (!db || typeof db.execAsync !== 'function') {
    console.warn('Database instance or execAsync is not available:', db);
    return;
  }
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA recursive_triggers = ON;

    CREATE TABLE IF NOT EXISTS event_store (
      id TEXT PRIMARY KEY NOT NULL,
      aggregateId TEXT NOT NULL,
      aggregateType TEXT NOT NULL,
      eventType TEXT NOT NULL,
      sequenceNumber INTEGER NOT NULL,
      userId TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      syncStatus TEXT NOT NULL,
      payload TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS books_view (
      id TEXT PRIMARY KEY NOT NULL,
      isbn TEXT NOT NULL,
      title TEXT NOT NULL,
      authorSearch TEXT NOT NULL,
      currentStatus TEXT NOT NULL,
      currentBorrowerId TEXT,
      currentBorrowerName TEXT,
      coverUrl TEXT,
      updatedAt TEXT NOT NULL,
      rating INTEGER DEFAULT 0,
      notes TEXT DEFAULT '',
      readingStatus TEXT DEFAULT 'UNREAD',
      startedReadingDate TEXT,
      finishedReadingDate TEXT,
      toReadPosition INTEGER,
      createdAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS contacts_view (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      section TEXT DEFAULT 'General',
      createdAt TEXT NOT NULL,
      lentBooksCount INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS locations_view (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      parentId TEXT,
      createdAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS contact_categories_view (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      color TEXT,
      createdAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS quotes_view (
      id TEXT PRIMARY KEY NOT NULL,
      bookId TEXT NOT NULL,
      quote TEXT NOT NULL,
      pageNumber INTEGER,
      lineNumber INTEGER,
      notes TEXT,
      photoUrl TEXT,
      createdAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reading_sessions_view (
      id TEXT PRIMARY KEY NOT NULL,
      bookId TEXT NOT NULL,
      startTime TEXT NOT NULL,
      endTime TEXT NOT NULL,
      durationMinutes INTEGER NOT NULL,
      pagesRead INTEGER,
      notes TEXT,
      createdAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_settings (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS authors_view (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      biography TEXT,
      createdAt TEXT NOT NULL,
      bookCount INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS book_authors_view (
      bookId TEXT NOT NULL,
      authorId TEXT NOT NULL,
      PRIMARY KEY (bookId, authorId)
    );

    CREATE TABLE IF NOT EXISTS rating_metrics_view (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      maxValue INTEGER NOT NULL,
      groupName TEXT,
      createdAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS book_custom_ratings_view (
      bookId TEXT NOT NULL,
      metricId TEXT NOT NULL,
      score REAL NOT NULL,
      createdAt TEXT NOT NULL,
      PRIMARY KEY (bookId, metricId)
    );

    CREATE TABLE IF NOT EXISTS badges_view (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      targetType TEXT NOT NULL,
      targetValue INTEGER NOT NULL,
      unlockedAt TEXT,
      createdAt TEXT NOT NULL
    );

    CREATE VIRTUAL TABLE IF NOT EXISTS books_fts USING fts5(
      id UNINDEXED, 
      title, 
      authorSearch, 
      notes, 
      tags
    );

    CREATE VIRTUAL TABLE IF NOT EXISTS quotes_fts USING fts5(
      id UNINDEXED,
      bookId UNINDEXED,
      quote
    );

    CREATE TRIGGER IF NOT EXISTS authors_view_au AFTER UPDATE OF name ON authors_view
    BEGIN
      UPDATE books_view 
      SET authorSearch = (
        SELECT COALESCE(GROUP_CONCAT(a.name, ', '), '')
        FROM book_authors_view ba
        JOIN authors_view a ON a.id = ba.authorId
        WHERE ba.bookId = books_view.id
      )
      WHERE id IN (
        SELECT bookId FROM book_authors_view WHERE authorId = new.id
      );
    END;

    CREATE TRIGGER IF NOT EXISTS book_authors_view_ai AFTER INSERT ON book_authors_view
    BEGIN
      UPDATE books_view 
      SET authorSearch = (
        SELECT COALESCE(GROUP_CONCAT(a.name, ', '), '')
        FROM book_authors_view ba
        JOIN authors_view a ON a.id = ba.authorId
        WHERE ba.bookId = new.bookId
      )
      WHERE id = new.bookId;
    END;

    CREATE TRIGGER IF NOT EXISTS book_authors_view_ad AFTER DELETE ON book_authors_view
    BEGIN
      UPDATE books_view 
      SET authorSearch = (
        SELECT COALESCE(GROUP_CONCAT(a.name, ', '), '')
        FROM book_authors_view ba
        JOIN authors_view a ON a.id = ba.authorId
        WHERE ba.bookId = old.bookId
      )
      WHERE id = old.bookId;
    END;

    DROP TRIGGER IF EXISTS books_fts_ai;
    CREATE TRIGGER IF NOT EXISTS books_fts_ai AFTER INSERT ON books_view
    BEGIN
      INSERT INTO books_fts(rowid, id, title, authorSearch, notes, tags)
      VALUES (new.rowid, new.id, new.title, new.authorSearch, new.notes, new.tags);
    END;

    DROP TRIGGER IF EXISTS books_fts_ad;
    CREATE TRIGGER IF NOT EXISTS books_fts_ad AFTER DELETE ON books_view
    BEGIN
      DELETE FROM books_fts WHERE rowid = old.rowid;
    END;

    DROP TRIGGER IF EXISTS books_fts_au;
    CREATE TRIGGER IF NOT EXISTS books_fts_au AFTER UPDATE ON books_view
    BEGIN
      UPDATE books_fts 
      SET id = new.id, title = new.title, authorSearch = new.authorSearch, notes = new.notes, tags = new.tags
      WHERE rowid = old.rowid;
    END;

    DROP TRIGGER IF EXISTS quotes_fts_ai;
    CREATE TRIGGER IF NOT EXISTS quotes_fts_ai AFTER INSERT ON quotes_view
    BEGIN
      INSERT INTO quotes_fts(rowid, id, bookId, quote)
      VALUES (new.rowid, new.id, new.bookId, new.quote);
    END;

    DROP TRIGGER IF EXISTS quotes_fts_ad;
    CREATE TRIGGER IF NOT EXISTS quotes_fts_ad AFTER DELETE ON quotes_view
    BEGIN
      DELETE FROM quotes_fts WHERE rowid = old.rowid;
    END;

    DROP TRIGGER IF EXISTS quotes_fts_au;
    CREATE TRIGGER IF NOT EXISTS quotes_fts_au AFTER UPDATE ON quotes_view
    BEGIN
      UPDATE quotes_fts 
      SET id = new.id, bookId = new.bookId, quote = new.quote
      WHERE rowid = old.rowid;
    END;
  `);

  const alterStatements = [
    `ALTER TABLE books_view ADD COLUMN rating INTEGER DEFAULT 0;`,
    `ALTER TABLE books_view ADD COLUMN notes TEXT DEFAULT '';`,
    `ALTER TABLE books_view ADD COLUMN readingStatus TEXT DEFAULT 'UNREAD';`,
    `ALTER TABLE books_view ADD COLUMN startedReadingDate TEXT;`,
    `ALTER TABLE books_view ADD COLUMN finishedReadingDate TEXT;`,
    `ALTER TABLE books_view ADD COLUMN originType TEXT;`,
    `ALTER TABLE books_view ADD COLUMN purchaseLocation TEXT;`,
    `ALTER TABLE books_view ADD COLUMN purchasePrice REAL;`,
    `ALTER TABLE books_view ADD COLUMN purchaseCurrency TEXT;`,
    `ALTER TABLE books_view ADD COLUMN purchaseDate TEXT;`,
    `ALTER TABLE books_view ADD COLUMN giftedByContactId TEXT;`,
    `ALTER TABLE books_view ADD COLUMN giftedByName TEXT;`,
    `ALTER TABLE books_view ADD COLUMN giftOccasion TEXT;`,
    `ALTER TABLE books_view ADD COLUMN currentPage INTEGER DEFAULT 0;`,
    `ALTER TABLE books_view ADD COLUMN totalPages INTEGER DEFAULT 0;`,
    `ALTER TABLE books_view ADD COLUMN locationId TEXT;`,
    `ALTER TABLE books_view ADD COLUMN subLocation TEXT;`,
    `ALTER TABLE books_view ADD COLUMN tags TEXT DEFAULT '[]';`,
    `ALTER TABLE books_view ADD COLUMN dueDate TEXT;`,
    `ALTER TABLE books_view ADD COLUMN language TEXT;`,
    `ALTER TABLE books_view ADD COLUMN createdAt TEXT DEFAULT '';`,
    `ALTER TABLE contacts_view ADD COLUMN lentBooksCount INTEGER DEFAULT 0;`,
    `ALTER TABLE books_view ADD COLUMN currentBorrowerId TEXT;`,
    `ALTER TABLE quotes_view ADD COLUMN lineNumber INTEGER;`,
    `ALTER TABLE quotes_view ADD COLUMN notes TEXT;`,
    `ALTER TABLE quotes_view ADD COLUMN photoUrl TEXT;`,
    `ALTER TABLE books_view ADD COLUMN toReadPosition INTEGER;`,
    `ALTER TABLE contacts_view ADD COLUMN section TEXT DEFAULT 'General';`,
  ];



  for (const sql of alterStatements) {
    try {
      await db.execAsync(sql);
    } catch {
      // Ignore if column already exists
    }
  }
}

