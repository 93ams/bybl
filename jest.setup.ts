jest.mock('@react-native-async-storage/async-storage', () => {
  let store: Record<string, string> = {};
  return {
    getItem: jest.fn((key: string) => Promise.resolve(store[key] !== undefined ? store[key] : null)),
    setItem: jest.fn((key: string, value: string) => {
      store[key] = String(value);
      return Promise.resolve(null);
    }),
    removeItem: jest.fn((key: string) => {
      delete store[key];
      return Promise.resolve(null);
    }),
    clear: jest.fn(() => {
      store = {};
      return Promise.resolve(null);
    }),
    getAllKeys: jest.fn(() => Promise.resolve(Object.keys(store))),
  };
});

jest.mock('expo-navigation-bar', () => ({
  setVisibilityAsync: jest.fn().mockResolvedValue(undefined),
  setBehaviorAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted', granted: true }),
  requestMediaLibraryPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted', granted: true }),
  launchCameraAsync: jest.fn().mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///mock/photo.jpg' }] }),
  launchImageLibraryAsync: jest.fn().mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///mock/gallery.jpg' }] }),
  MediaTypeOptions: { Images: 'Images' },
}));

jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn().mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///mock/document.jpg' }] }),
}));

jest.mock('expo-file-system', () => ({
  cacheDirectory: 'file:///mock/cache/',
  documentDirectory: 'file:///mock/documents/',
  getInfoAsync: jest.fn().mockResolvedValue({ exists: false }),
  makeDirectoryAsync: jest.fn().mockResolvedValue(undefined),
  downloadAsync: jest.fn().mockResolvedValue({ status: 200, uri: 'file:///mock/cache/covers/cached.jpg' }),
}));

jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
  requestPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
  scheduleNotificationAsync: jest.fn().mockResolvedValue('mock-notification-id-123'),
  cancelScheduledNotificationAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('expo-camera', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    Camera: {
      requestCameraPermissionsAsync: jest.fn(() => Promise.resolve({ status: 'granted' }))
    },
    CameraView: jest.fn(({ onBarcodeScanned, children }) => {
      global.triggerBarcodeScan = (data) => {
        if (onBarcodeScanned) {
          onBarcodeScanned({ type: 'qr', data });
        }
      };
      return React.createElement(View, { testID: 'mock-camera-view' }, children);
    }),
  };
});

let mockEventStore = [];
let mockBooksView = [];
let mockContactsView = [];

global.resetTestDb = () => {
  mockEventStore = [];
  mockBooksView = [];
  mockContactsView = [];
};

global.IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('expo-sqlite', () => {
  const dbMock = {
    execAsync: jest.fn(() => Promise.resolve()),
    getFirstAsync: jest.fn((query, params) => {
      if (query.includes('MAX(sequenceNumber)')) {
        const events = mockEventStore.filter(e => e.aggregateId === params[0]);
        if (events.length === 0) return Promise.resolve({ maxSeq: null });
        const maxSeq = Math.max(...events.map(e => e.sequenceNumber));
        return Promise.resolve({ maxSeq });
      }
      if (query.includes('FROM books_view WHERE id = ?')) {
        return Promise.resolve(mockBooksView.find(b => b.id === params[0]) || null);
      }
      return Promise.resolve(null);
    }),
    getAllAsync: jest.fn((query, params) => {
      if (query.includes('FROM contacts_view')) {
        if (params && params[0]) {
          const term = params[0].replace(/%/g, '').toLowerCase();
          return Promise.resolve(mockContactsView.filter(c => c.name.toLowerCase().includes(term)));
        }
        return Promise.resolve(mockContactsView);
      }
      if (query.includes('LIKE ?')) {
        const term = params[0].replace(/%/g, '').toLowerCase();
        return Promise.resolve(mockBooksView.filter(b => 
          b.title.toLowerCase().includes(term) || 
          b.authorSearch.toLowerCase().includes(term)
        ));
      }
      if (query.includes('FROM books_view')) {
        return Promise.resolve(mockBooksView);
      }
      return Promise.resolve([]);
    }),
    runAsync: jest.fn((query, params) => {
      if (query.includes('INSERT INTO event_store')) {
        mockEventStore.push({
          id: params[0],
          aggregateId: params[1],
          aggregateType: params[2],
          eventType: params[3],
          sequenceNumber: params[4],
          userId: params[5],
          createdAt: params[6],
          syncStatus: params[7],
          payload: params[8]
        });
      }
      if (query.includes('INSERT OR REPLACE INTO contacts_view')) {
        const newContact = {
          id: params[0],
          name: params[1],
          createdAt: params[2]
        };
        const existingIndex = mockContactsView.findIndex(c => c.id === params[0]);
        if (existingIndex >= 0) {
          mockContactsView[existingIndex] = newContact;
        } else {
          mockContactsView.push(newContact);
        }
      }
      if (query.includes('INSERT OR REPLACE INTO books_view')) {
        const newBook = {
          id: params[0],
          isbn: params[1],
          title: params[2],
          authorSearch: params[3],
          currentStatus: params[4],
          currentBorrowerName: params[5],
          coverUrl: params[6],
          updatedAt: params[7],
          rating: params[8],
          notes: params[9],
          readingStatus: params[10],
          startedReadingDate: params[11],
          finishedReadingDate: params[12],
        };
        const existingIndex = mockBooksView.findIndex(b => b.id === params[0]);
        if (existingIndex >= 0) {
          mockBooksView[existingIndex] = newBook;
        } else {
          mockBooksView.push(newBook);
        }
      }
      return Promise.resolve({ lastInsertRowId: 0, changes: 1 });
    }),
    closeAsync: jest.fn(() => Promise.resolve()),
  };

  return {
    openDatabaseAsync: jest.fn(() => Promise.resolve(dbMock)),
    useSQLiteContext: jest.fn(() => dbMock),
    SQLiteProvider: ({ children }) => children
  };
});

jest.mock('uuid', () => {
  return {
    v4: jest.fn(() => 'test-uuid-v4-0000-0000'),
  };
});
