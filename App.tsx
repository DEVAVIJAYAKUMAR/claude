import {useEffect,useMemo,useRef,useState} from 'react';
import Papa from 'papaparse';
import {CandlestickSeries,ColorType,createChart,CrosshairMode,type IChartApi,type Logical,type ISeriesApi,type UTCTimestamp} from 'lightweight-charts';
import {drawingsStore,tradesStore,sessionsStore,type Candle,type Drawing,type Trade,type Session} from './localStorageStore';
import {candlesStore} from './indexedDBStore';

type Tool='cursor'|'hline'|'rect'|'trend'|'long'|'short';
type Bar={time:UTCTimestamp;open:number;high:number;low:number;close:number;volume?:number};
const tfs=['1m','5m','15m','30m','1h','4h','1D'];
const mins:Record<string,number>={'1m':1,'5m':5,'15m':15,'30m':30,'1h':60,'4h':240,'1D':1440};
const aggByTF:Record<string,Candle[]> = {};
function parseCSV(file:File,symbol:string):Promise<Candle[]>{
 return new Promise((resolve,reject)=>{
  Papa.parse<Record<string,string>>(file,{
   header:true,skipEmptyLines:true,
   complete:r=>{
    try{
     const rows=r.data.map((v,i)=>{
      const get=(...names:string[])=>{const k=Object.keys(v).find(x=>names.includes(x.trim().toLowerCase()));return k?v[k]:''};
      const raw=get('datetime','timestamp','time','date'),epochRaw=get('epoch','unix','unix_time');
      const epoch=Number(epochRaw),rawNumber=Number(raw);
      let time=Number.isFinite(epoch)&&epoch>1e9?Math.floor(epoch>1e11?epoch/1000:epoch):0;
      if(!time&&Number.isFinite(rawNumber)&&rawNumber>1e9)time=Math.floor(rawNumber>1e11?rawNumber/1000:rawNumber);
      if(!time){const hasZone=/Z$|[+-]\d{2}:?\d{2}$/.test(raw.trim());const parsed=Date.parse(hasZone?raw:`${raw.replace(' ','T')}+05:30`);time=Math.floor(parsed/1000)}
      const open=Number(get('open','o')),high=Number(get('high','h')),low=Number(get('low','l')),close=Number(get('close','c')),volume=Number(get('volume','vol','v')||0);
      if(!Number.isFinite(time)||![open,high,low,close].every(Number.isFinite)||high<Math.max(open,close,low)||low>Math.min(open,close,high))throw Error(`Invalid OHLC or timestamp at CSV row ${i+2}`);
      return{datasetId:`${symbol}-${file.name}`,symbol,time,open,high,low,close,volume};
     }).sort((a,b)=>a.time-b.time);
     if(!rows.length)throw Error('No candle rows found');resolve(rows);
    }catch(e){reject(e)}
   },error:reject
  });
 });
}
function aggregate(rows:Candle[],m:number):Bar[]{
 const out:Bar[]=[];let bucket='';
 for(const r of rows){
  // Source timestamps are real instants. Convert to IST wall time before aligning
  // intraday buckets to the 09:15 exchange session open.
  const d=new Date(r.time*1000+330*60*1000),day=`${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}`;
  const minute=d.getUTCHours()*60+d.getUTCMinutes();
  const sessionOffset=Math.max(0,minute-555);
  const slot=m>=1440?0:Math.floor(sessionOffset/m);
  const key=m>=1440?day:`${day}-${slot}`;
  let last=out.at(-1);
  if(key!==bucket){bucket=key;out.push({time:r.time as UTCTimestamp,open:r.open,high:r.high,low:r.low,close:r.close,volume:r.volume})}
  else if(last){last.high=Math.max(last.high,r.high);last.low=Math.min(last.low,r.low);last.close=r.close;last.volume=(last.volume||0)+r.volume}
 }
 return out;
}
function ChartMini({symbol,rows,cutoff}:{symbol:string;rows:Candle[];cutoff?:number}){const ref=useRef<HTMLDivElement>(null);useEffect(()=>{if(!ref.current)return;const c=createChart(ref.current,{autoSize:true,layout:{background:{type:ColorType.Solid,color:'#ffffff'},textColor:'#5b6472',fontFamily:'Inter,system-ui'},grid:{vertLines:{color:'#eef0f3'},horzLines:{color:'#eef0f3'}},rightPriceScale:{borderColor:'#e5e7eb'},timeScale:{borderColor:'#e5e7eb',timeVisible:true}});const s=c.addSeries(CandlestickSeries,{upColor:'#18c98b',downColor:'#ed6269',wickUpColor:'#18c98b',wickDownColor:'#ed6269',borderUpColor:'#18c98b',borderDownColor:'#ed6269'});s.setData(aggregate(cutoff?rows.filter(r=>r.time<=cutoff):rows,5));c.timeScale().fitContent();return()=>c.remove()},[rows,cutoff]);return <div className="mini-chart"><div className="mini-title">{symbol} · 5m</div><div ref={ref} className="mini-canvas"/></div>}
export default function App(){
 const host=useRef<HTMLDivElement>(null),drawingsRef=useRef<SVGSVGElement|null>(null),chart=useRef<IChartApi|null>(null),series=useRef<ISeriesApi<'Candlestick'>|null>(null),file=useRef<HTMLInputElement>(null),restore=useRef<HTMLInputElement>(null);
 const [symbol,setSymbol]=useState('NIFTY 50'),[tf,setTf]=useState('5m'),[year,setYear]=useState('2025-2026'),[tool,setTool]=useState<Tool>('cursor'),[rows,setRows]=useState<Candle[]>([]),[drawings,setDrawings]=useState<Drawing[]>([]),[drawingHistory,setDrawingHistory]=useState<Drawing[][]>([]),[trades,setTrades]=useState<Trade[]>([]),[sessions,setSessions]=useState<Session[]>([]),[tab,setTab]=useState<'chart'|'options'|'trading'|'journal'>('chart'),[status,setStatus]=useState('Loading local data…'),[index,setIndex]=useState(0),[playing,setPlaying]=useState(false),[speed,setSpeed]=useState(1),[full,setFull]=useState(false),[draft,setDraft]=useState<{time:number;price:number}[]>([]),[toast,setToast]=useState(''),[strike,setStrike]=useState('26000'),[expiry,setExpiry]=useState(''),[optionRows,setOptionRows]=useState<Record<string,Candle[]>>({}),[tradeSide,setTradeSide]=useState<'LONG'|'SHORT'>('LONG'),[entry,setEntry]=useState(''),[stop,setStop]=useState(''),[target,setTarget]=useState(''),[qty,setQty]=useState('1'),[brokerage,setBrokerage]=useState('40'),[exitPrice,setExitPrice]=useState(''),[selectedId,setSelectedId]=useState<number|null>(null),[drag,setDrag]=useState<{id:number;part:string;st:number;sp:number;p1:number;p2?:number;stop?:number;t1:number;t2?:number}|null>(null);const barsRef=useRef(0);
 const yearRows=useMemo(()=>year==='2025-2026'?rows:rows.filter(r=>{const y=new Date(r.time*1000+330*60*1000).getUTCFullYear();return y===Number(year)}),[rows,year]);
 const bars=useMemo(()=>aggregate(yearRows,mins[tf]),[yearRows,tf]),shown=useMemo(()=>index>0?bars.slice(0,index):bars,[bars,index]);
 const say=(s:string)=>{setToast(s);window.setTimeout(()=>setToast(''),2600)};
 useEffect(()=>{let live=true;(async()=>{
  const slug=symbol==='NIFTY 50'?'nifty':'sensex';
  for(const y of ['2025','2026']){
   try{const res=await fetch(`${import.meta.env.BASE_URL}data/${slug}_5m_${y}.csv`);if(!res.ok)continue;const text=await res.text();const fileData=new File([text],`${slug}_5m_${y}.csv`,{type:'text/csv'});const parsed=await parseCSV(fileData,symbol);if(parsed.length){await candlesStore.deleteByDatasetId(parsed[0].datasetId);await candlesStore.bulkAdd(parsed)}}catch{/* Data pack is optional until generated by npm run data:build. */}
  }
  if(!live)return;const dataUnsorted=await candlesStore.getBySymbol(symbol);const data=dataUnsorted.sort((a,b)=>a.time-b.time);setRows(data);setStatus(data.length?`${data.length.toLocaleString()} preloaded/local candles`:'No historical pack found · run npm run data:build');
  setDrawings(drawingsStore.getBySymbol(symbol));setDrawingHistory([]);setIndex(0)
 })();return()=>{live=false}},[symbol]);
 useEffect(()=>{setTrades(tradesStore.getAll());setSessions(sessionsStore.getAll())},[]);
 useEffect(()=>{if(!host.current)return;const c=createChart(host.current,{autoSize:true,layout:{background:{type:ColorType.Solid,color:'#ffffff'},textColor:'#596273',fontFamily:'Inter,system-ui'},grid:{vertLines:{color:'#eef0f3'},horzLines:{color:'#eef0f3'}},crosshair:{mode:CrosshairMode.Normal,vertLine:{color:'#cbd5e1',style:2},horzLine:{color:'#cbd5e1',style:2}},rightPriceScale:{borderColor:'#e5e7eb',scaleMargins:{top:.08,bottom:.1}},timeScale:{borderColor:'#e5e7eb',timeVisible:true,secondsVisible:false,rightOffset:8,barSpacing:9},handleScroll:true,handleScale:true});const s=c.addSeries(CandlestickSeries,{upColor:'#18c98b',downColor:'#ed6269',wickUpColor:'#18c98b',wickDownColor:'#ed6269',borderUpColor:'#18c98b',borderDownColor:'#ed6269'});chart.current=c;series.current=s;barsRef.current=bars.length;const ro=new ResizeObserver(()=>c.timeScale().fitContent());ro.observe(host.current);return()=>{ro.disconnect();c.remove();chart.current=null;series.current=null}},[tab]);
 useEffect(()=>{if(!series.current)return;series.current.setData(shown);if(index===0)chart.current?.timeScale().fitContent()},[shown,index,tab]);
 useEffect(()=>{if(!playing)return;const id=window.setInterval(()=>setIndex(v=>{if(v>=bars.length){setPlaying(false);return v}return v+1}),Math.max(40,1000/speed));return()=>clearInterval(id)},[playing,speed,bars.length]);
 const [,setViewKey]=useState('');
 // The SVG overlay is not part of the chart, so re-render it whenever data, zoom, scroll, price scale or size changes.
 useEffect(()=>{let id=0;const tick=()=>{const c=chart.current,s=series.current,h=host.current;if(c&&s&&h){const r=c.timeScale().getVisibleLogicalRange();setViewKey([r?.from,r?.to,s.coordinateToPrice(0),s.coordinateToPrice(h.clientHeight),h.clientWidth,h.clientHeight].join('|'))}else setViewKey('');id=requestAnimationFrame(tick)};id=requestAnimationFrame(tick);return()=>cancelAnimationFrame(id)},[]);
 const barSec=mins[tf]*60;
 // Bar position of a timestamp, even if it is not an exact candle time on this timeframe.
 const toIndex=(t:number)=>{if(!bars.length||t<bars[0].time)return null;let lo=0,hi=bars.length-1;while(lo<hi){const m=(lo+hi+1)>>1;if(bars[m].time<=t)lo=m;else hi=m-1}return lo===bars.length-1?lo+Math.round((t-bars[lo].time)/barSec):lo};
 const toTime=(i:number)=>i<bars.length?bars[i].time as number:(bars[bars.length-1].time as number)+(i-bars.length+1)*barSec;
 const persistDrawings=async(next:Drawing[])=>{setDrawingHistory(h=>[...h,drawings.map(({id,...x})=>({...x}))].slice(-40));setDrawings(next);drawingsStore.clear();if(next.length)drawingsStore.bulkAdd(next.map(({id,...x})=>x))};
 const undoDrawings=async()=>{if(!drawingHistory.length){say('Nothing to undo');return}const previous=drawingHistory[drawingHistory.length-1];setDrawingHistory(h=>h.slice(0,-1));setDrawings(previous);drawingsStore.clear();if(previous.length)drawingsStore.bulkAdd(previous.map(({id,...x})=>x));say('Last drawing change undone')};
 const deleteCandles=async()=>{const confirmed=window.confirm(`Delete all imported candle data for ${symbol}? This cannot be undone.`);if(!confirmed)return;await candlesStore.clear();setRows([]);setOptionRows(v=>({...v,[symbol]:[]}));setStatus('No local candles available');say('Candle data deleted')};

const upload=async(f?:File,forSymbol=symbol)=>{if(!f)return;try{const data=await parseCSV(f,forSymbol);const datasetId=data[0]?.datasetId;if(!datasetId)throw Error('CSV contains no candle rows');await candlesStore.deleteByDatasetId(datasetId);await candlesStore.bulkAdd(data);if(forSymbol===symbol){const fresh=await candlesStore.getBySymbol(forSymbol);setRows(fresh.sort((a,b)=>a.time-b.time))}else setOptionRows(v=>({...v,[forSymbol]:data}));say(`${data.length} candles imported for ${forSymbol}`);setStatus(`${data.length.toLocaleString()} local candles`)}catch(e){say(e instanceof Error?e.message:'CSV import failed')}};
 const backup=async()=>{const payload={app:'StrikeBoard',version:2,exportedAt:new Date().toISOString(),candles:await candlesStore.getAll(),drawings:drawingsStore.getAll(),trades:tradesStore.getAll(),sessions:sessionsStore.getAll()};const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(payload)],{type:'application/json'}));a.href=url;a.download='strike-board-backup.json';a.click();URL.revokeObjectURL(url)};
 const restoreBackup=async(f?:File)=>{if(!f)return;try{const data=JSON.parse(await f.text());if(!Array.isArray(data.candles)||!Array.isArray(data.drawings)||!Array.isArray(data.trades))throw Error('Backup file is not a valid Strike Board backup');await candlesStore.clear();drawingsStore.clear();tradesStore.clear();sessionsStore.clear();if(data.candles.length)await candlesStore.bulkAdd(data.candles);if(data.drawings.length)drawingsStore.bulkAdd(data.drawings);if(data.trades.length)tradesStore.bulkAdd(data.trades);if(Array.isArray(data.sessions)&&data.sessions.length)sessionsStore.bulkAdd(data.sessions);say('Backup restored successfully');const refreshedUnsorted=await candlesStore.getBySymbol(symbol);const refreshed=refreshedUnsorted.sort((a,b)=>a.time-b.time);setRows(refreshed);setDrawingHistory([]);setStatus(refreshed.length?`${refreshed.length.toLocaleString()} local candles`:'No historical candles available');setDrawings(drawingsStore.getBySymbol(symbol));setTrades(tradesStore.getAll());setSessions(sessionsStore.getAll())}catch(e){say(e instanceof Error?e.message:'Restore failed')}};
 const saveSession=async()=>{const name=window.prompt('Name this replay session','My replay');if(!name)return;sessionsStore.add({name,symbol,timeframe:tf,replayIndex:index,updatedAt:Date.now()});setSessions(sessionsStore.getAll());say('Replay session saved locally')};const resumeSession=async()=>{const saved=sessionsStore.getBySymbol(symbol).sort((a,b)=>b.updatedAt-a.updatedAt)[0];if(!saved){say('No saved replay session for this instrument');return}setTf(saved.timeframe);setIndex(saved.replayIndex);setPlaying(false);say(`Resumed: ${saved.name}`)};
 const saveTrade=async()=>{const e=Number(entry),q=Number(qty),sl=stop?Number(stop):undefined,tp=target?Number(target):undefined;if(!(e>0&&q>0)||!Number.isFinite(e)){say('Enter a valid entry price and quantity');return}if(sl!==undefined&&((tradeSide==='LONG'&&sl>=e)||(tradeSide==='SHORT'&&sl<=e))){say('Stop-loss is on the wrong side of entry');return}if(tp!==undefined&&((tradeSide==='LONG'&&tp<=e)||(tradeSide==='SHORT'&&tp>=e))){say('Target is on the wrong side of entry');return}const tr:Trade={symbol,side:tradeSide,entry:e,stop:sl,target:tp,quantity:q,brokerage:Number(brokerage)||0,status:'OPEN',entryTime:Date.now()};tradesStore.add(tr);setTrades(tradesStore.getAll());say(`Paper ${tradeSide} position opened`);setEntry('')};
 const closeTrade=async(t:Trade)=>{const x=Number(exitPrice);if(!(x>0)){say('Enter a valid exit price');return}const gross=(t.side==='LONG'?x-t.entry:t.entry-x)*t.quantity,pnl=gross-t.brokerage;tradesStore.update(t.id!,{exit:x,exitTime:Date.now(),status:'CLOSED',pnl});setTrades(tradesStore.getAll());setExitPrice('');say(`Position closed · P&L ${pnl>=0?'+':''}${pnl.toFixed(2)}`)};
 const placeDrawing=(point:{time:number;price:number})=>{const pts=[...draft,point];const needed=tool==='hline'?1:tool==='long'||tool==='short'?3:2;if(pts.length<needed){setDraft(pts);say(tool==='long'||tool==='short'?['Select entry price','Select stop-loss price','Select target price'][pts.length]:'Select the second point');return}
  if(tool==='long'&&!(pts[1].price<pts[0].price&&pts[2].price>pts[0].price)){setDraft([]);say('Long RR needs stop below entry and target above entry');return}
  if(tool==='short'&&!(pts[1].price>pts[0].price&&pts[2].price<pts[0].price)){setDraft([]);say('Short RR needs stop above entry and target below entry');return}
  // Taps on (almost) the same candle would give an invisible sliver, so widen the shape.
  const last=tool==='rect'?pts[1]:pts[2];
  if(last&&(tool==='rect'||tool==='long'||tool==='short')){const a=toIndex(pts[0].time),b=toIndex(last.time);if(a!==null&&b!==null&&Math.abs(b-a)<(tool==='rect'?1:5))last.time=toTime(a+12)}
  let d:Drawing;if(tool==='hline')d={symbol,type:'hline',p1:point.price,t1:point.time,createdAt:Date.now()};else if(tool==='long'||tool==='short')d={symbol,type:tool,p1:pts[0].price,p2:pts[2].price,stop:pts[1].price,t1:pts[0].time,t2:pts[2].time,createdAt:Date.now()};else if(tool==='rect'||tool==='trend')d={symbol,type:tool,p1:pts[0].price,p2:pts[1].price,t1:pts[0].time,t2:pts[1].time,createdAt:Date.now()};else return;void persistDrawings([...drawings,d]);setDraft([]);setTool('cursor');say(tool==='long'?'LRR (Long Risk-Reward) levels added to chart':tool==='short'?'SRR (Short Risk-Reward) levels added to chart':'Drawing saved locally')};
 useEffect(()=>{const c=chart.current;if(!c)return;const click=(p:any)=>{if(tool==='cursor'||!p.point||!series.current)return;const price=series.current.coordinateToPrice(p.point.y);const time=(p.time??(p.logical!==undefined&&shown.length?shown[Math.max(0,Math.min(shown.length-1,Math.round(p.logical)))].time:undefined)) as number|undefined;if(price===null||!time)return;placeDrawing({time,price})};c.subscribeClick(click);return()=>c.unsubscribeClick(click)},[tool,draft,drawings,symbol,shown,tab]);
 const drawY=(price:number)=>series.current?.priceToCoordinate(price)??null;
