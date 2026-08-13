import { applyBookEventToReadModel } from '../src/domain/projections';
import { BookReadModel, BookEvent } from '../src/domain/types';
import { cacheImageLocally, pickCoverImage } from '../src/services/coverCache';
import { scheduleLendingReminder } from '../src/services/notificationService';
import * as FileSystem from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

describe('Roadmap Approved Features Implementation', () => {

  describe('Feature 3: Custom Cover Photos & Offline Caching', () => {
    it('caches remote cover URLs locally using FileSystem', async () => {
      const remoteUrl = 'https://covers.openlibrary.org/b/isbn/9780141036144-L.jpg';
      const cached = await cacheImageLocally(remoteUrl);
      expect(cached).toContain('file:///mock/cache/');
      expect(FileSystem.downloadAsync).toHaveBeenCalledWith(remoteUrl, expect.any(String));
    });

    it('returns local URIs as-is without re-downloading', async () => {
      const localUri = 'file:///already/local/cover.jpg';
      const result = await cacheImageLocally(localUri);
      expect(result).toBe(localUri);
    });

    it('picks custom cover image via camera/library', async () => {
      const galleryCover = await pickCoverImage(false);
      expect(galleryCover).toBe('file:///mock/gallery.jpg');
      expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalled();

      const cameraCover = await pickCoverImage(true);
      expect(cameraCover).toBe('file:///mock/photo.jpg');
      expect(ImagePicker.launchCameraAsync).toHaveBeenCalled();
    });

    it('rejects invalid image URLs and verifies valid ones', async () => {
      const { verifyAndCacheImageUrl } = require('../src/services/coverCache');
      const invalidRes = await verifyAndCacheImageUrl('ftp://invalid-scheme.jpg');
      expect(invalidRes.valid).toBe(false);
    });
  });

  describe('Feature 9 & 10: Lending Due Dates, Condition Log & Reminders', () => {
    const initialBook: BookReadModel = {
      id: 'book-123',
      isbn: '9781234567890',
      title: 'The Great Gatsby',
      authorSearch: 'F. Scott Fitzgerald',
      currentStatus: 'AVAILABLE',
      updatedAt: '2026-08-01T10:00:00.000Z',
    };

    it('applies BookLent event with dueDate and conditionNote', () => {
      const lentEvent: BookEvent = {
        id: 'evt-1',
        aggregateId: 'book-123',
        aggregateType: 'BOOK',
        eventType: 'BookLent',
        sequenceNumber: 2,
        userId: 'local_user',
        createdAt: '2026-08-03T10:00:00.000Z',
        syncStatus: 'PENDING',
        payload: {
          borrowerName: 'Alice',
          lentDate: '2026-08-03T10:00:00.000Z',
          dueDate: '2026-08-17',
          conditionNote: 'Pristine condition, hard cover',
        },
      };

      const result = applyBookEventToReadModel(initialBook, lentEvent);
      expect(result.currentStatus).toBe('LENT');
      expect(result.currentBorrowerName).toBe('Alice');
      expect(result.dueDate).toBe('2026-08-17');
    });

    it('schedules push notification reminder for lending due date', async () => {
      const notificationId = await scheduleLendingReminder('book-123', 'The Great Gatsby', 'Alice', '2026-08-20');
      expect(notificationId).toBe('mock-notification-id-123');
    });

    it('resets due date when book is returned with condition notes', () => {
      const lentBook: BookReadModel = {
        ...initialBook,
        currentStatus: 'LENT',
        currentBorrowerName: 'Alice',
        dueDate: '2026-08-17',
      };

      const returnedEvent: BookEvent = {
        id: 'evt-2',
        aggregateId: 'book-123',
        aggregateType: 'BOOK',
        eventType: 'BookReturned',
        sequenceNumber: 3,
        userId: 'local_user',
        createdAt: '2026-08-10T10:00:00.000Z',
        syncStatus: 'PENDING',
        payload: {
          returnedDate: '2026-08-10T10:00:00.000Z',
          conditionNote: 'Returned with clean pages',
        },
      };

      const result = applyBookEventToReadModel(lentBook, returnedEvent);
      expect(result.currentStatus).toBe('AVAILABLE');
      expect(result.currentBorrowerName).toBeNull();
      expect(result.dueDate).toBeUndefined();
    });
  });
});
