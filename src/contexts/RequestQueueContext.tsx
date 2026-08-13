import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { useTranslation } from 'react-i18next';
import { fetchBookByISBN } from '../api/books';
import { saveEvent } from '../db/repository';
import { useDatabase } from '../db/DatabaseContext';
import SafeStorage from '../utils/safeStorage';

export type QueueItemStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';

export interface QueueItem {
  id: string;
  isbn: string;
  status: QueueItemStatus;
  addedAt: number;
  message?: string;
  bypassCache?: boolean;
  aggregateId?: string;
}

interface RequestQueueContextType {
  queue: QueueItem[];
  enqueue: (isbn: string, bypassCache?: boolean) => void;
  cancel: (id: string) => void;
  retry: (id: string) => void;
  clearCompleted: () => void;
  clearFailed: () => void;
  clearAll: () => void;
  cancelAll: () => void;
  removeItem: (id: string) => void;
  maxConcurrent: number;
  setMaxConcurrent: (val: number) => void;
}

const RequestQueueContext = createContext<RequestQueueContextType | undefined>(undefined);

export const RequestQueueProvider: React.FC<{children: React.ReactNode}> = ({ children }) => {
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [maxConcurrent, setMaxConcurrent] = useState(3);
  const db = useDatabase();
  const { t } = useTranslation();
  
  const processingRef = useRef<Set<string>>(new Set());
  const abortControllersRef = useRef<Map<string, AbortController>>(new Map());

  useEffect(() => {
    SafeStorage.getItem('maxConcurrentRequests').then(val => {
      if (val) {
        const parsed = parseInt(val, 10);
        if (!isNaN(parsed) && parsed >= 1 && parsed <= 10) {
          setMaxConcurrent(parsed);
        }
      }
    });
  }, []);

  const handleSetMaxConcurrent = (val: number) => {
    setMaxConcurrent(val);
    SafeStorage.setItem('maxConcurrentRequests', val.toString());
  };

  useEffect(() => {
    const pendingItems = queue.filter(item => item.status === 'PENDING');
    const processingCount = processingRef.current.size;

    if (pendingItems.length > 0 && processingCount < maxConcurrent) {
      const availableSlots = maxConcurrent - processingCount;
      const itemsToProcess = pendingItems.slice(0, availableSlots);

      itemsToProcess.forEach(item => {
        processItem(item);
      });
    }
  }, [queue, maxConcurrent]);

  const processItem = async (item: QueueItem) => {
    processingRef.current.add(item.id);
    updateItemStatus(item.id, 'PROCESSING');

    const controller = new AbortController();
    abortControllersRef.current.set(item.id, controller);

    try {
      const data = await fetchBookByISBN(item.isbn, controller.signal, item.bypassCache);
      if (data) {
        const aggregateId = uuidv4();
        await saveEvent(db, aggregateId, 'BookRegistered', {
          isbn: item.isbn,
          selectedMetadata: {
            title: data.title.trim(),
            authors: data.authors,
            coverUrl: data.coverUrl,
            language: data.language,
          },
          customMetadata: {
            purchaseDate: new Date().toISOString().split('T')[0]
          }
        });
        updateItemStatus(item.id, 'COMPLETED', t('queue.savedTitle', { title: data.title }), aggregateId);
      } else {
        updateItemStatus(item.id, 'FAILED', t('queue.invalidIsbn'));
      }
    } catch (error: any) {
      if (error.name === 'AbortError') {
        updateItemStatus(item.id, 'CANCELLED', t('queue.cancelledByUser'));
      } else {
        updateItemStatus(item.id, 'FAILED', t('queue.networkError'));
      }
    } finally {
      processingRef.current.delete(item.id);
      abortControllersRef.current.delete(item.id);
      // Force a slight re-render to pick up the next items in queue
      setQueue(prev => [...prev]);
    }
  };

  const updateItemStatus = (id: string, status: QueueItemStatus, message?: string, aggregateId?: string) => {
    setQueue(prev => prev.map(q => q.id === id ? { ...q, status, message, ...(aggregateId ? { aggregateId } : {}) } : q));
  };

  const enqueue = (isbn: string, bypassCache?: boolean) => {
    const newItem: QueueItem = {
      id: uuidv4(),
      isbn,
      status: 'PENDING',
      addedAt: Date.now(),
      bypassCache
    };
    setQueue(prev => [...prev, newItem]);
  };

  const cancel = (id: string) => {
    const controller = abortControllersRef.current.get(id);
    if (controller) {
      controller.abort();
    } else {
      updateItemStatus(id, 'CANCELLED', 'Cancelled');
    }
  };

  const retry = (id: string) => {
    setQueue(prev => prev.map(q => q.id === id ? { ...q, status: 'PENDING', message: undefined, addedAt: Date.now() } : q));
  };

  const clearCompleted = () => {
    setQueue(prev => prev.filter(q => q.status !== 'COMPLETED' && q.status !== 'CANCELLED'));
  };

  const clearFailed = () => {
    setQueue(prev => prev.filter(q => q.status !== 'FAILED'));
  };

  const clearAll = () => {
    queue.forEach(item => {
      if (item.status === 'PROCESSING') {
        const controller = abortControllersRef.current.get(item.id);
        if (controller) controller.abort();
      }
    });
    setQueue([]);
  };

  const cancelAll = () => {
    queue.forEach(item => {
      if (item.status === 'PENDING' || item.status === 'PROCESSING') {
        cancel(item.id);
      }
    });
  };

  const removeItem = (id: string) => {
    const item = queue.find(q => q.id === id);
    if (item && item.status === 'PROCESSING') {
      cancel(id);
    }
    setQueue(prev => prev.filter(q => q.id !== id));
  };

  return (
    <RequestQueueContext.Provider value={{ 
      queue, enqueue, cancel, retry, clearCompleted, clearFailed, clearAll, cancelAll, removeItem, 
      maxConcurrent, setMaxConcurrent: handleSetMaxConcurrent
    }}>
      {children}
    </RequestQueueContext.Provider>
  );
};

export const useRequestQueue = () => {
  const context = useContext(RequestQueueContext);
  if (!context) throw new Error('useRequestQueue must be used within a RequestQueueProvider');
  return context;
};
