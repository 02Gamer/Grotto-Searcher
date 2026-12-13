let _dq9Pool=null;
let _dq9PoolFailed=false;
let _dq9PreflightDone=false;
let _dq9Gen=0;
let _dq9Active=null;
let screeningPool=null;
let poolHooks=null;
const DQ9_CHUNK_SIZES={scan:1024,atMonster:2048,atPattern:2048};
const DQ9_CHUNK_MIN={scan:64,atMonster:128,atPattern:128};
const DQ9_CHUNKS_PER_WORKER=12;
function pickChunkSize(kind,totalUnits,workerCount){
const hi=DQ9_CHUNK_SIZES[kind]||1024;
const lo=Math.min(DQ9_CHUNK_MIN[kind]||64,hi);
const want=Math.ceil(totalUnits/Math.max(1,workerCount*DQ9_CHUNKS_PER_WORKER));
return Math.max(lo,Math.min(hi,want));
}
function getWorkerCount(){
try{const n=parseInt(new URLSearchParams(window.location.search).get('workers'),10);if(n>=1)return Math.min(n,256);}catch(err){}
const fixed=window.DQ9_WORKER_COUNT;
if(typeof fixed==='number'&&fixed>=1)return Math.min(Math.floor(fixed),256);
return Math.max(1,Math.min(navigator.hardwareConcurrency||4,256));
}
function getWorkerBlobURL(){return '5.js';}
let firstPoolWorker=null;
let poolFeatures=null;
const poolReady=new Promise(function runWorkerPreflight(ready){
let url,w,timeout;
const end=(reason,detail)=>{
if(_dq9PreflightDone)return;
clearTimeout(timeout);
if(w)w.onmessage=w.onerror=null;
if(reason){
if(w)w.terminate();

const msg='[DQ9] Worker preflight '+reason+' — disabling Workers';
if(detail===undefined)console.warn(msg);else console.warn(msg,detail);
}else{
firstPoolWorker=w;
console.info('[DQ9] Worker preflight OK');
}

_dq9PoolFailed=!!reason;_dq9PreflightDone=true;ready();
};
if(typeof Worker==='undefined')return end('unsupported');
try{
url=getWorkerBlobURL();w=new Worker(url);
timeout=setTimeout(()=>end('timeout'),10000);
w.onmessage=e=>{
if(e.data&&e.data.type==='ok')poolFeatures=e.data;
if(e.data==='ok'||poolFeatures)end();else end('unexpected reply',e.data);
};
w.onerror=e=>end('error',e.message||e);
w.postMessage({type:'preflight'});
}catch(e){end('exception',e);}
});
function createPoolWorker(blobURL,onmessage,onerror){
const w=firstPoolWorker||new Worker(blobURL);
firstPoolWorker=null;
w.onmessage=onmessage;
w.onerror=onerror;
return w;
}
function releasePoolWorker(wi){const p=_dq9Pool||screeningPool;if(p&&!p.idle.includes(wi))p.idle.push(wi);}
function broadcastToPool(msg){
if(_dq9Pool)for(const w of _dq9Pool.workers)w.postMessage(msg);
}
function dispatchPoolJobs(){
const a=_dq9Active,p=_dq9Pool;
if(a&&p&&!a.finished){
while(a.queue.length>0&&p.idle.length>0){
const chunkId=a.queue.shift();
const wi=p.idle.pop();
a.inFlight.set(chunkId,0);
p.workers[wi].postMessage(Object.assign({type:'chunk',gen:a.gen},a.chunks[chunkId]));
}
}
if(poolHooks)poolHooks.dispatch();
}
(function(){
if(typeof document==='undefined'||!document.createElement||!document.body||!document.body.appendChild||!document.body.removeChild||!document.body.querySelectorAll||typeof MutationObserver!=='function')return;
function supportsFlexGap(){
var probe=document.createElement('div');
probe.style.cssText='position:absolute;visibility:hidden;display:flex;flex-direction:column;row-gap:1px';
probe.innerHTML='<i style="height:1px"></i><i style="height:1px"></i>';
document.body.appendChild(probe);
var supported=probe.scrollHeight===3;
document.body.removeChild(probe);
return supported;
}
function start(){
if(supportsFlexGap())return;
var selector='.header,.checkbox-field,.cb-pair,.chest-count-row,.si-grid,.si-field,#solverPanel .sv-row,#solverPanel .sv-hdr,.mrt-topbar,.mrt-tbg,.gap2,.gap4,.gap6,.gap8,.chest-count-row>label,[style*="gap:"]';
var states=new WeakMap(),bases=new WeakMap(),applied=new WeakMap(),ownedStyle=new WeakMap();
function base(child){
var saved=bases.get(child);
if(!saved){
var css=getComputedStyle(child);
saved=[css.marginTop,css.marginRight,css.marginBottom,css.marginLeft];
saved.paddingTop=css.paddingTop;
saved.paddingLeft=css.paddingLeft;
bases.set(child,saved);
}
return saved;
}
function setStyle(el,key,value){
var changes=applied.get(el);
if(!changes){changes={};applied.set(el,changes);}
var prior=changes[key];
if(prior&&prior[0]===value&&el.style[key]===prior[1])return;
if(el.style[key]!==value){el.style[key]=value;ownedStyle.set(el,el.getAttribute('style'));}
changes[key]=[value,el.style[key]];
}
function setMargin(child,values){['marginTop','marginRight','marginBottom','marginLeft'].forEach(function(key,i){setStyle(child,key,values[i]);});}
function add(value,gap){return gap?'calc('+value+' + '+gap+'px)':value;}
function update(el){
var state=states.get(el),css=getComputedStyle(el);
if(css.display!=='flex'&&css.display!=='inline-flex')return;
var row=parseFloat(css.rowGap)||0,col=parseFloat(css.columnGap)||0;
if(!row&&!col)return;
if(css.flexWrap!=='nowrap'){if(!state){state={paddingTop:css.paddingTop,paddingLeft:css.paddingLeft,marginTop:css.marginTop,marginLeft:css.marginLeft,width:el.style.width};states.set(el,state);}
if(parseFloat(state.paddingLeft)>=col)setStyle(el,'paddingLeft','calc('+state.paddingLeft+' - '+col+'px)');
else{setStyle(el,'marginLeft','calc('+state.marginLeft+' - '+col+'px)');if(state.width==='100%')setStyle(el,'width','calc(100% + '+col+'px)');
}
if(parseFloat(state.paddingTop)>=row)setStyle(el,'paddingTop','calc('+state.paddingTop+' - '+row+'px)');
else setStyle(el,'marginTop','calc('+state.marginTop+' - '+row+'px)');
Array.prototype.forEach.call(el.children,function(child){
var margins=base(child);
setMargin(child,[margins[0]==='auto'?'auto':add(margins[0],row),
margins[1],margins[2],margins[3]==='auto'?'auto':add(margins[3],col)]);
if(margins[0]==='auto'&&row)setStyle(child,'paddingTop',add(margins.paddingTop,row));
if(margins[3]==='auto'&&col)setStyle(child,'paddingLeft',add(margins.paddingLeft,col));
});
}else{
var previous=false,vertical=css.flexDirection.indexOf('column')===0;
Array.prototype.forEach.call(el.childNodes,function(child){
if(child.nodeType===3){if(child.textContent.trim())previous=true;return;}
if(child.nodeType!==1)return;
var margins=base(child),visible=getComputedStyle(child).display!=='none';
setMargin(child,[add(margins[0],vertical&&previous&&visible?row:0),margins[1],margins[2],add(margins[3],!vertical&&previous&&visible?col:0)]);
if(visible)previous=true;
});
}
}
function scan(root,visit){if(root.nodeType!==1)return;if(root.matches(selector))visit(root);Array.prototype.forEach.call(root.querySelectorAll(selector),visit);}
scan(document.body,update);
var scheduled=false,pending=new Set();
function schedule(el){
pending.add(el);
if(scheduled)return;
scheduled=true;
setTimeout(function(){
scheduled=false;
var changed=pending;
pending=new Set();
changed.forEach(function(node){if(document.body.contains(node))update(node);});
},0);
}
new MutationObserver(function(records){
for(var i=0;i<records.length;i++){
var record=records[i],target=record.target;
if(record.type==='attributes'){
if(record.attributeName==='style'&&ownedStyle.get(target)===target.getAttribute('style'))continue;
var parent=target.parentElement;
if(parent&&parent.matches(selector))schedule(parent);
scan(target,schedule);
}else if(record.type==='childList'){
if(target.nodeType===1&&target.matches(selector))schedule(target);
Array.prototype.forEach.call(record.addedNodes,function(node){scan(node,schedule);});
}
}
}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class','style']});
window.addEventListener('resize',function(){scan(document.body,schedule);});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);
else start();
})();
function flushReadyResults(a){
while(a.nextFlush<a.chunks.length){
const items=a.slots[a.nextFlush];
if(items===undefined&&!a.finished)return;
a.slots[a.nextFlush]=undefined;
a.nextFlush++;
if(items&&items.length>0&&a.callbacks.onBatch)a.callbacks.onBatch(items);
}
}
function updatePoolProgress(a){
if(a.finished||!a.callbacks.onProgress)return;
let processed=a.unitsDone;
for(const entry of a.inFlight)processed+=a.chunks[entry[0]].units*entry[1];
a.callbacks.onProgress({processed,total:a.totalUnits,hits:a.hits,rStr:a.lastRStr,seedHex:a.lastSeedHex});
}
async function runSearchOnMainThread(job,callbacks){
const io={
cancelled:()=>searchCancel,
progress:(data)=>{if(callbacks.onProgress)callbacks.onProgress(data);},
batch:(items)=>{if(callbacks.onBatch)callbacks.onBatch(items);},
yield:()=>new Promise(r=>setTimeout(r,0)),
};
try{
const hits=await getCoreSearchRunner(job.kind)(job,io);
if(callbacks.onDone)callbacks.onDone({hits,cancelled:searchCancel});
}catch(err){
console.error(err);
if(callbacks.onError)callbacks.onError(''+(err&&err.message||err));
}
}
function finishPoolRun(a,result,errMsg){
if(a.finished)return;
a.finished=true;
if(a._watchdog){clearTimeout(a._watchdog);a._watchdog=null;}
if(a.slots)flushReadyResults(a);
if(_dq9Active===a)_dq9Active=null;
if(errMsg==='_RETRY_MAIN_THREAD_'&&a._retryJob){
console.info('[DQ9] Retrying search on main thread...');
runSearchOnMainThread(a._retryJob,a.callbacks);
_dq9PoolFailed=false;
return;
}
if(errMsg!==undefined){if(a.callbacks.onError)a.callbacks.onError(errMsg);}
else{if(a.callbacks.onDone)a.callbacks.onDone(result);}
if(poolHooks)setTimeout(poolHooks.dispatch,0);
}
function handlePoolMessage(workerIdx,m){
if(!m)return;
if(poolHooks&&poolHooks.message(workerIdx,m))return;
if(m.type==='chunkDone'||m.type==='error')releasePoolWorker(workerIdx);
const a=_dq9Active;
if(!a||m.gen!==a.gen||a.finished){dispatchPoolJobs();return;}
if(a._watchdog){clearTimeout(a._watchdog);a._watchdog=null;}
if(m.type==='tick'){
if(a.inFlight.has(m.chunkId))a.inFlight.set(m.chunkId,m.frac||0);
if(m.rStr!==undefined&&m.rStr!==null)a.lastRStr=m.rStr;
if(m.seedHex!==undefined&&m.seedHex!==null)a.lastSeedHex=m.seedHex;
updatePoolProgress(a);
return;
}
if(m.type==='chunkDone'){
a.inFlight.delete(m.chunkId);
if(m.aborted){a.queue.unshift(m.chunkId);dispatchPoolJobs();return;}
a.hits+=m.hits||0;
a.unitsDone+=a.chunks[m.chunkId].units;
a.doneCount++;
if(a.slots){
a.slots[m.chunkId]=m.items||[];
flushReadyResults(a);
}else if(a.callbacks.onBatch&&m.items&&m.items.length)a.callbacks.onBatch(m.items);
updatePoolProgress(a);
if(a.doneCount===a.chunks.length){finishPoolRun(a,{hits:a.hits,cancelled:false});}
else{dispatchPoolJobs();}
return;
}
if(m.type==='error'){
console.error('Worker chunk error:',m.message);
broadcastToPool({type:'cancel'});
finishPoolRun(a,null,m.message);
}
}
function startPoolWatchdog(a){
a._watchdog=setTimeout(()=>{
if(a.doneCount===0&&!a.finished){
console.warn('[DQ9] Workers unresponsive — falling back to main thread');
if(poolHooks)poolHooks.abort('Workers unresponsive');
for(const w of _dq9Pool.workers)w.terminate();
_dq9Pool=null;
_dq9PoolFailed=true;
finishPoolRun(a,null,'_RETRY_MAIN_THREAD_');
}
},3000);
}
function handlePoolFatalError(workerIdx,e){
const msg=(e&&e.message)||'Worker error';
console.error('Search worker fatal error:',e&&(e.message||e));
if(poolHooks)poolHooks.error(workerIdx,msg);
const a=_dq9Active;
if(a&&!a.finished){
broadcastToPool({type:'cancel'});
finishPoolRun(a,null,msg);
}
}
function getSearchWorkerPool(screenOnly=false){
if(!_dq9PreflightDone||_dq9PoolFailed)return null;
if(_dq9Pool)return _dq9Pool;
const pool=screeningPool||{workers:[],idle:[]};
if(!screeningPool&&poolHooks)poolHooks.init(pool);
try{

const url=getWorkerBlobURL(),count=screenOnly&&(firstPoolWorker||screeningPool)?1:getWorkerCount();
for(let i=pool.workers.length;i<count;i++){
pool.workers.push(createPoolWorker(url,e=>handlePoolMessage(i,e.data),e=>handlePoolFatalError(i,e)));
pool.idle.unshift(i);
}
if(screenOnly&&count===1)return screeningPool=pool;
console.info('[DQ9] Search worker pool ready: '+count+' workers (override with ?workers=N)');
}catch(err){
console.warn('Web Worker 無法建立。',err);
if(!pool.workers.length){_dq9PoolFailed=true;return null;}
}
screeningPool=null;
return _dq9Pool=pool;
}
function runSearchJob(job,callbacks){
if(job.kind==='scan'&&callbacks.unordered&&!job.tagOrder)job=Object.assign({},job,{tagOrder:true});
const pool=getSearchWorkerPool();
if(pool){
if(poolHooks)poolHooks.requeue();
const gen=++_dq9Gen;
const seedSpan=job.endSeed-job.startSeed+1;
const rankCount=(job.kind==='scan'&&job.ranks)?job.ranks.length:1;
const chunkSize=pickChunkSize(job.kind,seedSpan*rankCount,pool.workers.length);
const chunks=[];
const seedMajor=job.kind==='scan'&&(!!callbacks.unordered||!!job.bySeed)&&rankCount>1;
if(seedMajor){
const seedsPerChunk=Math.max(1,Math.ceil(chunkSize/rankCount));
for(let s=job.startSeed;s<=job.endSeed;s+=seedsPerChunk){
const e=Math.min(s+seedsPerChunk-1,job.endSeed);
chunks.push({chunkId:chunks.length,ranks:job.ranks,startSeed:s,endSeed:e,units:(e-s+1)*rankCount});
}
}else{
const span=extra=>{
for(let s=job.startSeed;s<=job.endSeed;s+=chunkSize){
const e=Math.min(s+chunkSize-1,job.endSeed);
chunks.push({chunkId:chunks.length,...extra,startSeed:s,endSeed:e,units:e-s+1});
}
};
if(job.kind==='scan')for(const rank of job.ranks)span({rank});
else span();
}
if(chunks.length===0){
if(callbacks.onDone)callbacks.onDone({hits:0,cancelled:false});
return;
}
let totalUnits=0;
for(const c of chunks)totalUnits+=c.units;
_dq9Active={
gen,callbacks,chunks,totalUnits,
unitsDone:0,hits:0,doneCount:0,
queue:chunks.map(c=>c.chunkId),
slots:!callbacks.unordered&&callbacks.onBatch?new Array(chunks.length):null,
nextFlush:0,inFlight:new Map(),
lastRStr:(job.kind==='scan'&&chunks[0].rank!==undefined)?hex2(chunks[0].rank):'',
lastSeedHex:hex4(job.startSeed),
finished:false,
_retryJob:job,
};
broadcastToPool({type:'job',gen,job});
dispatchPoolJobs();
startPoolWatchdog(_dq9Active);
return;
}
runSearchOnMainThread(job,callbacks);
}
function requestSearchCancel(){
searchCancel=true;
const a=_dq9Active;
if(a&&!a.finished){
broadcastToPool({type:'cancel'});
finishPoolRun(a,{hits:a.hits,cancelled:true});
}
}
let _siSolveGen=0,_siDtlGen=0;
let _siSolveSeq=0;
const _siSolveQueue=[];
const _siSolveBusy=new Map();
let solveHooks=null;
function takeIdlePoolWorker(p,t){
const at=solveHooks?solveHooks.pick(p,t):p.idle.length-1;
return at<0?at:p.idle.splice(at,1)[0];
}
function solverSendTask(pool,wi,t){
const worker=pool.workers[wi];
worker.postMessage(solveHooks?solveHooks.payload(pool,wi,t,worker):t.msg);
}
function dispatchSolveQueue(){
const pool=_dq9Pool||screeningPool,a=_dq9Active;
if(!pool)return;
if(solveHooks)solveHooks.prepare(pool);
if(a&&!a.finished&&a.queue.length)return;
for(let i=0;i<_siSolveQueue.length&&pool.idle.length;){
const t=_siSolveQueue[i],wi=takeIdlePoolWorker(pool,t);
if(wi<0){i++;continue;}
_siSolveQueue.splice(i,1);
_siSolveBusy.set(wi,t);
solverSendTask(pool,wi,t);
}
}
function handleSolveMessage(workerIdx,m){
if(!/^solve/.test(m.type))return false;
const t=_siSolveBusy.get(workerIdx);
if(!t||m.solveId!==t.solveId)return true;
_siSolveBusy.delete(workerIdx);
const delay=solveHooks&&solveHooks.receive(workerIdx,m,t);
releasePoolWorker(workerIdx);
if(m.type===t.msg.type+'Done')t.resolve(Object.assign(m,{worker:workerIdx}));
else t.reject(new Error(m.message||'Solver Worker error'));
if(delay)setTimeout(dispatchPoolJobs,0);
else dispatchPoolJobs();
return true;
}
function queueSolverWorkerMessage(msg,front,owner,prefer,route){
const solveId=++_siSolveSeq;
return new Promise((resolve,reject)=>{
const task={solveId,resolve,reject,owner,prefer,route,msg:{...msg,solveId}};
if(front)_siSolveQueue.unshift(task);else _siSolveQueue.push(task);
if(solveHooks)solveHooks.start(task);
else dispatchSolveQueue();
});
}
function makeSolverCancellationError(reason){return new Error(reason);}
function solverRejectQueued(err,keep){
solverKeep(_siSolveQueue,task=>keep&&keep(task)||task.reject(err));
}
function abortAllSolveTasks(reason){
const err=new Error(reason);
if(solveHooks)solveHooks.abort(err);
solverRejectQueued(err);
for(const t of _siSolveBusy.values())t.reject(err);
_siSolveBusy.clear();
}
const solverTimes=[],solverTimeMark={gen:-1,at:0};
function noteSolverTime(render,options,operation,began){
const now=performance.now();
if(solverTimeMark.gen!==operation.gen){solverTimeMark.gen=operation.gen;solverTimeMark.at=began;}
const diff=Math.round(now-Math.max(solverTimeMark.at,began));
solverTimeMark.at=Math.max(solverTimeMark.at,now);
const row={diff,enemy:render.monGroups.map(g=>g.hex+'x'+g.count).join('+'),bat:render.bat,round2:!!render.canRound2,owner:operation.owner,cancelled:operation.cancelled||operation.gen!==_siSolveGen};
row.task={render,options:{useStats:!!options.useStats,multiPlayer:!!options.multiPlayer,chars:options.chars,blockFallback:!!options.blockFallback,metalGate:!!options.metalGate}};
solverTimes.push(row);
if(solverTimes.length>5000)solverTimes.splice(0,1000);
if(row.diff>=1000&&!row.cancelled)console.log('[Solver] +'+row.diff+'ms '+row.enemy+' AT'+row.bat+(row.round2?' R2':'')+' '+row.owner+' #'+(solverTimes.length-1));
}
function solverSlowest(n=20){console.table(solverTimes.map((r,i)=>({i,diff:r.diff,enemy:r.enemy,bat:r.bat,round2:r.round2,owner:r.owner,cancelled:r.cancelled})).sort((a,b)=>b.diff-a.diff).slice(0,n));}
function copySolverTask(i){const r=i===undefined?solverTimes.slice().sort((a,b)=>b.diff-a.diff)[0]:solverTimes[i];if(!r)return;const text=JSON.stringify(r.task);navigator.clipboard.writeText(text).then(()=>console.log('[Solver] copied +'+r.diff+'ms '+r.enemy+' AT'+r.bat),()=>console.log(text));}
function queueSolveTask(render,options,idBase,bucketBase,owner,key){
if(!_dq9PreflightDone){
const gen=_siSolveGen;
return poolReady.then(()=>{
if(gen!==_siSolveGen)throw makeSolverCancellationError('Solver generation changed');
return queueSolveTask(render,options,idBase,bucketBase,owner);
});
}
const dispatch=launch=>{
if(!options.metalGate&&render.metal!==false&&solverMetalCompanionGated(render.monGroups,render.monId,options.chars))return Promise.resolve(solverDashResult(null,{needsMetalGate:true}));
const pool=getSearchWorkerPool(!!launch);
if(!pool)return Promise.reject(new Error('Worker pool unavailable'));
const common={lang:DISPLAY_LANG,dom:{si_useStats:!!options.useStats,si_multiPlayer:!!options.multiPlayer,si_blockFallback:!!options.blockFallback},chars:options.chars};
const msg={...common,type:'solve',render,idBase,bucketBase};
const operation={gen:_siSolveGen,owner:owner==='probe'?'probe':'view',cancelled:false};
const began=performance.now(),finish=()=>noteSolverTime(render,options,operation,began);
return launch?launch(pool,common,msg,operation,finish):queueSolverWorkerMessage(msg).finally(finish);
};
if(solveHooks&&poolFeatures&&poolFeatures.solver)return solveHooks.solve(render,options,idBase,bucketBase,owner,key,dispatch);
return dispatch();
}
function replaceSolveWorker(wi){
const p=_dq9Pool||screeningPool;
if(!p)return;
if(p.parked)p.parked.delete(wi);
const old=p.workers[wi],{onmessage,onerror}=old;
try{old.onmessage=null;old.onerror=null;old.terminate();}catch(e){}
const w=p.workers[wi]=createPoolWorker(getWorkerBlobURL(),onmessage,onerror),a=_dq9Active;
if(a&&!a.finished&&a._retryJob)w.postMessage({type:'job',gen:a.gen,job:a._retryJob});
releasePoolWorker(wi);
}
function cancelAllSolveTasks(reason,keepKeys,owner){
_siSolveGen++;_siDtlGen++;
const err=makeSolverCancellationError(reason),keep=solveHooks&&solveHooks.cancel(err,keepKeys,owner);
solverRejectQueued(err,keep);
for(const[wi,task]of _siSolveBusy)if(!keep||!keep(task)){_siSolveBusy.delete(wi);task.reject(err);replaceSolveWorker(wi);}
dispatchPoolJobs();
}
function requeueBusySolveTasks(){for(const[wi,t]of _siSolveBusy){_siSolveQueue.unshift(t);replaceSolveWorker(wi);}_siSolveBusy.clear();}
poolHooks={
init(pool){if(solveHooks)solveHooks.init(pool);},
dispatch:dispatchSolveQueue,requeue:requeueBusySolveTasks,message:handleSolveMessage,abort:abortAllSolveTasks,
error(workerIdx,msg){
const task=_siSolveBusy.get(workerIdx);
if(!task)return;
_siSolveBusy.delete(workerIdx);
task.reject(new Error(msg));
replaceSolveWorker(workerIdx);
if(_siSolveQueue.length&&!_dq9Active)setTimeout(dispatchPoolJobs,0);
}
};
const SOLVER_RESULT_CACHE_MAX=192;
const _solverResultCache=new Map();
const _solverResultPending=new Map();
function solverResultCachePut(map,key,value,retire){
if(retire)retire(map.get(key));else map.delete(key);
map.set(key,value);
if(map.size>SOLVER_RESULT_CACHE_MAX){
const first=map.keys().next().value;
if(retire)retire(map.get(first));
map.delete(first);
}
}
function solverResultCacheKey(render,options){return[DISPLAY_LANG,render.monId,render.bat,solverAllowsRound2(render.mapDeft,render.canRound2)?1:0,render.userDeft,render.mapDeft,options.useStats?1:0,options.multiPlayer?1:0,options.blockFallback?1:0,options.metalGate?1:0,options.useStats?JSON.stringify(options.chars):'neutral',(render.monGroups||[]).map(g=>[g.hex,g.count||1,g.death||0,g.isMain?1:0].join(':')).join(',')].join('|');}
function rebaseSolverCachedResult(entry,idBase,bucketBase){
const src=entry.result,idDelta=(idBase||0)-(entry.idBase||0),bucketDelta=(bucketBase||0)-(entry.bucketBase||0);
const html=idDelta||bucketDelta?solverRewriteComboIds(src.html||'',n=>+n+idDelta,n=>+n+bucketDelta):src.html||'';
const comboMap={},buckets={};
for(const[id,value]of Object.entries(src.comboMap||{}))comboMap[+id+idDelta]={...value};
for(const[id,value]of Object.entries(src.buckets||{})){const m=/^sb(\d+)$/.exec(id);buckets[m?'sb'+(+m[1]+bucketDelta):id]={...value};}
return{...src,html,comboMap,buckets};
}
function getCachedSolverResult(key,idBase,bucketBase){
const entry=_solverResultCache.get(key);
if(!entry)return null;
solverResultCachePut(_solverResultCache,key,entry);
return rebaseSolverCachedResult(entry,idBase,bucketBase);
}
function setCachedSolverResult(key,result,idBase,bucketBase){
const entry={result,idBase:idBase||0,bucketBase:bucketBase||0};
if(result.renderError||!result.needsBlockFallback&&solverResultVerdict(result)===null)return entry;
solverResultCachePut(_solverResultCache,key,entry);
return entry;
}
function solverAdmitTasks(pool,queue){
let available;
if(pool.reserved<pool.workers.length||!queue.length&&pool.idle.length>pool.waking)for(const[op,start]of[...pool.waiting].sort((a,b)=>(a[0].owner==='probe')-(b[0].owner==='probe')||b[0].size-a[0].size)){
if(pool.reserved+op.slots<=pool.workers.length){pool.reserved+=op.slots;op.admitted=true;start();}
else{
if(op.slots>1||queue.length||pool.idle.length<=pool.waking)break;
if(available===undefined){available=pool.idle.length;for(const w of pool.idle)if(pool.parked.has(w))available--;}
if(available<=pool.waking)break;
start();
}
}
}
function solverIdleWorkers(except,taken,parallelOnly){return Math.max(0,(_dq9Pool?_dq9Pool.idle.length-Number(_dq9Pool.idle.includes(except))-(!(parallelOnly&&_dq9Pool.workers.length>8)&&_dq9Pool.waiting?_dq9Pool.waiting.size:0):0)-(parallelOnly?0:_siSolveQueue.length)-(taken||0));}
function solverParkWorker(pool,wi,task){
if(task)pool.workers[wi].solverPausedKey=task.msg.proveKey;
if(pool.parked.size<pool.workers.length-1)pool.parked.add(wi);
}
async function runParallelSolverShards({kind,spec,roots,progress,grouped},common,pool,operation){
const type=kind==='kmc'?'solveKmcShard':'solveKillAllShard';
const waveWidth=2*(operation.slots+pool.workers.length-pool.reserved),pending=new Map();
const batch=grouped?Math.max(1,Math.floor(roots.length/waveWidth)):1;
let next=0;
const send=()=>{
const width=common.parallelOnly?Math.max(waveWidth,pending.size+pool.idle.length):waveWidth;
while(pending.size<width&&next<roots.length){
const group=roots.slice(next,next+batch);
next+=batch;
pending.set(group[0],queueSolverWorkerMessage({...common,type,spec,roots:group},false,operation).then(value=>({value}),error=>({error})));
}
};
try{
send();
for(let i=0;i<roots.length;i+=batch){
const root=roots[i],item=await pending.get(root);
pending.delete(root);
if(operation.cancelled||operation.gen!==_siSolveGen)throw operation.error||makeSolverCancellationError('Solver generation changed');
if(item.error)throw item.error;
if(solverReceiveBatch(progress,item.value.payload))break;
send();
}
}finally{
solverRejectQueued(makeSolverCancellationError('Solver shards filled'),task=>task.msg.spec!==spec);
}
return progress;
}
function solverReleaseWork(pool,keys){
if(!pool||pool!==_dq9Pool)return;
const idle=!pool.reserved&&!(pool.waiting&&pool.waiting.size);
if(!idle&&!(keys&&keys.size))return;
if(keys)for(const wi of pool.parked)if(keys.has(pool.workers[wi].solverPausedKey))pool.parked.delete(wi);
const msg={type:'solveProveDrop',keys:Array.from(keys||[]),idle};
for(const w of pool.workers){w.solverSpec=null;w.postMessage(msg);}
}
async function solverParallelStages(msg,options,operation,pool,ensureCurrent,common){
const{render}=msg;
const work=operation.work;
let screen=operation.stages.get('screen');
if(screen===undefined){
if(!pool.screen){
const batch=pool.screen={checks:[],owners:[]};
batch.done=queueSolverWorkerMessage({type:'solveScreen',checks:batch.checks},true,batch);
}
const batch=pool.screen,index=batch.checks.length;
batch.owners.push(operation);
batch.checks.push({render,chars:options.useStats?options.chars:null,size:operation.size});
const reply=await batch.done;
ensureCurrent();
screen=reply.flags[index];
if(screen<0)return null;
operation.stages.set('screen',screen);
}
if(!_dq9Pool)getSearchWorkerPool();
const parallelOnly=screen===1;
common.parallelOnly=parallelOnly;
if(!pool.waiting){pool.waiting=new Map();pool.reserved=pool.waking=0;}
operation.slots=parallelOnly&&pool.workers.length>8?Math.floor(pool.workers.length/2):1;
await new Promise(resolve=>{
operation.wake=()=>{pool.waiting.delete(operation);operation.wake=null;pool.waking++;resolve();};
pool.waiting.set(operation,operation.wake);
dispatchSolveQueue();
});
pool.waking--;
ensureCurrent();
const proving={owner:new Map(),pending:new Map(),done:new Map(),shut:new Map()};
const shutLog=ctx=>solverMapEntry(proving.shut,ctx,()=>({log:[],sent:new Map()}));
const shutFor=(ctx,w)=>{const s=proving.shut.get(ctx);if(!s||s.sent.get(w)===s.log.length)return;const out=[];for(let i=s.sent.get(w)||0;i<s.log.length;i++)if(s.log[i][0]!==w)out.push(...s.log[i][1]);s.sent.set(w,s.log.length);if(out.length)return out;};
const proofs=async(msg,worker)=>{
let result=await queueSolverWorkerMessage(msg,true,operation,worker);
if(!msg.proveKey&&result.resumeKey)(operation.proveKeys||(operation.proveKeys=new Set())).add(result.resumeKey);
ensureCurrent();
const chain=msg.proveKey&&solverMapEntry(operation.chains||(operation.chains=new Map()),msg.proveKey,()=>[]);
if(chain&&!chain.includes(msg))chain.push(msg);
let wave=0;
for(;;){
if(result.confirmed){
const holders=new Set(proving.owner.values());holders.add(result.worker);
for(const t of _siSolveQueue)if(t.owner===operation&&t.msg.task){
if(t.msg.batch)for(const item of t.msg.batch)item.confirmed=result.confirmed;
else t.msg.task.confirmed=result.confirmed;
}
for(const w of holders)pool.workers[w].postMessage({type:'solveProveDrop',confirmed:msg.proveKey,below:result.confirmed==='B'});
delete result.confirmed;
}
if(!result.needsProofs)break;
solverParkWorker(pool,result.worker);
for(const[ctx,events]of result.learned||[])shutLog(ctx).log.push([result.worker,events]);
const fresh=result.needsProofs.filter(t=>!proving.done.has(t.id)&&!proving.pending.has(t.id));
const dense=fresh.length>1&&fresh.every(t=>t.ctx===fresh[0].ctx&&t.tag[0]==='P'&&t.hist&&!t.hist.length&&!t.carry&&!proving.owner.has(t.ctx+'\x1e'+t.key));
const lanes=Math.max(1,pool.idle.length-Number(!!result.more&&proving.pending.size>0&&pool.parked.has(result.worker)&&pool.idle.includes(result.worker)));
const carry=(operation.size===1||parallelOnly||render.metal)&&fresh.length>=2*pool.workers.length&&fresh.every(t=>t.ctx===fresh[0].ctx&&(t.tag[0]==='D'||t.tag[0]==='O'&&parallelOnly)&&t.carry&&t.hist.length<=1&&!proving.owner.has(t.ctx+'\x1e'+t.key+'\x1ec'));
const size=dense||carry?Math.max(1,Math.min(carry&&render.metal&&operation.size>1?2:4,Math.floor(fresh.length/(carry?pool.workers.length:lanes)))):1;
if(!result.more)wave=0;
else if(dense)wave=Math.max(wave,4*lanes);
for(let end=fresh.length;end>0;){
const i=Math.max(0,end-size),t=fresh[i],batch=end-i>1?fresh.slice(i,end):null;
const route={key:t.ctx+'\x1e'+t.key+(t.carry?'\x1ec':''),owners:proving.owner,shutFor};
if(batch)route.keys=batch.map(item=>item.ctx+'\x1e'+item.key+(carry?'\x1ec':''));
const p=queueSolverWorkerMessage({...common,type:'solveProve',task:t,batch},true,operation,undefined,route).then(r=>{
for(let j=0;j<(batch?batch.length:1);j++){
const item=batch?r.results[j]:r.result,learned=item.learned;
delete item.learned;
if(item.released){proving.owner.delete(batch?route.keys[j]:route.key);delete item.released;}
if(learned.length)shutLog(t.ctx).log.push([r.worker,learned]);
proving.done.set(item.id,item);proving.pending.delete(item.id);
}
if(proving.wake)proving.wake();
});
p.catch(err=>{if(proving.pending.get(t.id)===p){proving.error=err;if(proving.wake)proving.wake();}});
for(let j=i;j<end;j++)proving.pending.set(fresh[j].id,p);
end=i;
}
if(fresh.length)dispatchSolveQueue();
const first=result.needsProofs.length&&result.needsProofs[0].id;
if(result.waitAll)await Promise.all(result.needsProofs.map(t=>proving.pending.get(t.id)));
else while(first&&!proving.done.has(first)&&!proving.error){
if(result.more&&proving.done.size&&!_siSolveQueue.length&&solverIdleWorkers(result.worker,0,parallelOnly)>=result.more&&pool.idle.some(w=>!pool.parked.has(w)))break;
await new Promise(resolve=>{proving.wake=resolve;});
proving.wake=null;
}
if(proving.error)throw proving.error;
ensureCurrent();
const delivered=[...proving.done.values()];proving.done.clear();
const rerun={type:'solve',rerun:true,proveKey:msg.proveKey,proveWidth:Math.max(msg.proveWidth,wave),proofs:delivered,proveIdle:Math.max(+(operation.size===1),solverIdleWorkers(result.worker,0,parallelOnly))};
for(const ctx of proving.shut.keys()){const events=shutFor(ctx,result.worker);if(events)(rerun.shut||(rerun.shut=[])).push([ctx,events]);}
result=await queueSolverWorkerMessage(rerun,true,operation,result.worker).catch(err=>{
if(!/proof run lost/.test(err&&err.message))throw err;
ensureCurrent();
return queueSolverWorkerMessage(Object.assign(rerun,{restore:chain,inFlight:[...proving.pending.keys(),...proving.done.keys()]}),true,operation,result.worker);
});
ensureCurrent();
}
if(proving.pending.size)solverRejectQueued(makeSolverCancellationError('Solver proofs settled'),task=>{
if(task.owner!==operation||task.msg.type!=='solveProve')return true;
if(task.msg.batch)for(const item of task.msg.batch)proving.pending.delete(item.id);
else proving.pending.delete(task.msg.task.id);
});
return result;
};
const round2=async(msg,result)=>{
while(result.needsKillAll&&result.resumeKey){
ensureCurrent();
const{key}=result.shard;
let pending=operation.stages.get(key);
if(!pending){
pending=runParallelSolverShards(result.shard,common,pool,operation);
operation.stages.set(key,pending);
}
const shards=await pending;
ensureCurrent();
msg={...msg,resume:result.resumeKey,resumeKey:result.resumeKey,round2:true,shards};
result=await proofs(msg,result.worker);
}
return result;
};
msg.batChecked=true;msg.parallelOnly=parallelOnly;msg.deferKillAll=pool.workers.length>1;
const resume=work&&work.stopped;
if(resume){Object.assign(msg,{resume:resume.key,proveKey:resume.proveKey,proveWidth:resume.proveWidth});if(resume.chain)(operation.chains||(operation.chains=new Map())).set(resume.proveKey,resume.chain.slice());if(resume.owners)for(const[k,w]of resume.owners)proving.owner.set(k,w);}
else{
if(operation.owner==='probe')Object.assign(msg,{verdict:true,resumeKey:'r#'+(++_siSolveSeq)});
if(pool.workers.length>1&&!options.useStats)Object.assign(msg,{proveKey:'p#'+(++_siSolveSeq),proveWidth:Math.max(operation.slots+pool.workers.length-pool.reserved,solverIdleWorkers(-1,0,parallelOnly))*(operation.size===1?8:parallelOnly?1:2)});
}
if(msg.proveKey){(operation.proveKeys||(operation.proveKeys=new Set())).add(msg.proveKey);msg.proveIdle=Math.max(+(operation.size===1),solverIdleWorkers(-1,1,parallelOnly));}
let result=await round2(msg,await proofs(msg,resume?resume.worker:undefined));
if(result.verdictOnly&&operation.owner!=='probe'){
const take={...msg,verdict:false,resume:msg.resumeKey};
result=await round2(take,await proofs(take,result.worker));
}
if(result.verdictOnly)operation.stopped={key:msg.resumeKey,worker:result.worker,proveKey:msg.proveKey,proveWidth:msg.proveWidth,chain:operation.chains&&operation.chains.get(msg.proveKey),owners:proving.owner};
return result;
}
function solverBeginOperation(cacheKey,render,options,operation){
const probeWork=window._solverProbeWork||(window._solverProbeWork=new Map()),work=operation.owner==='probe'?null:probeWork.get(cacheKey);
if(work)probeWork.delete(cacheKey);
Object.assign(operation,{work,stages:work?work.stages:options.blockStages||new Map(),promise:null,stopped:null,size:groupTotal(render.monGroups)});
if(work&&work.stopped)operation.proveKeys=new Set([work.stopped.proveKey||work.stopped.key]);
_solverResultPending.set(cacheKey,operation);
}
function solverDiscardProbes(keys,owner){
const paused=window._solverProbeWork;
if(owner==='probe'&&paused&&paused.size){
const drop=new Set();
for(const[key,work]of paused)if(!keys.has(key)){
if(work.stopped)drop.add(work.stopped.proveKey||work.stopped.key);
paused.delete(key);
}
if(drop.size)solverReleaseWork(_dq9Pool,drop);
}
if(detailSpeed)detailSpeed.fleePending.clear();
}
function solverRetainProbe(cacheKey,operation){
const probeWork=window._solverProbeWork;
const retire=old=>{
if(old&&old.stopped)(operation.proveKeys||(operation.proveKeys=new Set())).add(old.stopped.proveKey||old.stopped.key);
};
solverResultCachePut(probeWork,cacheKey,{stages:operation.stages,stopped:operation.stopped},retire);
if(operation.proveKeys&&operation.stopped)operation.proveKeys.delete(operation.stopped.proveKey||operation.stopped.key);
}
solveHooks={
pick(p,t){
const{route,msg}=t,prefer=route?route.owners.get(route.key):t.prefer;
if(!(prefer>=0&&prefer<p.workers.length)){
if(msg.task){
let same=p.idle.findIndex(w=>!p.parked.has(w)&&p.workers[w].solverProofCtx===msg.task.ctx);
if(same<0)same=p.idle.findIndex(w=>!p.parked.has(w));
return same<0?0:same;
}
const free=i=>msg.type!=='solve'||!p.parked.has(p.idle[i]);
for(let i=p.idle.length-1;i>=0;i--){
const w=p.workers[p.idle[i]];
if(free(i)&&(msg.spec?w.solverSpec===msg.spec:w.solverType===msg.type))return i;
}
for(let i=p.idle.length-1;i>=0;i--)if(free(i))return i;
return-2;
}
const at=p.idle.indexOf(prefer);
return at<0?-2:at;
},
payload(pool,wi,t,worker){
const route=t.route;
if(t.msg.type==='solveScreen'){
const owners=t.owner.owners;
for(let i=0;i<owners.length;i++)if(owners[i].cancelled)t.msg.checks[i]=null;
}else pool.parked.delete(wi);
if(route){
if(route.keys)for(const key of route.keys)route.owners.set(key,wi);
else route.owners.set(route.key,wi);
const events=route.shutFor(t.msg.task.ctx,wi);if(events)t.msg.task.shut=events;
}
const spec=t.msg.spec;
const payload=spec&&spec===worker.solverSpec?{...t.msg,spec:null}:t.msg;
if(t.msg.type!=='solveScreen'){
worker.solverSpec=spec;worker.solverType=t.msg.type;if(t.msg.task)worker.solverProofCtx=t.msg.task.ctx;
}
return payload;
},
init(pool){pool.parked=new Set();},
prepare(pool){
if(pool.screen)pool.screen=null;
if(pool.waiting&&pool.waiting.size)solverAdmitTasks(pool,_siSolveQueue);
},
receive(workerIdx,m,t){
if(m.needsProofs)solverParkWorker(_dq9Pool,workerIdx,t);
return m.resumeKey;
},
start(task){
if(task.msg.type==='solveScreen')Promise.resolve().then(dispatchSolveQueue);
else if(!task.route)dispatchSolveQueue();
},
abort(err){
for(const op of _solverResultPending.values()){op.cancelled=true;op.error=err;if(op.wake)op.wake();}
_solverResultPending.clear();
if(window._solverProbeWork)window._solverProbeWork.clear();
},
cancel(err,keepKeys,owner){
const keys=new Set(keepKeys||[]),retained=new Set(),keep=task=>retained.has(task.owner)||task.owner&&task.owner.owners&&task.owner.owners.some(op=>retained.has(op));
for(const[key,operation]of _solverResultPending){
if(keys.has(key)&&!operation.cancelled){operation.gen=_siSolveGen;operation.owner=owner==='probe'?'probe':'view';retained.add(operation);}
else{operation.cancelled=true;operation.error=err;_solverResultPending.delete(key);if(operation.wake)operation.wake();}
}
solverDiscardProbes(keys,owner);
return keep;
},
solve(render,options,idBase,bucketBase,owner,key,dispatch){
const cacheKey=key===undefined?solverResultCacheKey(render,options):key;
const cached=getCachedSolverResult(cacheKey,idBase,bucketBase);
if(cached)return Promise.resolve(cached);
const oldPending=_solverResultPending.get(cacheKey);
if(oldPending&&!oldPending.cancelled&&oldPending.gen===_siSolveGen){
if(owner!=='probe')oldPending.owner='view';
return oldPending.promise.then(entry=>entry.result.verdictOnly&&owner!=='probe'?queueSolveTask(render,options,idBase,bucketBase,owner):rebaseSolverCachedResult(entry,idBase,bucketBase));
}
if(oldPending)_solverResultPending.delete(cacheKey);
return dispatch((pool,common,msg,operation,finish)=>{
solverBeginOperation(cacheKey,render,options,operation);
const ensureCurrent=()=>{
if(operation.cancelled||operation.gen!==_siSolveGen||_solverResultPending.get(cacheKey)!==operation)
throw operation.error||makeSolverCancellationError('Solver generation changed');
};
operation.promise=solverParallelStages(msg,options,operation,pool,ensureCurrent,common).then(result=>{
ensureCurrent();
if(!result)return setCachedSolverResult(cacheKey,solverDashResult(false),idBase,bucketBase);
if(result.verdictOnly){
solverRetainProbe(cacheKey,operation);
return{result,idBase:idBase||0,bucketBase:bucketBase||0};
}
if(result.needsBlockFallback)result.blockStages=operation.stages;
return setCachedSolverResult(cacheKey,result,idBase,bucketBase);
},err=>{
solverRejectQueued(err,task=>task.owner!==operation);
throw err;
}).finally(()=>{
finish();
if(operation.admitted)pool.reserved-=operation.slots;
if(_solverResultPending.get(cacheKey)===operation)_solverResultPending.delete(cacheKey);
if(operation.stages.has('screen'))solverReleaseWork(pool,operation.proveKeys);
dispatchSolveQueue();
});
return operation.promise.then(entry=>rebaseSolverCachedResult(entry,idBase,bucketBase));
});
}
};
const uiVal=(id)=>byId(id).value;
Object.assign(i18nDict,{C17,C18});
function refreshI18n(){
document.querySelectorAll('[data-i18n]').forEach(el=>{
if(el.onclick===requestSearchCancel)return;
const key=el.getAttribute('data-i18n');
let text=i18nDict[key];
if(text){
if(el.tagName==='OPTION'&&b3fThreeItems.includes(el.value)){text=String(text)+String(' (3)');}
el.textContent=text;
}
});
for(const[id,label]of Object.entries(OG)){const el=byId(id);if(el)el.label=label;}
const sl=byId('at_lblSteps');if(sl)sl.textContent=H05;
if(typeof updateFSItems==='function'){for(let i=1;i<=3;i++)updateFSItems(i,true);}
['at_pattern','si_pattern'].forEach(sid=>{
const sel=byId(sid);
if(sel){
const cv=sel.value;
sel.querySelectorAll('option').forEach((o,idx)=>{if(idx>0&&AT_O[idx-1])o.textContent=AT_O[idx-1][1];});
sel.value=cv;
}
});
['at_env','si_env'].forEach(sid=>{
const sel=byId(sid);
if(sel)sel.querySelectorAll('option').forEach((o,i)=>{if(ENV_OPTS[i])o.textContent=ENV_OPTS[i];});
});
for(const id of['si_sup1','si_sup2']){
const sel=byId(id);
if(sel)for(const o of sel.options)if(MONSTER_DB[o.value])o.textContent=getMonsterShieldName(o.value);
}
for(let b=1;b<=4;b++){const sel=byId('si_job'+b);if(sel)sel.querySelectorAll('option').forEach(o=>{const v=parseInt(o.value,10);if(!isNaN(v)&&VOC_STATS[v])o.textContent=DISPLAY_LANG==='EN'?VOC_STATS[v].en:VOC_STATS[v].jp;});}
initSolverStatInputs();
}
function switchUILang(lang){
if(!['TW','EN','JP'].includes(lang))return;
setDisplayLang(lang);
refreshI18n();
document.querySelectorAll('.lang-sw').forEach(b=>{
if(b.dataset.lang===lang){b.style.background='#00A2E8';b.style.color='#fff';b.style.borderColor='#00A2E8';}
else{b.style.background='#224';b.style.color='#888';b.style.borderColor='#444';}
});
const mm=byId('marathonModal');
if(mm){mrtLang=lang==='EN'?'en':'jp';const bl=byId('mrt_btnLang');if(bl)bl.textContent=mrtLang.toUpperCase();if(mm.classList.contains('open')){mrtBuildTable();mrtRenderRows();}}
if(mapData&&mapData.floorCount>0){
renderResult();
}
}
function seedCapForConds(conds){
return 0x7FFF;
}
function readSearchFilterLoc(){return true;}
const readRanksToSearch=()=>byId('searchAllRanks').checked?MAP_RANK:[parseInt(uiVal('rank'))];
const hasUltimateConds=conds=>conds.hasBoxCond||Object.keys(conds).some(k=>k!=='reqBox'&&k!=='hasBoxCond'&&conds[k]!=="");
function getValidatedSeedRange(){
let minStr=byId('cond_seed_min')?uiVal('cond_seed_min').trim():"";
let maxStr=byId('cond_seed_max')?uiVal('cond_seed_max').trim():"";
let customMin=minStr?parseInt(minStr,16):0;
let customMax=maxStr?parseInt(maxStr,16):0x7FFF;
if(isNaN(customMin)||customMin<0)customMin=0;
if(isNaN(customMax)||customMax>0x7FFF)customMax=0x7FFF;
if(customMin>customMax){
const t=customMin;customMin=customMax;customMax=t;byId('cond_seed_min').value=hex4(customMin);byId('cond_seed_max').value=hex4(customMax);
}
const searchFilterLoc=readSearchFilterLoc();
const startSeed=customMin;
const endSeed=searchFilterLoc?Math.min(customMax,LOCATION_SEED_MAX):customMax;
if(startSeed>endSeed){alert(A08);return null;}
return{startSeed,endSeed,searchFilterLoc};
}
function validateHex(id,minVal,maxVal,padLen,errMsg){
const el=byId(id);
if(!el||!el.value)return;
const v=el.value.trim().toUpperCase();
if(!v.length||/[^0-9A-F]/.test(v)){alert(errMsg);el.value='';return;}
const n=parseInt(v,16);
if(isNaN(n)||n<minVal||n>maxVal){alert(errMsg);el.value='';return;}
if(padLen)el.value=v.padStart(padLen,'0');
}
const COND_FIELDS={
prefix:'cond_prefix',suffix:'cond_suffix',locale:'cond_locale',
lv:'cond_lv',location:'cond_location',bq:'cond_bq',bqCount:'cond_bq_count',
env:'cond_env',monster:'cond_monster',depth:'cond_depth',boss:'cond_boss',
seedMin:'cond_seed_min',seedMax:'cond_seed_max',elist:'cond_elist',
onlyMon:'cond_only_mon',anomaly:'cond_anomaly'
};
const BOX_RANK_CHARS=Array.from({length:10},(_,i)=>CHEST_RANK[i+1]);
function getUltimateConds(){
const getV=(id)=>{const el=byId(id);return el?el.value.trim():"";};
const reqBox={};
BOX_RANK_CHARS.forEach((ch,i)=>{reqBox[i+1]=parseInt(getV('cond_box_'+ch),10)||0;});
const conds={};
for(const[key,id]of Object.entries(COND_FIELDS))conds[key]=getV(id);
conds.reqBox=reqBox;
conds.hasBoxCond=Object.values(reqBox).some(v=>v>0);
return conds;
}
let isSearching=false;
let searchCancel=false;
function initSearchResultArea(headerHtml,progressText){
byId('searchResults').innerHTML=`<div style="color:#aaa;font-size:13px;margin-bottom:8px;">${headerHtml||''}${B01} <span id="searchProgress" style="color:#fff;font-weight:bold">${progressText||'0%'}</span></div><div id="searchGrid" class="search-grid"></div>`;
return{grid:byId('searchGrid'),progressSpan:byId('searchProgress')};
}
function setStopButton(btn,stopText){
const text=btn.textContent,bg=btn.style.background,color=btn.style.color,onclick=btn.onclick;
btn.textContent=stopText;btn.style.background='#f44';btn.style.color='#fff';
btn.onclick=requestSearchCancel;
return()=>{btn.textContent=text;btn.style.background=bg;btn.style.color=color;btn.onclick=onclick;};
}
function showConditionConflictResult(){
if(!byId('searchResults'))return;
initSearchResultArea('','100% ('+B07+')');
}
function makeResultClickHandler(seed,rStr,jumpFloor){
return()=>{
const seedHex=hex4(seed);
byId('seed').value=seedHex;
if(rStr)byId('rank').value="0x"+rStr;
calculate();
if(mapData&&Number.isInteger(jumpFloor)&&jumpFloor>=0&&jumpFloor<mapData.floorCount)switchFloor(jumpFloor);
const siSeed=byId('si_seed');
if(siSeed)siSeed.value=seedHex;
const mR=byId('mrt_inRank');
const mS=byId('mrt_inSeed');
if(mR&&rStr)mR.value=rStr;
if(mS)mS.value=seedHex;
const resultEl=byId('result');
try{resultEl.scrollIntoView('scrollBehavior'in document.documentElement.style?{behavior:'smooth'}:true);}
catch(err){resultEl.scrollIntoView(true);}
};
}
function searchProgressMsg(p,kind){
const head=Math.floor((p.processed/p.total)*100)+'% ',tail='['+B04+p.hits+' '+B03+']';
if(kind==='at')return head+tail;
else if(kind==='fastest')return head+'(Seed '+p.seedHex+') '+tail;
else return head+'('+(p.rStr?B02+' '+p.rStr+', ':'')+'Seed '+p.seedHex+') '+tail;
}
function searchDoneMsg(hitCount){return searchCancel?`${B05} (${B04}${hitCount} ${B03})`:`100% (${(''+B06)?B06+' ':''}${hitCount} ${B03})`;}
function restoreSearchUI(restoreBtn){isSearching=false;restoreBtn();}
function handleSearchError(errorLabel,msg,restoreBtn,progressSpan,hitCount){
console.error(errorLabel,msg);
alert(A02);
searchCancel=true;
restoreSearchUI(restoreBtn);
progressSpan.textContent=searchDoneMsg(hitCount);
}
function materializeResultItem(item){
const node=document.createElement('div');
node.className='search-result-item';
if(item.hasD)node.dataset.hasD="true";
if(item.specialStyle)node.style.border=item.specialStyle;
if(item.title)node.title=item.title;
node.innerHTML=item.html;
node.onclick=makeResultClickHandler(item.seed,item.rStr,item.jumpFloor);
return node;
}
function newSeedCard(seed){
const node=document.createElement('div');
node.className='search-result-item srs';
node.dataset.seed=seed;
node.onclick=seedCardClick;
node.innerHTML=`<div class="srs-seed">${hex4(seed)}</div><div class="srs-lines"></div><div class="srs-ranks"></div>`;
return{seed,node,lines:node.children[1],ranks:node.children[2],fc:0};
}
function addSeedCardRank(card,it){
if(it.fc>card.fc){
card.fc=it.fc;
card.lines.innerHTML=it.ghost.map(([f,at])=>ghostLineHtml(f,at)).join('');
}
const b=document.createElement('button');
b.textContent=it.rStr;
b.title=`${it.name} (B1F~B${it.fc}F)`;
b.dataset.fc=it.fc;b.dataset.jf=it.jumpFloor;
if(it.hasD)b.dataset.hasD="true";
if(!it.box&&!it.sp.length){card.ranks.appendChild(b);return;}
const row=document.createElement('div');
row.className='srs-rr';
row.appendChild(b);
row.insertAdjacentHTML('beforeend',[it.box,...it.sp.map(specialTagHtml)].filter(Boolean).join('<br>'));
card.ranks.appendChild(row);
}
function seedCardClick(e){
const b=e.target.closest('.srs-ranks button');
if(b)makeResultClickHandler(+this.dataset.seed,b.textContent,+b.dataset.jf)();
}
const USP_FAST_MODES={
'usp_map':{i18n:'TKB4_1',mode:'map'},
'usp_map_d':{i18n:'TKB4_2',mode:'map',showFloors:true},
'usp_floor':{i18n:'TKB4_3',mode:'floor'},
'usp_floor_d':{i18n:'TKB4_4',mode:'floor',showFloors:true},
'usp_slow':{i18n:'TKB4_5',mode:'map',slowest:true},
'usp_slow_d':{i18n:'TKB4_6',mode:'map',slowest:true,showFloors:true},
'usp_maxtile':{i18n:'TKB4_7',mode:'maxtile',metric:'maxtile'},
'usp_mintile':{i18n:'TKB4_8',mode:'maxtile',metric:'mintile'},
'usp_maxwalk':{i18n:'TKB4_9',mode:'maxtile',metric:'maxwalk'},
'usp_maxiso':{i18n:'TKB4_10',mode:'maxtile',metric:'maxiso'},
'usp_maxghost':{i18n:'TKB4_11',mode:'maxtile',metric:'maxghost'}
};
function isBetterMetricResult(cand,cur){
if(cand.fc!==cur.fc)return cand.fc>cur.fc;
const cD=(cand.rStr==='DD'),uD=(cur.rStr==='DD');
if(cD!==uD)return cD;
return cand.sortCost<cur.sortCost;
}
function executeSharedSearch(config){
if(isSearching){requestSearchCancel();return;}
const conds=config.conds||getUltimateConds();
if(config.condsTransform)config.condsTransform(conds);
if(!getLocationBQFilters(conds).valid){
showConditionConflictResult();
return;
}
if(config.validateConds&&!config.validateConds(conds)){return;}
const rangeData=getValidatedSeedRange();
if(!rangeData)return;
let{startSeed,endSeed,searchFilterLoc}=rangeData;
endSeed=Math.min(endSeed,seedCapForConds(conds));
isSearching=true;searchCancel=false;
const btn=byId(config.btnId);
const restoreStyle=btn?setStopButton(btn,'STOP'):null;
const restoreBtn=()=>{if(btn){restoreStyle();btn.textContent=config.btnText;}};
let ranksToSearch=readRanksToSearch();
if(config.filterRanks){ranksToSearch=config.filterRanks(ranksToSearch,conds);}
const{grid,progressSpan}=initSearchResultArea();
if(config.processor==='item')grid.dataset.searchItem=uiVal('searchItem');
if(ranksToSearch.length===0){
progressSpan.textContent="100% ("+(config.emptyRankMsg||B08)+")";
isSearching=false;
restoreBtn();
return;
}
let hitCount=0;
const bySeed=!!config.bySeed;
let seedCard=null,seedCount=0;
const sortTopN=config.sortTopN;
const sortDesc=!!config.sortDesc;
const dedupBySeed=!!config.dedupBySeed;
const dedupMap=dedupBySeed?new Map():null;
const dedupBetter=config.dedupBetter||isBetterMetricResult;
const dedupKeyFn=config.dedupKeyFn||(it=>it.seed);
const sortBucket=(sortTopN!==undefined&&!dedupBySeed)?[]:null;
const costCmp=(a,b)=>sortDesc?(b.sortCost-a.sortCost):(a.sortCost-b.sortCost);
const ordCmp=(a,b)=>(a._ord||0)-(b._ord||0);
const sortCmp=(a,b)=>costCmp(a,b)||ordCmp(a,b);
const dedupFirst=dedupBySeed?new Map():null;
const pruneCap=(sortTopN!==undefined&&sortTopN!==Infinity)?Math.max(sortTopN*4,200):Infinity;
const jobParams=Object.assign({},config.params||{});
if(config.metricEdgeFromEndSeed)jobParams.metricEdgeSeed=endSeed;
const job={
kind:'scan',
processor:config.processor,
params:jobParams,
conds,searchFilterLoc,
ranks:ranksToSearch,
startSeed,endSeed,
lang:DISPLAY_LANG,
bySeed,
};
runSearchJob(job,{
unordered:(sortBucket!==null)||dedupBySeed,
onProgress:(p)=>{
hitCount=p.hits;
progressSpan.textContent=searchProgressMsg(p,config.processor);
},
onBatch:(items)=>{
if(dedupMap){
for(const it of items){
const key=dedupKeyFn(it);
const cur=dedupMap.get(key);
if(!cur||dedupBetter(it,cur)||(!dedupBetter(cur,it)&&ordCmp(it,cur)<0))dedupMap.set(key,it);
if(it._ord!==undefined){
const first=dedupFirst.get(key);
if(first===undefined||it._ord<first)dedupFirst.set(key,it._ord);
}
}
return;
}
if(sortBucket){
for(const it of items)sortBucket.push(it);
if(sortBucket.length>pruneCap){sortBucket.sort(sortCmp);sortBucket.length=sortTopN;}
return;
}
if(bySeed){
const fragment=document.createDocumentFragment();
for(const it of items){
if(!seedCard||seedCard.seed!==it.seed){seedCard=newSeedCard(it.seed);fragment.appendChild(seedCard.node);seedCount++;}
addSeedCardRank(seedCard,it);
}
if(fragment.childNodes.length>0)grid.appendChild(fragment);
return;
}
const fragment=document.createDocumentFragment();
for(const it of items){
fragment.appendChild(materializeResultItem(it));
}
if(fragment.childNodes.length>0)grid.appendChild(fragment);
},
onDone:(d)=>{
hitCount=d.hits;
restoreSearchUI(restoreBtn);
if(dedupMap){
const entries=[...dedupMap.entries()];
if(dedupFirst.size>0)entries.sort((a,b)=>dedupFirst.get(a[0])-dedupFirst.get(b[0]));
const arr=entries.map(e=>e[1]);
if(config.renderFinal){
config.renderFinal(arr,costCmp,grid);
}else{
arr.sort(costCmp);
const shown=(sortTopN!==undefined&&sortTopN!==Infinity)?arr.slice(0,sortTopN):arr;
const fragment=document.createDocumentFragment();
addItems(fragment,shown);
if(fragment.childNodes.length>0)grid.appendChild(fragment);
}
let doneTxt=searchDoneMsg(hitCount);
if(arr.length!==hitCount)doneTxt+=' · '+arr.length;
progressSpan.textContent=doneTxt;
}else if(sortBucket){
sortBucket.sort(ordCmp);
const arrS=config.preSort?config.preSort(sortBucket):sortBucket;
arrS.sort(sortCmp);
let shown=arrS.slice(0,sortTopN);
let tail=null;
if(config.groupTail){
tail=shown.filter(config.groupTail.match);
if(tail.length>0)shown=shown.filter(it=>!config.groupTail.match(it));
else tail=null;
}
const fragment=document.createDocumentFragment();
addItems(fragment,shown);
if(tail){
fragment.appendChild(mkHdr(config.groupTail.label));
addItems(fragment,tail);
}
if(fragment.childNodes.length>0)grid.appendChild(fragment);
const shownCount=shown.length+(tail?tail.length:0);
let doneTxt=searchDoneMsg(hitCount);
if(shownCount!==hitCount)doneTxt+=' · '+shownCount;
progressSpan.textContent=doneTxt;
}else{
progressSpan.textContent=searchDoneMsg(hitCount)+(bySeed&&seedCount!==hitCount?' · '+seedCount:'');
}
},
onError:(msg)=>{
handleSearchError("搜尋過程發生錯誤：",msg,restoreBtn,progressSpan,hitCount);
}
});
}
function validateElistOnlyMonCombo(conds){
if(conds.onlyMon&&conds.elist&&!isCombinedElistMonsterSearch(conds)){alert(A11);return false;}
return true;
}
function startUltimateSearch(){
const conds=getUltimateConds();
if(!validateElistOnlyMonCombo(conds))return;
const fastMode=USP_FAST_MODES[conds.anomaly];
if(fastMode){startFastestSearch(conds,fastMode);return;}
const searchOnlyWithD=!!(byId('searchOnlyWithD')||0).checked;
executeSharedSearch({
conds,
btnId:'searchBtnSpecific',
btnText:'Search',
emptyRankMsg:B07,
validateConds:conds=>{
if(!hasUltimateConds(conds)){alert(A01);return false;}
return true;
},
filterRanks:(ranksToSearch,conds)=>sharedRankFilter(ranksToSearch,conds,false),
processor:'ultimate',
params:{searchOnlyWithD},
bySeed:conds.anomaly==='ghost',
});
}
function MultibugSearch(){
const conds=getUltimateConds();
if(!validateElistOnlyMonCombo(conds))return;
const fm=USP_FAST_MODES[conds.anomaly];
const fastFloor=!!fm&&fm.mode==='floor';
if(fm&&!fastFloor){alert(A15);return;}
if(conds.anomaly&&!fastFloor){alert(A12);return;}
const cond_elist=conds.elist;
const cond_only_mon=conds.onlyMon;
const isCombinedSearch=isCombinedElistMonsterSearch(conds);
let effectiveElistCond=cond_elist;
const searchOnlyWithD=!!(byId('searchOnlyWithD')||0).checked;
const requireFloorIncrease=byId('requireFloorIncrease').checked;
const requireBugFloorHitNode=byId('requireBugFloorHit');
const requireBugFloorHit=requireBugFloorHitNode?requireBugFloorHitNode.checked:false;
if(!cond_elist&&!cond_only_mon&&(fastFloor||(!searchOnlyWithD&&!conds.hasBoxCond))){effectiveElistCond='ONLY';}
executeSharedSearch({
conds,
btnId:'searchBtnBug',
btnText:H07,
emptyRankMsg:B07,
sortTopN:fastFloor?Infinity:undefined,
condsTransform:c=>{if(fastFloor)c.anomaly='';},
filterRanks:(ranksToSearch,conds)=>{
return sharedRankFilter(ranksToSearch,conds,true);
},
processor:'multibug',
params:{searchOnlyWithD,requireFloorIncrease,requireBugFloorHit,effectiveElistCond,isCombinedSearch,fastFloor:fastFloor?{showFloors:!!fm.showFloors}:null},
});
}
function startFastestSearch(conds,{mode,slowest,showFloors,metric:metricType}){
if(mode==='floor'){
if(!(conds.elist||conds.onlyMon||conds.depth)){alert(A16);return;}
}else if(mode!=='maxtile'){
if(!(conds.depth||conds.lv||conds.elist||conds.onlyMon||conds.location||conds.boss)){alert(A14);return;}
}
const useDepth2=(mode==='floor'&&!(conds.elist||conds.onlyMon)&&!!conds.depth);
const allRanksOn=byId('searchAllRanks').checked;
const isMaxTile=(mode==='maxtile');
const dedupBySeed=isMaxTile||(useDepth2&&parseInt(conds.depth,10)>=15&&allRanksOn);
const searchOnlyWithD=!!(byId('searchOnlyWithD')||0).checked;
executeSharedSearch({
conds,
btnId:'searchBtnSpecific',
btnText:'Search',
emptyRankMsg:B07,
sortTopN:isMaxTile?undefined:((mode==='floor'&&!useDepth2)?Infinity:50),
sortDesc:slowest||(isMaxTile&&metricType!=='mintile'),
dedupBySeed,
dedupBetter:isMaxTile?((cand,cur)=>(metricType==='mintile'?cand.sortCost<cur.sortCost:cand.sortCost>cur.sortCost)||(cand.sortCost===cur.sortCost&&cand.jumpFloor<cur.jumpFloor)):undefined,
dedupKeyFn:isMaxTile?(it=>(it._dimLabel||'')+':'+(it.seed+it.jumpFloor+1)):undefined,
renderFinal:isMaxTile?renderMetricSearchResults(metricType):undefined,
metricEdgeFromEndSeed:isMaxTile,
condsTransform:(c)=>{
c.anomaly='';
if(useDepth2){c.depth2=c.depth;c.depth='';}
},
filterRanks:(ranksToSearch,conds)=>{
if(isMaxTile)return[0xDD];
const allRanks=byId('searchAllRanks').checked;
const rankBound=conds.prefix||conds.suffix||conds.locale||conds.lv||conds.monster||conds.boss||conds.location||hasConditionValue(conds.bq)||conds.bqCount||conds.hasBoxCond;
let ranks=(allRanks&&!rankBound&&conds.depth2&&parseInt(conds.depth2,10)<=14)?[0xDD]:ranksToSearch;
return sharedRankFilter(ranks,conds,false);
},
processor:'fastest',
params:{searchOnlyWithD,fastestMode:mode,showFloors,slowest,metricType},
});
}
const mkHdr=(txt)=>{const h=document.createElement('div');
h.style.cssText='width:100%;color:#fc6;font-weight:bold;font-size:13px;margin:12px 0 4px;border-bottom:1px solid #555;padding-bottom:2px;';
h.textContent=txt;return h;};
const addItems=(fr,list)=>{for(const it of list)fr.appendChild(materializeResultItem(it));};
function renderMetricSearchResults(metric){
const cutTies=(g,n)=>{let c=Math.min(n,g.length);
if(c>0&&c<g.length){const thr=g[c-1].sortCost;while(c<g.length&&g[c].sortCost===thr)c++;}
return g.slice(0,c);};
if(metric==='maxghost')return(arr,sortCmp,grid)=>{
arr.sort(sortCmp);
const top=cutTies(arr,50);
const fr=document.createDocumentFragment();
fr.appendChild(mkHdr('Top '+top.length));
addItems(fr,top);
grid.appendChild(fr);
};
if(metric==='maxiso')return(arr,sortCmp,grid)=>{
const groups={};
for(const it of arr)(groups[it.sortCost]=groups[it.sortCost]||[]).push(it);
const fr=document.createDocumentFragment();
for(const k of Object.keys(groups).map(Number).sort((a,b)=>b-a)){
const g=groups[k];g.sort(sortCmp);
fr.appendChild(mkHdr(k+' '+T('tiles','格','マス')+' — '+g.length));
addItems(fr,g);
}
grid.appendChild(fr);
};
return(arr,sortCmp,grid)=>{
const groups={};
for(const it of arr){const d=it._dimLabel||'?';if(!groups[d])groups[d]=[];groups[d].push(it);}
const fr=document.createDocumentFragment();
for(const dim of MAXTILE_DIMS){
const dl=dim+'x'+dim;const g=groups[dl];if(!g||g.length===0)continue;
g.sort(sortCmp);
const top=cutTies(g,10);
fr.appendChild(mkHdr(dl+' — Top '+top.length));
addItems(fr,top);
}
grid.appendChild(fr);
};
}
function clearUltimateSearch(){
const inputIds=Object.values(COND_FIELDS).concat(BOX_RANK_CHARS.map(ch=>'cond_box_'+ch));
inputIds.forEach(id=>{
let el=byId(id);
if(el){el.value='';}
});
let bqEl=byId('cond_bq');
if(bqEl){bqEl.disabled=false;bqEl.style.opacity='1';}
const checkboxIds=['searchAllRanks','searchOnlyWithD','requireFloorIncrease','requireBugFloorHit'];
checkboxIds.forEach(id=>{
let el=byId(id);
if(el){el.checked=false;}
});
}
function executeItemSearch(config){
executeSharedSearch({
btnId:config.btnId,
btnText:config.btnText,
filterRanks:config.filterRanks,
processor:'item',
sortTopN:config.sortTopN,
preSort:config.preSort,
groupTail:config.groupTail,
params:Object.assign({checker:config.checker},config.checkerParams||{}),
});
}
function FreeSearch(){
let groups=[];
let reqFloorCount=0;
for(let i=1;i<=3;i++){
let f=parseInt(byId(`fs_f_${i}`).value,10);
let b=parseInt(byId(`fs_b_${i}`).value,10);
let r=parseInt(byId(`fs_r_${i}`).value,10);
let itm=byId(`fs_i_${i}`).value;
let t_str=byId(`fs_t_${i}`).value.trim();
if(b===-1&&r===0&&itm==="ANY")continue;
if(f===0){
alert(T('Please specify a floor.','請指定目標樓層！','階層を指定してください！'));
return;
}
let t_val=t_str===""?-1:parseInt(t_str,10);
if(t_val!==-1&&t_val<CHEST_TIMER_OFFSET)t_val=CHEST_TIMER_OFFSET;
let targetItems=itm==="ANY"?[]:expandItemGroup(itm);
let allowedRanks=new Set();
if(r>0)allowedRanks.add(r);
else if(targetItems.length>0){
for(const rank of getChestRanksForItems(targetItems))allowedRanks.add(rank);
}
reqFloorCount=Math.max(reqFloorCount,f);
groups.push({
floor:f,boxIdx:b,rank:r,
items:targetItems.length>0?targetItems:null,
timerVal:t_val,
allowedRanks:allowedRanks
});
}
if(groups.length===0){alert(A01);return;}
executeItemSearch({
btnId:'btnFreeSearch',btnText:'Free',
filterRanks:(ranks,conds)=>{
let validRanks=ranks;
for(let g of groups){
if(g.allowedRanks.size>0){
const offset=floorMRAt(0,g.floor-1);
validRanks=filterMapRanksBySMRAndChest(validRanks,conds,[Array.from(g.allowedRanks)],offset);
}
}
return validRanks;
},
checker:'free',
checkerParams:{
reqFloorCount,
groups:groups.map((g)=>({floor:g.floor,boxIdx:g.boxIdx,rank:g.rank,items:g.items,timerVal:g.timerVal})),
}
});
}
function searchItemGroup(){const o=byId('searchItem').selectedOptions[0];return o?o.parentElement.id:'';}
function getQuickloadSearchTarget(){
const targetItem=uiVal('searchItem');
const group=searchItemGroup();
const isB9F=group==='ogS';
if(group==='og5'){alert(A03);return null;}
const checkItems=expandItemGroup(targetItem);
const isThree=b3fThreeItems.includes(targetItem);
return{targetItem,isB9F,checkItems,reqCount:isB9F?2:isThree?3:2,targetFloors:isB9F?[8]:isThree?[2]:[2,3]};
}
function QuickloadSearch(qlSec){
const target=getQuickloadSearchTarget();
if(!target)return;
const{isB9F,checkItems,reqCount,targetFloors}=target;
const chestRanks=getChestRanksForItems(checkItems);
const wantAstar=qlModeAstar();
executeItemSearch({
btnId:'searchBtn',btnText:H01,
filterRanks:chestRankFilter(chestRanks,isB9F?2:0),
checker:qlSec==null?'quickload':'quickload9',
...astarPresetConfig(wantAstar,{b9Rows:isB9F,x3Count:reqCount+1}),
checkerParams:{targetFloors,checkItems,reqCount,isB9F,chestRanks,qlSec,wantAstar,checkB10:wantAstar&&isB9F}
});
}
function qlMode(){const el=byId('ql_mode');return el?el.value:'';}
function qlModeSec(){const m=qlMode();return(m==='5'||m==='5A'||m==='5D')?0:(m==='9'||m==='9A'||m==='9D')?4:null;}
function qlModeAstar(){const m=qlMode();return m==='D'||m==='5D'||m==='9D';}
const preSortB10Rows=key=>arr=>{
const b10=arr.filter(it=>it[key]).sort((a,b)=>a.sortCost-b.sortCost).slice(0,5);
return arr.filter(it=>!it[key]).concat(b10);
};
function astarPresetConfig(wantAstar,opts){
if(!wantAstar)return{};
const o=opts||{};
const cfg={sortTopN:Infinity};
if(o.b9Rows)cfg.preSort=preSortB10Rows('isB10');
else if(o.jfire)cfg.preSort=preSortB10Rows('isJfireB10');
if(o.x3Count!==undefined)cfg.groupTail={match:it=>it.isX3,label:'x'+o.x3Count};
return cfg;
}
function startSearch(){
const m=qlMode();
if(m===''||m==='D'){QuickloadSearch();return;}
NineSearch(m==='9A'||m==='5A',qlModeSec());
}
function NineSearch(multiFloor,qlSec){
if(multiFloor){
const target=getQuickloadSearchTarget();
if(!target)return;
const{targetItem,isB9F,checkItems}=target;
let anchorFloors,anchorThreshold,otherThreshold,filterOffset;
if(targetItem==='Millionaire'||targetItem==='Ethereal stone'){
anchorFloors=[2,3];anchorThreshold=2;otherThreshold=1;filterOffset=0;
}else if(isB9F){
anchorFloors=[];anchorThreshold=2;otherThreshold=1;filterOffset=null;
}else if(targetItem==='Mini medal'){
anchorFloors=[2];anchorThreshold=3;otherThreshold=2;filterOffset=0;
}else{
anchorFloors=[];anchorThreshold=2;otherThreshold=2;filterOffset=null;
}
const needOneWith=(anchorFloors.length===0&&otherThreshold<2)?2:0;
const chestRanks=getChestRanksForItems(checkItems);
executeItemSearch({
btnId:'searchBtn',btnText:H01,
filterRanks:chestRankFilter(chestRanks,filterOffset),
checker:'quickload9all',
checkerParams:{checkItems,chestRanks,anchorFloors,anchorThreshold,otherThreshold,needOneWith,qlSec}
});
return;
}
QuickloadSearch(qlSec);
}
function ThirdChestSearch(isS3){
let checkItems,targetFloors,colorStyle;
if(isS3){
checkItems=["Sage's elixir","Sainted soma"];
targetFloors=[12,13];
colorStyle='#F0F0aa';
}else{
const targetItem=uiVal('searchItem');
const millionaire2Items=ITEMS_MILLIONAIRE_BOX3;
checkItems=(targetItem==='Millionaire')?millionaire2Items:[targetItem];
targetFloors=[2,3];
colorStyle='#11F514';
}
const chestRanks=isS3?[10]:getChestRanksForItems(checkItems);
const wantAstar=qlModeAstar();
executeItemSearch({
btnId:'searchBtnBox3',btnText:H03,
filterRanks:chestRankFilter(chestRanks,isS3?3:0),
checker:'third',
...astarPresetConfig(wantAstar),
checkerParams:{targetFloors,checkItems,isS3:!!isS3,colorStyle,chestRanks,wantAstar}
});
}
function Box3Search(){
const m=qlMode();
if(m==='9A'||m==='5A'){alert(A05);return;}
const targetValue=uiVal('searchItem');
const supportedForBox3=['Ethereal stone','Lucida shard','Orichalcum','Sainted soma','Hephaestus\' flame','Millionaire'];
if(!supportedForBox3.includes(targetValue)){alert(A05);return;}
ThirdChestSearch(targetValue==='Sainted soma');
}
function JFireSearch(qlSec){
const wantAstar=qlModeAstar();
executeItemSearch({
btnId:'BtnTK',btnText:H02,
filterRanks:(ranks)=>ranks.filter(rank=>row4(TableC,8,rank,NO_ROW)[1]>=9),
checker:'jfire',
...astarPresetConfig(wantAstar,{jfire:true}),
checkerParams:{qlSec,wantAstar}
});
}
const TK_MATERIALS=new Map([['Dangerous bustier','Aggressence'],['Fuddle bow','Mirrorstone'],['Slime shield','Iron ore'],["Sorcerer's stone",'670G']]);
function TKSearch(){
const m=qlMode();
if(m==='9A'||m==='5A'){alert(A05);return;}
const qlSec=qlModeSec();
const targetItem=uiVal('searchItem');
if(targetItem==='Sainted soma'){JFireSearch(qlSec);return;}
let wpTargets=[];
let strictMatTargets;
let broadMatTargets=[];
let isMillionaire=false;
let isMonsterBox=false;
let minSec=0,maxSec=0;
if(targetItem==='Millionaire'){
isMillionaire=true;
wpTargets=ITEMS_MILLIONAIRE;
strictMatTargets=["Gold bar","Orichalcum"];
broadMatTargets=ITEMS_MILLIONAIRE_BOX3.concat(["Gold bar","Orichalcum"]);
}else if(searchItemGroup()==='og5'){
isMonsterBox=true;
wpTargets=[targetItem];
strictMatTargets=[targetItem];
if(targetItem==="Pandora's box"){
minSec=25;
maxSec=35;
}else{
minSec=20;
maxSec=30;
}
}else if(TK_MATERIALS.has(targetItem)){
wpTargets=[targetItem];
strictMatTargets=[TK_MATERIALS.get(targetItem)];
}else{alert(A05);return;}
let allMatTargets=isMillionaire?broadMatTargets:strictMatTargets;
const wantAstar=qlModeAstar();
executeItemSearch({
btnId:'BtnTK',btnText:H02,
filterRanks:(ranks,conds)=>filterMapRanksBySMRAndChest(ranks,conds,[getChestRanksForItems(wpTargets),getChestRanksForItems(allMatTargets)],0),
checker:'tk',
...astarPresetConfig(wantAstar),
checkerParams:{targetItem,wpTargets,strictMatTargets,broadMatTargets,isMillionaire,isMonsterBox,minSec,maxSec,qlSec,wantAstar}
});
}
function appendSpawnMonsterOptions(select,spawnList,formatName){
for(const entry of spawnList){
if(entry.length<3)continue;
const md=MONSTER_DB[entry[0]];
if(!md)continue;
const opt=document.createElement('option');
opt.value=entry[0];
opt.textContent=formatName(md);
select.appendChild(opt);
}
}
const readAtEnvMR=()=>({envType:parseInt(uiVal('at_env'),10),floorMR:parseInt(uiVal('at_mr'),10)});
const readAtZoomDeft=()=>{
const n=(byId('at_n_input')||0).value||'',d=(byId('at_deft')||0).value||'',zoom=n===''?0:parseInt(n,10),deft=d===''?-1:parseInt(d,10);
if(!(zoom>=0)||d!==''&&!(deft>=0)){alert(A17);return null;}
return{zoom,N:atPopIndex(zoom),deftMax:deft,userDeft:d===''?DEFAULT_USER_DEFT:deft};
};
const readAtMaxSteps=()=>{const el=byId('at_maxSteps'),v=parseInt(el.value,10);return isNaN(v)||v<1?parseInt(el.defaultValue,10):v;};
function atUpd(){
const{envType,floorMR}=readAtEnvMR();
const sel=byId('at_mon');
sel.innerHTML='';
const spawnList=getSpawnList(envType,floorMR);
if(!spawnList.length)return;
appendSpawnMonsterOptions(sel,spawnList,md=>`${md.jp} (${md.en})`);
updateATOnlyMonsters();
}
if(document.readyState==='loading'){document.addEventListener('DOMContentLoaded',atinit);}else{setTimeout(atinit,0);}
function appendPatternOptions(sel,li){AT_O.forEach(([key,label])=>sel.add(new Option(li===undefined?label:label[li],key)));}
function atinit(){atUpd();const patSel=byId('at_pattern');if(patSel)appendPatternOptions(patSel);}
function getMonsterNameByAT(atVal,envType,floorMR,id=getMonsterIdByAT(atVal,envType,floorMR)){
return id!==null&&MONSTER_DB[id]?getMonsterDisplayName(id):"?";
}
function getMonsterIdByAT(atVal,envType,floorMR){
const spawnList=getSpawnList(envType,floorMR);
for(const entry of spawnList)if(entry.length>=3&&atVal>=entry[1]&&atVal<=entry[2])return entry[0];
return null;
}
function updateATOnlyMonsters(){
const{envType,floorMR}=readAtEnvMR();
document.querySelectorAll('.at-dynamic-mon').forEach(el=>{
const atVal=parseInt(el.getAttribute('data-at'),10);
if(!isNaN(atVal))el.textContent=getMonsterNameByAT(atVal,envType,floorMR);
});
}
function updateBattleAT(){
const zd=readAtZoomDeft();
if(!zd)return;
const{userDeft,N:cN}=zd;
const{envType,floorMR}=readAtEnvMR();
document.querySelectorAll('.at-m-card').forEach(card=>{
const seed=parseInt(card.getAttribute('data-seed'),10);
const{atN,atN1}=getATPair(seed,cN);
const{deft,color:deftColor,label:deftLabel}=formatDeftness(atN1);
const frame=battleATContext(cN,deft,userDeft);
const atnLabel=card.querySelector('.at-m-atn-label');
if(atnLabel){
atnLabel.textContent=atnLabel.textContent.includes('AT[')?`AT[${cN}]: `:`AT +${cN}: `;
}
const atnVal=card.querySelector('.at-m-atval');
if(atnVal)atnVal.textContent=atN;
const monStrong=card.querySelector('.at-dynamic-mon');
if(monStrong){
monStrong.setAttribute('data-at',atN);
monStrong.textContent=getMonsterNameByAT(atN,envType,floorMR);
}
const deftSpan=card.querySelector('.at-m-deft');
if(deftSpan){
deftSpan.style.color=deftColor;
deftSpan.textContent=`${G18} ${deftLabel}`;
}
card.querySelectorAll('.at-dynamic-battle').forEach(el=>{
const target=parseInt(el.getAttribute('data-target'),10);
const{d1,d2,d4}=battleATBudgets(frame,target);
el.textContent=`${siFormatAT(d1)} / ${siFormatAT(d2)} / ${siFormatAT(d4)}`;
});
});
}
const debouncedUpdateBattleAT=debounce(updateBattleAT,100);
function readAtPatternUI(){
const patSel=byId('at_pattern'),probSel=byId('at_threshold');
return{threshold:parseInt(probSel.value,10),pType:AT_PAT[patSel.value]||0,
patternName:patSel.options[patSel.selectedIndex].text,probText:probSel.options[probSel.selectedIndex].text};
}
function atMSearch(){
if(isSearching){requestSearchCancel();return;}
isSearching=true;searchCancel=false;
const restoreBtn=setStopButton(byId('atMSearchBtn'),'STOP');
const{envType:monEnvType,floorMR:monFloorMR}=readAtEnvMR();
const monId=uiVal('at_mon');
const zd=readAtZoomDeft();
if(!zd){isSearching=false;restoreBtn();return;}
const{zoom:nVal,N,deftMax,userDeft}=zd;
const spawnList=SPAWN_DB[monEnvType]&&SPAWN_DB[monEnvType][monFloorMR];
const atEntry=spawnList.find(e=>e[0]===monId&&e.length>=3);
const atmin=atEntry?atEntry[1]:-1,atmax=atEntry?atEntry[2]:-1;
if(atmin<0){isSearching=false;restoreBtn();return;}
const md=MONSTER_DB[monId];
const conds=getUltimateConds();
if(!getLocationBQFilters(conds).valid){
showConditionConflictResult();
isSearching=false;
restoreBtn();
return;
}
if(!validateElistOnlyMonCombo(conds)){isSearching=false;restoreBtn();return;}
const searchOnlyWithD=!!(byId('searchOnlyWithD')||0).checked;
const maxSeed=0x7FFF;
const rangeData=getValidatedSeedRange();
if(!rangeData){isSearching=false;restoreBtn();return;}
const{startSeed,endSeed,searchFilterLoc}=rangeData;
const ranks=hasUltimateConds(conds)?sharedRankFilter(readRanksToSearch(),conds):[parseInt(uiVal('rank'))];
const{threshold:atThreshold,pType,patternName,probText}=readAtPatternUI();
let atMaxSteps=readAtMaxSteps();
if(atMaxSteps<N)atMaxSteps=N;
let headerExtra='';
if(deftMax>=0)headerExtra+=` ｜ ${G18} ${deftMax}`;
if(pType>0){
headerExtra+=` ｜ ${patternName} (${probText})`;
}
const{grid,progressSpan}=initSearchResultArea(`<div style="color:#0ca;font-size:12px;margin-bottom:6px;">${ENV_NAMES[monEnvType][1]} Rank ${monFloorMR} ｜ ${md.jp} (${md.en}) ｜ POP=${N} (Zoom=${nVal}) ｜ AT: ${atmin}～${atmax} ${headerExtra}</div>`);
if(ranks.length===0){progressSpan.textContent="100% ("+B07+")";isSearching=false;restoreBtn();return;}
const job={
kind:'atMonster',lang:DISPLAY_LANG,conds,searchFilterLoc,searchOnlyWithD,ranks,
startSeed,endSeed:Math.min(endSeed,maxSeed),N,atmin,atmax,deftMax,userDeft,pType,atThreshold,atMaxSteps,patternName,probText,
};
runAtResultSearch(job,grid,progressSpan,restoreBtn,"AT Monster Search error:");
}
function runAtResultSearch(job,grid,progressSpan,restoreBtn,errorLabel){
let hitCount=0;
const allResults=[];
runSearchJob(job,{
onProgress:(p)=>{
hitCount=p.hits;
progressSpan.textContent=searchProgressMsg(p,'at');
},
onBatch:(items)=>{
for(const it of items)allResults.push({node:materializeResultItem(it),pop:it.pop});
},
onDone:(d)=>{
hitCount=d.hits;
finalizeATSearchResults(allResults,grid,byId('at_sortPOP').checked);
restoreSearchUI(restoreBtn);
progressSpan.textContent=searchDoneMsg(hitCount);
},
onError:(msg)=>{
handleSearchError(errorLabel,msg,restoreBtn,progressSpan,hitCount);
}
});
}
function finalizeATSearchResults(results,grid,sortByPOP){
if(sortByPOP)results.sort((a,b)=>a.pop-b.pop);
const fragment=document.createDocumentFragment();
for(const res of results)fragment.appendChild(res.node);
if(fragment.children.length>0)grid.appendChild(fragment);
updateBattleAT();
}
function atPtnSearch(){
if(isSearching){requestSearchCancel();return;}
isSearching=true;searchCancel=false;
const restoreBtn=setStopButton(byId('atPtnSchBtn'),'STOP');
const{threshold,pType,patternName,probText}=readAtPatternUI();
if(pType===0){alert(A01);isSearching=false;restoreBtn();return;}
let maxSteps=readAtMaxSteps();
const zd=readAtZoomDeft();
if(!zd){isSearching=false;restoreBtn();return;}
const{zoom:nVal,N:POPIndex,userDeft}=zd;
if(maxSteps<POPIndex)maxSteps=POPIndex;
const rStr=hex2(parseInt(uiVal('rank'))),targetRankKey=resolveRankKey(rStr);
const rangeData=getValidatedSeedRange();
if(!rangeData){isSearching=false;restoreBtn();return;}
const{startSeed,endSeed,searchFilterLoc}=rangeData;
const{grid,progressSpan}=initSearchResultArea(`<div style="color:#f80;font-size:12px;margin-bottom:6px;">${patternName} ｜ ${probText} ｜ N=${POPIndex} (n=${nVal||0}) ｜ Rank ${rStr}</div>`);
const job={
kind:'atPattern',lang:DISPLAY_LANG,
threshold,pType,maxSteps,POPIndex,userDeft,searchFilterLoc,targetRankKey,startSeed,endSeed,patternName,probText,
};
runAtResultSearch(job,grid,progressSpan,restoreBtn,"AT Pattern Search error:");
}
let detailSpeed=null;
const GC=[[['#f44','#888'],['#FFAEC9','#888']],[['#4c4','#888'],['#fa0','#888']],[['#00A2E8','#888'],['#B5E61D','#888']]];
function siBuildSeqHtml(seqArray){
let items=seqArray.map(item=>{
let gi=item.gIdx!==undefined?item.gIdx:0;
let ri=item.isR!==undefined?(item.isR?0:1):0;
let cp=GC[gi]?(GC[gi][ri]||GC[0][0]):GC[0][0];
let color=item.red?cp[0]:cp[1];
let fw=item.red?'bold':'normal';
return`<span style="color:${color};font-weight:${fw};" title="${item.type}">${item.val}</span>`;
});
return`<div style="margin-top:6px;font-size:11px;color:#aaa;line-height:1.6;">`+C24+`: [ ${items.map((h,i)=>(i?seqArray[i-1].bk!==seqArray[i].bk?'<span style="display:inline-block;height:1.4em;border-left:1px dashed #aaa;margin:0 6px;vertical-align:middle;"></span>':', ':'')+h).join('')} ]</div>`;
}
function fillSupportSelects(sels,model,envType,floorMR,nameOf,empty){
const alone=!!(model&&model.isAlone),pool=alone?null:(model||getEncounterSupportPool(envType,floorMR)).supportPool.map(s=>s.hex),vals=pool&&(empty?[''].concat(pool):pool);
for(const sel of sels){
if(!sel)continue;
if(empty||alone)sel.disabled=alone;
if(alone)sel.innerHTML='<option disabled selected>Alone</option>';
else if(sel.options.length!==vals.length||vals.some((v,i)=>sel.options[i].value!==v)){sel.innerHTML='';for(const v of vals)sel.options.add(new Option(v?nameOf(v):'—',v));}
}
return pool;
}
function solverEncounterLabel(row,base,label,pTag,state){
const tag=state==='pending'?' <span style="color:#888;font-size:9px;" title="solver judging">…</span>':state===null?' <span style="color:#fa0;font-size:9px;">'+SOLVER_UNKNOWN_LABEL+'</span>':'';
row.desc=base+(state==='fallback'?'':label)+tag+pTag;
row.killAllDesc=label&&state!=='fallback'?base+tag+pTag:undefined;
}
window._solverComboMap={};
window._solverComboId=0;
window._solverBucketId=0;
const snapshotSolverOptions=()=>({chars:readCharStatsFromDom(),useStats:solverUseStatsEnabled(),multiPlayer:solverMultiPlayerEnabled()});
function solverBucketTask(b,bat,monGroups){return{bat,monGroups,monId:b.monId,mapDeft:b.mapDeft,userDeft:b.userDeft,canRound2:b.canRound2,metal:b.metal&&monGroups.some(g=>isMetalHex(g.hex))};}
const makeD1SolveTask=b=>b.singleEncounter?solverBucketTask(b,b.d1,b.singleEncounter.monGroups):null;
function solverFleeHTML(){return'<div style="font-size:9px;margin-left:16px;"><span style="color:#f44;">'+L44+'</span></div>';}
function solverFleeItemsHTML(items){return items.slice().sort((a,b)=>a.order-b.order).map(v=>v.html).join(' · ');}
function buildSolverLegendHtml(){
const legends=[
['🛡️',T('Shield block','盾格擋','盾ガード')],
['⚔',T('Falcon Blade','隼劍','はやぶさの剣')],
['🪡',T('Poison Needle','毒針','どくばり')],
[T('(weapon)','(武器)'),'×1.1'],
['🗡',T('Metal Slime Sword/Spear','金屬史萊姆劍／槍','メタスラの剣／やり')],
['🌀',T('Attribeauty','風林火山')],
['💨',T('Miss (AT consumed)','Miss (AT 照常消耗)','ミス (AT消費あり)')],
['👉',T('Target Support Monster but not Metal','瞄跟班、不瞄金屬','メタルでなくお供を撃つ')],
['🔱',T('Poker','鬼神槍','きしんのまそう')],
];
return'<div style="font-size:9px;color:#666;margin:4px 0 2px 0;line-height:1.6;">'+legends.map(([e,n])=>e+'<span style="color:#888;">'+n+'</span>').join('')+'</div>';
}
function initSolverStatInputs(){
for(let i=1;i<=4;i++){
for(const f of SOLVER_INPUT_FIELDS){const input=byId('si_'+f.dom+i);if(input)Object.assign(input,{min:f.min,max:999,step:1});}
const atk=byId('si_atk'+i);
if(!atk)continue;
Object.assign(atk,{min:0,max:999,step:1,placeholder:T('Auto','自動'),
title:T('Final ATK override (0–999); leave blank to use STR plus equipment.','最終 ATK 覆寫（0–999）；空白時依 STR＋裝備自動計算。','最終攻撃力を指定（0–999）。空欄なら STR＋装備から自動計算。')});
atk.setAttribute('aria-label','ATK '+i);
}
}
function initATDetailUI(){
initSolverStatInputs();
const mrSel=byId('si_mr');
if(mrSel){
mrSel.options.length=0;
for(let i=1;i<=12;i++)mrSel.options.add(new Option(i,i));
mrSel.value=2;
}
for(let b=1;b<=4;b++){
const tSel=byId(`si_t${b}`);
if(tSel){
tSel.options.length=0;
tSel.options.add(new Option('--',0));
for(let i=1;i<=99;i++)tSel.options.add(new Option(i,i));
tSel.value=99;
}
}
const patSel=byId('si_pattern');
if(patSel){
patSel.options.length=0;
patSel.options.add(new Option('----','none'));
appendPatternOptions(patSel);
}
}
function expandCombo(id){
if(id&&typeof id==='object'){
const body=id.lastElementChild;
if(!id.open||!body||body.innerHTML)return;
const root=id.closest('[id^="combo_detail_"]'),parents=[];
for(let node=id;node&&node!==root;node=node.parentElement)if(node.dataset&&node.dataset.solverVariantKind)parents.push(node);
let data=root&&window._solverComboMap[root.id.replace('combo_detail_','')];
for(const node of parents.reverse()){const list=data&&data[node.dataset.solverVariantKind];data=list&&list[Number(node.dataset.solverVariantIndex)];}
if(data&&(data.neutralConditions&&data.neutralConditions.proof||data.battleProof))body.innerHTML=renderSolverSimTrace(data);
return;
}
const el=byId('combo_detail_'+id);
if(!el)return;
if(el.innerHTML){el.style.display=el.style.display==='none'?'block':'none';return;}
const data=window._solverComboMap[id];
if(!data)return;
el.innerHTML=el.solverPatterns?el.solverPatterns.map((m,n)=>{
const cid=m.comboIds[el.solverColumn],trace=renderSolverSimTrace(window._solverComboMap[cid]);
return'<div style="font-size:9px;margin:4px 0 0 24px;">'+m.desc+'</div>'+(n?'<div id="combo_detail_'+cid+'">'+trace+'</div>':trace);
}).join(''):renderSolverSimTrace(data);
el.style.display='block';
}
function solverRevealRows(bucketId,from,to){const rows=document.getElementsByClassName(bucketId+'_row');for(let i=from;i<to;i++)if(rows[i])rows[i].style.display='';}
async function showBlockFallback(bucketId){
const st=window._solverBuckets&&window._solverBuckets[bucketId];
if(!st||!st.blocked)return;
if(!st.request){
solverRevealRows(bucketId,0,st.init);
st.shown=st.init;
st.blocked=false;
const blkEl=byId(bucketId+'_blk'),moreEl=byId(bucketId+'_more');
if(blkEl)blkEl.style.display='none';
if(moreEl&&st.shown<st.total)moreEl.style.display='';
return;
}
if(st.loading)return;
const request=st.request,gen=_siSolveGen,el=byId(request.elementId),prompt=byId(bucketId+'_blk');
if(!el||!prompt)return;
const current=()=>gen===_siSolveGen&&byId(request.elementId)===el;
st.loading=true;
prompt.textContent=L43;
try{
const result=await queueSolveTask(request.render,{...request.options,blockFallback:true,blockStages:request.stages},request.idBase,request.bucketBase);
if(!current())return;
const verdict=solverResultVerdict(result);
if(verdict!==true&&verdict!==false){
prompt.textContent=verdict==='limit'?SOLVER_LIMIT_LABEL:T('Result unknown — click to retry alternatives','結果未知，點擊重試替代方案','結果は不明です — クリックして代替案を再計算');
return;
}
request.complete(result,request.options);
st.blocked=false;
delete st.request;
for(const id of Object.keys(result.buckets||{}))showBlockFallback(id);
if(detailSpeed)detailSpeed.block(request,result);
}catch(e){
if(current())prompt.textContent=T('Calculation failed — click to retry alternatives','計算失敗，點擊重試替代方案','計算に失敗しました — クリックして代替案を再計算');
}finally{st.loading=false;}
}
function showMoreCombos(bucketId){
const st=window._solverBuckets&&window._solverBuckets[bucketId];
if(!st)return;
const next=Math.min(st.shown+10,st.total);
solverRevealRows(bucketId,st.shown,next);
st.shown=next;
const moreEl=byId(bucketId+'_more');
if(!moreEl)return;
if(st.shown>=st.total)moreEl.style.display='none';
else moreEl.textContent='+'+(st.total-st.shown)+L09;
}
function closeSolverBucket(){
cancelAllSolveTasks('Solver view closed');
if(detailSpeed)detailSpeed.refresh();
window._solverRunMetalGate=null;
window._solverComboMap={};window._solverBuckets={};
const ov=byId('si_submodal');
if(!ov)return;
ov.style.display='none';
const body=byId('si_submodal_body');
if(body)body.innerHTML='';
}
function ensureSolverSubmodal(){
if(byId('si_submodal'))return;
const ov=document.createElement('div');
ov.id='si_submodal';
ov.style.cssText='display:none;position:fixed;top:0;right:0;bottom:0;left:0;inset:0;z-index:10001;background:rgba(0,0,0,0.78);align-items:flex-start;justify-content:center;padding:18px;overflow:auto;';
ov.onclick=(e)=>{if(e.target===ov)closeSolverBucket();};
ov.innerHTML='<div onclick="event.stopPropagation()" style="background:#0a0a1a;border:1px solid #0ff;border-radius:12px;max-width:920px;width:100%;max-height:90vh;overflow:auto;padding:14px;box-shadow:0 0 24px rgba(0,255,255,0.25);">'+'<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;position:-webkit-sticky;position:sticky;top:0;background:#0a0a1a;padding-bottom:6px;border-bottom:1px solid #224;">'+'<span id="si_submodal_title" style="color:#0ff;font-size:14px;font-weight:bold;"></span>'+'<span onclick="closeSolverBucket()" style="cursor:pointer;color:#999;font-size:22px;line-height:1;padding:0 4px;">&times;</span>'+'</div><div id="si_submodal_body"></div></div>';
document.body.appendChild(ov);
}
function buildSolverBucketView(b,bucket,viewGen){
const d2=bucket==='d2',label=bucket==='d1'?'1':d2?'2-3':'4-5';
const title=[hex4(b.seed),ENV_OPTS[b.envType-1]+' '+b.floorMR,b.pTypeStr,H06+' '+siFormatAT(b[bucket]),L40+'x '+label].join(' | ');
const view={html:buildSolverLegendHtml(),title,tasks:[],elementIds:[],meta:[],flee:new Map()};
const none='<div style="color:#666;font-size:11px;margin-left:16px;">'+L45+'</div>';
const header=(bat,label)=>'<div style="margin:6px 0 2px 0;">'+H06+' <span style="color:#fa0;font-weight:bold;font-size:14px;">'+siFormatAT(bat)+'</span> <span style="color:#888;font-size:10px;">'+label+'</span></div>';
const queue=(task,meta)=>{
const id='si_solver_task_'+viewGen+'_'+view.tasks.length;
view.tasks.push(task);view.elementIds.push(id);view.meta.push(meta||null);
view.html+='<div id="'+id+'"><div style="color:#39C5BB;font-size:10px;margin-left:16px;">'+L43+'</div></div>';
};
if(bucket==='d1'){
view.html+=header(b.d1,'×1');
const task=makeD1SolveTask(b);
if(task)queue(task);else view.html+=none;
return view;
}
let any=false;
for(const count of d2?[2,3]:[4,5]){
const entry=b.resultsByT&&b.resultsByT.get(count);
if(!entry||!entry.mixes.length&&!entry.flee.length)continue;
any=true;
const bat=battleATForCount(b,count),section='T'+count;
view.html+=header(bat,'×'+count);
for(const m of entry.mixes){
const rowId='si_solver_pattern_'+viewGen+'_'+view.tasks.length,descId=rowId+'_desc';
view.html+='<div id="'+rowId+'"><div id="'+descId+'" style="font-size:9px;margin-left:16px;color:#888;line-height:1.4;margin-bottom:1px;">'+m.desc+'</div>';
queue(solverBucketTask(b,bat,m.monGroups),{
section,rowId,descId,desc:m.desc,fleeDesc:m.fleeDesc,fleeOrder:m.order,killAllDesc:m.killAllDesc});
view.html+='</div>';
}
const rowId='si_solver_flee_'+viewGen+'_'+section,itemsId=rowId+'_items',items=entry.flee.map(v=>({order:v.order,html:v.desc}));
view.flee.set(section,{rowId,itemsId,items});
view.html+='<div id="'+rowId+'" style="'+(items.length?'':'display:none;')+'font-size:9px;margin-left:16px;"><span style="color:#f44;">'+L44+'</span> <span id="'+itemsId+'">'+solverFleeItemsHTML(items)+'</span></div>';
}
if(!any)view.html+=none;
return view;
}
function solverRewriteComboIds(html,comboFn,bucketFn){return html.replace(/expandCombo\((\d+)\)/g,(_,n)=>'expandCombo('+comboFn(n)+')').replace(/combo_detail_(\d+)/g,(_,n)=>'combo_detail_'+comboFn(n)).replace(/\bsb(\d+)(?=[_'"\s]|$)/g,(_,n)=>'sb'+bucketFn(n));}
function solverComboIds(html){return(html.match(/expandCombo\(\d+\)/g)||[]).map(x=>x.slice(12,-1));}
function solverTaskOutputSignature(comboIds,useStats){
const stable=v=>Array.isArray(v)?v.map(x=>stable(x)):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
const json=v=>JSON.stringify(stable(v||null));
const rowSig=(r,variant)=>[r.actionSig,json(r.eggAssign),json(r.assign),json(r.defend),variant&&!useStats?renderSolverConditionSummary(r):''].join('\x1d');
return comboIds.map(id=>{
const e=window._solverComboMap&&window._solverComboMap[id];
return e?[rowSig(e),...(e.planVariants||[]).map(r=>rowSig(r,true)),'\x1f',...(e.skillVariants||[]).map(r=>rowSig(r,true))].join('\x1e'):'missing:'+id;
}).join('\x1c');
}
function solverMatchingRows(patterns,m,i,html,useStats){
m.index=i;m.comboIds=solverComboIds(html);
const key=m.section+'\x1a'+solverRewriteComboIds(html,()=>'#',()=>'#');
const matches=patterns.get(key);
if(!matches){patterns.set(key,{first:m});return;}
const groups=matches.groups||(matches.groups=new Map([[solverTaskOutputSignature(matches.first.comboIds,useStats),[matches.first]]]));
const detail=solverTaskOutputSignature(m.comboIds,useStats),rows=groups.get(detail);
if(!rows){groups.set(detail,[m]);return;}
return rows;
}
function solverEncounterVerdict(result){
if(result&&!result.renderError&&result.needsBlockFallback)return'block-pending';
const verdict=solverResultVerdict(result);
return verdict===true&&result.fallback?'fallback':verdict;
}
function runSolverBucketTasks(view,options,viewGen){
const{tasks,elementIds,meta}=view,ID_SPAN=100000,BK_SPAN=1000,patterns=new Map(),metalGates=new Set();
const fill=(i,html)=>{const el=byId(elementIds[i]);if(el)el.innerHTML=html||SOLVER_DASH;};
const mergePattern=(i,html)=>{
const m=meta[i];
if(!m)return;
const rows=solverMatchingRows(patterns,m,i,html,options.useStats);
if(!rows)return;
const previous=rows[0],at=rows.findIndex(row=>row.index>i);
if(at<0)rows.push(m);else rows.splice(at,0,m);
const keep=rows[0],drop=keep===m?previous:m;
const opened=previous.comboIds.map(id=>{const el=byId('combo_detail_'+id);return el&&el.style.display==='block';});
const dup=byId(drop.rowId);
if(dup)dup.remove();
const desc=byId(keep.descId);
if(desc)desc.innerHTML=rows.map(row=>row.desc).join('<br>');
keep.comboIds.forEach((id,k)=>{
const el=byId('combo_detail_'+id);
if(!el)return;
el.solverPatterns=rows;el.solverColumn=k;
el.innerHTML='';el.style.display='none';
if(opened[k])expandCombo(+id);
});
};
const complete=(i,result,opt=options)=>{
if(viewGen!==_siSolveGen)return;
if(result.comboMap)Object.assign(window._solverComboMap,result.comboMap);
if(result.buckets)Object.assign(window._solverBuckets,result.buckets);
const verdict=solverEncounterVerdict(result),m=meta[i];
if(detailSpeed)detailSpeed.remember(tasks[i],opt,verdict);
if(result.needsMetalGate){
if(!metalGates.size)window._solverRunMetalGate=i=>{
const prompt=byId(elementIds[i]+'_mg');
if(viewGen!==_siSolveGen||!metalGates.has(i)||!prompt||prompt.dataset.running)return;
prompt.dataset.running='1';
prompt.textContent=L43;
const runOptions={...options,metalGate:true};
queueSolveTask(tasks[i],runOptions,i*ID_SPAN,i*BK_SPAN).then(m=>{
if(viewGen!==_siSolveGen)return;
complete(i,m,runOptions);
}).catch(e=>{
if(viewGen!==_siSolveGen)return;
console.warn('[Solver] 金屬點擊計算失敗:',e&&e.message);
const again=byId(elementIds[i]+'_mg');
if(again){again.textContent=SOLVER_METAL_GATE_LABEL;delete again.dataset.running;}
});
};
metalGates.add(i);
return fill(i,solverMetalGatePromptHTML(elementIds[i],i));
}
if(metalGates.delete(i)&&!metalGates.size)window._solverRunMetalGate=null;
if(result.needsBlockFallback){
const bucketId='sb'+i*BK_SPAN;
const request={render:tasks[i],options:opt,stages:result.blockStages,idBase:i*ID_SPAN,bucketBase:i*BK_SPAN,
elementId:elementIds[i],complete:complete.bind(null,i)};
window._solverBuckets[bucketId]={blocked:true,request};
return fill(i,solverBlockPromptHTML(bucketId));
}
if(verdict===false&&m){
const section=view.flee.get(m.section);
if(section){
section.items.push({order:m.fleeOrder,html:m.fleeDesc});
const itemsEl=byId(section.itemsId),rowEl=byId(section.rowId);
if(itemsEl)itemsEl.innerHTML=solverFleeItemsHTML(section.items);
if(rowEl)rowEl.style.display='';
}
const row=byId(m.rowId);
if(row)row.remove();
return;
}
const html=verdict===false?solverFleeHTML():verdict==='limit'||verdict===null?'<div style="font-size:9px;margin-left:16px;color:#fa0;">'+(verdict?SOLVER_LIMIT_LABEL:SOLVER_UNKNOWN_LABEL)+'</div>':result&&result.html!==undefined?result.html:'';
if(verdict==='fallback'&&m&&m.killAllDesc){const descEl=byId(m.descId);if(descEl)descEl.innerHTML=m.killAllDesc;m.desc=m.killAllDesc;}
fill(i,html);mergePattern(i,html||SOLVER_DASH);
};
tasks.forEach((task,i)=>{
queueSolveTask(task,options,i*ID_SPAN,i*BK_SPAN).then(m=>complete(i,m)).catch(e=>{
if(viewGen!==_siSolveGen)return;
console.warn('[Solver] Worker solve 失敗:',e&&e.message);
fill(i,'<div style="font-size:9px;margin-left:16px;"><span style="color:#fa0;">'+T('Worker failed. Result unknown.','Worker 失敗，結果未知。','Worker が失敗したため結果は不明です。')+'</span></div>');
});
});
}
function showSolverBucket(bucket){
const b=window._siBuckets;
if(!b)return;
let options;
try{options=snapshotSolverOptions();}
catch(e){
window._siBuckets=null;
cancelAllSolveTasks('Invalid character stats',[],'probe');
ensureSolverSubmodal();
const title=byId('si_submodal_title');if(title)title.textContent='Solver';
const body=byId('si_submodal_body');if(body)body.innerHTML='<div style="color:#f44;">'+e.message+'</div>';
const modal=byId('si_submodal');if(modal)modal.style.display='flex';
return;
}
const viewGen=_siSolveGen+1;
ensureSolverSubmodal();
Object.assign(window,{_solverComboMap:{},_solverComboId:0,_solverBucketId:0,_solverBuckets:{},_solverRunMetalGate:null});
const view=buildSolverBucketView(b,bucket,viewGen);
cancelAllSolveTasks('Superseded by a new Solver view',detailSpeed?detailSpeed.keys(view.tasks,options):[]);
byId('si_submodal_title').textContent=view.title;
byId('si_submodal_body').innerHTML=view.html;
byId('si_submodal').style.display='flex';
if(view.tasks.length)runSolverBucketTasks(view,options,viewGen);
}
function updATDetail(){
window._siBuckets=null;
if(detailSpeed)detailSpeed.begin();
let _solverOpt;
try{_solverOpt=snapshotSolverOptions();}
catch(e){
if(detailSpeed)detailSpeed.reset();
cancelAllSolveTasks('Invalid character stats',[],'probe');
const box=byId('si_at_results');if(box)box.innerHTML='<div style="color:#f44;">'+e.message+'</div>';
const target=byId('si_target_results');if(target)target.innerHTML='';
const modalBody=byId('si_submodal_body');if(modalBody)modalBody.textContent=e.message;
return;
}
const seedHex=uiVal('si_seed').trim();
const seed=parseInt(seedHex,16);
const envType=parseInt(uiVal('si_env'),10);
const floorMR=parseInt(uiVal('si_mr'),10);
const userDeft=parseInt(uiVal('si_deft'),10)||0;
const n=parseInt(uiVal('si_n'),10)||0;
let groupSize=parseInt(uiVal('si_group_size'),10)||1;
const supSel1=byId('si_sup1');
const supSel2=byId('si_sup2');
const tLvs=[parseInt(uiVal('si_t1'),10)||0,parseInt(uiVal('si_t2'),10)||0,parseInt(uiVal('si_t3'),10)||0,parseInt(uiVal('si_t4'),10)||0];
const scanMax=parseInt(uiVal('si_scan_max'),10)||0;
const targetTotalStep=parseInt(uiVal('si_target_step'),10)||35;
const pSelect=byId('si_pattern');
const pTypeStr=pSelect.value;
const pType=AT_PAT[pTypeStr]||0;
if(seed>0x7FFF||!/^[0-9A-Fa-f]{1,4}$/.test(seedHex)){
fillSupportSelects([supSel1,supSel2],null,envType,floorMR,getMonsterShieldName);
if(detailSpeed)detailSpeed.reset();
closeSolverBucket();
byId('si_at_results').innerHTML='<div style="color:#f44;">'+C17+'</div>';
byId('si_target_results').innerHTML='';
return;
}
const N=atPopIndex(n);
const{atN:atN_val,atN1:atN1_val}=getATPair(seed,N);
const monId=getMonsterIdByAT(atN_val,envType,floorMR);
const monName=getMonsterNameByAT(atN_val,envType,floorMR,monId);
const encounterModel=getEncounterModel(envType,floorMR,monId);
const supPool=fillSupportSelects([supSel1,supSel2],encounterModel,envType,floorMR,getMonsterShieldName),_isAlone=!supPool;
if(_isAlone)groupSize=1;
const grpSel=byId('si_group_size');
grpSel.disabled=_isAlone;
if(_isAlone)grpSel.value='1';
if(!_isAlone){
if((supSel1.disabled=groupSize<=1))supSel1.value='';
else if(!supSel1.value&&supPool.length)supSel1.value=supPool[0];
if((supSel2.disabled=groupSize<=2))supSel2.value='';
else if(!supSel2.value&&supPool.length)supSel2.value=supPool[0];
}
const dropHexes=[monId,supSel1.value||monId,supSel2.value||monId],{rare:rareRarity,norm:normRarity}=dropRarities(dropHexes);
const dropHtml=dropHexes.slice(0,groupSize).map((hx,i)=>{const d=MONSTER_DB[hx]&&MONSTER_DB[hx].d,item=(k,r)=>`<span style="color:${GC[i][r][0]};">${getDispItem(typeof d[k]==='number'?TableR[d[k]][0]:d[k])} (1/${[rareRarity,normRarity][r][i]})</span>`;return`<div style="font-size:11px;color:#aaa;">${[G27,G28,G29][i]}: ${d?item(2,0)+' '+item(0,1):'?'}</div>`;}).join('');
const mapDeft=calcDeftness(atN1_val);
const atContext=battleATContext(N,mapDeft,userDeft);
const{canRound2}=atContext;
const[abs_1,abs_2,abs_4]=atContext.firstUnused;
let patternMsg="";
let foundOffset=-1;
let foundSequence=null;
let anchorEnd=-1;
const targetPatterns=SI_PATTERN_INDICES[pTypeStr];
const dropSlots=buildDropSlots(groupSize,rareRarity,normRarity,tLvs);
if(pType>0&&scanMax>0&&targetPatterns){
const founds=scanDropPatternStarts(seed,pTypeStr,dropSlots,Math.max(38,abs_1),N+scanMax,3);
const found=founds[0];
if(found){
foundOffset=battleATBudgets(atContext,found.start).d1;
foundSequence=found.simulation.seq;
anchorEnd=found.start;
for(let i=1;i<founds.length&&founds[i].start===anchorEnd+1;i++)anchorEnd=founds[i].start;
}
patternMsg=foundOffset!==-1?
C20+` <span class="si-highlight" style="color:#0f0;">AT +${abs_1+foundOffset}</span>`:`<span style="color:#888;">${scanMax}`+C21+`</span>`;
}
let battleStr="";
const probes=detailSpeed&&detailSpeed.prepare(_solverOpt);
let seqHtml;
if(foundOffset!==-1){
const budgets=battleATBudgetsForRun(atContext,abs_1+foundOffset,anchorEnd);
const{d1,d2,d4}=budgets;
seqHtml=siBuildSeqHtml(foundSequence);
const showCombos=d1>=0&&d1<=970;
if(showCombos){
const encounters=enumerateEncounterOutcomes(encounterModel);
const resultsByT=new Map();
const _pFmt=(p)=>{
if(!(p>0))return'';
const pc=p*100;
const txt=pc>=10?pc.toFixed(0):pc>=1?pc.toFixed(1):pc>=0.01?pc.toFixed(2):'<0.01';
return` <span style="color:#6a6;font-size:9px;">p≈${txt}%</span>`;
};
const _solverMercyLv=maxCharLv(_solverOpt.chars);
const _taskBase={monId,mapDeft,userDeft,canRound2,metal:encounterModel.metal};
for(const encounter of encounters){
const{total:T,monGroups:mg,probability}=encounter;
const atDtlTask=solverBucketTask(_taskBase,battleATForCount(budgets,T),mg);
const key=probes&&atDtlTask.bat>=0?probes.key(atDtlTask):null;
if(T===1)continue;
const labels=mg.slice(1).map(s=>mergedSpeciesLabel(s));
const base=`<span style="color:#f9c">${mergedSpeciesLabel(mg[0])}</span>`+(labels.length?` <span style="color:#a8f">+${labels.join('+')}</span>`:'');
const bucket=solverMapEntry(resultsByT,T,()=>({mixes:[],flee:[],nextOrder:0}));
const order=bucket.nextOrder++,pTag=_pFmt(probability),fleeDesc=base+pTag;
const known=atDtlTask.bat<0?false:probes?detailSpeed.peek(key):undefined;
if(known===false){bucket.flee.push({order,desc:fleeDesc});continue;}
const plan=known!=='fallback'&&solverBattleSummary(mg,monId,_solverMercyLv,atDtlTask.bat===0,atDtlTask.metal);
let label='';
if(plan&&plan.planType!=='kill_all'){
const name=!labels.length?L36:plan.planType==='mercy_first'?L39:plan.postAlive>0?L38:L37;
label=`<span style="color:#0f0"> ${name}→×${plan.effMon}</span>`;
}
const row={monGroups:mg,fleeDesc,order};
const pending=probes&&!known&&probes.add(atDtlTask,key,bucket,row,base,label,pTag,plan);
solverEncounterLabel(row,base,label,pTag,pending?'pending':known===null?'metal-gate':known);
bucket.mixes.push(row);
}
window._siBuckets={seed,envType,floorMR,pTypeStr,d1,d2,d4,monId,mapDeft,userDeft,canRound2,metal:encounterModel.metal,resultsByT,
singleEncounter:encounters.find(e=>e.total===1)};
const _batBtn=(val,bk,lbl)=>`<span onclick="showSolverBucket('${bk}')" title="${L40}${lbl}${L41}" style="color:#fa0;font-weight:bold;font-size:15px;cursor:pointer;text-decoration:underline dotted;padding:0 3px;">${siFormatAT(val)}</span>`;
battleStr=`<div style="margin:2px 0;">${H06} ${_batBtn(d1,'d1','×1')} / ${_batBtn(d2,'d2','×2-3')} / ${_batBtn(d4,'d4','×4-5')}</div>`+`<div style="color:#0aa;font-size:9px;margin:1px 0 0 0;">${L42}</div>`;
}
}else{
const currentRng=advanceATRng(seed,abs_1-1);
const defaultSim=simulateDropSlots(currentRng,dropSlots,true);
seqHtml=siBuildSeqHtml(defaultSim.seq);
battleStr=[[abs_1,'×1'],[abs_2,'×2-3'],[abs_4,'×4-5']].map(([at,label],i)=>`<div id="batLine${i+1}" style="margin:2px 0;">${H06} <span style="color:#fa0;font-weight:bold;font-size:14px;">${at}</span> <span style="color:#888;font-size:10px;">${label}</span></div>`).join('');
}
battleStr+=`<div style="color:#888;font-size:11px;margin-top:3px;">${foundOffset!==-1?C22:C23}</div><div style="margin-top:3px;">${seqHtml}</div>`;
if(probes)probes.run();
const s_target=advanceATRng(seed,targetTotalStep);
const atTarget_val=atFromRng(s_target);
const _mainRR=rareRarity[0];
const DropThreshold=dropATThreshold(_mainRR);
let firstThiefLv=tLvs[0]>0?tLvs[0]:99;
const ThiefThreshold=thiefATThreshold(_mainRR,firstThiefLv);
const resBox=byId('si_at_results');
resBox.innerHTML=`<div style="display:flex;justify-content:space-between;">
<span>AT ${N}: <span class="si-highlight">${atN_val}</span> → ${monName}</span>
<span style="font-size:11px;">${patternMsg}</span></div>
<div>AT ${N+1}: <span style="color:#39C5BB;">${atN1_val}</span> ➔ `+G26+`: <span class="si-highlight">${mapDeft}</span></div>${dropHtml}
<div style="margin-top:5px;padding-top:5px;border-top:1px dashed #335;">${battleStr}</div>`;
const targetBox=byId('si_target_results');
targetBox.innerHTML=`<div>AT <span style="color:#fff;">${targetTotalStep}</span>: <span class="si-highlight" style="color:#f44;font-size:15px;">${atTarget_val}</span></div><div style="font-size:11px;margin-top:5px;color:#ccc;">`+C25+` (≤${DropThreshold}): ${passesATThreshold(atTarget_val,DropThreshold)?'✅ '+L46:'❌ '+L47}<br>`+C26+` (Lv${firstThiefLv} ≤${ThiefThreshold}): ${passesATThreshold(atTarget_val,ThiefThreshold)?'✅ '+L46:'❌ '+L47}</div>`;
}
function openATDetail(){byId('atDetailModal').style.display='flex';updATDetail();}
function closeATDetail(e){
if(e&&e.target.className!=='modal-close')return;
if(detailSpeed)detailSpeed.reset();
cancelAllSolveTasks('AT Detail closed',[],'probe');
byId('atDetailModal').style.display='none';
}
const debUpdATDetail=debounce(updATDetail,100);
document.addEventListener('input',e=>{if(e.target.classList.contains('sv-stat'))debUpdATDetail();});
function applyJobStats(charNum){
const sel=byId('si_job'+charNum),job=sel&&sel.value!==''&&VOC_STATS[parseInt(sel.value,10)];
if(!job)return;
for(const f of SOLVER_INPUT_FIELDS){const el=byId('si_'+f.dom+charNum);if(el)el.value=job.s[f.preset];}
updATDetail();
}
const _fleeVerdict=new Map();
const _fleePending=new Map();
const FLEE_ID_BASE=900000,FLEE_BK_BASE=9000;
let _fleeProbeSeq=0;
function peekFleeVerdict(k){
if(_fleeVerdict.has(k))return _fleeVerdict.get(k);
const cached=_solverResultCache.get(k);
const state=!cached?null:cached.result.needsBlockFallback?'block-pending':solverResultVerdict(cached.result)==='limit'?'limit':null;
if(state)solverResultCachePut(_solverResultCache,k,cached);
return state;
}
function cacheFleeVerdictResult(task,opt,verdict,key){
if(verdict===true||verdict===false||verdict==='fallback')_fleeVerdict.set(key||solverResultCacheKey(task,opt),verdict);
return verdict;
}
function requestFleeVerdict(task,opt,k=solverResultCacheKey(task,opt)){
if(_fleeVerdict.has(k))return Promise.resolve(_fleeVerdict.get(k));
if(_fleePending.has(k))return _fleePending.get(k);
const solveGen=_siSolveGen,n=++_fleeProbeSeq;
const p=queueSolveTask(task,opt,FLEE_ID_BASE+n*100,FLEE_BK_BASE+n,'probe',k).then(m=>solveGen!==_siSolveGen?null:cacheFleeVerdictResult(task,opt,solverEncounterVerdict(m),k)).catch(()=>null).finally(()=>{if(_fleePending.get(k)===p)_fleePending.delete(k);});
_fleePending.set(k,p);
return p;
}
let atDetailKey=null;
if(solveHooks)detailSpeed={
fleePending:_fleePending,peek:peekFleeVerdict,remember:cacheFleeVerdictResult,
begin(){_siDtlGen++;},
reset(){atDetailKey=null;},
refresh(){if(atDetailKey!==null)updATDetail();},
keys(tasks,options){return tasks.map(task=>solverResultCacheKey(task,options));},
block(request,result){
setCachedSolverResult(solverResultCacheKey(request.render,request.options),result,request.idBase,request.bucketBase);
},
prepare(options){
const keys=new Set(),waiting=[];
return{
key(task){
const key=solverResultCacheKey(task,options);
keys.add(key);
return key;
},
add(task,key,bucket,row,base,label,pTag,plan){
if(task.metal&&solverMetalCompanionGated(task.monGroups,task.monId,options.chars,plan))return false;
waiting.push({task,key,bucket,row,base,label,pTag});
return true;
},
run(){
const active=Array.from(keys).sort(),signature=JSON.stringify(active);
if(signature!==atDetailKey){
atDetailKey=signature;
cancelAllSolveTasks('AT Detail inputs changed',active,'probe');
}
if(!waiting.length)return;
const gen=_siDtlGen;
Promise.all(waiting.map(p=>requestFleeVerdict(p.task,options,p.key))).then(verdicts=>{
if(gen!==_siDtlGen)return;
const changed=new Set();
waiting.forEach(({bucket,row,base,label,pTag},i)=>{
if(verdicts[i]!==false)return solverEncounterLabel(row,base,label,pTag,verdicts[i]);
bucket.flee.push({order:row.order,desc:row.fleeDesc});
row.fled=true;
changed.add(bucket);
});
for(const bucket of changed){
solverKeep(bucket.mixes,row=>!row.fled);
bucket.flee.sort((a,b)=>a.order-b.order);
}
});
dispatchSolveQueue();
}
};
}
};
