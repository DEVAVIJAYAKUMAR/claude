import Dexie, { type Table } from "dexie";
export type Candle = { id?:number; datasetId:string; symbol:string; time:number; open:number; high:number; low:number; close:number; volume:number };
export type Drawing = { id?:number; symbol:string; type:"hline"|"rect"|"trend"|"long"|"short"; p1:number; p2?:number; stop?:number; t1:number; t2?:number; createdAt:number };
export type Trade = { id?:number; symbol:string; side:"LONG"|"SHORT"; entry:number; exit?:number; stop?:number; target?:number; quantity:number; brokerage:number; status:"OPEN"|"CLOSED"; entryTime:number; exitTime?:number; pnl?:number; notes?:string };
export type Session = { id?:number; name:string; symbol:string; timeframe:string; replayIndex:number; updatedAt:number };
class StrikeDB extends Dexie {
 candles!:Table<Candle,number>; drawings!:Table<Drawing,number>; trades!:Table<Trade,number>; sessions!:Table<Session,number>;
 constructor(){super("StrikeBoardLocal");this.version(1).stores({candles:"++id,datasetId,symbol,time,[datasetId+time]",drawings:"++id,symbol,type,createdAt"});this.version(2).stores({candles:"++id,datasetId,symbol,time,[datasetId+time]",drawings:"++id,symbol,type,createdAt",trades:"++id,symbol,status,entryTime",sessions:"++id,name,symbol,updatedAt"});}
}
export const db=new StrikeDB();