const drawX=(time:number)=>{
  const c=chart.current,i=toIndex(time); if(!c||i===null) return null;
  return c.timeScale().logicalToCoordinate(i as Logical);
};
const deleteDrawing=(id:number)=>{
  const next = drawings.filter((d,idx)=>(d.id??idx)!==id);
  persistDrawings(next);
  setSelectedId(null);
  say('Drawing deleted');
};
const updateDrawing=(id:number,updates:Partial<Drawing>)=>{
  const next = drawings.map((d,idx)=>(d.id??idx)===id?{...d,...updates}:d);
  persistDrawings(next);
};
useEffect(()=>{
  const h=host.current;if(!h||!drag)return;const c=chart.current,s=series.current;if(!c||!s)return;
  const r=h.getBoundingClientRect();
  const move=(clientX:number,clientY:number)=>{
    const x=clientX-r.left,y=clientY-r.top;
    const base=drawings.find((d,i)=>(d.id??i)===drag.id);if(!base)return;
    const px=s.coordinateToPrice(y),tx=c.timeScale().coordinateToTime(x);
    if(px===null||tx===null||typeof tx!=='number')return;
    const nearest=shown.reduce((best,b)=>Math.abs(b.time-tx)<Math.abs(best.time-tx)?b:best,{time:tx});
    const nt=nearest.time;
    const np=Number(px.toFixed(2));let u:Partial<Drawing>={};
    switch(drag.part){
      case 'stop':u={stop:np};break;
      case 'p1':u={p1:np};break;
      case 'p2':if(base.p2!==undefined)u={p2:np};break;
      case 't1':u={t1:nt};break;
      case 't2':if(base.t2!==undefined)u={t2:nt};break;
      case 'move':{const p0=s.coordinateToPrice(drag.sp-r.top);if(p0===null)return;const delta=np-p0;u={p1:drag.p1+delta,...(drag.p2!==undefined?{p2:drag.p2+delta}:{}),...(drag.stop!==undefined?{stop:drag.stop+delta}:{})};break;}
      case 'width':u={t2:base.t2!==undefined?base.t2+(nt-base.t1):nt};break;
    }
    updateDrawing(drag.id,u);
  };
  const mm=(e:MouseEvent)=>move(e.clientX,e.clientY);
  const tm=(e:TouchEvent)=>{const touch=e.touches[0];if(touch)move(touch.clientX,touch.clientY)};
  const stop=()=>setDrag(null);
  window.addEventListener('mousemove',mm);window.addEventListener('mouseup',stop);
  window.addEventListener('touchmove',tm,{passive:false});window.addEventListener('touchend',stop);
  return()=>{
    window.removeEventListener('mousemove',mm);window.removeEventListener('mouseup',stop);
    window.removeEventListener('touchmove',tm);window.removeEventListener('touchend',stop);
  };
},[drag,drawings,shown]);
 const latest=bars.at(-1),prev=bars.at(-2),change=latest&&prev?latest.close-prev.close:0,pct=prev?change/prev.close*100:0;
 const openTrades=trades.filter(t=>t.status==='OPEN'),closedTrades=trades.filter(t=>t.status==='CLOSED'),realized=closedTrades.reduce((s,t)=>s+(t.pnl||0),0);
 useEffect(()=>{const candle=shown.at(-1);if(!candle||!index)return;let changed=false;const run=async()=>{for(const t of openTrades){let fill:number|undefined;if(t.side==='LONG'){if(t.stop!==undefined&&candle.low<=t.stop)fill=t.stop;else if(t.target!==undefined&&candle.high>=t.target)fill=t.target}else{if(t.stop!==undefined&&candle.high>=t.stop)fill=t.stop;else if(t.target!==undefined&&candle.low<=t.target)fill=t.target}if(fill!==undefined){const gross=(t.side==='LONG'?fill-t.entry:t.entry-fill)*t.quantity;tradesStore.update(t.id!,{exit:fill,exitTime:candle.time as number,status:'CLOSED',pnl:gross-t.brokerage});changed=true}}if(changed)setTrades(tradesStore.getAll())};void run()},[index,shown]);
 const optionPrefix=`${symbol==='NIFTY 50'?'NIFTY':'SENSEX'}-${strike}`,ceName=`${optionPrefix}-CE`,peName=`${optionPrefix}-PE`;
 const loadOption=async(name:string)=>{const dataUnsorted=await candlesStore.getBySymbol(name);const data=dataUnsorted.sort((a,b)=>a.time-b.time);setOptionRows(v=>({...v,[name]:data}))};
 useEffect(()=>{if(tab==='options'){void loadOption(ceName);void loadOption(peName)}},[tab,ceName,peName]);
 const activeDrawings=drawings.map((d,i)=>{
  const id=d.id??i,x1=drawX(d.t1),x2=drawX(d.t2??d.t1),y1=drawY(d.p1),y2=drawY(d.p2??d.p1),ys=drawY(d.stop??d.p1);
  const selected=selectedId===id;
  const begin=(part:string)=>(e:React.MouseEvent<SVGGElement|SVGCircleElement|SVGRectElement>)=>{
   e.stopPropagation();setSelectedId(id);setDrag({id,part,st:e.clientX,sp:e.clientY,p1:d.p1,p2:d.p2,stop:d.stop,t1:d.t1,t2:d.t2});
  };
  const touchBegin=(part:string)=>(e:React.TouchEvent<SVGGElement|SVGCircleElement|SVGRectElement>)=>{
   e.stopPropagation();const touch=e.touches[0];if(!touch)return;setSelectedId(id);setDrag({id,part,st:touch.clientX,sp:touch.clientY,p1:d.p1,p2:d.p2,stop:d.stop,t1:d.t1,t2:d.t2});
  };
  const handle=(x:number,y:number,part:string,fill:string,label:string)=><circle className="drawing-handle" cx={x} cy={y} r="7" fill={fill} stroke="#fff" strokeWidth="1.5" role="button" aria-label={label}
   onMouseDown={begin(part)} onTouchStart={touchBegin(part)} />;
  const deleteIcon=(x:number,y:number)=><g className="drawing-delete" transform={`translate(${x} ${y})`} onMouseDown={e=>{e.stopPropagation();deleteDrawing(id)}} onTouchStart={e=>{e.stopPropagation();deleteDrawing(id)}} role="button" aria-label="Delete drawing">
   <circle r="9" fill="#151c27" stroke="#ef646b" strokeWidth="1"/><path d="M-3.5-3.5 L3.5 3.5 M3.5-3.5 L-3.5 3.5" stroke="#ef646b" strokeWidth="1.8"/>
  </g>;
  if(d.type==='hline'){
   if(y1===null)return null;
   const x=host.current?.clientWidth?host.current.clientWidth-18:18;
   return <g key={i} className={selected?'drawing-selected':''}>
    <line className="drawing-interactive" x1={0} x2="100%" y1={y1} y2={y1} stroke="#e8b65c" strokeWidth={selected?3:2} strokeDasharray="6 4" onMouseDown={begin('p1')} onTouchStart={touchBegin('p1')}/>
    {selected&&handle(x,y1,'p1','#e8b65c','Move horizontal line')}
    {selected&&deleteIcon(x,y1-18)}
   </g>;
  }
  if(x1===null||x2===null||y1===null||y2===null)return null;
  const color=d.type==='long'?'#19c98b':d.type==='short'?'#ef646b':'#e8b65c';
  if(d.type==='rect'){
   const left=Math.min(x1,x2),top=Math.min(y1,y2),width=Math.abs(x2-x1),height=Math.abs(y2-y1);
   return <g key={i} className={selected?'drawing-selected':''}>
    <rect className="drawing-interactive" x={left} y={top} width={width} height={height} fill="#d7a94b" fillOpacity=".12" stroke={color} strokeWidth={selected?2.5:1.5} onMouseDown={begin('move')} onTouchStart={touchBegin('move')}/>
    {selected&&handle(left,top,'p1',color,'Move rectangle first corner')}
    {selected&&handle(left+width,top,'t2',color,'Move rectangle right edge')}
    {selected&&handle(left+width,top+height,'p2',color,'Move rectangle opposite corner')}
    {selected&&handle(left,top+height,'t1',color,'Move rectangle left edge')}
    {selected&&deleteIcon(left+width-10,top+12)}
   </g>;
  }
  if(d.type==='trend'){
   return <g key={i} className={selected?'drawing-selected':''}>
    <line className="drawing-interactive" x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={selected?4:2} onMouseDown={begin('move')} onTouchStart={touchBegin('move')}/>
    {selected&&handle(x1,y1,'t1',color,'Move trend start')}
    {selected&&handle(x2,y2,'t2',color,'Move trend end')}
    {selected&&deleteIcon(x2,y2-12)}
   </g>;
  }
  const targetY=y2,stopY=ys;
  if(stopY===null)return null;
  const left=Math.min(x1,x2),right=Math.max(x1,x2);
  const rr=d.stop&&d.p2?Math.abs(d.p2-d.p1)/Math.abs(d.p1-d.stop):0;
  return <g key={i} className={selected?'drawing-selected':''}>
   <rect className="drawing-interactive" x={left} y={Math.min(y1,targetY)} width={Math.max(3,right-left)} height={Math.max(3,Math.abs(targetY-y1))} fill="#18c98b" fillOpacity=".16" stroke="#18c98b" onMouseDown={begin('move')} onTouchStart={touchBegin('move')}/>
   <rect x={left} y={Math.min(y1,stopY)} width={Math.max(3,right-left)} height={Math.max(3,Math.abs(stopY-y1))} fill="#ed6269" fillOpacity=".16" stroke="#ed6269"/>
   <line x1={x1} x2={x2} y1={y1} y2={y1} stroke="#e8edf6" strokeDasharray="3 3"/>
   <text x={left+6} y={Math.min(y1,stopY,targetY)-8} fill={color} fontSize="11">{d.type.toUpperCase()} · RR {rr?rr.toFixed(2):'—'}</text>
   {selected&&handle(x1,y1,'p1','#e8edf6','Move entry')}
   {selected&&handle(x1+(right-left)/2,stopY,'stop','#ef646b','Move stop-loss')}
   {selected&&handle(x2,targetY,'p2','#18c98b','Move target')}
   {selected&&deleteIcon(right-10,Math.min(y1,stopY,targetY)-10)}
  </g>;
 });
 return <main className={full?'app fullscreen':'app'}>
 <header className="topbar"><div className="brand"><span className="brand-mark">S</span><span>STRIKE <b>BOARD</b></span></div><nav className="navtabs">{(['chart','options','trading','journal'] as const).map(x=><button className={tab===x?'nav-active':''} onClick={()=>setTab(x)}>{x.toUpperCase()}</button>)}</nav><div className="mode"><span className="live-dot"/> PAPER MODE · LOCAL</div><button onClick={()=>setFull(v=>!v)}>⛶</button></header>
 <section className="quote-strip"><div><strong>{symbol}</strong><span className="muted">{status}</span></div><div className="quote-price">{latest?.close.toLocaleString('en-IN',{maximumFractionDigits:2})??'—'}</div><div className={change>=0?'positive':'negative'}>{change>=0?'+':''}{change.toFixed(2)} ({pct.toFixed(2)}%)</div><div className="ohlc-item"><small>OPEN</small><b>{latest?.open.toFixed(2)??'—'}</b></div><div className="ohlc-item"><small>HIGH</small><b>{latest?.high.toFixed(2)??'—'}</b></div><div className="ohlc-item"><small>LOW</small><b>{latest?.low.toFixed(2)??'—'}</b></div></section>
 {tab==='chart'&&<><section className="toolbar"><button className="primary" onClick={()=>file.current?.click()}>↑ Import index CSV</button><button onClick={deleteCandles}>🗑 Delete candles</button><input ref={file} hidden type="file" accept=".csv" onChange={e=>upload(e.target.files?.[0])}/><span className="divider"/><div className="timeframes">{[...tfs].map(t=><button className={tf===t?'active':''} onClick={()=>setTf(t)}>{t}</button>)}</div><span className="divider"/><select className="year-select" value={year} onChange={e=>{setYear(e.target.value);setIndex(0);setPlaying(false)}}><option value="2025-2026">2025–26</option><option value="2025">2025</option><option value="2026">2026</option></select><span className="divider"/>{(['long','short','rect','hline','trend','cursor'] as Tool[]).map(t=><button className={tool===t?'tool-active':''} onClick={()=>{setDraft([]);setTool(t)}}>{({long:'↗ Long RR',short:'↘ Short RR',rect:'▱ Rectangle',hline:'— Horizontal',trend:'／ Trend',cursor:'↖ Cursor'} as Record<Tool,string>)[t]}</button>)}<button onClick={()=>void undoDrawings()}>Undo</button><button onClick={()=>persistDrawings([])}>Clear</button></section><section className="chart-shell"><div className="chart-area"><div className="chart-caption"><span>{symbol} · {tf} · {tool==='cursor'?'Crosshair':`Drawing: ${tool}`}</span><span className="muted">{draft.length?`${draft.length} point(s) selected · click chart to continue`: 'Click chart to place drawing points'}</span></div><div ref={host} className="chart"/>{!shown.length&&<div className="chart-empty-state"><b>No historical candles loaded</b><span>Run <code>npm run data:build</code> to prepare the 2025–2026 CSV packs.</span></div>} <svg ref={drawingsRef} className="drawing-overlay" onMouseDown={()=>selectedId!==null&&setSelectedId(null)}>{activeDrawings}</svg>{toast&&<div className="toast">{toast}</div>}</div><aside className="right-panel"><div className="panel-title">MARKETS</div>{['NIFTY 50','SENSEX'].map(s=><button className={symbol===s?'watch-selected':''} onClick={()=>setSymbol(s)}>{s}</button>)}<div className="panel-divider"/><div className="panel-title">DRAWINGS · {drawings.length}</div><div className="panel-note">Horizontal line: one chart click. Rectangle / trendline: two clicks. Long / Short RR: entry, stop, target in order.</div><button onClick={()=>void undoDrawings()}>Undo last</button><button onClick={()=>persistDrawings([])}>Delete all</button></aside></section><footer className="replay-bar"><div className="replay-label"><span className="replay-dot"/> HISTORICAL REPLAY</div><div className="replay-controls"><button onClick={()=>{setPlaying(false);setIndex(v=>Math.max(1,v-1))}}>⏮</button><button className="play-button" onClick={()=>{if(!index)setIndex(1);setPlaying(v=>!v)}}>{playing?'Ⅱ Pause':'▶ Play'}</button><button onClick={()=>{setPlaying(false);setIndex(v=>Math.min(bars.length,v+1))}}>⏭</button><button onClick={()=>{setPlaying(false);setIndex(0)}}>↺ Reset</button></div><div className="replay-progress"><span>{index?`${index}/${bars.length}`:`All ${bars.length} candles`}</span><input type="range" min="0" max={Math.max(1,bars.length)} value={index} onChange={e=>{setPlaying(false);setIndex(Number(e.target.value))}}/></div><select value={speed} onChange={e=>setSpeed(Number(e.target.value))}>{[1,5,15,60,300].map(v=><option value={v}>{v}×</option>)}</select><button onClick={()=>setIndex(0)}>Latest</button><button onClick={saveSession}>Save session</button><button onClick={resumeSession}>Resume saved</button></footer></>}
 {tab==='options'&&<section className="module-page"><div className="module-head"><div><h2>Options workspace</h2><p>Separate CE and PE premium charts. Import each contract's own candle CSV.</p></div><div className="option-controls"><label>Strike<input value={strike} onChange={e=>setStrike(e.target.value)}/></label><label>Expiry<input type="date" value={expiry} onChange={e=>setExpiry(e.target.value)}/></label></div></div><div className="option-grid">{[{name:ceName,label:`${strike} CE`,tone:'green'},{name:peName,label:`${strike} PE`,tone:'red'}].map(o=><div className="option-card"><div className="option-card-head"><b className={o.tone}>{o.label}</b><label className="upload-small">Import CSV<input type="file" accept=".csv" onChange={e=>upload(e.target.files?.[0],o.name)}/></label></div>{optionRows[o.name]?.length?<ChartMini symbol={o.name} rows={optionRows[o.name]} cutoff={index>0?(bars[Math.min(index-1,bars.length-1)]?.time as number):undefined}/>:<div className="empty-chart"><span>▥</span><b>No premium candles imported</b><small>Upload {o.label} historical CSV to display its individual chart.</small></div>}<div className="sync-note">Replay alignment: index replay timestamp is the reference. Premium data is matched by timestamp; missing candles are not invented.</div></div>)}</div><div className="sync-panel"><b>Index / premium synchronization</b><span>{symbol} replay: {index?new Date((bars[Math.max(0,index-1)]?.time as number||0)*1000).toLocaleString():'Latest / full dataset'}</span><button onClick={()=>{setTab('chart');setPlaying(false)}}>Open index replay controls</button></div></section>}
 {tab==='trading'&&<section className="module-page"><div className="module-head"><div><h2>Paper trading</h2><p>Simulated positions only. No broker orders are transmitted.</p></div><div className="pnl-summary"><small>REALIZED P&L</small><strong className={realized>=0?'positive':'negative'}>{realized>=0?'+':''}₹{realized.toFixed(2)}</strong></div></div><div className="trade-layout"><div className="trade-form"><h3>New paper position</h3><div className="side-toggle"><button className={tradeSide==='LONG'?'buy-selected':''} onClick={()=>setTradeSide('LONG')}>BUY / LONG</button><button className={tradeSide==='SHORT'?'sell-selected':''} onClick={()=>setTradeSide('SHORT')}>SELL / SHORT</button></div><label>Instrument<select value={symbol} onChange={e=>setSymbol(e.target.value)}><option>NIFTY 50</option><option>SENSEX</option></select></label><label>Entry price<input type="number" value={entry} onChange={e=>setEntry(e.target.value)} placeholder={latest?.close.toFixed(2)??'Enter price'}/></label><div className="form-two"><label>Stop-loss<input type="number" value={stop} onChange={e=>setStop(e.target.value)} placeholder="Optional"/></label><label>Target<input type="number" value={target} onChange={e=>setTarget(e.target.value)} placeholder="Optional"/></label></div><div className="form-two"><label>Quantity<input type="number" min="1" value={qty} onChange={e=>setQty(e.target.value)}/></label><label>Brokerage (₹)<input type="number" min="0" value={brokerage} onChange={e=>setBrokerage(e.target.value)}/></label></div><button className="primary full-button" onClick={saveTrade}>+ Open paper position</button></div><div className="trade-list"><h3>Open positions · {openTrades.length}</h3>{openTrades.length?openTrades.map(t=><div className="trade-row"><div><b className={t.side==='LONG'?'positive':'negative'}>{t.side} · {t.symbol}</b><small>Entry ₹{t.entry} · Qty {t.quantity} · SL {t.stop??'—'} · Target {t.target??'—'}</small></div><div className="close-box"><input type="number" placeholder="Exit price" value={exitPrice} onChange={e=>setExitPrice(e.target.value)}/><button onClick={()=>closeTrade(t)}>Close</button></div></div>):<div className="empty-state">No open paper positions yet.</div>}</div></div></section>}
 {tab==='journal'&&<section className="module-page"><div className="module-head"><div><h2>Trading journal</h2><p>Locally saved closed and open paper trades.</p></div><div className="pnl-summary"><small>CLOSED TRADES</small><strong>{closedTrades.length}</strong></div></div><div className="journal-table"><div className="journal-row journal-header"><span>Instrument / Side</span><span>Entry → Exit</span><span>Quantity</span><span>Result</span><span>Time</span></div>{trades.slice().sort((a,b)=>b.entryTime-a.entryTime).map(t=><div className="journal-row"><span><b>{t.symbol}</b><small className={t.side==='LONG'?'positive':'negative'}>{t.side} · {t.status}</small></span><span>₹{t.entry.toFixed(2)} → {t.exit?.toFixed(2)??'Open'}</span><span>{t.quantity}</span><b className={(t.pnl??0)>=0?'positive':'negative'}>{t.pnl===undefined?'—':`${t.pnl>=0?'+':''}₹${t.pnl.toFixed(2)}`}</b><span>{new Date(t.entryTime).toLocaleDateString()}</span></div>)}{!trades.length&&<div className="empty-state">Your trade history will appear here.</div>}</div></section>}
 <div className="global-actions"><button onClick={backup}>⇩ Export full backup</button><button onClick={()=>restore.current?.click()}>⇧ Restore backup</button><input ref={restore} hidden type="file" accept=".json,application/json" onChange={e=>restoreBackup(e.target.files?.[0])}/></div>
 </main>
}
