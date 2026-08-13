import React, { createContext, useContext } from 'react';
import { SQLiteDatabase } from 'expo-sqlite';

const DatabaseContext = createContext<SQLiteDatabase | null>(null);

interface DatabaseProviderProps {
  db: SQLiteDatabase;
  children: React.ReactNode;
}

export const DatabaseProvider = ({ db, children }: DatabaseProviderProps) => (
  <DatabaseContext.Provider value={db}>
    {children}
  </DatabaseContext.Provider>
);

export const useDatabase = (): SQLiteDatabase => {
  const context = useContext(DatabaseContext);
  if (!context) {
    throw new Error('useDatabase must be used within a DatabaseProvider');
  }
  return context;
};
