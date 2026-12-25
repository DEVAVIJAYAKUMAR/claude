// Local storage based replacement for Dexie IndexedDB
// Stores: candles, drawings, trades, sessions

export type Candle = { id?: number; datasetId: string; symbol: string; time: number; open: number; high: number; low: number; close: number; volume: number };
export type Drawing = { id?: number; symbol: string; type: "hline" | "rect" | "trend" | "long" | "short"; p1: number; p2?: number; stop?: number; t1: number; t2?: number; createdAt: number; risk?: number; qty?: number; };
export type Trade = { id?: number; symbol: string; side: "LONG" | "SHORT"; entry: number; exit?: number; stop?: number; target?: number; quantity: number; brokerage: number; status: "OPEN" | "CLOSED"; entryTime: number; exitTime?: number; pnl?: number; notes?: string };
export type Session = { id?: number; name: string; symbol: string; timeframe: string; replayIndex: number; updatedAt: number };

// Storage keys
const CANDLES_KEY = 'strike-candles';
const DRAWINGS_KEY = 'strike-drawings';
const TRADES_KEY = 'strike-trades';
const SESSIONS_KEY = 'strike-sessions';

// Helper to get/parse data from localStorage
function getData(key: string): any {
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : [];
  } catch {
    return [];
  }
}

// Helper to save data to localStorage
function setData(key: string, data: any): void {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch (e) {
    console.error(`Failed to save to localStorage key ${key}:`, e);
  }
}

// Candles operations
export const candlesStore = {
  getAll(): Candle[] { return getData(CANDLES_KEY) as Candle[]; },
  getBySymbol(symbol: string): Candle[] { return (getData(CANDLES_KEY) as Candle[]).filter(c => c.symbol === symbol); },
  getByDatasetId(datasetId: string): Candle[] { return (getData(CANDLES_KEY) as Candle[]).filter(c => c.datasetId === datasetId); },
  add(candle: Candle): void { const data = this.getAll(); data.push(candle); setData(CANDLES_KEY, data); },
  bulkAdd(candles: Candle[]): void { const data = [...this.getAll(), ...candles]; setData(CANDLES_KEY, data); },
  clear(): void { setData(CANDLES_KEY, []); },
  deleteByDatasetId(datasetId: string): void { const data = this.getAll().filter(c => c.datasetId !== datasetId); setData(CANDLES_KEY, data); },
  deleteBySymbol(symbol: string): void { const data = this.getAll().filter(c => c.symbol !== symbol); setData(CANDLES_KEY, data); },
  update(id: number, updates: Partial<Candle>): void { const data = this.getAll().map(c => c.id === id ? { ...c, ...updates } : c); setData(CANDLES_KEY, data); },
};

// Drawings operations
export const drawingsStore = {
  getAll(): Drawing[] { return getData(DRAWINGS_KEY) as Drawing[]; },
  getBySymbol(symbol: string): Drawing[] { return (getData(DRAWINGS_KEY) as Drawing[]).filter(d => d.symbol === symbol); },
  add(drawing: Drawing): void { const data = this.getAll(); data.push(drawing); setData(DRAWINGS_KEY, data); },
  bulkAdd(drawings: Drawing[]): void { const data = [...this.getAll(), ...drawings]; setData(DRAWINGS_KEY, data); },
  clear(): void { setData(DRAWINGS_KEY, []); },
  deleteBySymbol(symbol: string): void { const data = this.getAll().filter(d => d.symbol !== symbol); setData(DRAWINGS_KEY, data); },
};

// Trades operations
export const tradesStore = {
  getAll(): Trade[] { return getData(TRADES_KEY) as Trade[]; },
  add(trade: Trade): void { const data = this.getAll(); data.push(trade); setData(TRADES_KEY, data); },
  bulkAdd(trades: Trade[]): void { const data = [...this.getAll(), ...trades]; setData(TRADES_KEY, data); },
  update(id: number, updates: Partial<Trade>): void { const data = this.getAll().map(t => t.id === id ? { ...t, ...updates } : t); setData(TRADES_KEY, data); },
  clear(): void { setData(TRADES_KEY, []); },
};

// Sessions operations
export const sessionsStore = {
  getAll(): Session[] { return getData(SESSIONS_KEY) as Session[]; },
  getBySymbol(symbol: string): Session[] { return (getData(SESSIONS_KEY) as Session[]).filter(s => s.symbol === symbol); },
  add(session: Session): void { const data = this.getAll(); data.push(session); setData(SESSIONS_KEY, data); },
  bulkAdd(sessions: Session[]): void { const data = [...this.getAll(), ...sessions]; setData(SESSIONS_KEY, data); },
  clear(): void { setData(SESSIONS_KEY, []); },
  deleteBySymbol(symbol: string): void { const data = this.getAll().filter(s => s.symbol !== symbol); setData(SESSIONS_KEY, data); },
};

// Initialize default data if localStorage is empty
function initStorage(): void {
  if (getData(CANDLES_KEY).length === 0) setData(CANDLES_KEY, []);
  if (getData(DRAWINGS_KEY).length === 0) setData(DRAWINGS_KEY, []);
  if (getData(TRADES_KEY).length === 0) setData(TRADES_KEY, []);
  if (getData(SESSIONS_KEY).length === 0) setData(SESSIONS_KEY, []);
}

// Initialize on import
initStorage();