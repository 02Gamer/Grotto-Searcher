importScripts('1.js','2.js');
let wkGen=-1;
let wkJob=null;
let wkCancelled=false;
let wkChain=Promise.resolve();
self.addEventListener('message',(e)=>{
const m=e.data;
if(!m)return;
if(m.type==='cancel'){wkCancelled=true;return;}
if(m.type==='job'){wkGen=m.gen;wkJob=m.job;wkCancelled=false;setDisplayLang(m.job.lang||'EN');initItemI18n();return;}
if(m.type==='chunk'){
wkChain=wkChain.then(()=>runChunk(m)).catch((err)=>{
console.error('Worker chunk error:',err);
self.postMessage({type:'error',gen:m.gen,chunkId:m.chunkId,message:''+(err&&err.message||err)});
});
}
});
async function runChunk(c){
if(c.gen!==wkGen||!wkJob){self.postMessage({type:'chunkDone',gen:c.gen,chunkId:c.chunkId,items:[],hits:0,aborted:true});return;}
const job=wkJob;
const items=[];
const io={
cancelled:()=>wkCancelled||c.gen!==wkGen,
progress:(p)=>self.postMessage({type:'tick',gen:c.gen,chunkId:c.chunkId,
frac:p.total>0?p.processed/p.total:1,rStr:p.rStr,seedHex:p.seedHex}),
batch:(b)=>{for(const x of b)items.push(x);},
yield:()=>new Promise(r=>setTimeout(r,0)),
};
const extra={startSeed:c.startSeed,endSeed:c.endSeed};
if(job.kind==='scan'){
extra.allRanks=job.ranks;
extra.ranks=c.ranks||[c.rank];
if(c.ranks)extra.seedMajor=true;
}
const chunkJob=Object.assign({},job,extra);
const runner=getCoreSearchRunner(job.kind);
const hits=runner?await runner(chunkJob,io):0;
const aborted=io.cancelled();
self.postMessage({type:'chunkDone',gen:c.gen,chunkId:c.chunkId,
items:aborted||job.discard?[]:items,hits:aborted?0:hits,aborted});
}
function setupSolverWorker(m){
setDisplayLang(m.lang||'EN');
self.window=self;
const els=new Map(Object.entries(m.dom||{}).map(([id,on])=>[id,{checked:!!on}]));
self.document={getElementById:id=>els.get(id)||null};
readCharStatsFromDom=()=>m.chars||[];
Object.assign(window,{
_solverComboMap:{},
_solverComboId:m.idBase||0,
_solverBucketId:m.bucketBase||0,
_solverBuckets:{},
_solverFallback:!!m.initialFallback,
_solverSolvable:null,
_solverNeedsKillAll:null
});
_solverSearchIncomplete=false;
_solverSearchLimited=false;
_solverRenderDepth=0;
_solverGoldState=null;
_solverVerdictMode=!!m.verdict;
_solverResume=null;
solverProof=m.proveKey?{base:m.proveKey,width:m.proveWidth||2,need:[],wanted:new Set(),inbox:new Map(),learned:[]}:null;
solverProofChain=0;
}
const _solverResumeStore=new Map(),solverProofRuns=new Map(),solverProveStores=new Map();
let solverShardSpec;
function solverShutApply(ctx,events){
const root=ctx.offShut||(ctx.offShut=new Map());
for(const[flag,keys,d,cover]of events){
let node=solverMapEntry(root,flag);
for(const key of keys){let id=_solverVariantIds.get(key);if(id===undefined)_solverVariantIds.set(key,id=_solverVariantIds.size.toString(36));node=solverMapEntry(node,id);}
if(!cover){node.shut|=d?2:1;continue;}
const leaf=solverMapEntry(node,d?'D':'N');
if(leaf.cover)for(const key of cover)leaf.cover.add(key);else leaf.cover=new Set(cover);
}
}
function solverProveTask(t,chars,cache){
let st=solverProveStores.get(t.ctx);
if(st)solverProveStores.delete(t.ctx);
else st={ctx:Object.assign({},t.spec.ctx,{mon:MONSTER_DB[t.spec.ctx.hexId]||null,_offProofs:new Map(),mercyTrials:new Map(),shutLog:[]}),build:t.spec.build,cache:null,keys:new Map(),shared:Object.assign({simFields:new WeakMap(),damageOrders:new Map(),blockForms:new WeakMap()},t.spec.estimates?{estimates:{aggregate:new Map(),finisher:new Map(),requirements:new Map(),scores:new Map()}}:{})};
solverProveStores.set(t.ctx,st);solverTrimCache(solverProveStores,32);
if(t.shut)solverShutApply(st.ctx,t.shut);
solverApplyBuildContext(st.build);
if(cache&&!st.cache)st.cache=cache;
if(st.cache)_solverDmgCache=st.cache;else{resetSolverDamageCache(false,chars,t.spec.hex);st.cache=_solverDmgCache;}
let k=st.keys.get(t.key);
const n=t.hist.length,same=k&&k.hist.every((tag,i)=>i>=n||tag===t.hist[i])&&t.hist.every((tag,i)=>i>=k.hist.length||tag===k.hist[i]);
if(same&&k.hist[n]===t.tag)return Object.assign({id:t.id,learned:[]},k.res[n]);
if(!same||k.hist.length>n){
st.ctx._offProofs.delete(t.key);st.keys.set(t.key,k={e:{combo:k?k.e.combo:t.combo},hist:[],res:[],gold:Object.assign({gold:false},st.shared),fin:{}});}
const run=tag=>{const[kind,g,b,o,x]=tag.split('|'),H=k.gold;_solverGoldState=H;if(g!=='0'&&!H.gold){H.below=g==='B';solverNoteGold('gold');}
const was=H.gold;
H.below=b==='1';H.orange=o==='1';H.maybeOrange=false;
_solverSearchIncomplete=false;_solverSearchLimited=false;raceMulKills=null;
k.hist.push(tag);
const done=r=>k.res[k.hist.length-1]=r;
if(kind!=='P'){
const work=st.ctx._offProofs.get(t.key),found=x==='o'?work.orange:work.gold,fin=k.fin[x]||(k.fin[x]={combo:found.combo,conditionState:found.state});
finalizeSolverConditionProof(fin,st.ctx._offTargets,st.ctx.hexId,st.ctx.bat,kind==='O');
return done({proof:fin.conditionProof,cleared:!fin.conditionState,incomplete:_solverSearchIncomplete,limited:_solverSearchLimited});
}
solverOffProve(st.ctx,k.e,x?new Set(x.split('').map(c=>c==='1')):undefined);
const work=st.ctx._offProofs.get(t.key),pack=f=>f&&{combo:f.combo,proof:f.proof,kills:f.kills?[...f.kills]:[]};
return done({gold:pack(work.gold),orange:Object.prototype.hasOwnProperty.call(work,'orange')?pack(work.orange):undefined,below:!!work.below,trials:work.trials.length,noted:H.gold&&!was,maybeOrange:!!H.maybeOrange,incomplete:_solverSearchIncomplete,limited:_solverSearchLimited});
};
while(k.hist.length<t.hist.length)run(t.hist[k.hist.length]);
const r=run(t.tag);
return Object.assign({id:t.id,learned:st.ctx.shutLog.splice(0)},r);
}
function solverProveSelf(t){
const keep=[_solverGoldState,_solverSearchIncomplete,_solverSearchLimited,raceMulKills,_solverDmgCache,solverApplyBuildContext()];
try{const r=Object.assign(solverProveTask(t,readCharStatsFromDom(),_solverDmgCache),{self:true});if(r.learned.length)solverProof.learned.push([t.ctx,r.learned]);r.learned=[];return r;}
finally{[_solverGoldState,_solverSearchIncomplete,_solverSearchLimited,raceMulKills,_solverDmgCache]=keep;solverApplyBuildContext(keep[5]);}
}
function solveSolverStep(m,inbox,live,idle,since){
setupSolverWorker(m);
if(solverProof&&inbox)solverProof.inbox=inbox;
if(solverProof){solverProof.idle=idle;solverProof.since=since;}
const kept=live||(m.resume?_solverResumeStore.get(m.resume):null);
let html;
if(kept){
_solverResumeStore.delete(m.resume);
_solverGoldState=kept.gold;
_solverRenderDepth=kept.depth;
[_solverSearchIncomplete,_solverSearchLimited]=kept.flags;
_solverDmgCache=kept.cache;solverApplyBuildContext(kept.build);
Object.assign(window,{_solverFallback:kept.fallback,_solverSolvable:live?kept.solvable:true,_solverNeedsKillAll:m.round2&&!live?null:kept.needsKillAll});
if(!live&&!m.round2)kept.stop.on=false;
else if(!live&&m.prebuiltKillAll){
kept.options._prebuiltKillAll=m.prebuiltKillAll;
_solverSearchIncomplete=_solverSearchIncomplete||!!m.prebuiltKillAll.incomplete;
_solverSearchLimited=_solverSearchLimited||!!m.prebuiltKillAll.limited;
}
else if(!live&&m.deferKillAll&&m.prebuiltKmc)kept.options._prebuiltKmc=m.prebuiltKmc;
else if(!live)kept.options._deferKillAll=false;
try{html=kept.finish();if(live&&html===null){if(_solverResume&&_solverResume.stop&&!_solverResume.stop.late)window._solverFallback=_solverResume.allFallback;html='';}}
catch(e){console.error('[Solver]',e);window._solverRenderError=e;window._solverSolvable=null;html='<div style="color:#f44;font-size:9px;">⚠ Solver error</div>';}
finally{_solverRenderDepth=0;_solverGoldState=null;}
}else html=renderSolverResult(m.render.bat,m.render.monGroups,m.render.monId,m.render.mapDeft,m.render.canRound2,!!m.forceKillAll,
m.prebuiltKmc||null,m.prebuiltKillAll||null,!!m.deferKillAll,!!m.incomplete,!!m.limited,null,m.render.metal);
const stopped=_solverResume,key=m.resumeKey||'r2#'+m.solveId;_solverResume=null;
if(stopped&&!(solverProof&&solverProof.need.length)){
_solverResumeStore.set(key,Object.assign(stopped,{proveKey:m.proveKey}));
while(_solverResumeStore.size>32){const[old,gone]=_solverResumeStore.entries().next().value;_solverResumeStore.delete(old);if(gone.proveKey)solverProofRuns.delete(gone.proveKey);}
}
if(solverProof&&solverProof.need.length){solverProof.live=stopped&&!stopped.chain?stopped:null;return{type:'solveDone',needsProofs:solverProof.need,learned:solverProof.learned};}
return({
type:'solveDone',
solveId:m.solveId,html,...(stopped?{resumeKey:key,...(window._solverNeedsKillAll?{}:{verdictOnly:true})}:{}),
comboMap:window._solverComboMap,buckets:window._solverBuckets,
fallback:window._solverFallback||false,solvable:window._solverSolvable,incomplete:_solverSearchIncomplete,limited:_solverSearchLimited,renderError:!!window._solverRenderError,needsKillAll:window._solverNeedsKillAll||null
});
}
self.addEventListener('message',(e)=>{
const m=e.data;
if(!m)return;
if(m.type==='solve'){
solverShardSpec=null;
try{
let run=m.proveKey&&solverProofRuns.get(m.proveKey),out,at=0;
const step=(msg,live)=>{const t0=Date.now();try{return solveSolverStep(msg,run&&run.inbox,live,m.proveIdle,t0-(run?run.spent:0));}finally{if(run)run.spent+=Date.now()-t0;}};
if(m.rerun){
if(!run&&m.restore)run={chain:m.restore,inbox:new Map(),spent:0};
if(!run)throw new Error('Solver proof run lost');
solverProofRuns.delete(m.proveKey);solverProofRuns.set(m.proveKey,run);solverTrimCache(solverProofRuns,32);
for(const r of m.proofs)if(!run.inbox.has(r.id))run.inbox.set(r.id,r);
for(const[ctx,events]of m.shut||[]){const st=solverProveStores.get(ctx);if(st)solverShutApply(st.ctx,events);}
at=run.live?run.live.at:0;
out=step(run.chain[at],run.live&&run.live.kept);
while(!out.needsProofs&&at<run.chain.length-1)out=step(run.chain[++at],null);
}else{
if(m.proveKey){
if(!run||!m.resume)run={chain:[],inbox:new Map(),spent:0};
solverProofRuns.delete(m.proveKey);solverProofRuns.set(m.proveKey,run);solverTrimCache(solverProofRuns,32);
run.chain.push(m);
at=run.chain.length-1;
}
out=step(m,null);
}
if(run)run.live=out.needsProofs&&solverProof.live?{at,kept:solverProof.live}:null;
if(out.needsProofs&&!(run&&run.live))out.waitAll=true;
out.solveId=m.solveId;
self.postMessage(out);
}catch(err){self.postMessage({type:'solveError',solveId:m.solveId,message:''+(err&&err.stack||err)});}
return;
}
if(m.type==='solveProve'){
try{
setupSolverWorker(m);
self.postMessage({type:'solveProveDone',solveId:m.solveId,result:solverProveTask(m.task,m.chars||[])});
}catch(err){self.postMessage({type:'solveProveError',solveId:m.solveId,message:''+(err&&err.stack||err)});}
finally{_solverGoldState=null;}
return;
}
if(m.type==='solveProveDrop'){
solverProofRuns.delete(m.key);
for(const ctx of[...solverProveStores.keys()])if(ctx.startsWith(m.key+':'))solverProveStores.delete(ctx);
return;
}
if(m.type==='solveKmcShard'||m.type==='solveKillAllShard'){
try{
setupSolverWorker(m);
const spec=solverShardSpec=m.spec||solverShardSpec;
resetSolverDamageCache(spec.useStats,m.chars||[],spec.fieldHexes[0]);
const payload=buildSolverShardPayload(spec,m.roots);
self.postMessage({type:m.type+'Done',solveId:m.solveId,payload});
}catch(err){self.postMessage({type:m.type+'Error',solveId:m.solveId,message:''+(err&&err.stack||err)});}
}
});
