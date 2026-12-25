import Dexie, { type Table } from 'dexie';
import type { Candle, Drawing, Trade, Session } from './localStorageStore';

export class StrikeDB extends Dexie {
  candles!: Table<Candle>;

  constructor() {
    super('StrikeDB');
    this.version(1).stores({
      candles: '++id, datasetId, symbol, time'
    });
  }
}

export const db = new StrikeDB();

// Hybrid store: IndexedDB for candles (large data), localStorage for others
export const candlesStore = {
  async getAll(): Promise<Candle[]> { return db.candles.toArray(); },
  async getBySymbol(symbol: string): Promise<Candle[]> { return db.candles.where('symbol').equals(symbol).toArray(); },
  async getByDatasetId(datasetId: string): Promise<Candle[]> { return db.candles.where('datasetId').equals(datasetId).toArray(); },
  async add(candle: Candle): Promise<void> { await db.candles.add(candle); },
  async bulkAdd(candles: Candle[]): Promise<void> { await db.candles.bulkAdd(candles); },
  async clear(): Promise<void> { await db.candles.clear(); },
  async deleteByDatasetId(datasetId: string): Promise<void> { await db.candles.where('datasetId').equals(datasetId).delete(); },
  async deleteBySymbol(symbol: string): Promise<void> { await db.candles.where('symbol').equals(symbol).delete(); },
  async update(id: number, updates: Partial<Candle>): Promise<void> { await db.candles.update(id, updates); },
};
