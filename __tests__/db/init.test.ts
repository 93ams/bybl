import { initializeDatabase } from '../../src/db/init';
import * as SQLite from 'expo-sqlite';

describe('Database Initialization', () => {
  it('should call execAsync with correct table schemas', async () => {
    const dbMock = await SQLite.openDatabaseAsync('bukz.db');
    await initializeDatabase(dbMock as any);
    
    expect(dbMock.execAsync).toHaveBeenCalled();
    const sqlArg = (dbMock.execAsync as jest.Mock).mock.calls[0][0];
    
    expect(sqlArg).toContain('CREATE TABLE IF NOT EXISTS event_store');
    expect(sqlArg).toContain('CREATE TABLE IF NOT EXISTS books_view');
    expect(sqlArg).toContain('syncStatus TEXT NOT NULL');
    expect(sqlArg).toContain('userId TEXT NOT NULL');
  });
});
